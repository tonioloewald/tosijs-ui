#!/usr/bin/env bun
/*
Expose THIS machine's dev server at an authenticated public URL.

  tosijs-tunnel          # open the tunnel (foreground; Ctrl-C closes it)
  tosijs-tunnel --status # is one already up?
  tosijs-tunnel --close  # close any tunnel this project opened
  tosijs-tunnel --link   # ask the dev server to print a fresh edit link

(In this repo `bun run tunnel` is a shortcut for the same thing.)

The work happens where the data is. The repo, the dev server, the build and the
watcher all stay here; the box terminates TLS and checks a password and does no
compute at all. That is what makes it scale — N projects tunnel their own workspace
to one small VPS, rather than the VPS trying to be a build farm.

WHY THIS IS SAFE — and note the guarantee does NOT rest on the proxy:

  - The dev server binds a SEPARATE loopback-only port for tunnel traffic. Anything
    arriving there is treated as remote and needs a valid session to write, whatever
    its peer address says. Which listener a request landed on is not something a
    client can forge; a header is. (An earlier version inferred "local" from missing
    X-Forwarded-* headers and therefore failed OPEN for any forwarder that omits them.)
  - The box should also run sshd with `GatewayPorts no` so the forwarded port binds
    127.0.0.1 there rather than the internet. That is defence in depth, not the wall —
    and this command does NOT check it, so verify it on the host yourself:
    `sshd -T | grep gatewayports` should say `gatewayports no`.

So: reading is open to whoever has the URL (unless `tunnel.requireToken`), writing
always requires a session.
*/

import { $ } from 'bun'
import * as path from 'path'
import {
  defaultUrl,
  derivePort,
  holdTunnel,
  keepTunnelOpen,
  noteTunnel,
  oldTunnelPattern,
  tunnelHolder,
} from './open-tunnel.ts'
import {
  devServerProblem,
  findProjectHolder,
  tunnelListenerProblem,
} from '../dist/doc-system/site/tunnel-listener.js'
import { isProcessAlive } from '../dist/doc-system/site/build-lock.js'
import {
  askDevServer,
  fetchText,
  globalLinks as globalLinksFor,
  sshTo,
  startLinkLines,
  type LinkKind,
} from './tunnel-links.ts'
import {
  previewBoxKeys,
  previewRootFor,
  readLocalSecret,
  resolveGlobalKeys,
  resolveDevPort,
  resolvePreviewHost,
  resolveSiteConfig,
  resolveTunnelLocalPort,
  parseArgv,
  groupCode,
  parseDeviceListing,
  DEVICE_LISTING_SEPARATOR,
  DEVICE_ID_PATTERN,
  tunnelFlagProblems,
  previewHostWithSource,
} from './resolve-site-config.ts'

const { has, flag } = parseArgv(process.argv.slice(2), {
  bin: 'tosijs-tunnel',
  summary: 'expose the local dev server through the preview host',
  flags: ['close', 'link', 'status', 'share', 'global', 'devices'],
  values: [
    'config',
    'host',
    'port',
    'local-port',
    'remote-port',
    'url',
    'share-ttl',
    'label',
    'revoke',
  ],
  usage:
    `  tosijs-tunnel                        open the tunnel (foreground)\n` +
    `  --status                             report whether a tunnel is up\n` +
    `  --close                              close a running tunnel\n` +
    `  --link                               print a magic edit link\n` +
    `  --link --share                       print a READ-ONLY link to send to a person\n` +
    `  --link --global [--share]            a SINGLE-USE 5-minute link that also keeps that\n` +
    `                                       browser in every workspace and the root list for\n` +
    `                                       30 days (edit: a revocable device pass)\n` +
    `  --label=<name>                       name the device a --global edit link is for\n` +
    `  --devices                            list the devices given an edit pass, and which are revoked\n` +
    `  --revoke=<device id>                 revoke one device's edit pass, on every workspace\n` +
    `  --share-ttl=<minutes>                how long a plain share link lives (default 1440)\n` +
    `  --host=user@box                      override the configured preview host\n` +
    `  --port= --local-port= --remote-port= override the resolved ports (an explicit\n` +
    `                                       --local-port is forwarded without checking it\n` +
    `                                       belongs to this project's dev server)\n` +
    `  --config=<path>                      the site config (default ./tosijs-site.config.ts,\n` +
    `                                       then ./site.config.ts)`,
})

