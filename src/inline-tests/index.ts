/*
Runs inline tests under `bun test` (#5963). `docs/inline-tests.md` is the guide.

This one module is both the preload and the collector, because they have to share what they know.
Bun keeps one copy of each module for the whole run, so a file's guard is evaluated once, by
whichever test file imports it first, and that is usually an ordinary test and not the collector.
So the preload is there before any of them, writes down what each file's guard asks for, and the
collector registers it later, whoever loaded the file.
*/

import * as bun from 'bun:test'
import { readFileSync, realpathSync } from 'fs'
import * as path from 'path'
import type { PluginBuilder } from 'bun'
import { inlineExamples, withExamplesRun } from './examples.js'
import { guardIn, isValid, loaderOf, sourceFiles } from './files.js'
import { testOnlyImports, warnOfCosts } from './imports.js'
import type { TestOnlyImport } from './imports.js'

type BunTest = typeof import('bun:test')

/** What `import.meta.inlineTest` is while the tests run. Anywhere else it is undefined. */
export type InlineTest = Pick<
  BunTest,
  | 'test'
  | 'describe'
  | 'expect'
  | 'beforeAll'
  | 'beforeEach'
  | 'afterAll'
  | 'afterEach'
> & {
  /** A test that needs a real browser: `tosijs-ui/inline-tests/browser` runs it, `bun test` skips it. */
  browserTest: (name: string, fn: () => void | Promise<void>) => void
}

declare global {
  interface ImportMeta {
    readonly inlineTest?: InlineTest
  }
}

const SETUP = `[define]
"import.meta.inlineTest" = "globalThis.__inlineTest"

[test]
preload = ["tosijs-ui/inline-tests"]`

/*
── What each file asks for ─────────────────────────────────────────────────────────────────────

`test(…)` inside a guard is written down, not registered: the file may have been loaded by an
ordinary test, and its tests would land in that one's results. Once the collector replays them
they are live, so a `test` inside a `describe` goes straight to Bun.
*/

interface FileTests {
  api: InlineTest
  examples: number
  replay: () => void
}

const files = new Map<string, FileTests>()

type Bound = [fn: any, self: unknown]

function testsOf(file: string): FileTests {
  const known = files.get(file)
  if (known) return known

  let live = false
  const calls: Array<() => unknown> = []

  // Stands in for one of Bun's functions, and for whatever hangs off it: `test.skip`, `test.each(…)`.
  const later = (bound: () => Bound): any =>
    new Proxy(() => undefined, {
      get(_, key) {
        // A `then` would make it a promise that never settles.
        if (typeof key === 'symbol' || key === 'then') return undefined
        return later(() => {
          const [fn] = bound()
          return [fn[key], fn]
        })
      },
      apply(_, __, args) {
        let done = false
        let result: unknown
        const call = () => {
          if (!done) {
            done = true
            const [fn, self] = bound()
            result = Reflect.apply(fn, self, args)
          }
          return result
        }
        if (live) return call()
        calls.push(call)
        return later(() => [call(), undefined])
      },
    })

  const tests: FileTests = {
    examples: 0,
    api: {
      test: later(() => [bun.test, undefined]),
      describe: later(() => [bun.describe, undefined]),
      beforeAll: later(() => [bun.beforeAll, undefined]),
      beforeEach: later(() => [bun.beforeEach, undefined]),
      afterAll: later(() => [bun.afterAll, undefined]),
      afterEach: later(() => [bun.afterEach, undefined]),
      expect: bun.expect,
      browserTest: (name, fn) =>
        tests.api.test.skip(`${name} (needs a browser)`, fn),
    },
    replay() {
      live = true
      for (const call of calls.splice(0)) call()
    },
  }
  // What `withExamplesRun` calls. Not in the type: it is not for anyone to write by hand.
  Object.assign(tests.api, {
    example(
      call: string,
      line: number,
      actual?: () => Promise<unknown>,
      expected?: () => unknown
    ) {
      tests.examples += 1
      tests.api.test(`${call} (line ${line})`, async () => {
        if (!actual || !expected)
          throw new Error(
            `the @example on line ${line} isn't an expression: ${call}`
          )
        bun.expect(await actual()).toEqual(expected())
      })
    },
  })
  files.set(file, tests)
  return tests
}

/** The file whose code read `import.meta.inlineTest`: the frame above the getter's own. */
function callerFile(stack: string): string {
  const frame = (stack.split('\n')[2] ?? '').trim()
  const place = frame.replace(/^at /, '').replace(/(?::\d+){1,2}\)?$/, '')
  // `name (path` when the frame is in a function.
  return frame.endsWith(')') ? place.slice(place.indexOf(' (') + 2) : place
}

Object.defineProperty(globalThis, '__inlineTest', {
  configurable: true,
  get: () => testsOf(callerFile(new Error().stack ?? '')).api,
})

// Whether the define in bunfig.toml is there: it reaches this file as it reaches every other.
if (import.meta.inlineTest === undefined) {
  throw new Error(
    `Inline tests would never run: bunfig.toml has to say what import.meta.inlineTest is.\n\n${SETUP}\n`
  )
}

/*
The files with examples are given to Bun with those examples run at the end. Only they are:
a loader for every .ts file would get in the way of any other plugin the project has.
*/
const withExamples = sourceFiles(realpathSync(process.cwd())).filter(
  (file) => inlineExamples(readFileSync(file, 'utf8')).length
)
if (withExamples.length) {
  const paths = withExamples.map((file) =>
    file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  )
  Bun.plugin({
    name: 'inline-examples',
    setup(build: PluginBuilder) {
      build.onLoad(
        { filter: new RegExp(`^(?:${paths.join('|')})$`) },
        ({ path: file }) => ({
          contents: withExamplesRun(readFileSync(file, 'utf8'), isValid),
          loader: loaderOf(file),
        })
      )
    },
  })
}

/**
 * Run every inline test and one-line example in these folders (default `src`). Await it at the
 * top of one test file, and `bun test` finds the rest.
 */
export async function collectInlineTests(
  folders: string | string[] = 'src'
): Promise<void> {
  const root = realpathSync(process.cwd())
  const sources = [folders]
    .flat()
    .flatMap((folder) => sourceFiles(realpathSync(path.resolve(root, folder))))
  const testOnly: TestOnlyImport[] = []
  let found = 0

  for (const file of new Set(sources)) {
    const source = readFileSync(file, 'utf8')
    const guarded = guardIn(file, source)
    const examples = inlineExamples(source).length
    if (guarded === null && !examples) continue
    found += 1

    let problem: unknown
    try {
      await import(file)
    } catch (error) {
      problem = error
    }
    const tests = files.get(file)
    if (!problem && (!tests || tests.examples !== examples)) {
      problem = new Error(
        `${path.relative(root, file)} has inline tests that never ran. ` +
          `The guard has to be at the top level of the file, and another test may have loaded ` +
          `the file first: preload this module in bunfig.toml.\n\n${SETUP}\n`
      )
    }
    if (!problem && guarded !== null)
      testOnly.push(...testOnlyImports(file, source, guarded))
    bun.describe(path.relative(root, file), () => {
      if (problem)
        bun.test('inline tests load', () => {
          throw problem
        })
      else tests!.replay()
    })
  }

  if (!found)
    throw new Error(
      `No inline tests in ${[folders].flat().join(', ')}. (A guard is \`if (import.meta.inlineTest) { … }\`.)`
    )
  if (testOnly.length) await warnOfCosts(testOnly, root)
}
