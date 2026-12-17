import { test, expect, describe } from 'bun:test'
import { parseArgv, type ArgvSpec } from './resolve-site-config'

/*
The bins' argv parser (#85).

`parseArgv` exits the process on `--help` and on an unrecognised flag, so every test here
stubs `process.exit` and the console. The stub THROWS rather than returning, because the real
`process.exit` never returns: a stub that returns would let execution fall through into code
the real bin would never reach, and the test would be asserting on a state that cannot exist.
*/
function run(args: string[], spec: Partial<ArgvSpec> = {}) {
  const full: ArgvSpec = {
    bin: 'tosijs-thing',
    summary: 'do the thing',
    flags: ['go'],
    values: ['host'],
    usage: '  tosijs-thing --go',
    ...spec,
  }
  const out: string[] = []
  const realExit = process.exit
  const realLog = console.log
  const realErr = console.error
  let code: number | undefined

  process.exit = ((c?: number) => {
    code = c
    throw new Error('__exit__')
  }) as any
  console.log = (m?: unknown) => void out.push(String(m))
  console.error = (m?: unknown) => void out.push(String(m))
  try {
    const parsed = parseArgv(args, full)
    return { exited: false as const, code, out: out.join('\n'), argv: parsed }
  } catch (e) {
    if ((e as Error).message !== '__exit__') throw e
    return { exited: true as const, code, out: out.join('\n'), argv: null }
  } finally {
    process.exit = realExit
    console.log = realLog
    console.error = realErr
  }
}

describe('parseArgv', () => {
  test('an unrecognised flag exits 1 and names it', () => {
    const r = run(['--status'])
    expect(r.exited).toBe(true)
    expect(r.code).toBe(1)
    expect(r.out).toContain('--status')
    expect(r.out).toContain('Unknown option')
  })

  test('--help exits 0 and prints the usage', () => {
    const r = run(['--help'])
    expect(r.exited).toBe(true)
    expect(r.code).toBe(0)
    expect(r.out).toContain('tosijs-thing')
    expect(r.out).toContain('do the thing')
    expect(r.out).not.toContain('Unknown option')
  })

  test('known flags and values parse, and do not exit', () => {
    // positionals declared: a bin that takes none refuses `extra` (#5400, below)
    const r = run(['--go', '--host=user@box', 'extra'], { positionals: true })
    expect(r.exited).toBe(false)
    expect(r.argv!.has('go')).toBe(true)
    expect(r.argv!.has('nope')).toBe(false)
    expect(r.argv!.flag('host')).toBe('user@box')
    expect(r.argv!.flag('missing')).toBe(undefined)
    expect(r.argv!.rest).toEqual(['extra'])
  })

  test('a value flag passed bare, or a bare flag given a value, is unknown', () => {
    // `--host` declared as a VALUE flag is not a boolean one…
    expect(run(['--host']).code).toBe(1)
    // …and `--go` declared as boolean does not take a value.
    expect(run(['--go=yes']).code).toBe(1)
  })

  test('no arguments is not an error', () => {
    const r = run([])
    expect(r.exited).toBe(false)
    expect(r.argv!.has('go')).toBe(false)
  })

  /*
  The case the issue exists for: `tosijs-caddy-install --status` was ignored, read as "no
  flags at all", and the bin went on to ssh into the configured host. Refusing has to happen
  before anything reaches the network.
  */
  test('#5400: -h is help; an unknown single-dash flag is refused', () => {
    const help = run(['-h'])
    expect(help).toMatchObject({ exited: true, code: 0 })
    expect(help.out).toContain('tosijs-thing — do the thing')
    const odd = run(['-x'])
    expect(odd).toMatchObject({ exited: true, code: 1 })
    expect(odd.out).toContain('Unknown option(s): -x')
  })

  test('#5400: a bin that takes no positionals refuses a stray one, rather than ignoring it', () => {
    // `tosijs-format src/foo.ts` formatted the whole repo; `tosijs-tunnel status` opened one
    const stray = run(['src/foo.ts'])
    expect(stray).toMatchObject({ exited: true, code: 1 })
    expect(stray.out).toContain('Unknown option(s): src/foo.ts')
    expect(run(['--host', 'fake@box'])).toMatchObject({ exited: true, code: 1 })
  })

  test('#5400: a bin that declares positionals gets them, a lone - (stdin) included', () => {
    const parsed = run(['post', '-', '--go'], { positionals: true })
    expect(parsed.exited).toBe(false)
    expect(parsed.argv!.rest).toEqual(['post', '-'])
    expect(parsed.argv!.has('go')).toBe(true)
  })

  test('#85: an unknown flag is refused rather than ignored', () => {
    const r = run(['--status', '--go'])
    expect(r.exited).toBe(true)
    expect(r.code).toBe(1)
  })
})

import { tunnelFlagProblems } from './resolve-site-config'

test('tosijs-tunnel refuses flag combinations it would silently ignore', () => {
  const run = (...argv: string[]) =>
    tunnelFlagProblems({
      has: (name) => argv.includes(`--${name}`),
      flag: (name) =>
        argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3),
    })
  expect(run('--link', '--share', '--share-ttl=60')).toEqual([])
  expect(run('--link', '--global', '--label=iPad')).toEqual([])
  expect(run('--link', '--global', '--share', '--share-ttl=60')[0]).toContain(
    'does not apply to --global'
  )
  expect(run('--link', '--share-ttl=60')[0]).toContain('only applies')
  expect(run('--link', '--label=iPad')[0]).toContain('--label names')
  expect(run('--link', '--global', '--share', '--label=x')[0]).toContain(
    '--label names'
  )
  expect(run('--devices', '--label=x')).toHaveLength(1)
})

/*
GitHub #254: `resolveSiteConfig` tells you to "pass one explicitly with --config=<path>", and every
bin that calls it refused that flag ("Unknown option(s): --config=…"). A bin that resolves the
site config must accept the flag its own error message suggests.
*/
test('every bin that resolves the site config accepts --config', async () => {
  const { Glob } = await import('bun')
  const { readFileSync } = await import('fs')
  const missing: string[] = []
  let checked = 0
  for (const file of new Glob('bin/*.ts').scanSync({ cwd: process.cwd() })) {
    if (file.endsWith('.test.ts') || file.endsWith('resolve-site-config.ts'))
      continue
    const source = readFileSync(file, 'utf8')
    if (!source.includes('resolveSiteConfig(')) continue
    checked++
    const values = source.match(/parseArgv\([\s\S]*?values:\s*\[([\s\S]*?)\]/)
    if (!values || !/'config'/.test(values[1])) missing.push(file)
  }
  expect(checked).toBeGreaterThanOrEqual(3) // tunnel, deploy-preview, caddy-install
  expect(missing).toEqual([])
})
