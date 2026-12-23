import { test, expect, beforeEach, afterEach } from 'bun:test'
import { mkdtempSync, rmSync, existsSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import {
  lockDecision,
  lockPathFor,
  acquireBuildLock,
  describeHolder,
  currentHolder,
  recordInLock,
  isHolderRunning,
  processStart,
  type LockHolder,
} from './build-lock'
import { canDelegateTo } from './orchestrator.js'

const holder = (over: Partial<LockHolder> = {}): LockHolder => ({
  pid: 4242,
  role: 'dev-server',
  startedAt: 1,
  root: '/proj',
  ...over,
})

const alive = () => true
const dead = () => false

// ── who gets to write ────────────────────────────────────────────────────────

test('an unheld tree is taken', () => {
  expect(lockDecision(null, { pid: 1 }, alive)).toEqual({ action: 'take' })
})

test('a live OTHER process is refused, and reported', () => {
  const d = lockDecision(holder(), { pid: 1 }, alive)
  expect(d.action).toBe('refuse')
  expect((d as any).holder.pid).toBe(4242)
})

test('REGRESSION: a dead holder is debris, not a claim', () => {
  /*
  Staleness has to be decided by LIVENESS. If a crashed dev server's lock survived, the
  project would be unbuildable until someone found a file in the temp dir they do not know
  exists — a worse failure than the race this prevents, and harder to diagnose.
  */
  expect(lockDecision(holder(), { pid: 1 }, dead)).toEqual({ action: 'take' })
})

test('REGRESSION: the holder re-entering does not deadlock against itself', () => {
  // The dev server holds the lock for its whole life and calls buildSite() on EVERY
  // rebuild. Without this, the first file change would refuse to build.
  expect(lockDecision(holder({ pid: 77 }), { pid: 77 }, alive)).toEqual({
    action: 'reenter',
  })
})

test('staleness is never decided by age — a slow build is not a dead one', () => {
  // A legitimate build can take minutes; a timeout would eventually be wrong for both a
  // long build (killed early) and a fast crash (waited out for nothing).
  const ancient = holder({ startedAt: 0 })
  expect(lockDecision(ancient, { pid: 1 }, alive).action).toBe('refuse')
  const justNow = holder({ startedAt: Date.now() })
  expect(lockDecision(justNow, { pid: 1 }, dead).action).toBe('take')
})

// ── the lock file ────────────────────────────────────────────────────────────

let dir: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'build-lock-'))
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

test('the path is per-project and stable', () => {
  expect(lockPathFor('/proj/a', dir)).toBe(lockPathFor('/proj/a', dir))
  expect(lockPathFor('/proj/a', dir)).not.toBe(lockPathFor('/proj/b', dir))
})

test('the lock is NOT in the output tree, which gets deleted mid-build', () => {
  // `buildSite` does `rm -rf <outputDir>`; a lock living there would delete itself.
  expect(lockPathFor('/proj', dir).startsWith(dir)).toBe(true)
  expect(lockPathFor('/proj', dir)).not.toContain('/proj')
})

test('a second builder is refused while the first holds it', () => {
  const first = acquireBuildLock('/proj', 'dev-server', {
    dir,
    pid: 111,
    port: 8030,
    isAlive: alive,
  })
  expect(first.ok).toBe(true)

  const second = acquireBuildLock('/proj', 'build', {
    dir,
    pid: 222,
    isAlive: alive,
  })
  expect(second.ok).toBe(false)
  expect(second.holder?.pid).toBe(111)
  expect(second.holder?.port).toBe(8030)
})

test('#4604: the holder records its tunnel listener, and a reader sees it', () => {
  acquireBuildLock('/proj', 'dev-server', {
    dir,
    pid: 111,
    port: 8046,
    isAlive: alive,
  })
  expect(
    recordInLock('/proj', { tunnel: { port: 8047 } }, { dir, pid: 111 })
  ).toBe(true)
  const held = currentHolder('/proj', { dir, isAlive: alive })
  expect(held?.port).toBe(8046) // the record is extended, not replaced
  expect(held?.tunnel).toEqual({ port: 8047 })
  recordInLock(
    '/proj',
    { tunnel: { port: 8047, error: 'EADDRINUSE' } },
    { dir, pid: 111 }
  )
  expect(currentHolder('/proj', { dir, isAlive: alive })?.tunnel?.error).toBe(
    'EADDRINUSE'
  )
})

test('#4604: only the holder can add to its record', () => {
  // A second dev server (a test lane beside `bun start`) does not hold the lock, so it must not
  // write its own tunnel port into the first one's record.
  acquireBuildLock('/proj', 'dev-server', { dir, pid: 111, isAlive: alive })
  expect(
    recordInLock('/proj', { tunnel: { port: 9999 } }, { dir, pid: 222 })
  ).toBe(false)
  expect(currentHolder('/proj', { dir, isAlive: alive })?.tunnel).toBe(
    undefined
  )
  // and with no lock at all there is nothing to add to
  expect(
    recordInLock('/elsewhere', { tunnel: { port: 1 } }, { dir, pid: 111 })
  ).toBe(false)
})

