import { afterEach, describe, expect, test } from 'bun:test'
import { liveExample, testManager } from './component.js'
import { registerDialect, resetBuiltInDialectsForTests } from './dialects.js'
import type { TransformResult } from './types.js'

/*
A dialect whose source has tests in it gives an expression that runs them (`testRunner`), and the
example shows what came of it: #210 item 1, and 1.23 made it any dialect's.
*/

afterEach(() => resetBuiltInDialectsForTests())

/** Opens an example in a dialect that compiles to this, and gives the results the example has. */
async function resultsOf(compiled: TransformResult) {
  const previous = testManager.enabled.value
  testManager.enabled.value = true
  const example: any = liveExample()
  try {
    registerDialect('tested', { transform: () => compiled })
    document.body.append(example)
    await example.whenHydrated
    example.dialect = 'tested'
    example.js = 'source'
    await example.refresh()
    const preview = example.querySelector('.preview')?.textContent ?? ''
    return { results: example.inlineTests, preview }
  } finally {
    example.remove()
    testManager.enabled.value = previous
  }
}

describe('the tests in a dialect’s own source', () => {
  const code = `const twice = (n) => n * 2
preview.append(String(twice(21)))`

  test('run after the code, in its scope, with our expect', async () => {
    const { results, preview } = await resultsOf({
      code,
      testRunner: `(async () => {
        expect(twice(2)).toBe(4)
        return { passed: 1, failed: 0, results: [{ description: 'doubles', passed: true }] }
      })()`,
    })
    expect(results).toEqual({
      passed: 1,
      failed: 0,
      results: [{ description: 'doubles', passed: true }],
    })
    // The code ran twice, and the reader sees it once.
    expect(preview).toBe('42')
  })

  test('one that cannot run says so', async () => {
    const { results } = await resultsOf({
      code,
      testRunner: 'notThere()',
    })
    expect(results.failed).toBe(1)
    expect(results.results[0].error).toContain('notThere')
  })

  test('a source with none has none', async () => {
    expect((await resultsOf({ code })).results).toBeUndefined()
  })
})
