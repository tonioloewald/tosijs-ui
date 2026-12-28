import { ExampleContext, TransformFn } from './types.js'
import {
  rewriteContextImports,
  AsyncFunction,
  contextParamNames,
  type TEST_GLOBALS,
} from './code-transform.js'
import {
  firstUserStackFrame,
  authorLine,
  sourceLineAt,
  describeError,
  diagnoseConstruction,
  TEST_SOURCE_URL,
} from './error-location.js'

export interface TestResult {
  name: string
  passed: boolean
  error?: string
}

export interface TestResults {
  passed: number
  failed: number
  tests: TestResult[]
}

/*
Results from an example running an edit saved in this browser are not results for the page's
source, and a run that failed on one read like a library defect with nothing to say why (#3276).
Each test's name says so, which reaches the page, the report and the terminal alike.
*/
export const EDITED_RESULT_NOTE =
  '(ran an edit saved in this browser, not the source)'

export function labelEditedResults(
  results: TestResults,
  edited: boolean
): TestResults {
  if (!edited) return results
  return {
    ...results,
    tests: results.tests.map((t) => ({
      ...t,
      name: `${t.name} ${EDITED_RESULT_NOTE}`,
    })),
  }
}

class AssertionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AssertionError'
  }
}

/**
 * The block a matcher is in, so that a failure can quote its line. Handed to each block's own
 * `expect`, and read when it fails: blocks run at the same time, and one held for all of them had
 * a failure quoting another block's source (#4349).
 */
type SourceOf = () => string | null
const noSource: SourceOf = () => null

interface Matchers {
  toBe: (expected: unknown) => void
  toEqual: (expected: unknown) => void
  toBeTruthy: () => void
  toBeFalsy: () => void
  toBeNull: () => void
  toBeUndefined: () => void
  toBeDefined: () => void
  toContain: (item: unknown) => void
  toHaveLength: (length: number) => void
  toMatch: (pattern: RegExp) => void
  toBeGreaterThan: (n: number) => void
  toBeGreaterThanOrEqual: (n: number) => void
  toBeLessThan: (n: number) => void
  toBeLessThanOrEqual: (n: number) => void
  /** Floating-point comparison. `digits` is decimal places, default 2 — jest's semantics. */
  toBeCloseTo: (n: number, digits?: number) => void
  toBeInstanceOf: (cls: new (...args: unknown[]) => unknown) => void
  not: Matchers
}

/** What kind of object, whichever window it was made in: `instanceof` knows only its own. */
const kindOf = (value: unknown): string =>
  Object.prototype.toString.call(value).slice(8, -1)

/** Each of `a` has an equal of its own in `b`. */
function sameMembers(a: unknown[], b: unknown[]): boolean {
  if (a.length !== b.length) return false
  const left = [...b]
  return a.every((item) => {
    const at = left.findIndex((other) => deepEqual(item, other))
    if (at >= 0) left.splice(at, 1)
    return at >= 0
  })
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b || Object.is(a, b)) return true
  if (typeof a !== typeof b) return false
  if (a === null || b === null) return false
  if (typeof a !== 'object') return false

  // What these hold is not in their keys, so any two of a kind looked the same (#4349).
  const kind = kindOf(a)
  if (kind !== kindOf(b)) return false
  if (kind === 'Date') return Object.is(Number(a), Number(b))
  if (kind === 'RegExp') return String(a) === String(b)
  if (kind === 'Map' || kind === 'Set')
    return sameMembers(
      [...(a as Iterable<unknown>)],
      [...(b as Iterable<unknown>)]
    )
  if (kind === 'Error' && String(a) !== String(b)) return false
  if (typeof Node !== 'undefined' && a instanceof Node)
    return a.isEqualNode(b as Node)

  const aObj = a as Record<string, unknown>
  const bObj = b as Record<string, unknown>

  const aKeys = Object.keys(aObj)
  const bKeys = Object.keys(bObj)
  if (aKeys.length !== bKeys.length) return false

  return aKeys.every((key) => deepEqual(aObj[key], bObj[key]))
}

/** Default timeout for individual tests (ms) */
export const TEST_TIMEOUT = 5000

// Safe JSON that handles DOM elements and circular references
const safeJSON = {
  stringify(val: unknown): string {
    if (typeof val === 'undefined') return 'undefined'
    if (val === null) return 'null'
    if (typeof Element !== 'undefined' && val instanceof Element) {
      return `<${val.tagName.toLowerCase()}>`
    }
    if (typeof Node !== 'undefined' && val instanceof Node) {
      return `[${val.nodeName}]`
    }
    try {
      // JSON has these as `{}`
      const kind = kindOf(val)
      if (kind === 'Map' || kind === 'Set')
        return `${kind} ${JSON.stringify([...(val as Iterable<unknown>)])}`
      if (kind === 'RegExp' || kind === 'Error') return String(val)
      return JSON.stringify(val)
    } catch {
      return String(val)
    }
  },
}

const { stringify } = safeJSON