{
  const problems = tunnelFlagProblems({ has, flag })
  if (problems.length) {
    for (const problem of problems) console.error(`\n${problem}`)
    console.error('')
    process.exit(1)
  }
}

const siteConfig = await resolveSiteConfig()

const preview = siteConfig.preview
const host = resolvePreviewHost(flag('host'), preview?.host)
const projectName = String(siteConfig.name ?? 'site')

/*
Whose dev server, and whose tunnel listener? The build lock answers by PROJECT; a port probe
answers for whoever holds the port. See tunnel-listener.ts (#4604). It also says which ports they
are on, which need not be the ones the config gives (another PORT, or PORT + 1 taken).
The dev server locks the directory it was started in, which is normally the config's.
*/
const projectRoots = [
  ...new Set([path.dirname(siteConfig.__configPath), process.cwd()]),
]
const { holder, root: lockRoot } = findProjectHolder(
  projectRoots,
  undefined,
  projectName
)

const localPort = Number(
  flag('port') ?? holder?.port ?? resolveDevPort(siteConfig, process.env)
)
// Forward to the dedicated LOOPBACK listener, not the TLS dev port. Arriving there is
// what marks a request as remote, so writes require a session — an unforgeable signal,
// unlike a header. It is plain HTTP, which also removes the proxy's need to skip TLS
// verification against a self-signed dev cert.
const tunnelLocalPort = Number(
  flag('local-port') ??
    holder?.tunnel?.port ??
    resolveTunnelLocalPort({ ...siteConfig, port: localPort }, {})
)
const configuredRemotePort =
  flag('remote-port') ?? preview?.tunnel?.remotePort ?? undefined

const listenerFacts = {
  holder,
  root: lockRoot,
  devPort: localPort,
  tunnelLocalPort,
  hasTunnelConfig: Boolean(preview?.tunnel),
}
// An explicit --local-port may name a listener that is not a devServer (GitHub #254: a site
// served by its own preview server). It is forwarded as given, and the bin says so.
const explicitLocalPort = flag('local-port') !== undefined

/** The workspace's address: the config's, or the one its name gives it on this box. */
let publicUrl = flag('url') ?? preview?.tunnel?.url
const findPublicUrl = async () => {
  if (publicUrl) return
  const { domain } = await previewBoxKeys(host!)
  if (domain) publicUrl = defaultUrl(projectName, domain)
}

/*
The link logic lives in tunnel-links.ts, with everything that reaches the network passed in, so
it can be tested without a box. These are the real ones. The dev server is told the workspace's
address, which it can't know when the config doesn't say.
*/
const askForLink = async (query: string) => {
  await findPublicUrl()
  const workspace = publicUrl && new URL(publicUrl).hostname
  return askDevServer(
    localPort,
    workspace ? `${query}${query ? '&' : '?'}workspace=${workspace}` : query
  )
}

/*
DEVICES (board #3416). Each --global edit link is a pass for one device. The box keeps the
record: `_devices/registry.tsv` (not served) lists every pass issued, and `_index/revoked.txt`
(served beside the root list, behind its cookie gate) is what every workspace reads before it
honours a pass. Both live under the preview root, written over the same ssh as the rest.
*/
const devicesRoot = () =>
  previewRootFor(
    preview?.path ?? '/srv/preview/placeholder',
    preview?.caddySitesDir
  )

const globalLinks = (kinds?: LinkKind[]) =>
  globalLinksFor(
    {
      host: host!,
      root: devicesRoot(),
      projectName,
      localPort,
      label: flag('label'),
      onRequest: has('link'),
      local: resolveGlobalKeys(preview?.tunnel?.globalKeys, {
        PREVIEW_TOKEN:
          process.env.PREVIEW_TOKEN ?? readLocalSecret('PREVIEW_TOKEN'),
        PREVIEW_EDIT_TOKEN:
          process.env.PREVIEW_EDIT_TOKEN ??
          readLocalSecret('PREVIEW_EDIT_TOKEN'),
      }),
      boxKeys: () => previewBoxKeys(host!),
      ssh: (command) => sshTo(host!, command),
      askForLink,
      fetchText,
    },
    kinds
  )

