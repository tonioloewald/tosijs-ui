/*
Opening a tunnel and keeping it open: shared by `tosijs-tunnel` and by the dev server's own
(tunnel-auto.ts).

The order matters. An address must only ever lead to the project it belongs to, and it once led to
another's (#1599): the port on the box was picked blind, and the route was written before anyone
knew whether the port could be had. So:

  1. look at the box: its domain, which ports are taken, and who each route belongs to;
  2. pick a port nobody else has, and forward it;
  3. only then point the address at it;
  4. and ask the address who answers.

The box's own route files (`_sites/<project>-tunnel.caddy`) are the record of who has which port,
so there is no list to keep in step.
*/

import { $ } from 'bun'
import {
  previewSlug,
  refreshHostIndex,
  registerCaddyFragment,
} from './resolve-site-config.ts'

/*
What `ssh -R` forwards to: 127.0.0.1, the one address the tunnel listener is on, never
`localhost`. ssh tries `localhost` over IPv6 first, where another project's dev server can hold
the same port number (it listens on every address, and macOS allows both). It did, on 2026-12-29:
tosijs-product's dev port is our tunnel port, so our public address reached their server.
*/
export const forwardSpec = (remotePort: number, localPort: number): string =>
  `${remotePort}:127.0.0.1:${localPort}`

/** In the command ssh runs on the box, so that this project's tunnel can be told from others. */
const marker = (projectName: string): string =>
  `tosijs-tunnel:${previewSlug(projectName)};`

const rx = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * A pgrep pattern for only OUR tunnel, so --close can't end someone else's: by its mark, or, for
 * one opened by a version before 1.21.4, by its ports and host.
 */
export const forwardPattern = (of: {
  projectName: string
  remotePort: number
  localPort: number
  host: string
}): string =>
  `ssh .*(${rx(marker(of.projectName))}|` +
  `-R ${of.remotePort}:(127\\.0\\.0\\.1|localhost):${of.localPort} ${rx(of.host)}$)`

const FIRST_PORT = 9000
const PORTS = 900

/**
 * Where a project's port on the box starts from: FNV-1a over its name, so it is the same on every
 * machine and across restarts. Two names can come to the same number, which `pickRemotePort` sees.
 */
export function derivePort(name: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return FIRST_PORT + (h % PORTS)
}

/** The name a project gets in front of `.edit.<domain>`: "Learn 3D with X" → `learn-3d-with-x`. */
export const dnsLabel = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 63)
    .replace(/^-+|-+$/g, '') || 'site'

export interface Route {
  hostname: string
  port: number
  /** the route file's name, without `.caddy` */
  file: string
}

export interface BoxView {
  domain?: string
  listening: Set<number>
  routes: Route[]
  /** sha256 of this project's route file as it is on the box, if there is one */
  ownSha?: string
  /** what this project's port answered, if something listens there: '000' for nothing at all */
  ownAnswer?: string
}

const routeFile = (projectName: string): string =>
  `${previewSlug(projectName)}-tunnel`

/** One ssh call. Everything in it that isn't ours is only read. */
export function lookScript(
  root: string,
  projectName: string,
  reachId = ''
): string {
  const own = `./${routeFile(projectName)}.caddy`
  return [
    // A subshell: preview.env also holds the keys.
    'echo "domain $( [ -r /etc/caddy/preview.env ] && . /etc/caddy/preview.env; printf %s "${PREVIEW_DOMAIN:-}" )"',
    'up=$(ss -Hltn 2>/dev/null | awk \'{ n = split($4, a, ":"); print a[n] }\' | sort -un)',
    'for p in $up; do echo "listening $p"; done',
    `cd '${root}/_sites' 2>/dev/null || exit 0`,
    'for f in *-tunnel.caddy; do [ -f "$f" ] || continue; ' +
      `h=$(sed -n 's/^\\([A-Za-z0-9.-]*\\) *{.*/\\1/p' "$f" | head -1); ` +
      `p=$(sed -n 's/.*reverse_proxy http:..127.0.0.1:\\([0-9]*\\).*/\\1/p' "$f" | head -1); ` +
      'echo "route ${p:-0} ${h:--} ${f%.caddy}"; done',
    `[ -f '${own}' ] || exit 0`,
    `echo "sha $( { sha256sum 2>/dev/null || shasum -a 256; } < '${own}' | cut -d' ' -f1)"`,
    `p=$(sed -n 's/.*reverse_proxy http:..127.0.0.1:\\([0-9]*\\).*/\\1/p' '${own}' | head -1)`,
    'case " $(echo $up) " in *" $p "*) ' +
      `echo "answer $(curl -s -m 3 -o /dev/null -w '%{http_code}' "http://127.0.0.1:$p/__alive?reach=${reachId}")";; esac`,
    'exit 0',
  ].join('\n')
}

