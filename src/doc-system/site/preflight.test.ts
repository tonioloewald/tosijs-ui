import { afterEach, beforeEach, test, expect, describe, spyOn } from 'bun:test'
import {
  memoryBudgetMb,
  isDevProcess,
  parsePs,
  etimeHours,
  assessProcesses,
  parseVmStat,
  parseSwapUsage,
  assessMemoryPressure,
  preflight,
  type Looks,
} from './preflight.js'

const RAM = 32768 // a 32GB machine, as in the incident

// `ps -eo pid=,rss=,etime=,args=`, rss in KB.
const PS = `
  15661 108447334  2-04:11:07 bun bin/site.ts
  15894 60197437  2-03:58:12 bun --watch bin/dev.ts
  10032 167731     03:53 bun bin/site.ts
    892 45210     10-00:00:01 /Applications/Safari.app/Contents/MacOS/Safari
`

test('parsePs reads pid, RSS (KB→MB), elapsed time, and a command with spaces', () => {
  const procs = parsePs(PS)
  expect(procs).toHaveLength(4)
  expect(procs[0]).toEqual({
    pid: 15661,
    rssMb: 105906,
    etime: '2-04:11:07',
    command: 'bun bin/site.ts',
  })
  expect(procs[2].rssMb).toBe(164)
})

test('parsePs ignores blank lines and headers', () => {
  expect(parsePs('\n\n   \n')).toEqual([])
  expect(parsePs('PID RSS ELAPSED COMMAND')).toEqual([])
})

test('etimeHours handles mm:ss, hh:mm:ss, and dd-hh:mm:ss', () => {
  expect(etimeHours('03:53')).toBeCloseTo(0.065, 2)
  expect(etimeHours('04:30:00')).toBeCloseTo(4.5, 5)
  expect(etimeHours('2-04:11:07')).toBeCloseTo(52.19, 1)
})

test('a healthy machine passes', () => {
  const procs = parsePs('  10032 167731     03:53 bun bin/site.ts\n')
  expect(assessProcesses(procs, { totalRamMb: RAM }).level).toBe('ok')
})

test('the incident: three stale servers over half the RAM fail, worst first', () => {
  const { level, offenders, reason } = assessProcesses(parsePs(PS), {
    totalRamMb: RAM,
  })
  expect(level).toBe('fail')
  // Both giants, not the healthy 164MB server and not Safari.
  expect(offenders.map((p) => p.pid)).toEqual([15661, 15894])
  expect(reason).toContain('dev process')
})

test('a stale dev server over the RSS ceiling fails even when it is not half the RAM', () => {
  const procs = parsePs('  4242 6291456  08:00:00 bun --watch bin/dev.ts\n')
  const { level, offenders } = assessProcesses(procs, { totalRamMb: RAM })
  expect(level).toBe('fail')
  expect(offenders[0].pid).toBe(4242)
})

test('a big BUILD is not a stale server — age gates the dev-process trigger', () => {
  // 6GB, but two minutes old: a build peaking mid-run, not a leak.
  const procs = parsePs('  4242 6291456     02:00 bun bin/site.ts\n')
  expect(assessProcesses(procs, { totalRamMb: RAM }).level).toBe('ok')
})

test('a non-dev hog over half the RAM WARNS — it is very often the machine doing its job', () => {
  // Docker Desktop's VM, a `java -Xmx8g`, an Xcode Simulator, a Parallels guest, a
  // database. Refusing the build and printing `kill <pid>` of someone's database is how
  // this guard gets DEV_SKIP_PREFLIGHT=1'd into a shell profile and lost forever.
  // (A machine genuinely dying is caught by VM pressure, which stays fail-closed.)
  const procs = parsePs('  892 20971520  10-00:00:01 /Applications/Xcode.app\n')
  const { level, offenders } = assessProcesses(procs, { totalRamMb: RAM })
  expect(level).toBe('warn')
  expect(offenders[0].pid).toBe(892)
})

test('this process is never its own offender — the memory watchdog owns that', () => {
  const procs = parsePs('  15661 108447334  2-04:11:07 bun bin/site.ts\n')
  const { level } = assessProcesses(procs, { totalRamMb: RAM, selfPid: 15661 })
  expect(level).toBe('ok')
})

test('`bun install` is not a dev server, however long it has been wedged', () => {
  const procs = parsePs('  4242 6291456  08:00:00 bun install\n')
  expect(assessProcesses(procs, { totalRamMb: RAM }).level).toBe('ok')
})

