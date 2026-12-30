/*
The dev server's WebSocket relay between a page and haltija's local channel (`haltijaDev`).

A page's socket opens, the relay opens one upstream, and frames pass both ways. Frames the page
sends before the upstream is open wait in a queue. Its own module so it can be tested with a fake
upstream: inline in dev-server.ts, the queue had no bound and a send on an upstream that had just
failed threw out of the handler (#5409).
*/

import { envOpens, inCI } from './env-flags.js'

/**
 * Whether this server starts the channel, by which an agent drives the page: what the config says,
 * unless `HALTIJA_DEV` says otherwise. Never in CI, where there is no agent at the other end.
 */
export function haltijaWanted(
  config: boolean | 'tunnel' | undefined,
  env: Record<string, string | undefined>
): boolean {
  if (inCI(env)) return false
  return envOpens(env.HALTIJA_DEV) ?? (config === true || config === 'tunnel')
}

/** What the relay needs of the upstream socket: the browser WebSocket's surface. */
export interface RelayUpstream {
  send(frame: string | Uint8Array<ArrayBuffer>): void
  close(): void
  onopen: (() => void) | null
  onmessage: ((event: { data: unknown }) => void) | null
  onclose: (() => void) | null
  onerror: (() => void) | null
}

/** What the relay needs of the page's socket (Bun's ServerWebSocket). */
export interface RelayClient {
  send(data: any): void
  close(code?: number, reason?: string): void
}

/**
 * How much a page may send before haltija's channel answers. Haltija's handshake is a few
 * hundred bytes; a page that queues a megabyte is looping, and the dev server lives for days.
 */
export const RELAY_QUEUE_MAX_BYTES = 1024 * 1024

const sizeOf = (frame: string | Uint8Array<ArrayBuffer>): number =>
  typeof frame === 'string' ? Buffer.byteLength(frame) : frame.byteLength

interface RelayState {
  upstream: RelayUpstream
  queue: (string | Uint8Array<ArrayBuffer>)[]
  queued: number
  ready: boolean
}

/** Bun `websocket` handlers that relay each page socket to its own upstream from `connect`. */
export function haltijaRelayHandlers(
  connect: () => RelayUpstream,
  onUnreachable: () => void = () => {}
) {
  // Weak, so a socket whose close never arrives is not kept for the life of the server.
  const sockets = new WeakMap<RelayClient, RelayState>()
  const quietly = (fn: () => void): void => {
    try {
      fn()
    } catch {
      /* already gone */
    }
  }
  // An upstream that won't take a frame: close the page's side, and close() tidies the rest.
  const send = (
    ws: RelayClient,
    state: RelayState,
    frame: string | Uint8Array<ArrayBuffer>
  ) => {
    try {
      state.upstream.send(frame)
      return true
    } catch {
      quietly(() => ws.close(1011, 'haltija channel unavailable'))
      return false
    }
  }

  return {
    open(ws: RelayClient) {
      const upstream = connect()
      const state: RelayState = { upstream, queue: [], queued: 0, ready: false }
      sockets.set(ws, state)
      upstream.onopen = () => {
        state.ready = true
        for (const frame of state.queue) if (!send(ws, state, frame)) break
        state.queue.length = 0
        state.queued = 0
      }
      upstream.onmessage = (event) => {
        // The device went away mid-frame; close() will tidy up.
        quietly(() => ws.send(event.data))
      }
      upstream.onclose = () => quietly(() => ws.close())
      upstream.onerror = () => {
        onUnreachable()
        quietly(() => ws.close())
      }
    },
    message(ws: RelayClient, message: string | Uint8Array<ArrayBuffer>) {
      const state = sockets.get(ws)
      if (!state) return
      if (state.ready) {
        send(ws, state, message)
        return
      }
      state.queued += sizeOf(message)
      if (state.queued > RELAY_QUEUE_MAX_BYTES) {
        state.queue.length = 0
        quietly(() =>
          ws.close(1009, 'too much sent before the haltija channel opened')
        )
        return
      }
      state.queue.push(message)
    },
    close(ws: RelayClient) {
      const state = sockets.get(ws)
      if (!state) return
      sockets.delete(ws)
      quietly(() => state.upstream.close())
    },
  }
}