export function readLook(text: string): BoxView {
  const view: BoxView = { listening: new Set(), routes: [] }
  for (const line of text.split('\n')) {
    const [what, a = '', b = '', ...rest] = line.trim().split(' ')
    if (what === 'domain' && /^[a-z0-9.-]+$/i.test(a)) view.domain = a
    else if (what === 'listening') view.listening.add(Number(a))
    else if (what === 'route')
      view.routes.push({ port: Number(a), hostname: b, file: rest.join(' ') })
    else if (what === 'sha' && a) view.ownSha = a
    else if (what === 'answer') view.ownAnswer = a
  }
  return view
}

/**
 * This project's port on the box: the one its address points at now, else the one its name gives,
 * else the next that no other project's address points at and nothing listens on.
 */
export function pickRemotePort(
  projectName: string,
  view: Pick<BoxView, 'listening' | 'routes'>
): number {
  const file = routeFile(projectName)
  const taken = new Set(view.listening)
  for (const route of view.routes)
    if (route.file !== file) taken.add(route.port)
  const own = view.routes.find((route) => route.file === file)?.port
  if (own && !taken.has(own)) return own
  const start = derivePort(projectName) - FIRST_PORT
  for (let i = 0; i < PORTS; i++) {
    const port = FIRST_PORT + ((start + i) % PORTS)
    if (!taken.has(port)) return port
  }
  return FIRST_PORT + start
}

// A name or URL from the config, with a quote or a tag in it, stays text (#5460).
const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/**
 * The route, as a Caddy fragment, which stays on the box when the tunnel closes. So the usual
 * state of an address is that nobody is behind it, and it has to say so: a bare 502 says nothing,
 * and falling back to the static preview would pass a snapshot off as live work.
 */
export function routeFragment(of: {
  projectName: string
  hostname: string
  remotePort: number
  staticUrl?: string
  /** what brings it back, in HTML */
  restart: string
}): string {
  const { staticUrl } = of
  const offline =
    `<!doctype html><meta charset=utf-8><title>Workspace offline</title>` +
    `<style>body{font:16px/1.6 system-ui;margin:15vh auto;max-width:32rem;padding:0 1.5rem;color:#222}` +
    `@media(prefers-color-scheme:dark){body{background:#16171a;color:#e8e8ea}}` +
    `code{background:#8881;padding:.1em .4em;border-radius:4px}</style>` +
    `<h1>${escapeHtml(of.projectName)} workspace is offline</h1>` +
    `<p>This is a <em>live</em> workspace — it only answers while its dev server and ` +
    `tunnel are running. Nothing is being served from here right now.</p>` +
    (staticUrl
      ? `<p>The last deployed snapshot is at <a href="${escapeHtml(staticUrl)}">${escapeHtml(staticUrl)}</a>.</p>`
      : '') +
    `<p>To bring it back, on the machine that hosts it: ${of.restart}.</p>`
  return (
    `# Generated by \`tosijs-tunnel\` for ${previewSlug(of.projectName)}. Do not hand-edit.\n` +
    `${of.hostname} {\n` +
    `\treverse_proxy http://127.0.0.1:${of.remotePort}\n` +
    `\thandle_errors {\n` +
    `\t\theader Content-Type "text/html; charset=utf-8"\n` +
    `\t\theader Cache-Control "no-store"\n` +
    `\t\trespond ${JSON.stringify(offline)} 503\n` +
    `\t}\n` +
    `\timport tunnel_site\n` +
    `}\n`
  )
}

/** An open forward: `ended` settles when it closes, with ssh's last words. */
interface Forward {
  ended: Promise<string>
  close: () => void
}

const SSH_OPTIONS = [
  // If the port on the box is taken, fail rather than sit there forwarding nothing.
  'ExitOnForwardFailure=yes',
  // NAT and hotel wifi drop idle connections silently.
  'ServerAliveInterval=30',
  'ServerAliveCountMax=3',
  'ConnectTimeout=15',
  // A shared connection would keep the forward after this ssh has gone.
  'ControlMaster=no',
  'ControlPath=none',
]

/**
 * Forward the port, and say when it is really forwarded.
 *
 * ssh runs a command there that says so and then waits on `cat`. It can only run once the forward
 * was granted, so its first line is the news. And `cat` ends when our end of its input closes,
 * however this process ends: a tunnel can't outlive what opened it, and be left with nobody
 * behind it, as two were for weeks.
 */