test('a fat long-lived node process is NOT flagged as a stale dev server', () => {
  // Claude Code, the VS Code extension host, a TS server on a big repo — all
  // routinely over 4GB for hours. Failing every build over the editor is a guard
  // that gets disabled within a day.
  const procs = parsePs(
    '  4242 6291456  08:00:00 node /usr/local/lib/claude-code/cli.js\n'
  )
  expect(assessProcesses(procs, { totalRamMb: RAM }).level).toBe('ok')
})

test("…and a fat node process only ever warns — we do not refuse over someone else's editor", () => {
  const procs = parsePs(
    '  4242 20971520  08:00:00 node /usr/local/lib/claude-code/cli.js\n'
  )
  expect(assessProcesses(procs, { totalRamMb: RAM }).level).toBe('warn')
})

test('a young runaway is caught mid-climb, not only once it is half the machine', () => {
  // The real runaway went 0→100GB in ~20 minutes, so it spent its whole climb through
  // the 4–16GB band too young to be "stale" and too small to be "catastrophic" — i.e.
  // invisible for the entire ascent. A quarter of the machine is not a build.
  const procs = parsePs('  101 9437184  00:04:00 bun bin/site.ts\n')
  const { level, reason } = assessProcesses(procs, { totalRamMb: RAM })
  expect(level).toBe('fail')
  expect(reason).toContain('too big to be healthy')
})

test('several mid-size dev servers are NOT summed — RSS arithmetic is not a signal', () => {
  // The tempting rule ("these three total 45GB on a 32GB box, fail") is WRONG on macOS:
  // at the moment of the fatal crash, summed RSS across 629 processes was ~225GB and the
  // machine was still limping. Compression and swap mean summed footprint routinely
  // exceeds physical RAM on a healthy box, so an aggregate-RSS rule would fire during
  // ordinary work and get switched off within a week. Machine-level danger is VM
  // pressure (see below), not a sum of RSS.
  const procs = parsePs(`
  101 15728640  00:20:00 bun bin/site.ts
  102 15728640  00:18:00 bun --watch bin/dev.ts
  103 15728640  00:12:00 bun bin/site.ts
`)
  // 15GB each: under the 16GB catastrophic bar... but each is over a quarter of RAM,
  // so the per-process huge-dev rule catches them individually anyway.
  const { level, offenders } = assessProcesses(procs, { totalRamMb: RAM })
  expect(level).toBe('fail')
  expect(offenders).toHaveLength(3)
})

test('a few healthy dev servers pass, however many of them there are', () => {
  const procs = parsePs(`
  101 167731  03:53 bun bin/site.ts
  102 204800  01:20:00 bun --watch bin/dev.ts
  103 122976  01:11:32 bun bin/site.ts
  104 180000  02:00:00 bun bin/site.ts
`)
  expect(assessProcesses(procs, { totalRamMb: RAM }).level).toBe('ok')
})

test('the ceiling scales with the machine, not a hard-coded 32GB', () => {
  // 9GB on a 16GB box is over half of it; on a 64GB box it is not (and it is
  // under the 4GB dev ceiling check only by virtue of being a non-dev process).
  const procs = parsePs('  892 9437184  10-00:00:01 /Applications/Xcode.app\n')
  expect(assessProcesses(procs, { totalRamMb: 16384 }).level).toBe('warn')
  expect(assessProcesses(procs, { totalRamMb: 65536 }).level).toBe('ok')
})

// ── VM pressure ─────────────────────────────────────────────────────────────
// The real machine-level signal. NOT summed RSS (see above) and NOT macOS's own
// memory-pressure flag, which recorded `memoryPressure: false` at the moment the
// machine died with 14MB free and reclaim fully stalled.

const VM_STAT_HEALTHY = `Mach Virtual Memory Statistics: (page size of 16384 bytes)
Pages free:                              120000.
Pages active:                            500000.
Pages inactive:                          300000.
Pages occupied by compressor:             40000.
`

// The recorded state at the crash: compressor ~18GB, free ~14MB.
const VM_STAT_DYING = `Mach Virtual Memory Statistics: (page size of 16384 bytes)
Pages free:                                 900.
Pages active:                            800000.
Pages occupied by compressor:            1179648.
`

