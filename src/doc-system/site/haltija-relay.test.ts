import { test, expect, describe } from 'bun:test'
import {
  haltijaRelayHandlers,
  haltijaWanted,
  RELAY_QUEUE_MAX_BYTES,
  type RelayUpstream,
} from './haltija-relay'

test('the channel starts when the config or HALTIJA_DEV asks for it, and for nothing else', () => {
  for (const config of [true, 'tunnel'] as const) {
    expect(haltijaWanted(config, {})).toBe(true)
    expect(haltijaWanted(config, { HALTIJA_DEV: '' })).toBe(true)
    expect(haltijaWanted(config, { CI: '1' })).toBe(false)
    for (const no of ['0', 'false', 'off', 'none', 'disabled'])
      expect(haltijaWanted(config, { HALTIJA_DEV: no }), no).toBe(false)
  }
  for (const config of [undefined, false]) {
    expect(haltijaWanted(config, {})).toBe(false)
    for (const yes of ['1', 'true', 'yes'])
      expect(haltijaWanted(config, { HALTIJA_DEV: yes }), yes).toBe(true)
    // Its port answers the network, so a word nobody knows doesn't open it.
    for (const no of ['0', 'none', 'disabled', 'n', 'tunnel'])
      expect(haltijaWanted(config, { HALTIJA_DEV: no }), no).toBe(false)
    expect(haltijaWanted(config, { HALTIJA_DEV: '1', CI: 'true' })).toBe(false)
  }
})

// #5409: the relay's queue is bounded and a failing upstream send closes the page's socket.
const fakeUpstream = (failSends = false) => {
  const sent: unknown[] = []
  const upstream: RelayUpstream = {
    send(frame) {
      if (failSends) throw new Error('socket is not open')
      sent.push(frame)
    },
    close() {},
    onopen: null,
    onmessage: null,
    onclose: null,
    onerror: null,
  }
  return { upstream, sent }
}
const fakeClient = () => {
  const closed: Array<[number | undefined, string | undefined]> = []
  return {
    client: {
      send() {},
      close: (c?: number, r?: string) => void closed.push([c, r]),
    },
    closed,
  }
}

describe('the haltija relay (#5409)', () => {
  test('frames sent before the channel opens go up in order once it does', () => {
    const { upstream, sent } = fakeUpstream()
    const relay = haltijaRelayHandlers(() => upstream)
    const { client } = fakeClient()
    relay.open(client)
    relay.message(client, 'hello')
    relay.message(client, 'world')
    expect(sent).toEqual([])
    upstream.onopen!()
    relay.message(client, 'after')
    expect(sent).toEqual(['hello', 'world', 'after'])
  })

  test('a page that sends too much before the channel opens is closed, not queued without end', () => {
    const { upstream, sent } = fakeUpstream()
    const relay = haltijaRelayHandlers(() => upstream)
    const { client, closed } = fakeClient()
    relay.open(client)
    const chunk = 'x'.repeat(64 * 1024)
    for (let i = 0; i * chunk.length <= RELAY_QUEUE_MAX_BYTES; i++) {
      relay.message(client, chunk)
    }
    expect(closed.map(([code]) => code)).toEqual([1009])
    upstream.onopen!()
    expect(sent).toEqual([])
  })

  test('an upstream that refuses a frame closes the page, and the handler does not throw', () => {
    const { upstream } = fakeUpstream(true)
    const relay = haltijaRelayHandlers(() => upstream)
    const { client, closed } = fakeClient()
    relay.open(client)
    relay.message(client, 'queued')
    expect(() => upstream.onopen!()).not.toThrow()
    expect(closed.map(([code]) => code)).toEqual([1011])
    expect(() => relay.message(client, 'later')).not.toThrow()
  })
})
