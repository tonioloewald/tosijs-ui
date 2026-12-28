/*
Letting somebody in because another service knows them (#6042).

A project that has a service its people are signed in to can have it vouch for a visitor to the
tunnelled workspace, in place of a link and a code. Two settings, both this machine's own and read
where `PREVIEW_HOST` is, so that nothing about the service is in the repo:

  PREVIEW_VISITOR_CHECK    a command. It is run with a key and this workspace's origin, and exits 0
                           if the key is good, printing who the visitor is.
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
/** How long a refusal keeps its place, so that guessing is slow. */
const REFUSED_MS = 1000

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

export type VisitorAnswer = { name: string } | { refused: string } | 'busy'

/** One line of a command's output, fit for a terminal. */
const line = (text: string): string =>
  (text.trim().split('\n')[0] ?? '').replace(/[^\p{L}\p{N}\p{P}\p{S} ]/gu, '')

/** Asks the command, a few at a time. */
export function visitorCheck(
  command: string[],
  { timeoutMs = TIMEOUT_MS, refusedMs = REFUSED_MS } = {}
): (key: string, origin: string) => Promise<VisitorAnswer> {
  let asking = 0
  const ask = async (key: string, origin: string): Promise<VisitorAnswer> => {
    // No shell: the key and the origin are arguments, whatever is in them. Its own process group, so
    // that the time limit ends whatever it started too: one of those would hold the output open.
    const child = Bun.spawn([...command, key, origin], {
      stdin: 'ignore',
      stdout: 'pipe',
      stderr: 'pipe',
      detached: true,
    })
    const limit = setTimeout(() => {
      try {
        process.kill(-child.pid, 'SIGKILL')
      } catch {
        // it has just ended
      }
    }, timeoutMs)
    const [out, err, exit] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]).finally(() => clearTimeout(limit))
    if (exit === 0) return { name: line(out).slice(0, 80) || 'someone' }
    return {
      refused:
        child.signalCode !== null
          ? `no answer in ${timeoutMs / 1000} s`
          : line(err).slice(0, 200) || `exit ${exit}`,
    }
  }
  return async (key, origin) => {
    if (!KEY.test(key)) return { refused: 'not a key' }
    if (asking >= AT_ONCE) return 'busy'
    asking += 1
    let answer: VisitorAnswer
    try {
      answer = await ask(key, origin)
    } catch (error) {
      answer = { refused: `could not run ${command[0]}: ${String(error)}` }
    }
    if (typeof answer === 'object' && 'refused' in answer)
      setTimeout(() => (asking -= 1), refusedMs)
    else asking -= 1
    return answer
  }
}
