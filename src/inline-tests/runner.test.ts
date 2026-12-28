/*
The runner decides what `bun test` sees, so it is tested from outside: a small project of its
own, and a real `bun test` in it.
*/
import { test, expect, describe, afterAll } from 'bun:test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import * as path from 'path'

const RUNNER = path.join(import.meta.dir, 'index.ts')
const DEFINE = `[define]\n"import.meta.inlineTest" = "globalThis.__inlineTest"\n`
const PRELOAD = `[test]\npreload = [${JSON.stringify(RUNNER)}]\n`
const COLLECT = `import { collectInlineTests } from ${JSON.stringify(RUNNER)}\nawait collectInlineTests()\n`

const made: string[] = []
afterAll(() => made.forEach((dir) => rmSync(dir, { recursive: true })))

function bunTest(files: Record<string, string>, ...args: string[]) {
  const dir = mkdtempSync(path.join(tmpdir(), 'inline-tests-'))
  made.push(dir)
  const project = {
    'bunfig.toml': DEFINE + PRELOAD,
    'src/inline.test.ts': COLLECT,
    ...files,
  }
  for (const [name, text] of Object.entries(project)) {
    const file = path.join(dir, name)
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, text)
  }
  const run = Bun.spawnSync(['bun', 'test', ...args], {
    cwd: dir,
    stdout: 'pipe',
    stderr: 'pipe',
    env: { ...process.env, AGENT: '', CLAUDECODE: '' },
  })
  const output = `${run.stdout}${run.stderr}`
  const count = (what: string) =>
    Number(new RegExp(`^\\s*(\\d+) ${what}`, 'm').exec(output)?.[1] ?? 0)
  return {
    exit: run.exitCode,
    output,
    pass: count('pass'),
    fail: count('fail'),
    skip: count('skip'),
  }
}

const VAT = `
/** @example vat(1000) // 255 */
export const vat = (net: number): number => half(net * 0.51)
/** @example half(3) // 1.5 */
const half = (n: number): number => n / 2
if (import.meta.inlineTest) {
  const { test, expect, describe, beforeEach } = import.meta.inlineTest
  const INVOICE = { net: 200 }
  let runs = 0
  beforeEach(() => { runs += 1 })
  test('a private function, and a fixture', () => expect(half(INVOICE.net)).toBe(100))
  describe('nested', () => {
    test.each([[1, 0.5], [2, 1]])('half of %p is %p', (n, half2) => expect(half(n)).toBe(half2))
    test.skip('not this one', () => expect(1).toBe(2))
  })
  test('hooks are the file\\'s own', () => expect(runs).toBeGreaterThan(1))
}
`

describe('inline tests under bun test', () => {
  test('run once each, with private functions, fixtures, hooks, nesting and examples', () => {
    const run = bunTest({ 'src/vat.ts': VAT })
    expect(run.output).toContain('src/vat.ts')
    expect([run.exit, run.pass, run.fail, run.skip]).toEqual([0, 6, 0, 1])
  })

  // Bun loads a module once for the whole run, so this one is evaluated by a.test.ts.
  for (const mode of [[], ['--isolate'], ['--parallel=2']])
    test(`run when an ordinary test loaded the file first ${mode}`, () => {
      const ordinary = `import { test, expect } from 'bun:test'\nimport { vat } from './vat'\ntest('ordinary', () => expect(vat(0)).toBe(0))\n`
      const run = bunTest(
        {
          'src/vat.ts': VAT,
          'src/a.test.ts': ordinary,
          'src/z.test.ts': ordinary,
        },
        ...mode
      )
      expect([run.exit, run.pass, run.fail]).toEqual([0, 8, 0])
    })

  test("one file's hooks and tests are not another's, even when it imports it", () => {
    const run = bunTest({
      'src/a.ts': `import { b } from './b'\nexport const a = b\nif (import.meta.inlineTest) {\n  const { test, expect } = import.meta.inlineTest\n  test('a', () => expect((globalThis as any).hook).toBe(undefined))\n}`,
      'src/b.ts': `export const b = 1\nif (import.meta.inlineTest) {\n  const { test, expect, beforeAll, afterAll } = import.meta.inlineTest\n  beforeAll(() => { (globalThis as any).hook = 1 })\n  afterAll(() => { delete (globalThis as any).hook })\n  test('b', () => expect((globalThis as any).hook).toBe(1))\n}`,
    })
    expect([run.exit, run.pass, run.fail]).toEqual([0, 2, 0])
  })

  test('a failure says which file, and which example', () => {
    const run = bunTest({
      'src/vat.ts': `export const x = 1\n/** @example double(2) // 5 */\nconst double = (n: number) => n * 2\n/** @example double(2 // 4 */\nexport const y = double(x)\n`,
    })
    expect([run.exit, run.pass, run.fail]).toEqual([1, 0, 2])
    expect(run.output).toContain('src/vat.ts > double(2) (line 2)')
    expect(run.output).toContain(
      `the @example on line 4 isn't an expression: double(2`
    )
  })

  test('a file that throws fails, and the others still run', () => {
    const run = bunTest({
      'src/broken.ts': `throw new Error('no DOM here')\nif (import.meta.inlineTest) {}\n`,
      'src/vat.ts': VAT,
    })
    expect([run.exit, run.pass, run.fail]).toEqual([1, 6, 1])
    expect(run.output).toContain('no DOM here')
  })
})

/*
Every way of setting this up wrong used to look the same: nothing ran, and `bun test` was green.
*/
describe('inline tests that would not run are a failure', () => {
  test('no define in bunfig.toml', () => {
    const run = bunTest({ 'src/vat.ts': VAT, 'bunfig.toml': PRELOAD })
    expect(run.exit).not.toBe(0)
    expect(run.output).toContain(
      `"import.meta.inlineTest" = "globalThis.__inlineTest"`
    )
  })

  test('no preload, and another test loaded the file first', () => {
    const run = bunTest({
      'src/vat.ts': VAT,
      'src/a.test.ts': `import { test } from 'bun:test'\nimport './vat'\ntest('a', () => {})\n`,
      'bunfig.toml': DEFINE,
    })
    expect([run.exit, run.fail]).toEqual([1, 1])
    expect(run.output).toContain('src/vat.ts has inline tests that never ran')
  })

  test('a guard that is not at the top level', () => {
    const run = bunTest({
      'src/vat.ts': `export function vat() {\n  if (import.meta.inlineTest) {}\n}\n`,
    })
    expect([run.exit, run.fail]).toEqual([1, 1])
    expect(run.output).toContain('at the top level of the file')
  })

  test('none at all: a comment or a string that names the guard is not one', () => {
    const run = bunTest({
      'src/vat.ts': `// if (import.meta.inlineTest) {}\nexport const s = 'import.meta.inlineTest'\n`,
    })
    expect(run.exit).not.toBe(0)
    expect(run.output).toContain('No inline tests in src')
  })
})
