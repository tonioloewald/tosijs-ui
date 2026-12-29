/*
Is the port `tosijs-tunnel` is about to forward THIS project's tunnel listener?

The bin used to probe `http://127.0.0.1:<PORT + 1>/` and forward if anything answered. Two
projects on adjacent dev ports collide there by construction: on 2026-12-02 one project (dev
server on 8046) had no `preview.tunnel` block, so its dev server opened no listener at all, while
a neighbour's dev server held 8047. The probe failed only because the neighbour speaks TLS on
8047; one answering plain HTTP there would have been published under the first project's
hostname (board #4604; GitHub #254 is the same class, seen from tjs-lang against this repo's
8788).

A probe cannot tell whose listener answers. The build lock can: it is keyed by project root, the
dev server holds it for its whole session, and it now records the tunnel listener it bound, or
why it could not. Forward only to a port a live holder vouches for.

DOM-free and I/O-free, so every case is a unit test; the bin passes in what it read.
*/

import { createHash } from 'crypto'
import { currentHolder, lockPathFor, type LockHolder } from './build-lock.js'

/**
 * What a dev server answers when `/__alive?reach=<nonce>` asks which one it is: something only
 * the server with this id can say, and nobody can repeat, since each asker brings a nonce of its
 * own. Servers before 1.21.4 answer any question there with an empty 204.
 */
export const reachAnswer = (id: string, nonce: string): string =>
  createHash('sha256').update(`${id} ${nonce}`).digest('hex')

export interface TunnelListenerFacts {
  /** this project's lock holder, or null when nothing live holds it */
  holder: LockHolder | null
  /** where the lock was looked up, for the message */
  root: string
  /** the dev port the bin resolved (it asks this port for links) */
  devPort: number
  /** the loopback port the bin would forward */
  tunnelLocalPort: number
  /** the site config has a `preview.tunnel` block (the dev server opens a listener only then) */
  hasTunnelConfig: boolean
}

/**
 * The first live holder among `roots` (the config's directory, then the cwd), or null. One that says
 * it is another project's is passed over: with `--config` for a project elsewhere, the cwd's own
 * dev server isn't the one that was asked for.
 */
export function findProjectHolder(
  roots: string[],
  lookup: (root: string) => LockHolder | null = currentHolder,
  projectName?: string
): { holder: LockHolder | null; root: string } {
  for (const root of roots) {
    const holder = lookup(root)
    const project = holder?.tunnel?.project
    if (holder && (!project || !projectName || project === projectName))
      return { holder, root }
  }
  return { holder: null, root: roots[0] ?? '.' }
}

/**
 * Why asking `devPort` would not reach this project's dev server, or null when it would.
 * `--link` asks the dev server for a token, so a neighbour on that port would mint ITS link.
 */
export function devServerProblem(
  facts: Pick<TunnelListenerFacts, 'holder' | 'root' | 'devPort'>
): string | null {
  const { holder, root, devPort } = facts
  if (!holder)
    return (
      `This project's dev server is not running: nothing holds the build lock for ${root}.\n` +
      `   Start it with \`bun start\`. (The lock is ${lockPathFor(root)}; a server started\n` +
      `   in another directory, or with another TMPDIR, keeps its lock elsewhere.)`
    )
  if (holder.role !== 'dev-server')
    return (
      `A build (pid ${holder.pid}) holds ${root}, not a dev server.\n` +
      `   Start one with \`bun start\` when it finishes.`
    )
  if (holder.port !== undefined && holder.port !== devPort)
    return (
      `This project's dev server (pid ${holder.pid}) is on :${holder.port}, but this would ` +
      `ask :${devPort}, which is not it.\n` +
      `   Run with PORT=${holder.port} (or --port=${holder.port}).`
    )
  return null
}

/**
 * Why forwarding `tunnelLocalPort` would not reach this project's tunnel listener, or null when
 * it would. The bin refuses on any answer but null, unless `--local-port` names the port
 * explicitly (a site served by something other than `devServer`, GitHub #254).
 */
export function tunnelListenerProblem(
  facts: TunnelListenerFacts
): string | null {
  const { holder, tunnelLocalPort } = facts
  if (!facts.hasTunnelConfig)
    return (
      `This site config has no \`preview.tunnel\` block, so its dev server opens no tunnel\n` +
      `   listener, and whatever answers on 127.0.0.1:${tunnelLocalPort} is not this project.\n` +
      `   Add \`preview: { tunnel: {} }\` to the site config (with \`localPort\` when PORT + 1 is\n` +
      `   taken on this machine), then restart \`bun start\`.`
    )
  const dev = devServerProblem(facts)
  if (dev) return dev
  const tunnel = holder!.tunnel
  if (!tunnel)
    return (
      `This project's dev server (pid ${holder!.pid}) recorded no tunnel listener.\n` +
      `   Restart \`bun start\`: a server started before this check existed records none, and\n` +
      `   one started with DEV_NO_TUNNEL opens none.`
    )
  if (tunnel.error)
    return (
      `This project's dev server (pid ${holder!.pid}) could not bind its tunnel listener on\n` +
      `   127.0.0.1:${tunnel.port} (${tunnel.error}).\n` +
      `   Another process holds that port. Free it, or change \`preview.tunnel.localPort\`,\n` +
      `   and restart \`bun start\`.`
    )
  return null
}
