import { test, expect, describe, afterAll } from 'bun:test'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import * as path from 'path'
import {
  NO_INLINE_TESTS,
  shipsInlineTests,
  withoutInlineTests,
} from './strip-inline-tests'

const dir = mkdtempSync(path.join(tmpdir(), 'strip-inline-'))
afterAll(() => rmSync(dir, { recursive: true }))

const PLAIN = `/** @example cents(1.5) // 150 */
const cents = (x: number): number => Math.round(x * 100)
export const total = (xs: number[]): number => xs.reduce((s, x) => s + cents(x), 0)
`
const GUARDED = `${PLAIN}if (import.meta.inlineTest) {
  const { test, expect } = import.meta.inlineTest
  const SECRET = \`
}\`
  test('cents', async () => {
    const { readFileSync } = await import('fs')
    expect(cents(1.5)).toBe(SECRET + readFileSync)
  })
}
import.meta.inlineTest && import.meta.inlineTest.test('SECRET', () => {})
`
writeFileSync(path.join(dir, 'plain.ts'), PLAIN)
writeFileSync(path.join(dir, 'guarded.ts'), GUARDED)

const bundle = (file: string, ...args: string[]): string => {
  const run = Bun.spawnSync(
    ['bun', 'build', path.join(dir, file), '--minify', ...args],
    { cwd: dir }
  )
  expect(run.exitCode).toBe(0)
  return run.stdout.toString()
}

describe('inline tests in a bundle', () => {
  for (const format of ['esm', 'cjs', 'iife'])
    test(`${format}: the define leaves not one byte of them`, () => {
      const shipped = bundle(
        'guarded.ts',
        NO_INLINE_TESTS,
        `--format=${format}`
      )
      // The lengths, because the minifier names its variables by what it read, tests included.
      expect(shipped.length).toBe(
        bundle('plain.ts', NO_INLINE_TESTS, `--format=${format}`).length
      )
      expect(shipped).not.toContain('SECRET')
      expect(shipsInlineTests(shipped)).toBe(false)
    })

  test('a build that forgets the define is told on, whether or not bunfig.toml has one', () => {
    const forgotten = bundle('guarded.ts')
    expect(forgotten).toContain('SECRET')
    expect(shipsInlineTests(forgotten)).toBe(true)

    writeFileSync(
      path.join(dir, 'bunfig.toml'),
      `[define]\n"import.meta.inlineTest" = "globalThis.__inlineTest"\n`
    )
    const fromBunfig = bundle('guarded.ts')
    rmSync(path.join(dir, 'bunfig.toml'))
    expect(fromBunfig).not.toContain('import.meta.inlineTest')
    expect(shipsInlineTests(fromBunfig)).toBe(true)
  })
})

describe('inline tests in what tsc emits', () => {
  test('are cut, and every line below them stays where it was', async () => {
    const emitted = `${GUARDED}export const last = 1\n`
    const { js, left } = await withoutInlineTests(emitted)
    expect(left).toEqual([])
    expect(js).not.toContain('SECRET')
    expect(js).toContain('/** @example cents(1.5) // 150 */')
    const at = (text: string) =>
      text.split('\n').findIndex((line) => line.startsWith('export const last'))
    expect(at(js)).toBe(at(emitted))
    expect(js.split('\n').length).toBe(emitted.split('\n').length)
  })

  test('what follows on the same line keeps its column', async () => {
    const emitted = `a();if (import.meta.inlineTest) {\n  b()\n} c()\n`
    expect((await withoutInlineTests(emitted)).js).toBe(`a();\n\n  c()\n`)
  })

  test('each way of writing the guard', async () => {
    for (const guarded of [
      `if (import.meta.inlineTest) a()`,
      `if (import.meta.inlineTest && x && y) {\n  /}/.test('}') // }\n}`,
      `import.meta.inlineTest && a()`,
      `import.meta.inlineTest &&\n  [import.meta.inlineTest].map(({ example }) => { a() });`,
    ]) {
      const { js, left } = await withoutInlineTests(`b()\n${guarded}\nc()\n`)
      expect([js.replace(/\n+/g, '\n'), left]).toEqual(['b()\nc()\n', []])
    }
  })

  test('a guard that is part of the program is left, and pointed at', async () => {
    const emitted = [
      `if (import.meta.inlineTest) { a() } else { b() }`,
      `function f() {`,
      `  if (import.meta.inlineTest && x) c()`,
      `}`,
      `const s = 'if (import.meta.inlineTest) {}' // import.meta.inlineTest`,
      `const on = import.meta.inlineTest !== undefined`,
      `if (x && import.meta.other) {}`,
      `import.meta.inlineTest || x()`,
      `x() && import.meta.inlineTest`,
    ].join('\n')
    expect(await withoutInlineTests(emitted)).toEqual({
      js: emitted,
      left: [1, 3],
    })
  })
})

// dist/ is committed, so this reads what ships.
test('nothing we ship has an inline test in it', async () => {
  const dist = path.join(import.meta.dir, '../../../dist')
  for (const file of new Bun.Glob('**/*.js').scanSync(dist)) {
    const js = readFileSync(path.join(dist, file), 'utf8')
    if (!js.includes('import.meta.inlineTest')) continue
    expect([file, (await withoutInlineTests(js)).js === js]).toEqual([
      file,
      true,
    ])
  }
})

test('run as the build runs it: rewrites the files, and fails on a guard it had to leave', () => {
  const run = () =>
    Bun.spawnSync(
      ['bun', path.join(import.meta.dir, 'strip-inline-tests.ts'), dir],
      { cwd: path.join(import.meta.dir, '../../..'), stderr: 'pipe' }
    )
  const file = path.join(dir, 'a.js')
  writeFileSync(file, `one()\nif (import.meta.inlineTest) {\n  two()\n}\n`)
  expect(run().exitCode).toBe(0)
  expect(readFileSync(file, 'utf8')).toBe(`one()\n\n\n\n`)

  writeFileSync(file, `function f() {\n  if (import.meta.inlineTest) {}\n}\n`)
  const failed = run()
  expect(failed.exitCode).toBe(1)
  expect(failed.stderr.toString()).toContain('a.js:2')
})