test('parseVmStat reads the page size from the header, not a hard-coded 4096', () => {
  const { freeMb, compressorMb } = parseVmStat(VM_STAT_HEALTHY)
  expect(freeMb).toBe(1875) // 120000 pages * 16384B
  expect(compressorMb).toBe(625)
})

test('parseSwapUsage handles M and G units', () => {
  expect(
    parseSwapUsage(
      'vm.swapusage: total = 8192.00M  used = 2048.00M  free = 6144.00M'
    )
  ).toBe(2048)
  expect(
    parseSwapUsage('vm.swapusage: total = 16.00G  used = 12.50G  free = 3.50G')
  ).toBe(12800)
})

test('a healthy machine has no VM pressure', () => {
  const vm = { ...parseVmStat(VM_STAT_HEALTHY), swapUsedMb: 2048 }
  expect(assessMemoryPressure(vm, { totalRamMb: RAM }).level).toBe('ok')
})

test('THE CRASH: compressor at 18GB with 14MB free is a dying machine', () => {
  const vm = { ...parseVmStat(VM_STAT_DYING), swapUsedMb: 12000 }
  expect(vm.compressorMb).toBeGreaterThan(18000)
  expect(vm.freeMb).toBeLessThan(20)
  const { level, reason } = assessMemoryPressure(vm, { totalRamMb: RAM })
  expect(level).toBe('fail')
  expect(reason).toContain('stalling')
})

test('low free memory ALONE is not pressure — macOS keeps free low on purpose', () => {
  // Free memory is low on a healthy Mac because the OS is caching, not idling.
  // Firing on this alone would cry wolf every day.
  const vm = { freeMb: 100, compressorMb: 2048, swapUsedMb: 1024 }
  expect(assessMemoryPressure(vm, { totalRamMb: RAM }).level).toBe('ok')
})

test('a big compressor ALONE is not pressure — a busy machine compresses', () => {
  const vm = { freeMb: 4000, compressorMb: 16384, swapUsedMb: 1024 }
  expect(assessMemoryPressure(vm, { totalRamMb: RAM }).level).toBe('ok')
})

test('heavy swap ALONE is not pressure — a Mac can sit on GBs of swap indefinitely', () => {
  const vm = { freeMb: 4000, compressorMb: 2048, swapUsedMb: 20480 }
  expect(assessMemoryPressure(vm, { totalRamMb: RAM }).level).toBe('ok')
})

test('swollen compressor + heavy swap fails even when free memory looks survivable', () => {
  const vm = { freeMb: 1000, compressorMb: 16384, swapUsedMb: 12288 }
  expect(assessMemoryPressure(vm, { totalRamMb: RAM }).level).toBe('fail')
})

// ── the memory budget (the denominator) ─────────────────────────────────────
// Percentages of physical RAM scale with the hardware; headroom does not. Buy 96GB
// more memory, spend all of it on a resident model, and the slack available to a
// runaway build is exactly what it was — while every percentage-of-RAM threshold has
// quadrupled. So percentages are taken against RAM MINUS what the model holds.

const RAM_128 = 131072
const MODEL_96GB =
  '  700 100663296  04:00:00 /usr/local/bin/ollama runner --model llama-70b\n'

test('a resident 96GB model is never an offender — it is what the box is FOR', () => {
  // Under a naive 50%-of-128GB rule this trips a 64GB "catastrophic" bar permanently,
  // every build fails, and the user sets DEV_SKIP_PREFLIGHT=1 forever.
  const { level } = assessProcesses(parsePs(MODEL_96GB), {
    totalRamMb: RAM_128,
  })
  expect(level).toBe('ok')
})

test('the model shrinks the budget instead of triggering on it', () => {
  const procs = parsePs(MODEL_96GB)
  // 128GB - 96GB = 32GB of headroom for dev work.
  expect(memoryBudgetMb(procs, { totalRamMb: RAM_128 })).toBe(32768)
  // With no model up, the whole machine is the budget.
  expect(memoryBudgetMb([], { totalRamMb: RAM_128 })).toBe(RAM_128)
})

test('with the model up, a runaway is judged against the 32GB that is left', () => {
  // 20GB is under any percentage of 128GB physical RAM, but it is 60% of the 32GB
  // actually available — i.e. the machine is about to die, and the old denominator
  // could not see it.
  const procs = parsePs(
    MODEL_96GB + '  101 20971520  00:10:00 bun bin/site.ts\n'
  )
  const { level, offenders } = assessProcesses(procs, { totalRamMb: RAM_128 })
  expect(level).toBe('fail')
  expect(offenders.map((p) => p.pid)).toEqual([101]) // the model is NOT listed
})

