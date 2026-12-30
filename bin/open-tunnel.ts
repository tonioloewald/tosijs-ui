/*
Opening a tunnel and keeping it open: shared by `tosijs-tunnel` and by the dev server's own
(tunnel-auto.ts).

The order matters. An address must only ever lead to the project it belongs to, and it once led to
another's (#1599): the port on the box was picked blind, and the route was written before anyone
knew whether the port could be had. So:

  1. look at the box: its domain, which ports are taken, and who each route belongs to;
  2. pick a port nobody else has, and forward it;
  3. only then point the address at it;
  4. and ask the address who answers, and say that it is open when it is us.

The box's own route files (`_sites/<project>-tunnel.caddy`) are the record of who has which port,
so there is no list to keep in step.
*/

import { $ } from 'bun'
import { mkdirSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import {
  acquireBuildLock,
  currentHolder,
  recordInLock,
} from '../dist/doc-system/site/build-lock.js'
import type {
  AcquiredLock,
  LockHolder,
} from '../dist/doc-system/site/build-lock.js'
import {
  findProjectHolder,
  reachAnswer,
} from '../dist/doc-system/site/tunnel-listener.js'
import {
  placeCaddyFragment,
  previewSlug,
  refreshHostIndex,
  SSH_PATIENCE,
} from './resolve-site-config.ts'

/*
What `ssh -R` forwards to: 127.0.0.1, the one address the tunnel listener is on, never
`localhost`. ssh tries `localhost` over IPv6 first, where another project's dev server can hold
the same port number (it listens on every address, and macOS allows both). It did, on 2026-12-29:
tosijs-product's dev port is our tunnel port, so our public address reached their server.
*/
export const forwardSpec = (remotePort: number, localPort: number): string =>
  `${remotePort}:127.0.0.1:${localPort}`

/**
 * A pgrep pattern for the ssh of a tunnel that a version before 1.21.4 opened. Those kept no
 * record, so they are known by their ports and host.
 */
export const oldTunnelPattern = (of: {
  remotePort: number
  localPort: number
  host: string
}): string =>
  `ssh .*-R ${of.remotePort}:(127\\.0\\.0\\.1|localhost):${of.localPort} ` +
  `${of.host.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`

/*
Who keeps a checkout's tunnel open: the build lock again, in a folder of its own. So there is one
tunnel for a checkout, and `--status` and `--close` mean that one, whichever name another checkout
or project has, and also while it waits to reconnect and there is no ssh to find.
*/
const RECORDS = join(tmpdir(), `tosijs-tunnels-${process.getuid?.() ?? ''}`)

/** Take the record for `root`, or learn who has it. */
export function holdTunnel(root: string): AcquiredLock {
  mkdirSync(RECORDS, { recursive: true, mode: 0o700 })
  return acquireBuildLock(root, 'tunnel', { dir: RECORDS })
}

/** Who keeps the tunnel of this project open, if anyone; with `tunnel.url` while it is. */
export const tunnelHolder = (
  roots: string[],
  projectName: string
): LockHolder | null =>
  findProjectHolder(
    roots,
    (root) => currentHolder(root, { dir: RECORDS }),
    projectName
  ).holder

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
  /** what this project's port answered, if something listens there: code 000 for nothing at all */
  ownAnswer?: { code: string; proof?: string }
}

const routeFile = (projectName: string): string =>
  `${previewSlug(projectName)}-tunnel`

/** One ssh call. Everything in it that isn't ours is only read. */
export function lookScript(
  root: string,
  projectName: string,
  nonce: string
): string {
  // All that goes into this is ours: the root is checked, the name made plain, the nonce hex.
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
      `echo "answer $(curl -s -m 3 -w ' %{http_code}' "http://127.0.0.1:$p/__alive?reach=${nonce}" | tr -cd 'a-f0-9 ' | tail -c 69)";; esac`,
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
    else if (what === 'answer') {
      // The body and then the code, of whatever answers there.
      const [proof, code = ''] = ['', ...line.trim().split(/ +/)].slice(-2)
      view.ownAnswer = {
        code,
        ...(/^[0-9a-f]{64}$/.test(proof) ? { proof } : {}),
      }
    }
  }
  return view
}