async function openForward(of: {
  host: string
  projectName: string
  remotePort: number
  localPort: number
  /** nobody is there to type a passphrase */
  batch: boolean
  say: (line: string) => void
}): Promise<Forward | { problem: string }> {
  const mark = marker(of.projectName)
  const options = [...SSH_OPTIONS, ...(of.batch ? ['BatchMode=yes'] : [])]
  const proc = Bun.spawn(
    [
      'ssh',
      '-T',
      ...options.flatMap((option) => ['-o', option]),
      '-R',
      forwardSpec(of.remotePort, of.localPort),
      of.host,
      `: ${mark} echo open; exec cat`,
    ],
    { stdin: 'pipe', stdout: 'pipe', stderr: 'pipe' }
  )
  let lastWords = ''
  let saidNobodyHome = false
  const errors = (async () => {
    const decoder = new TextDecoder()
    for await (const chunk of proc.stderr)
      for (const line of decoder.decode(chunk).split('\n')) {
        if (/^connect_to .* failed/.test(line)) {
          // One for each request, without end (#1509): it is one piece of news.
          if (!saidNobodyHome)
            of.say(
              `⚠️  Nothing answers on 127.0.0.1:${of.localPort}, so the address has nothing to show: is the dev server stopped? The tunnel stays open for when it is back.`
            )
          saidNobodyHome = true
        } else if (line.trim()) lastWords = line.trim()
      }
  })().catch(() => {})
  const ended = proc.exited.then(async (code: number) => {
    await errors
    return lastWords || `ssh exited ${code}`
  })
  const opened = (async () => {
    const reader = proc.stdout.getReader()
    const { done } = await reader.read()
    // Read on, so that nothing it might print can fill the pipe.
    if (!done)
      void (async () => {
        while (!(await reader.read()).done);
      })().catch(() => {})
    return !done
  })()
  if (!(await opened)) return { problem: await ended }
  return { ended, close: () => proc.kill() }
}

/** ssh's wording for "that port is taken", which reads like a permissions fault (#1509). */
const PORT_TAKEN = /remote port forwarding failed/

export interface TunnelToOpen {
  host: string
  /** the preview root on the box, e.g. /srv/preview */
  root: string
  projectName: string
  localPort: number
  /** the config's `tunnel.url`, or `--url` */
  url?: string
  /** the config's `tunnel.remotePort`, or `--remote-port` */
  remotePort?: number
  staticUrl?: string
  /** what the dev server's `/__alive?reach=` answers to, to know our own server when we meet it */
  reachId?: string
  /** opened by a dev server: nobody is at the keyboard, and it is retried from the start */
  auto?: boolean
  say?: (line: string) => void
  /** once, the first time it is open */
  onUp: (url: string) => unknown
  /** stop, and close what is open */
  signal: AbortSignal
}

/** Seconds before each try, the last one repeating. */
const WAITS = [2, 5, 15, 30, 60]

const pause = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    if (signal.aborted) return resolve()
    const timer = setTimeout(resolve, ms)
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        resolve()
      },
      { once: true }
    )
  })

/**
 * Does the address lead to our own dev server? A new name's certificate takes some seconds to
 * come, so it is asked for up to `forMs`. Null when it does, else what it said instead.
 */
export async function reaches(
  url: string,
  reachId: string,
  signal: AbortSignal,
  forMs = 90_000
): Promise<string | null> {
  const until = Date.now() + forMs
  for (;;) {
    let said: string
    try {
      const { status } = await fetch(`${url}/__alive?reach=${reachId}`, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
        redirect: 'manual',
      })
      if (status === 204) return null
      said = `it answered ${status}`
    } catch (error) {
      said = error instanceof Error ? error.message : String(error)
    }
    if (signal.aborted || Date.now() > until) return said
    await pause(2000, signal)
  }
}

/**
 * Open the tunnel, and open it again whenever it drops, until `signal`. Resolves to an exit code.
 */
