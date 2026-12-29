import { test, expect } from 'bun:test'
import { spawnSync } from 'child_process'
import * as path from 'path'
import { runBounded } from './bounded-child.js'

test('a child that finishes returns its output and exit code', async () => {
  const run = await runBounded(['sh', '-c', 'echo out; echo err >&2; exit 3'], {
    timeoutMs: 10_000,
  })
  expect(run).toEqual({
    stdout: 'out\n',
    stderr: 'err\n',
    code: 3,
    timedOut: false,
  })
})

test('a child past its limit is killed and reported as timed out (#3860)', async () => {
  const started = performance.now()
  const run = await runBounded(['sleep', '20'], { timeoutMs: 200 })
  expect(run.timedOut).toBe(true)
  expect(performance.now() - started).toBeLessThan(5_000)
})

test('SIGTERM to the build takes the child down with it (#3860)', async () => {
  // A unique duration, anchored, so the check finds only this test's sleep and not a command
  // line that merely mentions it.
  const marker = '^sleep 31\\.4159$'
  const script = `
    import { runBounded } from ${JSON.stringify(
      path.join(import.meta.dir, 'bounded-child.ts')
    )}
    setTimeout(() => console.log('ready'), 300)
    await runBounded(['sleep', '31.4159'], { timeoutMs: 60_000 })
  `
  const parent = Bun.spawn(['bun', '-e', script], { stdout: 'pipe' })
  const reader = parent.stdout.getReader()
  await reader.read() // 'ready'
  expect(spawnSync('pgrep', ['-f', marker]).status).toBe(0)
  parent.kill('SIGTERM')
  await parent.exited
  await new Promise((resolve) => setTimeout(resolve, 300))
  expect(spawnSync('pgrep', ['-f', marker]).status).toBe(1)
})

/** Whether a `sleep` of exactly this long is running: a duration no other test uses. */
const sleeping = (seconds: string) =>
  spawnSync('pgrep', ['-f', `^sleep ${seconds.replace('.', '\\.')}$`])
    .status === 0

test('the limit ends what the child started, and the wait with it (#4380)', async () => {
  // Only the child was killed, and the wait went on until the grandchild let go of the output.
  const started = performance.now()
  const run = await runBounded(['sh', '-c', 'sleep 41.271 & sleep 41.272'], {
    timeoutMs: 300,
  })
  expect(run.timedOut).toBe(true)
  expect(performance.now() - started).toBeLessThan(5_000)
  expect(sleeping('41.271')).toBe(false)
  expect(sleeping('41.272')).toBe(false)
}, 60_000)

test('a child that won’t be told is killed (#4380)', async () => {
  const started = performance.now()
  const run = await runBounded(
    ['sh', '-c', 'trap "" TERM; while :; do sleep 0.1; done'],
    { timeoutMs: 200, graceMs: 300 }
  )
  expect(run.timedOut).toBe(true)
  expect(performance.now() - started).toBeLessThan(5_000)
}, 60_000)

test('a child that ends is not waited for longer because of what it left running (#4380)', async () => {
  const started = performance.now()
  const run = await runBounded(
    ['sh', '-c', 'sleep 6.273 & echo done; exit 4'],
    {
      timeoutMs: 30_000,
    }
  )
  expect(run).toEqual({
    stdout: 'done\n',
    stderr: '',
    code: 4,
    timedOut: false,
  })
  expect(performance.now() - started).toBeLessThan(5_000)
  // It ended well, so what it left is its own affair: git's housekeeping, say.
  expect(sleeping('6.273')).toBe(true)
}, 60_000)

test('all of a long output arrives, and no more than is asked for', async () => {
  const flood = ['bun', '-e', 'process.stdout.write("x".repeat(20_000_000))']
  const all = await runBounded(flood, { timeoutMs: 60_000 })
  expect(all.stdout.length).toBe(20_000_000)
  const some = await runBounded(flood, { timeoutMs: 60_000, maxOutput: 100 })
  expect(some.stdout.length).toBe(100)
}, 60_000)

test('a process that listens for its own end hears of it once (#4380)', async () => {
  // It was sent the signal a second time, though it had handled the first.
  const script = `
    import { runBounded } from ${JSON.stringify(
      path.join(import.meta.dir, 'bounded-child.ts')
    )}
    process.on('SIGTERM', () => {
      console.log('told')
      setTimeout(() => process.exit(0), 300)
    })
    setTimeout(() => console.log('ready'), 200)
    await runBounded(['sleep', '41.274'], { timeoutMs: 60_000 })
  `
  const parent = Bun.spawn(['bun', '-e', script], { stdout: 'pipe' })
  const reader = parent.stdout.getReader()
  let said = new TextDecoder().decode((await reader.read()).value)
  parent.kill('SIGTERM')
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    said += new TextDecoder().decode(value)
  }
  expect(said).toBe('ready\ntold\n')
  expect(sleeping('41.274')).toBe(false)
}, 60_000)
