/*
In a scratch project with a package of its own: what a name resolves to is the point.
*/
import { test, expect, describe, beforeAll, afterAll } from 'bun:test'
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'fs'
import { tmpdir } from 'os'
import * as path from 'path'
import { extractDocs } from './docs'
import {
  formatTypeProblems,
  projectTsc,
  typeCheckExamples,
  type ExampleTypeProblem,
} from './type-check-examples'

const TSC = projectTsc(path.resolve(import.meta.dir, '../../..'))!
let root = ''

function write(name: string, text: string): void {
  const file = path.join(root, name)
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, text)
}

beforeAll(() => {
  root = realpathSync(mkdtempSync(path.join(tmpdir(), 'example-types-')))
  write('package.json', '{ "name": "scratch", "version": "1.0.0" }')
  for (const [name, types] of [
    [
      'tosijs',
      `export declare const elements: { button(text: string): HTMLButtonElement }`,
    ],
    ['tosijs-ui', `export declare function tosiTabs(size: number): string`],
  ]) {
    const dir = `node_modules/${name}`
    write(
      `${dir}/package.json`,
      `{ "name": "${name}", "version": "1.0.0", "exports": { ".": { "types": "./index.d.ts" }, "./qr": { "types": "./qr.d.ts" } } }`
    )
    write(`${dir}/index.d.ts`, types)
    write(`${dir}/qr.d.ts`, `export declare function tosiQr(): string`)
  }
})
afterAll(() => rmSync(root, { recursive: true }))

const fence = (lang: string, code: string) => `\`\`\`${lang}\n${code}\n\`\`\`\n`

/** Checks a page with these blocks, or the files given, as `file:line message`. */
async function check(
  page: string | Record<string, string>,
  options: Partial<Parameters<typeof typeCheckExamples>[1]> = {}
) {
  rmSync(path.join(root, 'src'), { recursive: true, force: true })
  const files = typeof page === 'string' ? { 'src/page.md': page } : page
  for (const [name, text] of Object.entries(files)) write(name, text)
  const docs = extractDocs({ paths: [path.join(root, 'src')], ignore: [] })
  const result = await typeCheckExamples(docs, {
    root,
    tsc: TSC,
    ...options,
  })
  return {
    ...result,
    said: result.problems.map(
      ({ file, line, message }: ExampleTypeProblem) =>
        `${file}:${line} ${message}`
    ),
  }
}

describe('a page’s examples', () => {
  test('a js one is checked for names only, each once, with its line in the file', async () => {
    const { said, problems } = await check(
      `# Page\n\nWords.\n\n${fence(
        'js',
        `import { tosiTabs, tosiQr } from 'tosijs-ui'\nconst box = preview.querySelector('p')\nbox.nope = 1\npicker = tosiTabs('not a number')\nconsole.log(picker)`
      )}`
    )
    expect(said).toEqual([
      `src/page.md:6 Module '"tosijs-ui"' has no exported member 'tosiQr'.`,
      `src/page.md:9 Cannot find name 'picker'.`,
    ])
    expect(formatTypeProblems(problems)).toContain(
      `  src/page.md:9 (js) Cannot find name 'picker'.\n      | picker = tosiTabs('not a number')`
    )
  })

  test('a ts one is checked in full, and may return', async () => {
    const { said } = await check(
      `# Page\n\n${fence(
        'ts',
        `import { tosiTabs } from 'tosijs-ui'\nconst size: string = tosiTabs(3)\nif (!size) return\ntosiTabs('3')`
      )}`
    )
    expect(said).toEqual([
      `src/page.md:7 Argument of type 'string' is not assignable to parameter of type 'number'.`,
    ])
  })

  test('a test has the page’s helpers, and nobody else does', async () => {
    const body = `test('t', async () => { await waitFor('p'); await waitMs(1); expect(1).toBe(1) })`
    const { said } = await check(
      `# Page\n\n${fence('test', `${body}\ndescribe('d', () => lost())`)}\nand\n\n${fence('js', `waitMs(1)`)}`
    )
    expect(said).toEqual([
      `src/page.md:5 Cannot find name 'lost'.`,
      `src/page.md:11 Cannot find name 'waitMs'.`,
    ])
  })

  test('the page’s own globals are not declared by the page', async () => {
    // They are there as it runs, and nowhere else.
    expect((await check(fence('js', `tosijsui.tosiTabs(1)`))).said).toEqual([
      `src/page.md:2 Cannot find name 'tosijsui'.`,
    ])
    expect((await check(fence('js', `preview.append('a')`))).said).toEqual([])
  })

  test('one that is wrong on purpose says so as TypeScript does', async () => {
    const wrong = `// @ts-expect-error: not declared, to show the error\nlost()`
    expect(
      (await check(`${fence('js', wrong)}\nand\n\n${fence('ts', wrong)}`)).said
    ).toEqual([])
    // And in ts, one that isn't wrong any more is told.
    expect(
      (await check(fence('ts', `// @ts-expect-error\nlet a = 1`))).said
    ).toEqual([`src/page.md:2 Unused '@ts-expect-error' directive.`])
  })

  test('`from "tosijs".elements` is read as the page reads it, and moves no line', async () => {
    const { said } = await check(
      fence(
        'ts',
        `import {\n  button,\n} from 'tosijs'.elements\nbutton('ok')\nbutton(5)`
      )
    )
    expect(said).toEqual([
      `src/page.md:6 Argument of type 'number' is not assignable to parameter of type 'string'.`,
    ])
  })

  test('a part of a package is found, and one it hasn’t got is reported', async () => {
    const { said } = await check(
      fence(
        'js',
        `import { tosiQr } from 'tosijs-ui/qr'\nimport { x } from 'tosijs-ui/nope'\nimport { y } from 'not-ours'\ntosiQr(x, y)`
      )
    )
    expect(said).toHaveLength(1)
    expect(said[0]).toStartWith(
      `src/page.md:3 Cannot find module 'tosijs-ui/nope'`
    )
  })

  test('a module the page provides and TypeScript can’t find is said to be unchecked', async () => {
    const page = fence('js', `import { a } from 'my-lib'\na()`)
    const { said, unchecked } = await check(page, { contextKeys: ['my-lib'] })
    expect(said).toEqual([])
    expect(unchecked).toHaveLength(1)
    expect(unchecked[0]).toContain(`'my-lib'`)
    // Nor is one that begins with the name of one it can find (tosijs-wasm's site, on 1.22.0).
    const demo = await check(
      fence('js', `import { a } from 'tosijs-ui/demo'\na()`),
      { contextKeys: ['tosijs-ui/demo'] }
    )
    expect(demo.said).toEqual([])
    expect(demo.unchecked).toHaveLength(1)
    // Not when no example uses it.
    expect(
      (await check(fence('js', '1'), { contextKeys: ['my-lib'] })).unchecked
    ).toEqual([])
  })

  test('what isn’t run isn’t checked', async () => {
    const lost = `lost()`
    expect(
      (
        await check(
          [
            fence('js:static', lost),
            fence('typescript', lost),
            fence('html', '<b></b>'),
            fence('js', 'this does not parse'),
          ].join('\ntext\n\n')
        )
      ).said
    ).toEqual([])
    expect(
      (await check(fence('js', lost), { liveExamples: 'opt-in' })).said
    ).toEqual([])
    expect(
      (await check(fence('ts', lost), { overriddenDialects: ['ts'] })).said
    ).toEqual([])
  })

  test('the line is the source file’s for a doc comment, and none when it can’t be placed', async () => {
    const { said } = await check({
      'src/thing.ts': `export const thing = 1\n\n/*#\n# thing\n\n${fence('js', `const a = 1\nlost(a)`)}*/\n`,
      'src/quoted.md': `# Quoted\n\n> ${fence('js', 'gone()').replace(/\n(?!$)/g, '\n> ')}`,
    })
    expect(said.sort()).toEqual([
      `src/quoted.md:undefined Cannot find name 'gone'.`,
      `src/thing.ts:8 Cannot find name 'lost'.`,
    ])
  })
})