function createMatchers(
  value: unknown,
  sourceOf: SourceOf,
  negated = false
): Matchers {
  const assert = (condition: boolean, message: string) => {
    const result = negated ? !condition : condition
    if (!result) {
      const err = new AssertionError(negated ? `not: ${message}` : message)
      /*
      `authorLine`, not `frame.line`. The Function constructor's synthesized header offsets
      every reported line, so this path had been naming the line TWO BELOW the failing
      assertion — and quoting that line's source with it — since it was written. A confidently
      wrong location is worse than none, and it is the kind of error that reads as correct
      because the quoted text is real code from the same file.
      */
      const line = authorLine(firstUserStackFrame(err.stack, TEST_SOURCE_URL))
      if (line !== null) {
        const src = sourceLineAt(sourceOf(), line)
        err.message = src
          ? `${err.message} | ${src} (line ${line})`
          : `${err.message} (line ${line})`
      }
      throw err
    }
  }

  const matchers: Matchers = {
    toBe(expected: unknown) {
      assert(
        value === expected,
        `Expected ${stringify(value)} to be ${stringify(expected)}`
      )
    },
    toEqual(expected: unknown) {
      assert(
        deepEqual(value, expected),
        `Expected ${stringify(value)} to equal ${stringify(expected)}`
      )
    },
    toBeTruthy() {
      assert(!!value, `Expected ${stringify(value)} to be truthy`)
    },
    toBeFalsy() {
      assert(!value, `Expected ${stringify(value)} to be falsy`)
    },
    toBeNull() {
      assert(value === null, `Expected ${stringify(value)} to be null`)
    },
    toBeUndefined() {
      assert(
        value === undefined,
        `Expected ${stringify(value)} to be undefined`
      )
    },
    toBeDefined() {
      assert(value !== undefined, `Expected ${stringify(value)} to be defined`)
    },
    toContain(item: unknown) {
      if (typeof value === 'string') {
        assert(
          value.includes(item as string),
          `Expected "${value}" to contain "${item}"`
        )
      } else if (Array.isArray(value)) {
        assert(
          value.includes(item),
          `Expected array to contain ${stringify(item)}`
        )
      } else {
        throw new AssertionError('toContain requires string or array')
      }
    },
    toHaveLength(length: number) {
      const actual = (value as { length: number }).length
      assert(actual === length, `Expected length ${actual} to be ${length}`)
    },
    toMatch(pattern: RegExp) {
      assert(
        pattern.test(value as string),
        `Expected "${value}" to match ${pattern}`
      )
    },
    toBeGreaterThan(n: number) {
      assert((value as number) > n, `Expected ${value} to be greater than ${n}`)
    },
    toBeGreaterThanOrEqual(n: number) {
      assert(
        (value as number) >= n,
        `Expected ${value} to be greater than or equal to ${n}`
      )
    },
    toBeLessThan(n: number) {
      assert((value as number) < n, `Expected ${value} to be less than ${n}`)
    },
    toBeLessThanOrEqual(n: number) {
      assert(
        (value as number) <= n,
        `Expected ${value} to be less than or equal to ${n}`
      )
    },
    /*
    Asked for by tosijs-3d-ensemble (#142): everything renderer-shaped is floats — intensities,
    densities, bounding boxes — and without this they were writing
    `Math.round(x * 1e6) / 1e6` at every assertion. Jest's semantics exactly, so the habit
    transfers: `digits` is DECIMAL PLACES and the tolerance is half a unit in the last one.
    */
    toBeCloseTo(n: number, digits = 2) {
      const diff = Math.abs((value as number) - n)
      const tolerance = 10 ** -digits / 2
      assert(
        diff < tolerance,
        `Expected ${value} to be close to ${n} (${digits} digits; differs by ${diff})`
      )
    },
    toBeInstanceOf(cls: new (...args: unknown[]) => unknown) {
      assert(
        value instanceof cls,
        `Expected value to be instance of ${cls.name}`
      )
    },
    get not() {
      return createMatchers(value, sourceOf, !negated)
    },
  }

  return matchers
}

export function expect(value: unknown): Matchers {
  return createMatchers(value, noSource)
}

/**
 * Wait for a specified number of milliseconds
 */
export function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * Wait for an element matching the selector to appear in the preview
 * @param preview - The preview element to search within
 * @param selector - CSS selector to find
 * @param timeout - Maximum time to wait in ms (default: 1000)
 */
export function waitFor(
  preview: HTMLElement,
  selector: string,
  timeout = 1000
): Promise<Element> {
  return new Promise((resolve, reject) => {
    const startTime = Date.now()

    const check = () => {
      const element = preview.querySelector(selector)
      if (element) {
        resolve(element)
        return
      }

      if (Date.now() - startTime >= timeout) {
        reject(
          new Error(`Timeout waiting for "${selector}" after ${timeout}ms`)
        )
        return
      }

      requestAnimationFrame(check)
    }

    check()
  })
}

export interface TestContext {
  expect: typeof expect
  test: (name: string, fn: () => void | Promise<void>) => void
  describe: (name: string, fn: () => void) => void
}