test('the same runaway on the same box is fine when the model is NOT loaded', () => {
  // 20GB of 128GB, nothing else resident: unremarkable. The budget floats back up.
  const procs = parsePs('  101 20971520  00:10:00 bun bin/site.ts\n')
  expect(assessProcesses(procs, { totalRamMb: RAM_128 }).level).toBe('ok')
})

test('a fully committed machine still gets sane thresholds, not absurd ones', () => {
  // A 124GB model on a 128GB box would leave a 4GB budget — making "half the budget"
  // 2GB, so an ordinary tsc build would fail. Floor the budget at 25% of RAM.
  const procs = parsePs('  700 130023424  04:00:00 ollama runner\n')
  expect(memoryBudgetMb(procs, { totalRamMb: RAM_128 })).toBe(32768) // the floor
})

test('reservedMb holds back RAM for heavy work the exempt list cannot name', () => {
  expect(
    memoryBudgetMb([], { totalRamMb: RAM_128, reservedMb: 64 * 1024 })
  ).toBe(65536)
})

test('devLimitMb stays ABSOLUTE — it survives a hardware upgrade', () => {
  // A stale 6GB dev server is wrong on a 32GB laptop and equally wrong on a 128GB
  // workstation. This is why it is not a percentage of anything.
  const stale = '  4242 6291456  08:00:00 bun --watch bin/dev.ts\n'
  expect(assessProcesses(parsePs(stale), { totalRamMb: RAM }).level).toBe(
    'fail'
  )
  expect(assessProcesses(parsePs(stale), { totalRamMb: RAM_128 }).level).toBe(
    'fail'
  )
})

// ── false positives are THE failure mode ────────────────────────────────────
// A guard that wrongly fails a healthy build gets DEV_SKIP_PREFLIGHT=1'd into a shell
// profile, and then it is gone everywhere, forever. These are the machines the review
// reproduced a spurious `fail` on.

test('Docker Desktop, a JVM and an Xcode Simulator do not fail the build', () => {
  const procs = parsePs(`
  501 8598323  10-00:00:01 /Applications/Docker.app/Contents/MacOS/com.docker.virtualization
  502 8388608  04:00:00 java -Xmx8g -jar gradle-launcher.jar
  503 9437184  02:00:00 /Applications/Xcode.app/Contents/Developer/CoreSimulator.app
`)
  // 16GB machine: each is over half the budget — but none of them is a runaway build,
  // and telling this developer to `kill` their Docker VM is unforgivable.
  expect(assessProcesses(procs, { totalRamMb: 16384 }).level).toBe('warn')
})

test('our OWN bundler child is not a runaway dev server', () => {
  // buildSite shells out to `bun build`, and the health tick fires every 60s — so it
  // lands mid-rebuild and sees the bundler we ourselves spawned. A build peaking mid-run
  // must never look like a runaway to its own parent.
  const procs = parsePs(
    '  4242 6291456  02:00:00 bun build demo/index.ts --outdir dist\n'
  )
  expect(assessProcesses(procs, { totalRamMb: RAM }).level).toBe('ok')
})

test('"bun" inside a PATH does not make a process a dev server', () => {
  // A real line from this machine's process table. `/\b(bun|deno)\b/` matched it,
  // because the word boundary lands happily inside a path — so a 6GB TypeScript server
  // was classified as a stale dev server and FAILED the build. It is a fat node process
  // under the catastrophic bar: not our business at all.
  const procs = parsePs(
    '  4242 6291456  08:00:00 node /Users/x/.bun/install/global/node_modules/typescript/cli.js\n'
  )
  expect(assessProcesses(procs, { totalRamMb: RAM }).level).toBe('ok')
})

test('a real stale dev server is still caught — the fixes did not defang it', () => {
  const procs = parsePs('  4242 6291456  08:00:00 bun --watch bin/dev.ts\n')
  expect(assessProcesses(procs, { totalRamMb: RAM }).level).toBe('fail')
})