/*
Say where this is going, and where the address came from, BEFORE acting on it.

`tosijs-deploy` is dry-run by default and prints its target; this bin is not — it `ssh`s,
`scp`s a Caddy fragment and reloads Caddy on the resolved host. Now that a machine-global
`~/local-secrets/tosijs-preview.env` can supply the address, "which box is this?" has to be
answerable without reading three files. The config outranks that file precisely so a project
that names its own host cannot be redirected, but silence would still be wrong.
*/
const hostSource =
  previewHostWithSource(flag('host'), preview?.host)?.source ?? 'nowhere'

if (!host) {
  console.error(
    `\nNo tunnel host. Set \`preview.host\` in your site config, or pass --host=user@box.\n`
  )
  process.exit(1)
}

console.log(`🔌 tunnel host: ${host}  (from ${hostSource})`)

const ps = async (pid: number, what: string): Promise<string> =>
  (await $`ps -p ${pid} -o ${what}=`.nothrow().quiet().text()).trim()

const isTunnelCommand = (command: string): boolean =>
  /tosijs-tunnel|bin\/tunnel(-auto)?\.ts/.test(command)

interface RunningTunnel {
  pid: number
  url?: string
  /** or it is waiting to reconnect */
  open: boolean
  /** the address has been seen to lead to our dev server */
  confirmed: boolean
}

/** What keeps this checkout's tunnel open. */
async function running(): Promise<RunningTunnel[]> {
  const keeper = tunnelHolder(projectRoots, projectName)
  // The record says who; the process says whether that is still what it is.
  if (keeper && isTunnelCommand(await ps(keeper.pid, 'command'))) {
    const { url, confirmed = false } = keeper.tunnel ?? {}
    return [{ pid: keeper.pid, url, open: Boolean(url), confirmed }]
  }
  /*
  One from a version before 1.21.4 is only an ssh. The pattern matches an argv SUBSTRING, so
  anything whose command line holds it does too, an editor with a log open say: only ssh counts.
  */
  const pattern = oldTunnelPattern({
    remotePort: Number(configuredRemotePort ?? derivePort(projectName)),
    localPort: tunnelLocalPort,
    host: host!,
  })
  const out = await $`pgrep -f ${pattern}`.nothrow().quiet().text()
  const found: RunningTunnel[] = []
  for (const pid of out.trim().split('\n').filter(Boolean).map(Number))
    if (/(^|\/)ssh$/.test(await ps(pid, 'comm')))
      found.push({ pid, open: true, confirmed: true })
  return found
}

if (has('devices')) {
  const root = devicesRoot()
  const read =
    await $`ssh -o BatchMode=yes -o ConnectTimeout=10 ${host!} ${`cat ${root}/_devices/registry.tsv 2>/dev/null; echo ${DEVICE_LISTING_SEPARATOR}; cat ${root}/_index/revoked.txt 2>/dev/null; true`}`
      .nothrow()
      .quiet()
  if (read.exitCode !== 0) {
    console.error(
      `\nCould not read the device list on ${host}: ${read.stderr
        .toString()
        .trim()}\n`
    )
    process.exit(1)
  }
  const devices = parseDeviceListing(read.stdout.toString())
  if (!devices.length) {
    console.log(
      '\nNo edit passes issued yet (`tosijs-tunnel --link --global`).\n'
    )
  } else {
    console.log('')
    for (const d of devices)
      console.log(
        `  ${d.id}  ${d.revoked ? 'REVOKED' : 'active '}  ${d.issued}  ${
          d.project
        }${d.label ? `  "${d.label}"` : ''}`
      )
    console.log(
      `\n  Revoke one with \`tosijs-tunnel --revoke=<id>\`. A pass also expires 30 days after it was issued.\n`
    )
  }
  process.exit(0)
}

