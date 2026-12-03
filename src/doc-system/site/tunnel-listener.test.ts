import { describe, expect, test } from 'bun:test'
import type { LockHolder } from './build-lock'
import {
  devServerProblem,
  findProjectHolder,
  tunnelListenerProblem,
  type TunnelListenerFacts,
} from './tunnel-listener'

const devServer = (over: Partial<LockHolder> = {}): LockHolder => ({
  pid: 4242,
  role: 'dev-server',
  startedAt: 1,
  root: '/proj',
  port: 8046,
  tunnel: { port: 8047 },
  ...over,
})

const facts = (
  over: Partial<TunnelListenerFacts> = {}
): TunnelListenerFacts => ({
  holder: devServer(),
  root: '/proj',
  devPort: 8046,
  tunnelLocalPort: 8047,
  hasTunnelConfig: true,
  ...over,
})

/*
Board #4604: one project's dev server on 8046 with no `preview.tunnel` (so no listener), and a
neighbour's dev server on 8047. The old probe forwarded to anything that answered on 8047.
*/
describe('tunnelListenerProblem (#4604, GitHub #254)', () => {
  test('a live dev server that bound the port it would forward: no problem', () => {
    expect(tunnelListenerProblem(facts())).toBe(null)
  })

  test('no preview.tunnel: refuses, whoever answers on the port', () => {
    // The reported case. The holder is irrelevant: the dev server never opens a listener.
    const problem = tunnelListenerProblem(
      facts({
        hasTunnelConfig: false,
        holder: devServer({ tunnel: undefined }),
      })
    )
    expect(problem).toContain('no `preview.tunnel` block')
    expect(problem).toContain('127.0.0.1:8047 is not this project')
  })

  test('no dev server running for this project: refuses, naming where it looked', () => {
    const problem = tunnelListenerProblem(facts({ holder: null }))
    expect(problem).toContain('not running')
    expect(problem).toContain('/proj')
  })

  test('a build, not a dev server, holds the lock: refuses', () => {
    expect(
      tunnelListenerProblem(facts({ holder: devServer({ role: 'build' }) }))
    ).toContain('not a dev server')
  })

  test('the bind failed: refuses with the reason the dev server recorded', () => {
    const problem = tunnelListenerProblem(
      facts({
        holder: devServer({ tunnel: { port: 8047, error: 'EADDRINUSE' } }),
      })
    )
    expect(problem).toContain('could not bind')
    expect(problem).toContain('EADDRINUSE')
    expect(problem).toContain('preview.tunnel.localPort')
  })

  test('a dev server that recorded no listener (started before this check): refuses', () => {
    expect(
      tunnelListenerProblem(facts({ holder: devServer({ tunnel: undefined }) }))
    ).toContain('recorded no tunnel listener')
  })

  test('the listener is on another port than the one this would forward: refuses', () => {
    const problem = tunnelListenerProblem(
      facts({ holder: devServer({ tunnel: { port: 8146 } }) })
    )
    expect(problem).toContain('127.0.0.1:8146')
    expect(problem).toContain('--local-port=8146')
  })

  test('the dev server is on another port than the bin resolved: refuses', () => {
    // A neighbour on the resolved dev port would mint the links (`--link` asks it).
    expect(
      tunnelListenerProblem(facts({ holder: devServer({ port: 8030 }) }))
    ).toContain('is on :8030')
  })
})

describe('devServerProblem', () => {
  test('this project’s dev server on the resolved port: no problem', () => {
    expect(devServerProblem(facts())).toBe(null)
  })
  test('another dev port, or none: refuses', () => {
    expect(devServerProblem(facts({ devPort: 8047 }))).toContain('PORT=8046')
    expect(devServerProblem(facts({ holder: null }))).toContain('bun start')
  })
  test('a holder that predates the port field is not refused for it', () => {
    expect(
      devServerProblem(facts({ holder: devServer({ port: undefined }) }))
    ).toBe(null)
  })
})

describe('findProjectHolder', () => {
  test('takes the first root with a live holder, and says which', () => {
    const held = devServer({ root: '/b' })
    const found = findProjectHolder(['/a', '/b'], (root) =>
      root === '/b' ? held : null
    )
    expect(found).toEqual({ holder: held, root: '/b' })
  })
  test('none: null, reporting the first root', () => {
    expect(findProjectHolder(['/a', '/b'], () => null)).toEqual({
      holder: null,
      root: '/a',
    })
  })
})
