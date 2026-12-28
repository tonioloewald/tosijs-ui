import { test, expect, describe } from 'bun:test'
import { withoutExports } from './without-exports'

const AsyncFunction = (async () => {}).constructor as new (
  code: string
) => () => Promise<unknown>

describe('withoutExports', () => {
  for (const [what, code, expected] of [
    ['a const', `export const a = 1, b = 2;\nreturn a + b`, 3],
    ['a let without a value', `export let q\nq = 4\nreturn q`, 4],
    ['a function', `export function f() { return 5 }\nreturn f()`, 5],
    [
      'an async function',
      `export async function f() { return 6 }\nreturn f()`,
      6,
    ],
    [
      'a class',
      `export class C { n = 7 }\nexport default class D extends C {}\nreturn new D().n`,
      7,
    ],
    ['a list', `const a = 8, b = 1\nexport {\n  a,\n  b as c,\n}\nreturn a`, 8],
    [
      'a default function',
      `export default function named() { return 9 }\nreturn named()`,
      9,
    ],
    [
      'defaults with no name',
      `export default function () {}\nreturn _default.name`,
      '_default',
    ],
    [
      'a generator',
      `export default function* () {}\nreturn typeof _default`,
      'function',
    ],
    [
      'a class with no name',
      `export default class {}\nreturn _default.name`,
      '_default',
    ],
    [
      'an expression, after a line with no semicolon',
      `const log = []\nconst f = (x) => log.push(x)\nexport default f('ran')\nreturn log[0]`,
      'ran',
    ],
    ['an arrow', `const a = 1\nexport default (x) => x;\nreturn a`, 1],
    ['an object', `const a = 2\nexport default { a }\nreturn a`, 2],
    [
      'not one in a string',
      'const s = `\nexport const no = 1\n`\nreturn s',
      '\nexport const no = 1\n',
    ],
  ] as const)
    test(`${what} runs`, async () => {
      const out = await withoutExports(code)
      expect(await new AsyncFunction(out)()).toEqual(expected)
      // An error's line is the author's.
      expect(out.split('\n').length).toBe(code.split('\n').length)
    })

  test('an export from another module is an import, and is left', async () => {
    for (const code of [`export { x } from 'y'`, `export * from 'y'`])
      expect(await withoutExports(code)).toBe(code)
  })
})
