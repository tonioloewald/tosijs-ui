/*
Runs `browserTest`s in a page. `bundle.ts` puts this first in the bundle, then every file that
has one, with that file's `import.meta.inlineTest` made into a call that names the file.
*/

import { expect } from '../live-example/test-harness.js'
import type { InlineTestResult } from './browser.js'

type Fn = () => void | Promise<void>

interface Group {
  name: string
  items: Array<Group | { name: string; fn: Fn }>
  beforeAll: Fn[]
  beforeEach: Fn[]
  afterEach: Fn[]
  afterAll: Fn[]
}

const group = (name: string): Group => ({
  name,
  items: [],
  beforeAll: [],
  beforeEach: [],
  afterEach: [],
  afterAll: [],
})

const TIMEOUT = 5000

// `test`, and all that hangs off it, does nothing here: `bun test` runs those.
const ignored: any = new Proxy(() => ignored, {
  get: (_, key) =>
    typeof key === 'symbol' || key === 'then' ? undefined : ignored,
})

const files = new Map<string, { root: Group; api: unknown }>()

export function inlineTestOf(name: string): unknown {
  const known = files.get(name)
  if (known) return known.api
  const root = group(name)
  let current = root
  const hook =
    (when: 'beforeAll' | 'beforeEach' | 'afterEach' | 'afterAll') => (fn: Fn) =>
      void current[when].push(fn)
  const api = {
    test: ignored,
    expect,
    browserTest: (test: string, fn: Fn) =>
      void current.items.push({ name: test, fn }),
    describe(title: string, body: () => void) {
      const outer = current
      current = group(title)
      outer.items.push(current)
      body()
      current = outer
    },
    beforeAll: hook('beforeAll'),
    beforeEach: hook('beforeEach'),
    afterEach: hook('afterEach'),
    afterAll: hook('afterAll'),
  }
  files.set(name, { root, api })
  return api
}

async function attempt(fns: Fn[]): Promise<string | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      (async () => {
        for (const fn of fns) await fn()
      })(),
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`took more than ${TIMEOUT} ms`)),
          TIMEOUT
        )
      }),
    ])
    return undefined
  } catch (error) {
    return String((error as Error)?.message ?? error)
  } finally {
    clearTimeout(timer)
  }
}

/** One at a time: they share the page, its focus and its layout. */
export async function runGroups(): Promise<InlineTestResult[]> {
  const results: InlineTestResult[] = []

  const run = async (
    { name, items, ...hooks }: Group,
    above: { path: string; before: Fn[]; after: Fn[] }
  ): Promise<void> => {
    const hasTests = (inside: Group): boolean =>
      inside.items.some((item) => 'fn' in item || hasTests(item))
    if (!items.some((item) => 'fn' in item || hasTests(item))) return

    const at = above.path ? `${above.path} > ${name}` : name
    const before = [...above.before, ...hooks.beforeEach]
    const after = [...hooks.afterEach, ...above.after]
    const failedSetup = await attempt(hooks.beforeAll)
    if (failedSetup !== undefined)
      results.push({ name: `${at} > beforeAll`, error: failedSetup })
    for (const item of items) {
      if (!('fn' in item)) {
        await run(item, { path: at, before, after })
        continue
      }
      const error = await attempt([...before, item.fn])
      const failedCleanup = await attempt(after)
      results.push({
        name: `${at} > ${item.name}`,
        error: error ?? failedCleanup,
      })
    }
    const failedTeardown = await attempt(hooks.afterAll)
    if (failedTeardown !== undefined)
      results.push({ name: `${at} > afterAll`, error: failedTeardown })
  }

  for (const { root } of files.values())
    await run(root, { path: '', before: [], after: [] })
  return results
}
