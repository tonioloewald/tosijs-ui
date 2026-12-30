/*
A tunnel that opens with the dev server (#6097).

Getting a workspace in front of a person took an agent six steps, most of them guesses: that the
tunnel exists, an address and two ports copied from another project, a second process to keep
alive, and a link that expires in five minutes. So a dev server can open its own. It takes two
yeses, and nothing else:

  the project    `preview: { tunnel: {} }` in its site config: it may have a public address
  the machine    PREVIEW_TUNNEL=auto in ~/local-secrets/tosijs-preview.env: dev servers here open
                 theirs, for any project that allows it, a cloned one too

Both, because neither may decide alone. A repo must not make connections from whoever clones it,
and a project's name goes into public certificate logs, which somebody has to have wanted.

The machine's side is read from that file only, never from the environment: Bun puts a project's
own `.env` in there, so a repo could have said yes for the machine, and named the host and a
command to run (1.21.4 review).

Who gets in, and to what, is as for one opened by hand (dev-auth.ts), but for the view key: that is
the static previews' invite, and nobody chose to show its holders this workspace (`viewOpens`).
*/

import * as path from 'path'
import { envFlag, inCI } from './env-flags.js'

/** What the process that keeps the tunnel open is told (bin/tunnel-auto.ts). */
export interface TunnelFacts {
  host: string
  projectName: string
  /** the folder this dev server was started in */
  checkout: string
  /** its tunnel listener, and what it answers to (reachAnswer) */
  server: { port: number; id: string }
  url?: string
  remotePort?: number
  staticUrl?: string
  path?: string
  caddySitesDir?: string
  /** PREVIEW_TUNNEL_OPENED: a command to run once it is open */
  opened?: string
}

export type AutoTunnel =
  | { open: true; host: string; opened?: string }
  /** `why` is for the terminal; without it there is nothing to say */
  | { open: false; why?: string }

/** Should this dev server open its tunnel? */
export function autoTunnel(of: {
  hasTunnel: boolean
  /** the config's own `preview.host` */
  projectHost?: string
  /** a session is needed even to look, as by default */
  requireToken: boolean
  testMode?: boolean
  env: Record<string, string | undefined>
  readSecret: (name: string) => string | undefined
}): AutoTunnel {
  const { env, readSecret } = of
  const setting = (name: string) => readSecret(name)?.trim() || undefined

  const wanted = setting('PREVIEW_TUNNEL')
  if (!wanted || wanted === 'off') return { open: false }
  if (wanted !== 'auto')
    return {
      open: false,
      why: `PREVIEW_TUNNEL=${wanted} is not a setting: it is auto or off`,
    }
  if (of.testMode || envFlag(env.DEV_NO_TUNNEL) || inCI(env))
    return { open: false }
  if (!of.hasTunnel)
    return {
      open: false,
      why: 'this site has no public address: its config has to allow one, with `preview: { tunnel: {} }`',
    }
  /*
  A second server for the same project, for a test lane say, is started on a PORT of its own. It
  would take the address from the one somebody is looking at.
  */
  if (env.PORT)
    return {
      open: false,
      why: 'PORT is set, so this may be a second server: `tosijs-tunnel` opens it if it is the one you want',
    }
  const host = setting('PREVIEW_HOST')
  if (!host)
    return {
      open: false,
      why: 'PREVIEW_TUNNEL=auto needs PREVIEW_HOST beside it, in ~/local-secrets/tosijs-preview.env',
    }
  // Its author meant it for an audience. Whether from this machine is for whoever is at it.
  if (!of.requireToken)
    return {
      open: false,
      why: 'its config lets anyone read it (`requireToken: false`): `tosijs-tunnel` opens it, if that is what you want',
    }
  const { projectHost } = of
  if (projectHost?.trim() && projectHost.trim() !== host)
    return {
      open: false,
      why: 'its config names a preview host that is not this machine’s: `tosijs-tunnel` opens it, if you trust it',
    }
  return { open: true, host, opened: setting('PREVIEW_TUNNEL_OPENED') }
}

/** Split into words, keeping what is in double quotes whole. There is no shell. */
export const words = (command: string): string[] =>
  [...command.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2])

/**
 * Tell a service of the machine's own that the address is live: a board that links to it, say.
 * `{name}` and `{url}` are the project's. Null when it went well, or there is nothing to run.
 */
export async function runOpened(
  command: string | undefined,
  name: string,
  url: string,
  timeoutMs = 30_000
): Promise<string | null> {
  const argv = words(command ?? '').map((word) =>
    word.replaceAll('{name}', name).replaceAll('{url}', url)
  )
  if (!argv.length) return null
  try {
    const child = Bun.spawn(argv, {
      stdin: 'ignore',
      stdout: 'ignore',
      stderr: 'pipe',
      timeout: timeoutMs,
    })
    // Not for longer than the command itself: one it left running can hold its output open.
    let said = ''
    const reading = (async () => {
      const decoder = new TextDecoder()
      for await (const chunk of child.stderr) said += decoder.decode(chunk)
    })().catch(() => {})
    const exit = await child.exited
    if (exit === 0) return null
    await Promise.race([reading, Bun.sleep(250)])
    return said.trim().split('\n')[0]?.slice(0, 200) || `exit ${exit}`
  } catch (error) {
    return `could not run ${argv[0]}: ${String(error)}`
  }
}

/** What the terminal says about an address once it is open: who gets in, and how the rest do. */
export function openLines(of: {
  url: string
  /** a visitor check is set up (visitor-check.ts) */
  visitors: boolean
  /** where its people sign in */
  signIn?: string
}): string[] {
  const { url, signIn } = of
  const lines = [`🌍 ${url}`]
  if (signIn)
    lines.push(
      `   Sign in at ${new URL(signIn).hostname} to see the site and answer its checklists.`
    )
  else if (of.visitors)
    lines.push(
      '   Whoever PREVIEW_VISITOR_CHECK vouches for sees the site and answers its checklists.'
    )
  else
    lines.push(
      '   Nobody gets in without a link: `tosijs-tunnel --link --share` makes one, to look.'
    )
  lines.push(
    '   To edit from a device, or where signing in is awkward (a headset): `tosijs-tunnel --link` gives a code.'
  )
  return lines
}

export const CHECKLIST_LINE =
  'To have a person check something here: `tosijs-checklist post` (--help shows a list). They answer on the page.'

const CHILD = path.join(import.meta.dir, '../../../bin/tunnel-auto.ts')

/** How that process ends: closed, and no more to say, or */
export const TUNNEL_CLOSED = 0
/** somebody else has this checkout's tunnel open, and has been named. */
export const TUNNEL_NOT_OURS = 3

/** Start the process that keeps the tunnel open. `onUp` gets the address, once. */
export function openTunnel(
  facts: TunnelFacts,
  onUp: (url: string) => void
): void {
  Bun.spawn([process.execPath, CHILD], {
    env: { ...process.env, TOSIJS_TUNNEL: JSON.stringify(facts) },
    stdin: 'ignore',
    stdout: 'inherit',
    stderr: 'inherit',
    // It has said why it stopped, unless it was closed: `tosijs-tunnel --close`.
    onExit: (_child: unknown, code: number | null) => {
      if (code === TUNNEL_CLOSED)
        console.log(
          'Tunnel closed. `tosijs-tunnel` opens it again, and so does the next start.'
        )
    },
    ipc: (message: unknown) => {
      const url = (message as { url?: unknown })?.url
      if (typeof url === 'string') onUp(url)
    },
  })
}