/**
 * This project's port on the box: the one its config asks for, else the one its address points at
 * now, else the one its name gives, else the next. Never one that another project's address points
 * at, open or not, or that something listens on: whoever opens it has that address too.
 */
export function pickRemotePort(
  projectName: string,
  view: Pick<BoxView, 'listening' | 'routes'>,
  wanted?: number
): number {
  const file = routeFile(projectName)
  const taken = new Set(view.listening)
  for (const route of view.routes)
    if (route.file !== file) taken.add(route.port)
  const own = view.routes.find((route) => route.file === file)?.port
  const start = derivePort(projectName) - FIRST_PORT
  const inTurn = Array.from(
    { length: PORTS },
    (_, i) => FIRST_PORT + ((start + i) % PORTS)
  )
  return (
    [wanted, own, ...inTurn].find((port) => port && !taken.has(port)) ??
    inTurn[0]
  )
}

/*
A name or URL from the config stays text, with a quote or a tag in it (#5460), or a brace: Caddy
fills in `{env.…}` in what it answers, and its environment holds the box's keys.
*/
const escapeHtml = (text: string): string =>
  text.replace(/[&<>"'{}]/g, (c) => `&#${c.charCodeAt(0)};`)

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

const FORWARD_OPTIONS = [
  // If the port on the box is taken, fail rather than sit there forwarding nothing.
  'ExitOnForwardFailure=yes',
  // NAT and hotel wifi drop idle connections silently.
  'ServerAliveInterval=30',
  'ServerAliveCountMax=3',
  'ConnectTimeout=15',
  // A shared connection would keep the forward after this ssh has gone.
  'ControlMaster=no',
  'ControlPath=none',
].flatMap((option) => ['-o', option])

/** Where nobody is at the keyboard to type a passphrase. */
const UNATTENDED = ['-o', 'BatchMode=yes']

/**
 * Forward the port, and say when it is really forwarded.
 *
 * ssh runs a command there that says so and then waits on `cat`. It can only run once the forward
 * was granted, so its first line is the news. And `cat` ends when our end of its input closes,
 * however this process ends: a tunnel can't outlive what opened it, and be left with nobody
 * behind it.
 */
async function openForward(of: {
  host: string
  remotePort: number
  localPort: number
  ssh: string[]
  say: (line: string) => void
}): Promise<Forward | { problem: string }> {
  const proc = Bun.spawn(
    [
      'ssh',
      '-T',
      ...FORWARD_OPTIONS,
      ...of.ssh,
      '-R',
      forwardSpec(of.remotePort, of.localPort),
      of.host,
      'echo open; exec cat',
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
              `⚠️  Nothing answers on 127.0.0.1:${of.localPort}, so the address has nothing to show.`
            )
          saidNobodyHome = true
        } else if (line.trim()) lastWords = line.trim()
      }
  })().catch(() => {})
  const ended = proc.exited.then(async (code: number) => {
    await errors
    return lastWords || `ssh exited ${code}`
  })
  const reader = proc.stdout.getReader()
  if ((await reader.read()).done) return { problem: await ended }
  // Read on, so that nothing it might print can fill the pipe.
  void (async () => {
    while (!(await reader.read()).done);
  })().catch(() => {})
  return { ended, close: () => proc.kill() }
}

/** ssh's wording for "that port is taken", which reads like a permissions fault (#1509). */
const PORT_TAKEN = /remote port forwarding failed/

/** Asking again won't change the answer, and a box may bar whoever keeps asking. */
const REFUSED = /Permission denied|Host key verification failed/