test('after release the tree is free again', () => {
  const first = acquireBuildLock('/proj', 'dev-server', {
    dir,
    pid: 111,
    isAlive: alive,
  })
  first.release()
  expect(
    acquireBuildLock('/proj', 'build', { dir, pid: 222, isAlive: alive }).ok
  ).toBe(true)
})

test('REGRESSION: a re-entrant release does NOT free the holder’s lock', () => {
  // The dev server's own rebuild acquires re-entrantly; if its release removed the file,
  // the server would silently stop owning the tree after its first rebuild.
  const server = acquireBuildLock('/proj', 'dev-server', {
    dir,
    pid: 111,
    isAlive: alive,
  })
  const rebuild = acquireBuildLock('/proj', 'build', {
    dir,
    pid: 111,
    isAlive: alive,
  })
  expect(rebuild.ok).toBe(true)
  rebuild.release()
  expect(existsSync(lockPathFor('/proj', dir))).toBe(true)
  expect(
    acquireBuildLock('/proj', 'build', { dir, pid: 222, isAlive: alive }).ok
  ).toBe(false)
  server.release()
})

test('a late release does not delete somebody else’s lock', () => {
  // Crash, someone else takes the stale lock, then our `finally` finally runs.
  const first = acquireBuildLock('/proj', 'build', {
    dir,
    pid: 111,
    isAlive: alive,
  })
  acquireBuildLock('/proj', 'dev-server', { dir, pid: 222, isAlive: dead })
  first.release()
  expect(existsSync(lockPathFor('/proj', dir))).toBe(true)
})

test('an unparseable lock is treated as absent rather than wedging the project', () => {
  writeFileSync(lockPathFor('/proj', dir), 'not json{{')
  expect(
    acquireBuildLock('/proj', 'build', { dir, pid: 1, isAlive: alive }).ok
  ).toBe(true)
})

test('the refusal names the holder and what to do', () => {
  const msg = describeHolder(holder({ pid: 999, port: 8030 }))
  expect(msg).toContain('999')
  expect(msg).toContain('8030')
  expect(msg).toContain('/proj')
  expect(msg.toLowerCase()).toContain('stale')
})

