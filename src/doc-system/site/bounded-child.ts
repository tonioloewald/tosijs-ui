/*
Run a child process with a wall-clock limit, and take it down with this process.

The axe audit and DAISY Ace are long-running children that drive browsers (#3860). Awaited with
no limit, one that hung hung the build; and a build killed with Ctrl-C or SIGTERM left the child,
and the Chromium under it, running.

The limit is on the wait, whatever the child started (#4380). Killing the child alone left what IT
had started holding the output open, and the wait went on until that let go: 60 s for a limit of
0.3. So a child has a process group of its own, which is ended whole, and a child that has ended is
not waited for because something it left behind still has its output.
*/

export interface BoundedResult {
  stdout: string
  stderr: string
  /** null when it was ended by a signal */
  code: number | null
  timedOut: boolean
}

export interface BoundedOptions {
  timeoutMs: number
  cwd?: string
  env?: Record<string, string | undefined>
  /** how long it has to end by itself once told to, before it is killed (0: killed at once) */
  graceMs?: number
  /** how long its output may be silent, once it has ended, before that is taken for all of it */
  lingerMs?: number
  /** how much of each output to keep, in characters; the rest is read and dropped */
  maxOutput?: number
  /** it is left to finish if this process ends: half a commit is worse than one nobody waits for */
  finishesAlone?: boolean
}

// ── what is running, to be ended if this process is ──

/** The process groups that end with this one, and the signal that ends each. */
const running = new Map<number, NodeJS.Signals>()
const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const
let watching = false

function endGroup(pid: number, signal: NodeJS.Signals): void {
  try {
    process.kill(-pid, signal)
  } catch {
    // Nothing is left of it.
  }
}
const endAll = () => running.forEach((signal, pid) => endGroup(pid, signal))

/** Ends them, then lets the signal do here what it would have. */
function onSignal(signal: NodeJS.Signals): void {
  endAll()
  watch(false)
  // Somebody else is listening, so has been told and will decide.
  if (process.listenerCount(signal) === 0) process.kill(process.pid, signal)
}

function watch(on: boolean): void {
  if (on === watching) return
  watching = on
  const change = on ? 'on' : 'off'
  for (const signal of SIGNALS) process[change](signal, onSignal)
  process[change]('exit', endAll)
}

// ── its output ──

/** A stream's text so far, whether or not it ever ends. */
function reading(stream: ReadableStream<Uint8Array>, limit: number) {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  const chunks: string[] = []
  let kept = 0
  let seen = 0
  const ended = (async () => {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return
      seen += value.length
      if (kept >= limit) continue
      const text = decoder.decode(value, { stream: true })
      chunks.push(text)
      kept += text.length
    }
  })().catch(() => {})
  return {
    ended,
    seen: () => seen,
    text: () => chunks.join('').slice(0, limit),
    stop: () => void reader.cancel().catch(() => {}),
  }
}

export async function runBounded(
  argv: string[],
  {
    timeoutMs,
    cwd,
    env,
    graceMs = 5_000,
    lingerMs = 1_000,
    maxOutput = Infinity,
    finishesAlone = false,
  }: BoundedOptions
): Promise<BoundedResult> {
  // The global, not an import of 'bun': the checklist store is read under Node, which hasn't one.
  const child = Bun.spawn(argv, {
    cwd,
    env,
    stdin: 'ignore',
    stdout: 'pipe',
    stderr: 'pipe',
    detached: true,
  })
  const { pid } = child
  if (!finishesAlone) {
    running.set(pid, graceMs ? 'SIGTERM' : 'SIGKILL')
    watch(true)
  }
  const out = reading(child.stdout, maxOutput)
  const err = reading(child.stderr, maxOutput)
  let timer: ReturnType<typeof setTimeout> | undefined
  const limit = new Promise<'late'>((resolve) => {
    timer = setTimeout(() => resolve('late'), timeoutMs)
  })
  try {
    const timedOut = (await Promise.race([child.exited, limit])) === 'late'
    if (timedOut) {
      if (graceMs) {
        endGroup(pid, 'SIGTERM')
        await Promise.race([child.exited, Bun.sleep(graceMs)])
      }
      endGroup(pid, 'SIGKILL')
      await child.exited
    } else {
      // The rest of its output, for as long as it keeps coming and the limit allows.
      const ended = Promise.all([out.ended, err.ended]).then(() => 'ended')
      for (let seen = -1; seen !== out.seen() + err.seen();) {
        seen = out.seen() + err.seen()
        const now = await Promise.race([ended, limit, Bun.sleep(lingerMs)])
        if (now) break
      }
    }
    return {
      stdout: out.text(),
      stderr: err.text(),
      code: child.exitCode,
      timedOut,
    }
  } finally {
    clearTimeout(timer)
    out.stop()
    err.stop()
    running.delete(pid)
    if (!running.size) watch(false)
  }
}

/** What a command prints, or an error if it fails or takes too long: for `ps`, `lsof` and the like. */
export async function outputOf(
  argv: string[],
  timeoutMs = 10_000
): Promise<string> {
  const { stdout, stderr, code, timedOut } = await runBounded(argv, {
    timeoutMs,
    graceMs: 0,
  })
  if (timedOut)
    throw new Error(`${argv[0]} gave no answer in ${timeoutMs / 1000}s`)
  if (code !== 0)
    throw new Error(`${argv[0]} exited ${code}: ${stderr.trim().slice(0, 300)}`)
  return stdout
}