/** The dev server behind the tunnel. `id` is what it proves it knows, if it is one that can. */
export interface TunnelServer {
  port: number
  id?: string
}

export interface TunnelToOpen {
  host: string
  /** the preview root on the box, e.g. /srv/preview */
  root: string
  projectName: string
  /**
   * This project's dev server as it is now; null when it isn't running. Asked again before each
   * use: it can restart on another port, and somebody else can have the old one by then.
   */
  server: () => TunnelServer | null
  /** the config's `tunnel.url`, or `--url` */
  url?: string
  /** the config's `tunnel.remotePort`, or `--remote-port`: used if no other project has it */
  remotePort?: number
  staticUrl?: string
  /** opened by a dev server: nobody is at the keyboard, and it is retried from the start */
  auto?: boolean
  say?: (line: string) => void
  /** once, the first time the address leads to our server */
  onUp: (url: string) => unknown
  /** whenever it opens, with its address, is seen to lead here, and closes, without */
  onChange?: (url?: string, confirmed?: boolean) => void
  /** stop, and close what is open */
  signal: AbortSignal
}

/** Seconds before each try, the last one repeating. */
const WAITS = [1, 5, 15, 30, 60]
/** And after a refusal, once it has been open: a locked key agent, say. */
const LONG_WAIT = 300
/** How often to look whether the dev server is still where it was. */
const WATCH_MS = 2000

const pause = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    if (signal.aborted) return resolve()
    const done = () => {
      clearTimeout(timer)
      signal.removeEventListener('abort', done)
      resolve()
    }
    const timer = setTimeout(done, ms)
    signal.addEventListener('abort', done)
  })

const newNonce = (): string => crypto.randomUUID().replaceAll('-', '')

/** Does the address lead to the dev server with this id? Null when it does, else what it said. */
export async function whoAnswers(
  url: string,
  id: string,
  signal: AbortSignal
): Promise<string | null> {
  const nonce = newNonce()
  try {
    const answer = await fetch(`${url}/__alive?reach=${nonce}`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
      redirect: 'manual',
    })
    if (
      answer.status === 200 &&
      (await answer.text()) === reachAnswer(id, nonce)
    )
      return null
    return answer.status >= 500
      ? `the box says that nothing is behind it (${answer.status})`
      : `another server answers there (${answer.status})`
  } catch (error) {
    return error instanceof Error ? error.message : String(error)
  }
}

/** `<name>.edit.<the box's domain>`, where the config gives no address. */
export const defaultUrl = (projectName: string, domain: string): string =>
  `https://${dnsLabel(projectName)}.edit.${domain}`

/**
 * Open the tunnel, and open it again whenever it drops, until `signal`. Resolves to an exit code.
 */