describe('with the project’s tsconfig', () => {
  const config = (options = {}) =>
    write(
      'tsconfig.json',
      JSON.stringify({
        compilerOptions: { module: 'esnext', target: 'es2022', ...options },
        include: ['src'],
      })
    )
  afterAll(() => rmSync(path.join(root, 'tsconfig.json')))

  test('it says how strict, and which globals the pages have', async () => {
    const page = {
      'src/page.md': fence(
        'ts',
        `MAPS.draw(document.querySelector('p').textContent)`
      ),
      'src/globals.d.ts': `declare const MAPS: { draw(text: string | null): void }`,
    }
    config()
    expect((await check(page)).said).toEqual([])
    config({ strict: true })
    expect((await check(page)).said).toEqual([
      `src/page.md:2 Object is possibly 'null'.`,
    ])
  })

  test('a one-line @example is checked in its own file, where it can reach what is private', async () => {
    config({ strict: true })
    const { said, problems } = await check({
      'src/vat.ts': [
        `/** @example vat(1000) // 255 */`,
        `export const vat = (net: number): number => half(net * 0.51)`,
        `/**`,
        ` * Half of it.`,
        ` * @example half('3') // 1.5`,
        ` * @example halve(3) // 1.5`,
        ` * @example half(3 // 1.5`,
        ` */`,
        `const half = (n: number): number => n / 2`,
        `const wrong: string = 5`,
      ].join('\n'),
    })
    // Not line 7, which `bun test` reports, nor line 10, which is tsc's.
    expect(said).toEqual([
      `src/vat.ts:5 Argument of type 'string' is not assignable to parameter of type 'number'.`,
      `src/vat.ts:6 Cannot find name 'halve'.`,
    ])
    expect(problems[0]).toMatchObject({ lang: '@example', code: `half('3')` })
  })
})

test('a tsc that was killed, or that failed without a word, checked nothing', async () => {
  // It has no complaints either, so a `strict` build passed (1.22.0 review, R1).
  const page = fence('js', 'picker = 1')
  for (const [ending, why] of [
    [`process.kill(process.pid, 'SIGKILL')`, 'it was stopped'],
    ['process.exit(134)', 'it ended with 134 and said nothing'],
  ]) {
    write('fake-tsc.js', ending)
    const { problems, unchecked, stopped } = await check(page, {
      tsc: path.join(root, 'fake-tsc.js'),
    })
    expect(problems).toEqual([])
    expect(unchecked).toEqual([`tsc could not check the examples: ${why}`])
    expect(stopped).toBe(why)
  }
  // Or one that would never be done, which held the build up for as long.
  write('fake-tsc.js', 'setInterval(() => {}, 1000)')
  expect(
    await check(page, { tsc: path.join(root, 'fake-tsc.js'), limitMs: 300 })
  ).toMatchObject({
    problems: [],
    unchecked: ['tsc could not check the examples: it was not done in 0.3 s'],
  })
  // One that found nothing wrong ends with 0, and that is good news.
  expect(await check(fence('js', 'const a = 1'))).toMatchObject({
    unchecked: [],
    stopped: undefined,
  })
})

test('a project without typescript has no tsc, and nothing is left in one that has', async () => {
  expect(projectTsc(root)).toBe(null)
  await check(fence('js', 'lost()'))
  expect(readdirSync(path.join(root, 'node_modules/.cache/tosijs-ui'))).toEqual(
    []
  )
})