function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  name: string
): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(new Error(`Test "${name}" timed out after ${ms}ms`)),
        ms
      )
    ),
  ])
}

/**
 * Create a test context that collects results.
 * Returns the context and a `pending` promise array that must be awaited
 * to capture async test results.
 */
export function createTestContext(
  results: TestResult[],
  timeout = TEST_TIMEOUT,
  sourceOf: SourceOf = noSource
): TestContext & { pending: Promise<void>[] } {
  let currentDescribe = ''
  const pending: Promise<void>[] = []

  return {
    pending,
    expect: (value) => createMatchers(value, sourceOf),
    test(name: string, fn: () => void | Promise<void>) {
      const fullName = currentDescribe ? `${currentDescribe} > ${name}` : name
      try {
        const result = fn()
        if (result instanceof Promise) {
          const wrapped = withTimeout(result, timeout, fullName)
            .then(() => {
              results.push({ name: fullName, passed: true })
            })
            .catch((err: Error) => {
              results.push({
                name: fullName,
                passed: false,
                error: err.message,
              })
            })
          pending.push(wrapped)
        } else {
          results.push({ name: fullName, passed: true })
        }
      } catch (err) {
        results.push({
          name: fullName,
          passed: false,
          error: (err as Error).message,
        })
      }
    },
    describe(name: string, fn: () => void) {
      const previousDescribe = currentDescribe
      currentDescribe = currentDescribe ? `${currentDescribe} > ${name}` : name
      fn()
      currentDescribe = previousDescribe
    },
  }
}

/**
 * Run test code and collect results
 */
export async function runTests(
  testCode: string,
  preview: HTMLElement,
  context: ExampleContext,
  transform: TransformFn
): Promise<TestResults> {
  const results: TestResult[] = []
  // The block as it runs, for the line a failure quotes.
  let source: string | null = null
  const testContext = createTestContext(results, undefined, () => source)

  const testGlobals: Record<(typeof TEST_GLOBALS)[number], unknown> = {
    expect: testContext.expect,
    test: testContext.test,
    describe: testContext.describe,
    waitMs,
    waitFor: (selector: string, timeout?: number) =>
      waitFor(preview, selector, timeout),
  }
  const fullContext = { preview, ...context, ...testGlobals }

  try {
    const code = rewriteContextImports(testCode, context)
    const transformedCode = (
      await transform(code, { transforms: ['typescript'] })
    ).code

    /*
    THE SHARED sanitiser. This used to be `key.replace(/-/g, '')` — its own copy of the rule,
    which stripped hyphens and left slashes and `@`, so `'tosijs-3d/demo-utils'` became the
    parameter name `tosijs3d/demoutils` and every test in the file died before any of them ran
    (#111/#112). The examples on the same page were fine, because they went through the real
    one. A second copy of a rule is a rule that will be maintained once.
    */
    const contextKeys = contextParamNames(Object.keys(fullContext))
    const contextValues = Object.values(fullContext)

    // Tag the AsyncFunction body with a sourceURL so stack traces report
    // line numbers relative to the test source (not a position inside the
    // bundled harness). `firstUserStackFrame` uses this to skip our own
    // frames and surface the assertion's actual location to the user.
    const taggedCode = `${transformedCode}\n//# sourceURL=${TEST_SOURCE_URL}`

    // rewriteImports + tjs (dialect: 'js') leave plain JS untouched, preserving line breaks, so
    // stack line numbers match this source.
    source = transformedCode

    /*
    Construction and execution are caught SEPARATELY because they fail differently.

    A constructor failure happens before any user code runs, so there is no frame to point at
    and a stack cannot help — the useful information is which parameter list was rejected.
    An execution failure has a real stack, tagged above, and can name a line.
    */
    let func: (...args: unknown[]) => Promise<unknown>
    try {
      // @ts-expect-error AsyncFunction constructor typing
      func = new AsyncFunction(...contextKeys, taggedCode)
    } catch (err) {
      results.push({
        name: 'Test execution',
        passed: false,
        error: diagnoseConstruction(
          err,
          contextKeys,
          taggedCode,
          // @ts-expect-error AsyncFunction constructor typing
          (...args: string[]) => new AsyncFunction(...args)
        ),
      })
      return summarize(results)
    }
    await func(...contextValues)
  } catch (err) {
    /*
    Was `error: (err as Error).message`, which discarded the stack — and with it the only
    thing that made the failure findable. The sourceURL tag exists precisely so this stack
    carries usable line numbers; throwing it away meant a whole file's tests reported as one
    locationless line (#111).
    */
    results.push({
      name: 'Test execution',
      passed: false,
      error: describeError(err, source),
    })
  }

  // Wait for any async tests to settle
  if (testContext.pending.length > 0) {
    await Promise.all(testContext.pending)
  }

  return summarize(results)
}

/*
The one place that counts results. The construction-failure path returns early — nothing ran,
so there is nothing pending to await — and must still produce the same shape.
*/
function summarize(results: TestResult[]): TestResults {
  return {
    passed: results.filter((r) => r.passed).length,
    failed: results.filter((r) => !r.passed).length,
    tests: results,
  }
}