export async function keepTunnelOpen(tunnel: TunnelToOpen): Promise<number> {
  const { host, root, projectName, signal, auto = false } = tunnel
  const say = tunnel.say ?? ((line: string) => console.log(line))
  const ssh = auto ? UNATTENDED : []
  const file = routeFile(projectName)
  /** It has been open: from here on, whatever goes wrong is waited out. */
  let wasOpen = false
  let announced = false
  let failures = 0
  let saidDown = false
  let saidPort = false
  /** How often in a row the box was reached and the route didn't get there. */
  let misplaced = 0

  const stop = (why: string): number => {
    say(`\n🛑 No tunnel: ${why}\n`)
    return 1
  }
  /** Wait, and try again; or false, when that is no use. */
  const again = async (why: string): Promise<boolean> => {
    if (signal.aborted) return false
    const refused = REFUSED.test(why)
    if (!wasOpen && (!auto || refused)) {
      stop(why)
      return false
    }
    if (!saidDown)
      say(
        wasOpen
          ? `⚠️  Tunnel: ${why}. Reconnecting.`
          : `⚠️  No tunnel yet: ${why}. Still trying.`
      )
    saidDown = true
    const wait = WAITS[Math.min(failures++, WAITS.length - 1)]
    await pause((refused ? LONG_WAIT : wait) * 1000, signal)
    return !signal.aborted
  }
  // It goes into a command for the box's shell.
  if (!/^[A-Za-z0-9._/-]+$/.test(root))
    return stop(`"${root}" is not a plain path (letters, digits, . _ - /)`)

  for (;;) {
    if (signal.aborted) return 0
    const server = tunnel.server()
    if (!server) {
      if (!saidDown)
        say(
          '⚠️  Tunnel: the dev server has stopped. It opens again when the server is back.'
        )
      saidDown = true
      await pause(WATCH_MS, signal)
      continue
    }

    const nonce = newNonce()
    const look =
      await $`ssh ${SSH_PATIENCE} ${ssh} ${host} ${lookScript(root, projectName, nonce)}`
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
    const url = (tunnel.url ?? defaultUrl(projectName, view.domain!)).replace(
      /\/+$/,
      ''
    )
    let hostname: string
    try {
      hostname = new URL(url).hostname
    } catch {
      return stop(`${url} is not an address`)
    }
    // It goes into the box's Caddyfile, where a brace or a quote means something.
    if (!/^[a-z0-9.-]+$/.test(hostname))
      return stop(`${hostname} is not a plain host name`)
    /*
    The repo names this address, and nobody at this machine has looked at it. Somebody else's
    project, cloned, would have its own address announced from here as ours.
    */
    if (auto && !`.${hostname}`.endsWith(`.${view.domain}`))
      return stop(
        `the config's address, ${hostname}, is not on this machine's preview host${view.domain ? ` (${view.domain})` : ''}. \`tosijs-tunnel\` opens it, if it is yours.`
      )
    const owner = view.routes.find(
      (route) => route.hostname === hostname && route.file !== file
    )
    if (owner && owner.file !== `${projectName}-tunnel`)
      return stop(
        `${hostname} is the address of another project on the box (${owner.file.replace(/-tunnel$/, '')}). Give this one its own \`preview.tunnel.url\`.`
      )

    /*
    A dev server answers already where our address points. Ours, if it can prove it: the tunnel
    from before a restart, on its way out. If it can't, this project is open from somewhere else,
    and taking its address over would leave whoever is looking at it with another copy of the site.
    */
    const ownPort = view.routes.find((route) => route.file === file)?.port
    const answer = view.routes.some(
      (route) => route.file !== file && route.port === ownPort
    )
      ? undefined // It is somebody else's port by now, and the answer theirs.
      : view.ownAnswer
    if (
      answer?.proof &&
      answer.proof === (server.id && reachAnswer(server.id, nonce))
    ) {
      if (failures < 3) {
        failures += 1
        await pause(2000, signal)
        continue
      }
    } else if (answer?.proof || answer?.code === '204')
      return stop(
        `${url} is open already, from another dev server of this project. Close that one first (\`tosijs-tunnel --close\` where it runs).`
      )

    const remotePort = pickRemotePort(projectName, view, tunnel.remotePort)
    if (tunnel.remotePort && remotePort !== tunnel.remotePort && !saidPort) {
      saidPort = true
      const other = view.routes.find(
        (route) => route.port === tunnel.remotePort && route.file !== file
      )
      say(
        `note: port ${tunnel.remotePort} on the box, which the config asks for, is ${other ? `${other.file.replace(/-tunnel$/, '')}'s` : 'in use'}. Using ${remotePort}.`
      )
    }
    const forward = await openForward({
      host,
      remotePort,
      localPort: server.port,
      ssh,
      say,
    })
    if ('problem' in forward) {
      const why = PORT_TAKEN.test(forward.problem)
        ? `somebody else has just taken port ${remotePort} on the box`
        : forward.problem
      if (await again(why)) continue
      return signal.aborted ? 0 : 1
    }
    /** Ends with the tunnel, or this forward of it. */
    const gone = new AbortController()
    void forward.ended.then(() => gone.abort())
    signal.addEventListener('abort', forward.close, { once: true })
    if (signal.aborted) forward.close()
    let moved = false
    const watch = setInterval(() => {
      if (tunnel.server()?.port === server.port) return
      moved = true
      forward.close()
    }, WATCH_MS)
    const closed = async (): Promise<string> => {
      const lastWords = await forward.ended
      clearInterval(watch)
      signal.removeEventListener('abort', forward.close)
      tunnel.onChange?.()
      return lastWords
    }

    const body = routeFragment({
      projectName,
      hostname,
      remotePort,
      staticUrl: tunnel.staticUrl,
      restart: auto
        ? '<code>bun start</code>'
        : '<code>bun start</code> then <code>tosijs-tunnel</code>',
    })
    const route = async () => {
      const placed = await placeCaddyFragment({
        host,
        previewRoot: root,
        name: file,
        formerName: `${projectName}-tunnel`,
        describe: `${hostname} → this workspace`,
        body,
        quiet: auto,
        ssh,
        // The same trouble at every try is said once.
        warn: (text) => {
          if (!misplaced) say(text)
        },
      })
      // The root's list of live workspaces is read from these files.
      if (placed === 'routed')
        await refreshHostIndex(host, { quiet: auto, ssh })
      return placed
    }
    const sha = new Bun.CryptoHasher('sha256').update(body).digest('hex')
    /** The route was there already, and may be there without Caddy having read it. */
    let mayBeStale = view.ownSha === sha
    if (!mayBeStale) {
      const placed = await route()
      if (placed !== 'routed') {
        forward.close()
        await closed()
        if (placed === 'refused')
          return stop(
            `${hostname} could not be pointed at this workspace (above).`
          )
        // Caddy may be on its way up again; if it isn't, asking for good won't help it.
        if (++misplaced > 5)
          return stop(
            `${hostname} could not be pointed at this workspace, ${misplaced} times in a row (above).`
          )
        if (await again('the address could not be pointed here')) continue
        return signal.aborted ? 0 : 1
      }
    }
    misplaced = 0
    wasOpen = true
    const since = Date.now()
    tunnel.onChange?.(url)

    /*
    Say that it is open when the address leads to our server, and not before: a new name's
    certificate takes some seconds, and an address that leads elsewhere is not ours to announce.
    */
    const either = AbortSignal.any([signal, gone.signal])
    let saidWhere = false
    while (!either.aborted) {
      const { id } = tunnel.server() ?? {}
      const instead = server.id ? await whoAnswers(url, id ?? '', either) : null
      if (either.aborted) break
      if (!instead) {
        tunnel.onChange?.(url, true)
        if (!announced) {
          announced = true
          await tunnel.onUp(url)
        } else if (saidDown) say(`✅ Tunnel: back.`)
        saidDown = false
        break
      }
      const waited = Date.now() - since
      if (mayBeStale && waited > 5000) {
        mayBeStale = false
        await route()
      }
      if (!saidWhere && waited > 30_000) {
        saidWhere = true
        say(
          `⚠️  The tunnel is open, but ${url} doesn't lead to this dev server yet: ${instead}. Still checking. If it stays so, look at the name (DNS), its certificate, or the box.`
        )
      }
      await pause(waited > 60_000 ? 15_000 : 1500, either)
    }

    const lastWords = await closed()
    if (signal.aborted) return 0
    if (moved) continue
    // One that drops at once, over and over, is retried ever more slowly.
    if (Date.now() - since > 60_000) failures = 0
    if (!(await again(`the connection closed (${lastWords})`))) return 0
  }
}

/** Write the tunnel's address in its record while it is open, for `--status`. */
export const noteTunnel = (
  root: string,
  project: string,
  url?: string,
  confirmed?: boolean
): void => {
  recordInLock(
    root,
    { tunnel: { port: 0, project, url, confirmed } },
    { dir: RECORDS }
  )
}
