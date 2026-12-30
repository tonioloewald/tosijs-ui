/*
The tunnel a dev server opens for itself (src/doc-system/site/auto-tunnel.ts), in a process of its
own: ssh, the box and their waits stay out of a server that lives for days, and it ends when that
server does, however it ends.

Not a command: the dev server hands it what it needs in TOSIJS_TUNNEL.
*/

import { holdTunnel, keepTunnelOpen, noteTunnel } from './open-tunnel.ts'
import {
  runOpened,
  TUNNEL_NOT_OURS,
} from '../dist/doc-system/site/auto-tunnel.js'
import type { TunnelFacts } from '../dist/doc-system/site/auto-tunnel.js'
import { previewRootFor } from './resolve-site-config.ts'

if (!process.env.TOSIJS_TUNNEL || !process.send) {
  console.error(
    'This is part of the dev server. To open a tunnel: tosijs-tunnel'
  )
  process.exit(1)
}
const facts = JSON.parse(process.env.TOSIJS_TUNNEL) as TunnelFacts

const closing = new AbortController()
const close = () => {
  closing.abort()
  // Whatever is still waiting for the box waits for nobody.
  setTimeout(() => process.exit(0), 2000)
}
process.on('disconnect', close)
process.on('SIGINT', close)
process.on('SIGTERM', close)

// The one from before a restart may be on its way out.
let held = holdTunnel(facts.checkout)
for (let i = 0; i < 20 && !held.ok && !closing.signal.aborted; i++) {
  await Bun.sleep(500)
  held = holdTunnel(facts.checkout)
}
if (!held.ok) {
  console.log(
    `The tunnel is open already (pid ${held.holder?.pid}), by \`tosijs-tunnel\` or another dev server here.`
  )
  process.exit(TUNNEL_NOT_OURS)
}
process.on('exit', held.release)
noteTunnel(facts.checkout, facts.projectName)

const code = await keepTunnelOpen({
  ...facts,
  server: () => facts.server,
  root: previewRootFor(
    facts.path ?? '/srv/preview/placeholder',
    facts.caddySitesDir
  ),
  auto: true,
  signal: closing.signal,
  onChange: (url, confirmed) =>
    noteTunnel(facts.checkout, facts.projectName, url, confirmed),
  onUp: (url) => {
    process.send!({ url })
    void runOpened(facts.opened, facts.projectName, url).then((problem) => {
      if (problem) console.warn(`⚠️  PREVIEW_TUNNEL_OPENED: ${problem}`)
    })
  },
})
process.exit(code)
