/*
Letting somebody in because another service knows them (#6042).

A project that has a service its people are signed in to can have it vouch for a visitor to the
tunnelled workspace, in place of a link and a code. Two settings, both this machine's own and read
where `PREVIEW_HOST` is, so that nothing about the service is in the repo:

  PREVIEW_VISITOR_CHECK    a command. It is run with `--`, a key, and this workspace's origin, and
                           exits 0 if the key is good, printing who the visitor is.
  PREVIEW_VISITOR_SIGN_IN  where to send somebody who has no session; {url} is where they were going.

The service sends the visitor to `/__enter?token=<key>&to=<path>`. What a good key opens is the
pages, read-only, and the checklists. Never files: writing one is running code on this machine, and
no other service's word is enough for that.
*/

/** 32 random bytes in base64url. Anything else is refused without running the command. */
const KEY = /^[A-Za-z0-9_-]{43}$/

/** Strangers can ask too, and each question is a process. */
const AT_ONCE = 4
const TIMEOUT_MS = 10_000
/** How long to wait for the output of a command that has ended: a child of its own can hold it. */
const LINGER_MS = 250
/** How long a refusal keeps its place, so that guessing is slow. */
const REFUSED_MS = 1000
/**
 * After this many bad keys in a minute, a visitor's next ones are refused without asking. The
 * service may allow only so many questions, and a stranger could otherwise use them all up.
 */
const BAD_KEYS = 3
const BAD_KEYS_MS = 60_000

export interface VisitorSettings {
  /** The command and its first arguments. */
  check: string[]
  signIn?: string
}

export function resolveVisitorSettings(
  read: (name: string) => string | undefined
): { settings: VisitorSettings | null; problems: string[] } {
  const check = (read('PREVIEW_VISITOR_CHECK') ?? '')
    .split(/\s+/)
    .filter(Boolean)
  const signIn = read('PREVIEW_VISITOR_SIGN_IN')?.trim()
  if (!check.length)
    return {
      settings: null,
      problems: signIn
        ? [
            'PREVIEW_VISITOR_SIGN_IN is set without PREVIEW_VISITOR_CHECK, so nobody could be let in: it is not offered',
          ]
        : [],
    }
  if (signIn && !(/^https:\/\//.test(signIn) && signIn.includes('{url}')))
    return {
      settings: { check },
      problems: [
        'PREVIEW_VISITOR_SIGN_IN is not offered: it must be an https address with {url} in it',
      ],
    }
  return { settings: { check, ...(signIn ? { signIn } : {}) }, problems: [] }
}

/** Where somebody without a session can sign in, to come back to `url`. */
export const visitorSignInUrl = (
  { signIn }: VisitorSettings,
  url: string
): string | undefined => signIn?.replaceAll('{url}', encodeURIComponent(url))

/** A stream's text so far, whether or not it ever ends. */
function reading(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let text = ''
  const ended = (async () => {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return
      // Its first line is all that is wanted, so a flood is read and dropped.
      if (text.length < 4096) text += decoder.decode(value, { stream: true })
    }
  })().catch(() => {})
  return { text: () => text, ended, stop: () => void reader.cancel() }
}

/**
 * Who is asking, from `X-Forwarded-For`: the last address, which the tunnel's proxy wrote. A visitor
 * can write the ones before it. An IPv6 connection has a whole /64 to ask from, so that is the name.
 */
export function visitorAddress(
  forwardedFor: string | null
): string | undefined {
  const last = (forwardedFor ?? '').split(',').pop()!.trim().toLowerCase()
  const v4 = last.replace(/^::ffff:(?=\d+\.)/, '')
  if (!v4.includes(':')) return v4 || undefined
  return last.split('::')[0].split(':').slice(0, 4).join(':') + '::/64'
}

/** `'refused'`: without asking. */
export type VisitorAnswer =
  { name: string } | { refused: string } | 'refused' | 'busy'

/** One line of a command's output, fit for a terminal. */
const line = (text: string): string =>
  (text.trim().split('\n')[0] ?? '').replace(/[^\p{L}\p{N}\p{P}\p{S} ]/gu, '')

/** The checks that are running, which have groups of their own and would outlive the server. */
const running = new Set<number>()
const endGroup = (pid: number): void => {
  try {
    process.kill(-pid, 'SIGKILL')
  } catch {
    // it has just ended
  }
}

/** What a check came to. `failed`: it gave no answer, so the key was not refused. */
type Asked = { name: string } | { refused: string; failed?: true }

/** Asks the command, a few at a time and one for each visitor. */
export function visitorCheck(
  command: string[],
  {
    timeoutMs = TIMEOUT_MS,
    refusedMs = REFUSED_MS,
    badKeysMs = BAD_KEYS_MS,
  } = {}
): (key: string, origin: string, visitor?: string) => Promise<VisitorAnswer> {
  let asking = 0
  const askingFor = new Set<string>()
  /** When each visitor's bad keys came. */
  const badKeys = new Map<string, number[]>()
  process.on('exit', () => running.forEach(endGroup))
  const ask = async (key: string, origin: string): Promise<Asked> => {
    /*
    No shell, and `--` first: a key can begin with a dash, and a stranger chooses it. Read as an
    option, it could make a command print its help and exit 0. Its own process group, so that the
    time limit ends what the command started too.
    */
    const child = Bun.spawn([...command, '--', key, origin], {
      stdin: 'ignore',
      stdout: 'pipe',
      stderr: 'pipe',
      detached: true,
    })
    const out = reading(child.stdout)
    const err = reading(child.stderr)
    // Late is a no, whatever it exits with: a command told to stop may well exit 0.
    let late = false
    const limit = setTimeout(() => {
      late = true
      child.kill('SIGKILL')
      endGroup(child.pid)
    }, timeoutMs)
    running.add(child.pid)
    const exit = await child.exited
    running.delete(child.pid)
    clearTimeout(limit)
    if (!late)
      await Promise.race([
        Promise.all([out.ended, err.ended]),
        Bun.sleep(LINGER_MS),
      ])
    out.stop()
    err.stop()
    if (late)
      return { refused: `no answer in ${timeoutMs / 1000} s`, failed: true }
    const name = line(out.text()).slice(0, 80)
    if (exit === 0)
      return name ? { name } : { refused: 'exit 0, but it named nobody' }
    return { refused: line(err.text()).slice(0, 200) || `exit ${exit}` }
  }
  return async (key, origin, visitor) => {
    if (!KEY.test(key)) return 'refused'
    const since = Date.now() - badKeysMs
    for (const [who, times] of badKeys) {
      const recent = times.filter((time) => time > since)
      if (recent.length) badKeys.set(who, recent)
      else badKeys.delete(who)
    }
    if (visitor && (badKeys.get(visitor)?.length ?? 0) >= BAD_KEYS)
      return 'refused'
    if (asking >= AT_ONCE || (visitor && askingFor.has(visitor))) return 'busy'
    const done = () => {
      asking -= 1
      if (visitor) askingFor.delete(visitor)
    }
    asking += 1
    if (visitor) askingFor.add(visitor)
    let answer: Asked
    try {
      answer = await ask(key, origin)
    } catch (error) {
      answer = {
        refused: `could not run ${command[0]}: ${String(error)}`,
        failed: true,
      }
    }
    if ('name' in answer) {
      done()
      return answer
    } else {
      if (visitor && !answer.failed)
        badKeys.set(visitor, [...(badKeys.get(visitor) ?? []), Date.now()])
      setTimeout(done, refusedMs)
      return { refused: answer.refused }
    }
  }
}
