import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import * as path from 'path'
import { test, expect } from './fixtures'
import { runBrowserTests } from '../src/inline-tests/browser'

/*
The inline tests that need layout (`browserTest`), and the runner that runs them. `bun test`
runs the others.
*/
test('our own', async ({ page }) => {
  const results = await runBrowserTests(page, 'src')
  expect(results.map(({ name }) => name)).toContain(
    'src/tooltip.ts > the arrow points at the middle of its target'
  )
})

test.describe('the runner', () => {
  const cache = path.join(process.cwd(), 'node_modules/.cache')
  let dir = ''
  test.beforeEach(() => {
    mkdirSync(cache, { recursive: true })
    dir = mkdtempSync(path.join(cache, 'inline-tests-'))
  })
  test.afterEach(() => rmSync(dir, { recursive: true }))
  const project = (files: Record<string, string>) => {
    for (const [name, text] of Object.entries(files))
      writeFileSync(path.join(dir, name), text)
    return path.relative(process.cwd(), dir)
  }

  test('runs browser tests only, in order, with their hooks', async ({
    page,
  }) => {
    const folder = project({
      'b.ts': `export const b = 1
if (import.meta.inlineTest) {
  const { browserTest } = import.meta.inlineTest
  browserTest('b', () => { (globalThis as any).log.push('b') })
}`,
      'a.ts': `import { b } from './b'
;(globalThis as any).log = []
const log: string[] = (globalThis as any).log
if (import.meta.inlineTest) {
  const { test, describe, browserTest, expect, beforeAll, beforeEach, afterEach, afterAll } = import.meta.inlineTest
  beforeAll(async () => { await 1; log.push('all') })
  beforeEach(() => { log.push('each') })
  afterAll(() => { log.push('done') })
  test('bun runs this one', () => { throw new Error('not here') })
  test.each([[1]])('nor this %p', () => { throw new Error('not here') })
  browserTest('one', async () => { await new Promise((r) => setTimeout(r, 20)); log.push('one') })
  describe('in', () => {
    afterEach(() => { log.push('after') })
    browserTest('two', () => { log.push('two'); expect(document.body.getBoundingClientRect().width).toBeGreaterThan(b) })
  })
  describe('empty', () => { beforeAll(() => { log.push('never') }) })
}`,
    })
    const results = await runBrowserTests(page, folder)
    expect(results.map(({ name }) => name.replace(folder, ''))).toEqual([
      '/b.ts > b',
      '/a.ts > one',
      '/a.ts > in > two',
    ])
    expect(await page.evaluate('globalThis.log.join(" ")')).toBe(
      'b all each one each two after done'
    )
  })

  test('a failure, a failed hook, and a file that throws are all failures', async ({
    page,
  }) => {
    const folder = project({
      'a.ts': `if (import.meta.inlineTest) {
  const { browserTest, expect, afterAll } = import.meta.inlineTest
  browserTest('sum', () => expect(1 + 1).toBe(3))
  browserTest('fine', () => {})
  afterAll(() => { throw new Error('left a mess') })
}
export {}`,
    })
    await expect(runBrowserTests(page, folder)).rejects.toThrow(
      /2 of 3 inline tests failed[\s\S]*a\.ts > sum[\s\S]*Expected 2 to be 3[\s\S]*afterAll[\s\S]*left a mess/
    )

    const other = project({
      'z.ts': `if (import.meta.inlineTest) { import.meta.inlineTest.browserTest('z', () => {}) }
throw new Error('no such thing')`,
    })
    await expect(runBrowserTests(page, [other])).rejects.toThrow(
      /loading the files[\s\S]*no such thing/
    )
  })

  test('none at all is a failure', async ({ page }) => {
    const folder = project({ 'a.ts': `export const browserTest = 1\n` })
    await expect(runBrowserTests(page, folder)).rejects.toThrow(
      /No browserTest in/
    )
  })
})
