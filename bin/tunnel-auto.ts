/*
The tunnel a dev server opens for itself (src/doc-system/site/auto-tunnel.ts), in a process of its
own: ssh, the box and their waits stay out of a server that lives for days, and it ends when that
server does, however it ends.

Not a command: the dev server hands it what it needs in TOSIJS_TUNNEL.
*/

import { keepTunnelOpen } from './open-tunnel.ts'
import { runOpened } from '../dist/doc-system/site/auto-tunnel.js'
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
const close = () => closing.abort()
process.on('disconnect', close)
process.on('SIGINT', close)
process.on('SIGTERM', close)

const code = await keepTunnelOpen({
  ...facts,
  root: previewRootFor(
    facts.path ?? '/srv/preview/placeholder',
    facts.caddySitesDir
  ),
  auto: true,
  signal: closing.signal,
  onUp: async (url) => {
    process.send!({ url })
    const problem = await runOpened(facts.opened, facts.projectName, url)
    if (problem) console.warn(`⚠️  PREVIEW_TUNNEL_OPENED: ${problem}`)
  },
})
process.exit(code)
