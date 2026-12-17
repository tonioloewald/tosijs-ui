import { test, expect, describe } from 'bun:test'
import { runtimeReachable, classifyReach } from './audit-reach.js'

/*
#56: severity alone decides whether a build fails, so a HIGH in a webpack plugin blocks as hard
as a HIGH in the HTTP client. Reported from an app monorepo with 18 high/critical advisories, of
which the runtime-reachable subset was a small fraction.

Every test below also pins the CONSERVATIVE direction: when the walk cannot tell, the answer is
`runtime`. A security finding silently downgraded is the one outcome worth engineering against.
*/
describe('runtimeReachable (#56)', () => {
  // each installed package's own dependencies, as its manifest has them
  const tree: Record<string, Record<string, string>> = {
    'http-client': { 'parse-url': '1' },
    'parse-url': {},
    webpack: { 'enhanced-resolve': '1' },
    'enhanced-resolve': {},
    tosijs: {},
  }
  const manifest = (deps: Record<string, string> | undefined) =>
    deps ? { dependencies: deps } : undefined
  const depsOf = (p: string) => manifest(tree[p])

  test('a runtime dep and its transitive deps are runtime', () => {
    const r = runtimeReachable({ dependencies: { 'http-client': '1' } }, depsOf)
    expect(classifyReach('http-client', r)).toBe('runtime')
    expect(classifyReach('parse-url', r)).toBe('runtime')
  })

  test('a devDependency and its subtree are build-only', () => {
    const r = runtimeReachable({ devDependencies: { webpack: '1' } }, depsOf)
    expect(classifyReach('webpack', r)).toBe('build-only')
    expect(classifyReach('enhanced-resolve', r)).toBe('build-only')
  })

  test('PEER dependencies count as runtime — they end up in the consumer app', () => {
    // tosijs is a peer here; an advisory against it reaches production, just not ours.
    const r = runtimeReachable({ peerDependencies: { tosijs: '^1' } }, depsOf)
    expect(classifyReach('tosijs', r)).toBe('runtime')
  })

  test('optionalDependencies count as runtime', () => {
    const r = runtimeReachable(
      { optionalDependencies: { 'parse-url': '1' } },
      depsOf
    )
    expect(classifyReach('parse-url', r)).toBe('runtime')
  })

  test('a package reachable BOTH ways is runtime — the worse case wins', () => {
    const r = runtimeReachable(
      {
        dependencies: { 'http-client': '1' },
        devDependencies: { webpack: '1' },
      },
      (p) => manifest(p === 'webpack' ? { 'parse-url': '1' } : tree[p])
    )
    expect(classifyReach('parse-url', r)).toBe('runtime')
  })

  test('an UNRESOLVABLE package is runtime, not build-only', () => {
    // A partial install must not silently downgrade a finding.
    const r = runtimeReachable(
      { dependencies: { mystery: '1' } },
      () => undefined
    )
    expect(classifyReach('mystery', r)).toBe('runtime')
  })

  test('a dependency cycle terminates', () => {
    const cyclic = (p: string) => manifest(p === 'a' ? { b: '1' } : { a: '1' })
    const r = runtimeReachable({ dependencies: { a: '1' } }, cyclic)
    expect(classifyReach('a', r)).toBe('runtime')
    expect(classifyReach('b', r)).toBe('runtime')
  })

  test("a runtime package's optional and peer dependencies are followed too (#5406)", () => {
    const r = runtimeReachable({ dependencies: { app: '1' } }, (p) =>
      p === 'app'
        ? {
            optionalDependencies: { native: '1' },
            peerDependencies: { react: '1' },
          }
        : {}
    )
    expect(r.complete).toBe(true)
    expect(classifyReach('native', r)).toBe('runtime')
    expect(classifyReach('react', r)).toBe('runtime')
  })

  test('a regular dependency the walk cannot find makes everything runtime (#5406)', () => {
    // what is under it is unknown, and an unknown subtree must not excuse anything
    const r = runtimeReachable(
      { dependencies: { app: '1' }, devDependencies: { webpack: '1' } },
      (p) => (p === 'app' ? { dependencies: { hidden: '1' } } : undefined)
    )
    expect(r.complete).toBe(false)
    expect(classifyReach('webpack', r)).toBe('runtime')
    expect(classifyReach('whatever-hidden-pulls-in', r)).toBe('runtime')
  })

  test('a missing optional or peer dependency is not installed, so it hides nothing', () => {
    const r = runtimeReachable(
      {
        dependencies: { app: '1' },
        optionalDependencies: { gone: '1' },
        peerDependencies: { provided: '1' },
        devDependencies: { webpack: '1' },
      },
      (p) => (p === 'app' || p === 'webpack' ? {} : undefined)
    )
    expect(r.complete).toBe(true)
    expect(classifyReach('webpack', r)).toBe('build-only')
  })

  test('nothing declared means nothing is runtime', () => {
    expect(classifyReach('anything', runtimeReachable({}, depsOf))).toBe(
      'build-only'
    )
  })
})