test("currentHolder reports this project's live dev server (#117)", () => {
  /*
  What `--stop` uses instead of `pkill -f 'bun bin/dev.ts'`, which matches EVERY dev server on
  the machine because every project on this pipeline runs an identical command line. A sibling
  checkout dies to a command that reads as "restart mine", and the victim's symptoms — live pid,
  no listener — are indistinguishable from #91's zombie, so it costs a fresh diagnosis each time.
  */
  const dir = mkdtempSync(join(tmpdir(), 'holder-'))
  try {
    const lock = acquireBuildLock('/proj/a', 'dev-server', {
      dir,
      pid: 4242,
      port: 8030,
      isAlive: () => true,
    })
    expect(lock.ok).toBe(true)
    const held = currentHolder('/proj/a', { dir, isAlive: () => true })
    expect(held?.pid).toBe(4242)
    expect(held?.port).toBe(8030)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('currentHolder ignores a dead holder rather than reporting a stale pid', () => {
  // Staleness is decided by liveness, never by age — otherwise a crashed server wedges the
  // project, and `--stop` would signal a pid that has since been reused by something else.
  const dir = mkdtempSync(join(tmpdir(), 'holder-'))
  try {
    acquireBuildLock('/proj/b', 'dev-server', {
      dir,
      pid: 999999,
      isAlive: () => true,
    })
    expect(currentHolder('/proj/b', { dir, isAlive: () => false })).toBe(null)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('two checkouts of one project hold independently', () => {
  // The whole point: stopping one must not touch the other.
  const dir = mkdtempSync(join(tmpdir(), 'holder-'))
  try {
    acquireBuildLock('/checkout/one', 'dev-server', {
      dir,
      pid: 111,
      isAlive: () => true,
    })
    acquireBuildLock('/checkout/two', 'dev-server', {
      dir,
      pid: 222,
      isAlive: () => true,
    })
    expect(
      currentHolder('/checkout/one', { dir, isAlive: () => true })?.pid
    ).toBe(111)
    expect(
      currentHolder('/checkout/two', { dir, isAlive: () => true })?.pid
    ).toBe(222)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

/*
A pid is not a process (#5861). A test lane's server was killed and left its lock; three days
later a git helper had its pid, and every build was refused with advice to stop the helper.
These use a real other process, so `ps` (and /proc, on Linux CI) is what answers.
*/
test('#5861: a lock whose pid now belongs to another process is stale', async () => {
  const other = Bun.spawn(['sleep', '30'])
  try {
    const { pid } = other
    const started = processStart(pid)!
    expect(started.id).toBeTruthy()
    expect(Math.abs(started.at! - Date.now())).toBeLessThan(5000)
    const write = (over: Partial<LockHolder>) =>
      writeFileSync(
        lockPathFor('/proj', dir),
        JSON.stringify(holder({ pid, ...over }))
      )
    const held = () => currentHolder('/proj', { dir })?.pid
    const build = () => acquireBuildLock('/proj', 'build', { dir, pid: 1 }).ok

    // The lock is that process's own: held, and a build is refused.
    write({ startedAt: Date.now(), processStart: started.id })
    expect(held()).toBe(pid)
    expect(build()).toBe(false)
    // An earlier process had the pid: free, for the reader (`--stop`) and the builder alike.
    write({ startedAt: Date.now(), processStart: 'an earlier run' })
    expect(held()).toBe(undefined)
    expect(build()).toBe(true)
    // The same, in a lock from before 1.20.12, which says only when it was taken.
    write({ startedAt: Date.now() - 3 * 24 * 3600_000 })
    expect(held()).toBe(undefined)
    expect(build()).toBe(true)
    write({ startedAt: Date.now() })
    expect(held()).toBe(pid)
    expect(build()).toBe(false)
  } finally {
    other.kill()
  }
})

test('#5861: a server younger than its lock by the clock is still its owner', () => {
  // On Linux the start time moves when a virtual machine's clock is set forward after a sleep.
  // Calling that stale would put a second builder on a live server's tree.
  const taken = Date.now()
  const jumped = () => ({ id: '4711', at: taken + 8 * 3600_000 })
  const own = holder({ startedAt: taken, processStart: '4711' })
  expect(isHolderRunning(process.pid, own, jumped)).toBe(true)
  // And where the system won't say when a process started, alive is all there is to go on.
  expect(isHolderRunning(process.pid, holder(), () => null)).toBe(true)
})

test('#5861: a stale lock with our own pid is retaken, not mistaken for ours', () => {
  writeFileSync(
    lockPathFor('/proj', dir),
    JSON.stringify(
      holder({ pid: process.pid, port: 1, processStart: 'an earlier run' })
    )
  )
  const lock = acquireBuildLock('/proj', 'dev-server', { dir, port: 8787 })
  expect(currentHolder('/proj', { dir })).toMatchObject({
    pid: process.pid,
    port: 8787,
    processStart: processStart(process.pid)!.id,
  })
  // Really ours now: a rebuild re-enters it, and its release leaves it.
  acquireBuildLock('/proj', 'build', { dir }).release()
  expect(currentHolder('/proj', { dir })?.port).toBe(8787)
  lock.release()
  expect(existsSync(lockPathFor('/proj', dir))).toBe(false)
})

/*
Delegation, not refusal (the "kill the server to build" friction).

`bun run build` used to refuse whenever a dev server held the lock, and the workflow that
produced was: kill the server, build, forget to restart it — which cost cycles and twice took
a live tunnel offline mid-session. It now asks the server to build instead. These pin the
DECISION of when that is allowed; the wire behaviour is covered end-to-end by driving a real
server, which is the only place the loopback gate can be exercised honestly.
*/
test('only a live dev-server holder with a usable port can be delegated to', () => {
  /*
  Imports the SHIPPED predicate. The previous version declared its own `canDelegate` inside
  this file — a verbatim copy of the production condition — so it passed forever and stayed
  green when the real one was broadened to accept `role: 'build'`. Mutation-tested by the
  1.13.0 review, which is how it was found.
  */
  expect(canDelegateTo({ role: 'dev-server', port: 8787 })).toBe(true)
  // A second `bun run build` is not something to hand work to — refuse, as before.
  expect(canDelegateTo({ role: 'build', port: 8787 })).toBe(false)
  // Unreachable, or a value that has no business being interpolated into a URL.
  expect(canDelegateTo({ role: 'dev-server' })).toBe(false)
  expect(canDelegateTo({ role: 'dev-server', port: 0 })).toBe(false)
  expect(canDelegateTo({ role: 'dev-server', port: 99999 })).toBe(false)
  expect(canDelegateTo({ role: 'dev-server', port: 1.5 })).toBe(false)
})

/*
`describeHolder(currentHolder(root))` is the natural spelling, and `currentHolder` returns
null whenever nothing is building — the ordinary case. Rendering the alarm template with
unfilled fields reported a problem that did not exist (#123).
*/
test('#123: no holder says so, instead of rendering "pid undefined"', () => {
  const free = describeHolder(null)
  expect(free).not.toContain('undefined')
  expect(free).not.toContain('🛑')
  expect(free.toLowerCase()).toContain('nothing is building')
  // and the populated case still names the holder
  const held = describeHolder({
    pid: 4242,
    role: 'dev-server',
    startedAt: 0,
    root: '/tmp/p',
    port: 8787,
  })
  expect(held).toContain('4242')
  expect(held).toContain('8787')
  expect(held).toContain('/tmp/p')
})