if (flag('revoke') !== undefined) {
  const id = flag('revoke')!
  if (!DEVICE_ID_PATTERN.test(id)) {
    console.error(
      `\n${JSON.stringify(
        id
      )} is not a device id (ten letters and digits; see --devices).\n`
    )
    process.exit(1)
  }
  const root = devicesRoot()
  const run =
    await $`ssh -o BatchMode=yes -o ConnectTimeout=10 ${host!} ${`mkdir -p ${root}/_index && printf '%s\\n' ${id} >> ${root}/_index/revoked.txt && chmod 644 ${root}/_index/revoked.txt`}`
      .nothrow()
      .quiet()
  if (run.exitCode !== 0) {
    console.error(
      `\nCould not revoke ${id} on ${host}: ${run.stderr.toString().trim()}\n`
    )
    process.exit(1)
  }
  console.log(
    `\n🔒 ${id} revoked. Every workspace stops honouring its edit pass, and ends its edit sessions, within a minute. It keeps the shared view key until you rotate that.\n`
  )
  process.exit(0)
}

if (has('link')) {
  /*
  Ask the dev server over loopback. The previous version ran
  `pgrep -f 'bun bin/dev.ts'` and signalled every match with SIGUSR2 — which never
  matched the documented `bun start` (`bun --watch bin/dev.ts`), so this command was
  simply broken, and DID match `bun bin/dev.ts --build-only`, killing in-flight builds
  because that process exits before the signal handler is registered. Guessing at a
  process by argv substring was the mistake; an HTTP request to a known port is not a
  guess.
  */
  /*
  `--share` asks for the OTHER kind of link: read-only, and long enough to survive being
  texted to someone. Deliberately one flag rather than `--ttl` + `--read-only`, because two
  orthogonal knobs let you build the combination nobody should have — a week-long
  write-capable token sitting in a chat log.
  */
  const share = has('share')
  const shareTtl = flag('share-ttl')
  const ttl = shareTtl ? `&ttl=${encodeURIComponent(shareTtl)}` : ''
  /*
  `--global` asks for a link that also hands over a global credential (see globalLinks): single-use,
  valid five minutes whatever `--share-ttl` says, and the browser keeps every workspace for 30
  days. Opt-in, because it is a different promise
  from the two links above, which are reusable for their window and open this workspace only.
  A share link spent by a chat app's link preview, or one that opens every workspace, would
  break the promise `--share` makes to the person you send it to.
  */
  // A neighbour on the resolved dev port would mint ITS link (#4604, GitHub #254, #5399) —
  // check ownership for BOTH --link --global and --link before talking to localPort.
  const problem = devServerProblem(listenerFacts)
  if (problem) {
    console.error(`\n🛑 No link. ${problem}\n`)
    process.exit(1)
  }
  let url: string
  let short: string | undefined
  if (has('global')) {
    const global = await globalLinks([share ? 'view' : 'edit'])
    for (const note of global.notes) console.log(`note: ${note}`)
    url = global.links[0]?.url ?? ''
    short = global.links[0]?.short
    if (!url) {
      console.error('\nNo single-use global link (see the note above).\n')
      process.exit(1)
    }
  } else {
    url = (await askForLink(share ? `?share=1${ttl}` : '')).url ?? ''
  }
  if (!url) {
    console.error(
      `\nCould not get a link from https://localhost:${localPort}.\n` +
        `  Is \`bun start\` running? (This asks the dev server directly — it does not\n` +
        `  guess at processes.)\n`
    )
    process.exit(1)
  }
  // Wording derived from nothing is wording that goes stale: this said "single-use, 15 min"
  // for a link that has been reusable for five minutes since 1.11.0. The server prints the
  // authoritative version (with the code on its own line); this is the one-line echo.
  /*
  Print the CODE as well as the URL — the docs said so and the bin did not.

  `doc-site-system.md` documents `tosijs-tunnel --link` printing the link and its
  code, with sample output; only the dev server's own banner did. On the device
  this exists for you are not pasting a URL, you are reading characters off one screen and
  typing them on another, so the code is the part that matters.
  */
  const code = new URL(url).searchParams.get('t')
  console.log(
    `\n🔗 ${
      has('global')
        ? `Single-use ${
            share ? 'READ-ONLY ' : ''
          }link (that browser keeps every workspace for 30 days)`
        : share
          ? 'Share link (READ ONLY)'
          : 'Edit link'
    }:\n   ${url}\n` +
      (short ? `   ${short}   (the same link, shorter)\n` : '') +
      (code
        ? `\n   code:  ${groupCode(code)}   (case-insensitive${
            short
              ? `; or open ${new URL(short).host} and type it into the box`
              : ''
          })\n`
        : '')
  )

  /*
  A link nobody can reach is worse than no link.

  `--link` asks the dev server for a token, which succeeds whether or not a tunnel exists — the
  URL is well-formed and the token is real, it just resolves to a 503 from the reverse proxy
  because nothing is listening upstream. Printed with exit 0 and no comment, that is
  indistinguishable from the far side being down, and the reporter lost a chunk of an afternoon
  to the difference (#94).

  Checked AFTER printing, deliberately: the link is still the thing you asked for, and you may
  be about to start the tunnel. What changes is that the output says so and the exit code agrees
  — a script that treats 0 as "a usable link was produced" is now telling the truth.

  `running()` is the same predicate `--status` uses.
  */
  const open = (await running()).filter((tunnel) => tunnel.open)
  if (!open.length) {
    console.error(
      `⚠️  No tunnel is open, so that link will answer 503.\n` +
        `    The token is real — nothing is listening on the far side yet.\n` +
        `    Start one with \`tosijs-tunnel\` (or \`bun run tunnel\`), then use the link.\n`
    )
    process.exit(1)
  }
  if (!open.some((tunnel) => tunnel.confirmed)) {
    console.error(
      `⚠️  The tunnel is open, but its address doesn't lead to this dev server yet, so the link\n` +
        `    won't work until it does. \`tosijs-tunnel --status\` says when.\n`
    )
    process.exit(1)
  }
  process.exit(0)
}