export async function keepTunnelOpen(tunnel: TunnelToOpen): Promise<number> {
  const { host, root, projectName, signal, auto = false } = tunnel
  const say = tunnel.say ?? ((line: string) => console.log(line))
  /** It has been open: from here on, whatever goes wrong is waited out. */
  let wasOpen = false
  let failures = 0
  let saidDown = false

  const again = async (why: string): Promise<boolean> => {
    if (signal.aborted) return false
    if (!wasOpen && !auto) {
      say(`\n🛑 No tunnel: ${why}\n`)
      return false
    }
    if (!saidDown)
      say(
        wasOpen
          ? `⚠️  Tunnel: ${why}. Reconnecting.`
          : `⚠️  No tunnel yet: ${why}. Still trying.`
      )
    saidDown = true
    await pause(WAITS[Math.min(failures++, WAITS.length - 1)] * 1000, signal)
    return !signal.aborted
  }
  const stop = (why: string): number => {
    say(`\n🛑 No tunnel: ${why}\n`)
    return 1
  }
  // It goes into a command for the box's shell.
  if (!/^[A-Za-z0-9._/-]+$/.test(root))
    return stop(`"${root}" is not a plain path (letters, digits, . _ - /)`)

  for (;;) {
    if (signal.aborted) return 0
    const look =
      await $`ssh -o ConnectTimeout=15 ${auto ? ['-o', 'BatchMode=yes'] : []} ${host} ${lookScript(root, projectName, tunnel.reachId)}`
        .nothrow()
        .quiet()
    if (look.exitCode !== 0) {
      const said = look.stderr.toString().trim().split('\n').pop()
      if (await again(said || `ssh exited ${look.exitCode}`)) continue
      return signal.aborted ? 0 : 1
    }
    const view = readLook(look.stdout.toString())

    if (!tunnel.url && !view.domain)
      return stop(
        `the box doesn't say what its domain is (PREVIEW_DOMAIN in /etc/caddy/preview.env), so there is no address to give this project. Set \`preview.tunnel.url\` in the site config.`
      )
    const url = (
      tunnel.url ?? `https://${dnsLabel(projectName)}.edit.${view.domain}`
    ).replace(/\/+$/, '')
    let hostname: string
    try {
      hostname = new URL(url).hostname
    } catch {
      return stop(`${url} is not an address`)
    }
    const file = routeFile(projectName)
    const owner = view.routes.find(
      (route) => route.hostname === hostname && route.file !== file
    )
    if (owner && owner.file !== `${projectName}-tunnel`)
      return stop(
        `${hostname} is the address of another project on the box (${owner.file.replace(/-tunnel$/, '')}). Give this one its own \`preview.tunnel.url\`.`
      )
    /*
    Something answers on our port already. Ours, if it knows our id: the tunnel from before a
    restart, on its way out. If it doesn't, this project is open from somewhere else, and taking
    its address over would leave whoever is looking at it with another copy of the site.
    */
    const ownPort = view.routes.find((route) => route.file === file)?.port
    const answers =
      view.ownAnswer &&
      view.ownAnswer !== '000' &&
      // Unless it is somebody else's port by now, and the answer theirs.
      !view.routes.some((r) => r.file !== file && r.port === ownPort)
    if (answers) {
      if (view.ownAnswer !== '204')
        return stop(
          `${url} is open already, from another dev server of this project. Close that one first (\`tosijs-tunnel --close\` where it runs).`
        )
      if (failures < 3) {
        failures += 1
        await pause(2000, signal)
        continue
      }
      // Any other port will do, unless the config says which.
    }

    const remotePort = tunnel.remotePort ?? pickRemotePort(projectName, view)
    const forward = await openForward({
      host,
      projectName,
      remotePort,
      localPort: tunnel.localPort,
      batch: auto,
      say,
    })
    if ('problem' in forward) {
      const why = PORT_TAKEN.test(forward.problem)
        ? `port ${remotePort} on the box is taken. If this project's tunnel has just dropped, the box lets go of it in a minute or two`
        : forward.problem
      if (await again(why)) continue
      return signal.aborted ? 0 : 1
    }
    signal.addEventListener('abort', forward.close, { once: true })

    const body = routeFragment({
      projectName,
      hostname,
      remotePort,
      staticUrl: tunnel.staticUrl,
      restart: auto
        ? '<code>bun start</code>'
        : '<code>bun start</code> then <code>tosijs-tunnel</code>',
    })
    const sha = new Bun.CryptoHasher('sha256').update(body).digest('hex')
    if (view.ownSha !== sha) {
      const routed = await registerCaddyFragment({
        host,
        previewRoot: root,
        name: file,
        formerName: `${projectName}-tunnel`,
        describe: `${hostname} → this workspace`,
        body,
        quiet: auto,
      })
      if (!routed) {
        forward.close()
        return stop(
          `${hostname} could not be pointed at this workspace (above).`
        )
      }
      // The root's list of live workspaces is read from these files.
      await refreshHostIndex(host, { quiet: auto })
    }
    if (tunnel.reachId) {
      const instead = await reaches(url, tunnel.reachId, signal)
      if (signal.aborted) return 0
      if (instead)
        say(
          `⚠️  ${url} doesn't lead to this dev server yet: ${instead}. The tunnel is open, so look at the name (DNS), its certificate, or the box.`
        )
    }

    if (wasOpen) say(`✅ Tunnel: back.`)
    else await tunnel.onUp(url)
    wasOpen = true
    saidDown = false
    const since = Date.now()
    const lastWords = await forward.ended
    signal.removeEventListener('abort', forward.close)
    if (signal.aborted) return 0
    // One that drops at once, over and over, is retried ever more slowly.
    if (Date.now() - since > 60_000) failures = 0
    if (!(await again(`the connection closed (${lastWords})`))) return 0
  }
}