/*
#93: an orphaned `--watch` bundler is a server, not a one-shot build.

The reported machine had 69 of these holding 13.09GB — ~55 spawned inside one 61-minute
window — on a box running these very dev servers, while the guard skipped every one. The
exemption said "our bundler" but meant "every `bun build` on the machine, forever, regardless
of owner or age".

The command lines below are the reporter's, verbatim.
*/
describe('isDevProcess (#93)', () => {
  const ORPHAN =
    'bun build src/main.ts --outdir dist --target browser --sourcemap=linked --watch'

  test('an orphaned --watch bundler is visible to the guard', () => {
    expect(isDevProcess(ORPHAN)).toBe(true)
  })

  test('a one-shot build is still exempt, so a mid-build peak is not a runaway', () => {
    expect(
      isDevProcess('bun build src/main.ts --outdir dist --target browser')
    ).toBe(false)
  })

  test('`bun run <server>` with --watch counts; without it does not', () => {
    // Four of these were on the machine, up to 18 days old and permanently invisible.
    expect(isDevProcess('bun run --watch dist/server.js')).toBe(true)
    expect(isDevProcess('bun run build')).toBe(false)
  })

  test('other one-shots stay exempt', () => {
    for (const c of ['bun install', 'bun test src/x.test.ts', 'bun x cowsay']) {
      expect(isDevProcess(c)).toBe(false)
    }
  })

  test('a dev server is still a dev process', () => {
    expect(isDevProcess('bun --watch bin/dev.ts')).toBe(true)
    expect(isDevProcess('bun bin/site.ts')).toBe(true)
  })

  test('--watch must be its own argument, not a substring', () => {
    // `--watchdog` or a path containing "--watch" must not promote a one-shot build.
    expect(isDevProcess('bun build src/main.ts --outdir dist-watch')).toBe(
      false
    )
    expect(isDevProcess('bun build src/main.ts --watchdog')).toBe(false)
  })

  test('still bun/deno only — a fat editor must not fail every build', () => {
    expect(isDevProcess('node --watch server.js')).toBe(false)
    // The real line from the reported process table: a word boundary lands inside a path.
    expect(
      isDevProcess('node /Users/x/.bun/install/global/node_modules/foo/cli.js')
    ).toBe(false)
  })
})

/*
Waste is not a size question (#93 / the 1.14.0 review's F5).

The reported machine was 69 orphaned `bun build --watch` bundlers at ~194MB each. Dropping the
`--watch` exemption made them visible to the guard; every trigger was still per-process RSS, so
`assessProcesses` returned `{ level: 'ok', offenders: [] }` for 13GB of waste — while the
changelog claimed the guard had "stopped exempting" them.

The owner's framing, which is why these rules never consult RSS:

  "How is an orphaned build process OK? It's wasting memory and doing nothing. I don't care if
   it 'only' uses X RAM."
*/
const WATCH_CMD =
  'bun build src/main.ts --outdir dist --target browser --sourcemap=linked --watch'

describe('waste detection (#93 F5)', () => {
  const orphan = (n: number, rssMb = 194) =>
    Array.from({ length: n }, (_, i) => ({
      pid: 9000 + i,
      ppid: 1,
      rssMb,
      etime: '05:12:33',
      command: WATCH_CMD,
    }))

  test('the reported machine: 69 orphans, 13GB, previously assessed ok', () => {
    const a = assessProcesses(orphan(69), { totalRamMb: 131072 })
    expect(a.level).toBe('warn')
    expect(a.offenders.length).toBe(69)
    expect(a.reason).toContain('orphaned')
    expect(a.reason).toContain('kill ')
  })

  test('a SINGLE 12MB orphan warns — size is not the point', () => {
    const a = assessProcesses(orphan(1, 12), { totalRamMb: 131072 })
    expect(a.level).toBe('warn')
    expect(a.offenders.length).toBe(1)
  })

  test('a healthy watcher with a live parent is not waste', () => {
    const a = assessProcesses(
      [
        {
          pid: 42,
          ppid: 500,
          rssMb: 194,
          etime: '00:05:00',
          command: WATCH_CMD,
        },
      ],
      { totalRamMb: 131072 }
    )
    expect(a.level).toBe('ok')
  })

  test('sibling projects sharing a command line are NOT waste — the cwd differs', () => {
    // Three `bun --watch bin/dev.ts` lines with live parents are three PROJECTS, each with its
    // own dev server. This is why "a bunch with similar names" is not a signal on its own.
    const siblings = [1, 2, 3].map((i) => ({
      pid: i,
      ppid: 500,
      rssMb: 30,
      etime: '02:00:00',
      command: 'bun --watch bin/dev.ts',
    }))
    expect(assessProcesses(siblings, { totalRamMb: 131072 }).level).toBe('ok')
  })

  test('a row with no ppid cannot be an orphan — the safe direction', () => {
    const a = assessProcesses(
      [{ pid: 1, rssMb: 194, etime: '05:00:00', command: WATCH_CMD }],
      { totalRamMb: 131072 }
    )
    expect(a.level).toBe('ok')
  })
})