if (has('status')) {
  const tunnels = await running()
  const [tunnel] = tunnels
  if (tunnel) await findPublicUrl()
  console.log(
    tunnel
      ? `tunnel ${tunnel.open ? 'UP' : 'RECONNECTING'} (pid ${tunnels
          .map(({ pid }) => pid)
          .join(', ')}) — ${
          tunnel.url ?? publicUrl ?? `127.0.0.1:${tunnelLocalPort}`
        }${
          tunnel.open && !tunnel.confirmed
            ? "\n  but the address doesn't lead to this dev server yet"
            : ''
        }`
      : 'tunnel down'
  )
  /*
  Always say which ports this would use.

  "tunnel down" alone is unfalsifiable: it looks identical whether the tunnel is really
  down or whether this command is simply looking at the wrong port — which is exactly
  what #39 was (server on PORT+1, bin probing a hard-coded 8788, and the advice naming
  the stale default). Printing the numbers makes a mismatch visible at a glance, and
  gives the consumer smoke lane something real to assert on.
  */
  console.log(
    `  forwards 127.0.0.1:${tunnelLocalPort} → ${host}  (dev server on :${localPort})`
  )
  const problem = explicitLocalPort
    ? null
    : tunnelListenerProblem(listenerFacts)
  if (problem) console.log(`  would refuse to open: ${problem}`)
  process.exit(0)
}

if (has('close')) {
  /*
  Leave a receipt: `killStrayServer` in dev-server.ts set the norm ("reclaiming a port is
  destructive, so the log says exactly which pid/comm").
  */
  const closed: number[] = []
  for (const { pid } of await running()) {
    const command = await ps(pid, 'command')
    try {
      process.kill(pid, 'SIGTERM')
      closed.push(pid)
      console.log(`  SIGTERM → pid ${pid} (${command})`)
      // Gone before we say so, or opening one again at once is refused.
      for (let i = 0; i < 60 && isProcessAlive(pid); i++) await Bun.sleep(50)
    } catch {
      /* already gone between looking and here */
    }
  }
  console.log(
    closed.length ? `closed (pid ${closed.join(', ')})` : 'nothing to close'
  )
  process.exit(0)
}

// Refuse to open a second one: it would take the address from the first, which presents as "my
// edits go to the wrong machine".
const [existing] = await running()
if (existing) {
  await findPublicUrl()
  console.log(
    `Tunnel already ${existing.open ? 'up' : 'reconnecting'} (pid ${existing.pid}). ` +
      `Use --close first, or --status.\n${existing.url ?? publicUrl ?? ''}`
  )
  process.exit(0)
}

/*
Forward only to THIS project's listener.

The probe below asks whether anything answers on the port; it cannot say whose it is. Two
projects on adjacent dev ports share PORT + 1 by construction, and one with no `preview.tunnel`
opens no listener at all, so the probe found a neighbour's server (#4604, GitHub #254). The build
lock is keyed by project and records the listener its dev server bound, or why it could not.
*/
if (explicitLocalPort) {
  console.log(
    `note: --local-port=${tunnelLocalPort} is forwarded as given, without checking that it ` +
      `belongs to this project's dev server.`
  )
} else {
  const problem = tunnelListenerProblem(listenerFacts)
  if (problem) {
    console.error(`\n🛑 Not opening the tunnel. ${problem}\n`)
    process.exit(1)
  }
}

/*
Probe the port the tunnel ACTUALLY forwards to, and refuse rather than warn.

This checked the TLS dev port (`localPort`) while forwarding the plain-HTTP tunnel
listener (`tunnelLocalPort`), so a dev server that was up but had no tunnel listener —
exactly what happens on a published version that predates the two-listener design —
passed the check and then 502'd at the public URL with nothing in the logs. `ssh -R`
cannot catch it either: the REMOTE bind succeeds, so `ExitOnForwardFailure` is silent;
it is the local end that connects to nothing. (Reported from a real adoption:
tosijs-ui#28.)

Fail hard. Forwarding to a closed port is not a degraded mode, it is a guaranteed 502,
and a loud local error beats a mystery at the far end.
*/
const tunnelUp =
  await $`curl -s --max-time 4 -o /dev/null http://127.0.0.1:${tunnelLocalPort}/`
    .nothrow()
    .quiet()
if (tunnelUp.exitCode !== 0) {
  console.error(
    `\n🛑 Nothing is listening on http://127.0.0.1:${tunnelLocalPort} — the port this\n` +
      `   tunnel forwards to. Opening it anyway would give you a 502 at ${
        publicUrl ?? 'the public URL'
      }\n` +
      `   with a healthy-looking dev server locally.\n\n` +
      `   Check that:\n` +
      `     • \`bun start\` is running, and\n` +
      `     • your site config sets \`preview.tunnel.localPort\` (defaults to PORT + 1), and\n` +
      `     • your installed tosijs-ui is new enough to bind a tunnel listener —\n` +
      `       versions before 1.9.0-beta.3 served only one TLS port and had no such listener.\n`
  )
  process.exit(1)
}

const held = holdTunnel(lockRoot)
if (!held.ok) {
  console.log(
    `Tunnel already up (pid ${held.holder?.pid}): it has just been opened.`
  )
  process.exit(0)
}
process.on('exit', held.release)
noteTunnel(lockRoot, projectName)

const closing = new AbortController()
process.on('SIGINT', () => closing.abort())
process.on('SIGTERM', () => closing.abort())

process.exit(
  await keepTunnelOpen({
    host,
    root: devicesRoot(),
    projectName,
    /*
    Read again whenever it is needed: a dev server can restart on another port, and what has the
    old one by then is not ours to publish (1.21.4 review).
    */
    server: () => {
      if (explicitLocalPort) return { port: tunnelLocalPort }
      // Of this project only: another one's, in the folder this was started in, isn't it.
      const now = findProjectHolder([lockRoot], undefined, projectName).holder
      return now?.role === 'dev-server' && now.tunnel && !now.tunnel.error
        ? now.tunnel
        : null
    },
    url: publicUrl,
    remotePort: configuredRemotePort ? Number(configuredRemotePort) : undefined,
    staticUrl: preview?.url,
    signal: closing.signal,
    onChange: (url, confirmed) =>
      noteTunnel(lockRoot, projectName, url, confirmed),
    onUp: async (url) => {
      publicUrl = url
      console.log(`\n🔌 ${url} is this dev server`)
      for (const line of startLinkLines(await globalLinks())) console.log(line)
      console.log(`   Ctrl-C to close.\n`)
    },
  })
)