test('parsePs reads ppid, and still accepts the older four-field rows', () => {
  const five = parsePs('123 1 198000 05:12:33 bun build x.ts --watch')
  expect(five[0].ppid).toBe(1)
  expect(five[0].rssMb).toBe(193)
  expect(five[0].command).toBe('bun build x.ts --watch')
  const four = parsePs('123 198000 05:12:33 bun build x.ts --watch')
  expect(four[0].ppid).toBeUndefined()
  expect(four[0].command).toBe('bun build x.ts --watch')
})

describe('a server that looks every minute (#6111)', () => {
  const FINE = { freeMb: 12_000, compressorMb: 2000, swapUsedMb: 7000 }
  const SHORT = { freeMb: 14, compressorMb: 18_000, swapUsedMb: 9000 }
  // As on 2026-12-29: a benchmark of another project, 19 seconds old.
  const BENCHMARK = '  999991 999990 39845888       00:19 bun -e bench()\n'
  const DOCKER =
    '  999992 1 25165824    03:00:00 /Applications/Docker.app/com.docker.virtualization\n'

  let said: string[] = []
  let spies: { mockRestore: () => void }[] = []
  const env = { ...process.env }
  beforeEach(() => {
    said = []
    const say = (...args: unknown[]) => void said.push(args.join(' '))
    spies = [
      spyOn(console, 'warn').mockImplementation(say),
      spyOn(console, 'error').mockImplementation(say),
    ]
    // The guard is only a warning in CI, where this also runs.
    delete process.env.CI
    delete process.env.GITHUB_ACTIONS
    delete process.env.DEV_SKIP_PREFLIGHT
  })
  afterEach(() => {
    spies.forEach((spy) => spy.mockRestore())
    Object.assign(process.env, env)
  })

  const server = () => {
    const looks: Looks = new Map()
    return (ps: string, vm: typeof FINE | null = FINE) =>
      preflight({ procs: parsePs(ps), totalRamMb: RAM, vm, looks })
  }

  test('stays for another project’s peak of some minutes, and says so once', async () => {
    const look = server()
    for (let minute = 0; minute < 4; minute++)
      expect(await look(BENCHMARK)).toBe(true)
    expect(said).toHaveLength(1)
    expect(said[0]).toContain('999991')
    expect(said[0]).toContain('Not stopping for it yet')
    // Gone, and then another: that one is a new one.
    expect(await look('')).toBe(true)
    for (let minute = 0; minute < 4; minute++)
      expect(await look(BENCHMARK)).toBe(true)
    expect(said).toHaveLength(2)
  })

  test('stops for one that doesn’t go away', async () => {
    const look = server()
    for (let minute = 0; minute < 4; minute++) await look(BENCHMARK)
    expect(await look(BENCHMARK)).toBe(false)
    expect(said.at(-1)).toContain('kill 999991')
  })

  test('stops at once when memory is short', async () => {
    expect(await server()(BENCHMARK, SHORT)).toBe(false)
    const look = server()
    await look(BENCHMARK)
    expect(await look(BENCHMARK, SHORT)).toBe(false)
  })

  test('where the shortage can’t be read, it waits for one more look', async () => {
    const look = server()
    expect(await look(BENCHMARK, null)).toBe(true)
    expect(await look(BENCHMARK, null)).toBe(false)
  })

  test('another process with the same number starts from the beginning', async () => {
    const look = server()
    for (let minute = 0; minute < 4; minute++) await look(BENCHMARK)
    expect(await look(BENCHMARK.replace('bench()', 'other()'))).toBe(true)
  })

  test('what is only worth a mention is mentioned once, not every minute', async () => {
    const look = server()
    for (let minute = 0; minute < 10; minute++)
      expect(await look(DOCKER)).toBe(true)
    expect(said).toHaveLength(1)
    expect(said[0]).toContain('may be entirely deliberate')
  })

  test('a build, and a server that is starting, refuse at the first look, as they did', async () => {
    const start = { procs: parsePs(BENCHMARK), totalRamMb: RAM, vm: FINE }
    expect(await preflight(start)).toBe(false)
  })
})
