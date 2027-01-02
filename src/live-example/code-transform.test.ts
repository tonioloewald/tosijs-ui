import typescript from 'typescript'
import * as sucrase from 'sucrase'
import { test, expect, describe } from 'bun:test'
import * as path from 'path'
import {
  rewriteImports,
  assertContextProvided,
  rewriteContextImports,
  executeCode,
  AsyncFunction,
  loadTransform,
  setCompilersForTests,
  TYPESCRIPT_VERSION,
  TYPESCRIPT_URL,
  SUCRASE_VERSION,
  SUCRASE_URL,
} from './code-transform.js'
import { importUrl } from './import-url.js'

describe("loadTransform('js')", () => {
  test('returns identity without loading a compiler', async () => {
    const transform = await loadTransform('js')
    const src = "const x = 1 // arbitrary vanilla JS\nconsole.log('hi')"
    // Identity: the code is returned byte-for-byte, no transpiler involved.
    expect((await transform(src, { transforms: ['typescript'] })).code).toBe(
      src
    )
  })
})

describe('rewriteImports', () => {
  test('rewrites named imports to destructuring', () => {
    const code = "import { div, span } from 'tosijs'"
    const result = rewriteImports(code, ['tosijs'])
    expect(result).toBe('const { div, span } = tosijs')
  })

  test('handles hyphenated module names', () => {
    const code = "import { icons } from 'tosijs-ui'"
    const result = rewriteImports(code, ['tosijs-ui'])
    expect(result).toBe('const { icons } = tosijsui')
  })

  test('rewrites multiple imports', () => {
    const code = [
      "import { div } from 'tosijs'",
      "import { icons } from 'tosijs-ui'",
    ].join('\n')
    const result = rewriteImports(code, ['tosijs', 'tosijs-ui'])
    expect(result).toContain('const { div } = tosijs')
    expect(result).toContain('const { icons } = tosijsui')
  })

  test('rewrites multiline imports', () => {
    const code = `import {
  div,
  span,
  button
} from 'tosijs'`
    const result = rewriteImports(code, ['tosijs'])
    // as many lines as it had, so that a later error's line is the one the author wrote
    expect(result).toBe('const\n\n\n\n { div, span, button } = tosijs')
  })

  test('handles superset module names without cross-matching', () => {
    const code = [
      "import { icons } from 'tosijs-ui'",
      "import { elements } from 'tosijs'",
    ].join('\n')
    const result = rewriteImports(code, ['tosijs', 'tosijs-ui'])
    expect(result).toContain('const { icons } = tosijsui')
    expect(result).toContain('const { elements } = tosijs')
    expect(result).not.toContain('import')
  })

  test('rewrites namespace imports', () => {
    const code = "import * as BABYLON from '@babylonjs/core'"
    const result = rewriteImports(code, ['@babylonjs/core'])
    expect(result).toBe('const BABYLON = babylonjscore')
  })

  test('rewrites default imports', () => {
    const code = "import Foo from 'my-lib'"
    const result = rewriteImports(code, ['my-lib'])
    expect(result).toBe('const Foo = mylib')
  })

  test('throws a clear error on a non-context import', () => {
    expect(() =>
      rewriteImports("import { foo } from 'bar'", ['tosijs'])
    ).toThrow(/unsupported import/)
  })

  test('handles dot-access imports', () => {
    const code = "import { elements } from 'tosijs'.elements"
    // Only the import part should be rewritten
    const result = rewriteImports(code, ['tosijs'])
    expect(result).toContain('const { elements } = tosijs')
  })
})

describe('every form of import (#4350)', () => {
  const KEYS = ['tosijs', 'tosijs-ui']
  const own = (code: string) => rewriteImports(code, KEYS)
  const fetched = (code: string) => rewriteImports(code, KEYS, {})

  test('a rename, and a default beside other names', () => {
    expect(own(`import { elements as els, tosi } from 'tosijs'`)).toBe(
      'const { elements: els, tosi } = tosijs'
    )
    expect(own(`import tosijs, { elements } from 'tosijs'`)).toBe(
      'const { elements } = tosijs'
    )
    expect(own(`import * as tosijs from 'tosijs'`)).toBe('')
    expect(own(`import a, * as b from 'tosijs'`)).toBe(
      'const a = tosijs, b = tosijs'
    )
    expect(fetched(`import a, * as b from 'pkg'`)).toBe(
      `const b = await import('${importUrl('pkg')}'), a = b.default`
    )
    expect(own(`import{elements}from'tosijs'`)).toBe(
      'const { elements } = tosijs'
    )
    expect(own(`import 'tosijs-ui/rating'\nrun()`)).toBe('\nrun()')
  })

  test('types are nothing, wherever they are from', () => {
    expect(own(`import type { ElementCreator } from 'tosijs'\nrun()`)).toBe(
      '\nrun()'
    )
    expect(own(`import type Three from 'three'\nrun()`)).toBe('\nrun()')
    expect(own(`import { type XinStyleSheet, vars } from 'tosijs'`)).toBe(
      'const { vars } = tosijs'
    )
    // `type` can be a name
    expect(own(`import type from 'tosijs'`)).toBe('const type = tosijs')
    expect(own(`import { type, type as kind } from 'tosijs'`)).toBe(
      'const { type, type: kind } = tosijs'
    )
  })

  test('the word in a string, a template, or a comment is left alone', () => {
    const code = [
      `import { tosi } from 'tosijs'`,
      'const shown = `',
      `import { a } from 'nowhere'`,
      `import { b } from 'tosijs'`,
      '`',
      `const said = "import { c } from 'tosijs'"`,
      `// import { d } from 'nowhere'`,
      `/*`,
      `import { e } from 'nowhere'`,
      `*/`,
      `const later = import('./x.js'), at = import.meta.url`,
    ]
    expect(own(code.join('\n'))).toBe(
      ['const { tosi } = tosijs', ...code.slice(1)].join('\n')
    )
    expect(fetched(code.join('\n'))).toBe(own(code.join('\n')))
  })

  test('comments among the names, and imports after other code', () => {
    expect(
      own(
        `import {\n  div, // the box's\n  /* text */ span,\n} from 'tosijs'\nrun()`
      )
    ).toBe('const\n\n\n { div, span } = tosijs\nrun()')
    expect(own(`run(); import { a } from 'tosijs'; run(a)`)).toBe(
      'run(); const { a } = tosijs; run(a)'
    )
  })

  test('what can’t be read is an error that quotes it', () => {
    expect(() => own(`run()\n  import a b from 'tosijs'`)).toThrow(
      /unsupported import `import a b from 'tosijs'`.*IS in the example context/
    )
    expect(() => own(`import fs = require('fs')`)).toThrow(/unsupported import/)
  })

  test('and they run', async () => {
    const seen: unknown[] = []
    await executeCode(
      `import ui, { rate as rating } from 'tosijs-ui'
       import type { Nothing } from 'tosijs'
       seen.push(rating, ui.rate)`,
      { tosijs: {}, 'tosijs-ui': { rate: 3 }, seen },
      async (code) => ({ code })
    )
    expect(seen).toEqual([3, 3])
  })
})

describe('AsyncFunction', () => {
  test('is a constructor', () => {
    expect(typeof AsyncFunction).toBe('function')
  })

  test('creates async functions', async () => {
    // @ts-expect-error AsyncFunction constructor typing
    const fn = new AsyncFunction('return 42')
    const result = await fn()
    expect(result).toBe(42)
  })

  test('accepts parameters', async () => {
    // @ts-expect-error AsyncFunction constructor typing
    const fn = new AsyncFunction('a', 'b', 'return a + b')
    const result = await fn(3, 4)
    expect(result).toBe(7)
  })
})

describe('rewriteImports → import-resolver (non-context imports)', () => {
  const P = {}
  test('named/default/namespace/side-effect + `as` rename', () => {
    expect(
      rewriteImports("import confetti from 'canvas-confetti'", [], P)
    ).toBe(
      `const confetti = (await import('${importUrl('canvas-confetti')}')).default`
    )
    expect(rewriteImports("import { nanoid } from 'nanoid'", [], P)).toBe(
      `const { nanoid } = await import('${importUrl('nanoid')}')`
    )
    expect(rewriteImports("import { a as x, b } from 'pkg'", [], P)).toBe(
      `const { a: x, b } = await import('${importUrl('pkg')}')`
    )
    expect(rewriteImports("import * as ns from 'pkg'", [], P)).toBe(
      `const ns = await import('${importUrl('pkg')}')`
    )
    expect(rewriteImports("import def, { a } from 'pkg'", [], P)).toBe(
      `const { default: def, a } = await import('${importUrl('pkg')}')`
    )
    expect(rewriteImports("import 'side-effect'", [], P)).toBe(
      `await import('${importUrl('side-effect')}')`
    )
  })
  test('context imports still const-inject; only the rest are fetched', () => {
    const out = rewriteImports(
      "import { tosi } from 'tosijs'\nimport confetti from 'canvas-confetti'",
      ['tosijs'],
      P
    )
    expect(out).toContain('const { tosi } = tosijs')
    expect(out).toContain(`await import('${importUrl('canvas-confetti')}')`)
  })
  test('preserves the newline — does not glue the next statement on', () => {
    expect(
      rewriteImports(
        "import { nanoid } from 'nanoid'\npreview.textContent = nanoid()",
        [],
        P
      )
    ).toBe(
      `const { nanoid } = await import('${importUrl('nanoid')}')\npreview.textContent = nanoid()`
    )
  })
  test('without a resolver, a non-context import is still unsupported', () => {
    expect(() => rewriteImports("import x from 'pkg'", [])).toThrow(
      /unsupported import/
    )
  })
})

/*
What an edited `ts` example is compiled with must be what this repo has, and so what the tests below
are about (the 1.14.0 review's F10a), and exact.

`typescript` is a CARET dev dep here, so the assertion is against the INSTALLED version: a
`bun update` moving 5.9.3 → 5.9.4 must fail this, not slip past a range check that would call
`^5.9.3` satisfied.
*/
test.each([
  ['typescript', TYPESCRIPT_VERSION, TYPESCRIPT_URL, ''],
  ['sucrase', SUCRASE_VERSION, SUCRASE_URL, '?bundle'],
])(
  'F10a: the %s pin matches the installed one, and is exact',
  async (name, version, url, rest) => {
    const installed = (
      await Bun.file(
        `${import.meta.dir}/../../node_modules/${name}/package.json`
      ).json()
    ).version
    expect(
      version,
      `live \`ts\` examples load ${name}@${version}; this repo has ${installed}`
    ).toBe(installed)
    expect(url).toBe(`https://esm.sh/${name}@${installed}${rest}`)
    expect(version, 'a range or tag defeats the point of pinning').toMatch(
      /^\d+\.\d+\.\d+$/
    )
  }
)

// #5972: TypeScript alone, and not by way of tjs-lang. #6466: the small compiler first.
describe("loadTransform('ts')", () => {
  /** What it became, and which compilers were asked. */
  const compile = async (code: string) => {
    const asked: string[] = []
    setCompilersForTests({
      typescript: {
        ...(typescript as any),
        transpileModule: (...args: [any, any]) => {
          asked.push('typescript')
          return typescript.transpileModule(...args)
        },
      },
      sucrase: {
        transform: (...args) => {
          asked.push('sucrase')
          return sucrase.transform(...args)
        },
      },
    })
    try {
      return { ...(await (await loadTransform('ts'))(code)), asked }
    } finally {
      setCompilersForTests()
    }
  }

  test('the types go, and nothing else changes', async () => {
    const { code, body, prelude, asked } = await compile(
      `interface A { x: number }\ninterface Size {}\nexport const a = ({ x }: A): boolean => x == ('1' as any)\nnew Map<string, Size>()`
    )
    expect(code).toContain('const a = ({ x }) => x == ')
    expect(code).toContain('new Map()')
    expect(code).not.toContain('export')
    // The console evaluates and shows this as what a line became.
    expect([prelude, body]).toEqual(['', code])
    expect(asked, 'TypeScript is 1 MB: not for this').toEqual(['sucrase'])
  })

  test('an error stays on its line', async () => {
    const source = `interface A {\n  x: number\n}\n\nconst a: A = { x: 1 }\nthrow a`
    const { code } = await compile(source)
    expect(code.split('\n').findIndex((l) => l.includes('throw'))).toBe(5)
  })

  test('what isn’t TypeScript says so, with its line', async () => {
    await expect(compile(`const a = 1\nconst b: = 2`)).rejects.toThrow(
      'Type expected. (line 2)'
    )
  })

  test('TypeScript is asked where the small one won’t do', async () => {
    const run = (code: string) => new Function(`${code}\nreturn a`)()
    for (const [source, value] of [
      // Left out without a word, and then N isn't defined.
      ['namespace N { export const b: number = 2 }\nconst a = N.b', 2],
      ['namespace Größe { export const b = 3 }\nconst a = Größe.b', 3],
      ['namespace N /* x */ {\n  export const b = 4\n}\nconst a = N.b', 4],
      // Some of its strings taken for numbers, which are listed twice.
      [`enum E { x = 'a', y = x }\nconst a = Object.keys(E).join()`, 'x,y'],
      // Refused, though it is right.
      ['const c: number = 1\nconst a = true ? (c) : d => d', 1],
    ] as const) {
      const { code, asked } = await compile(source)
      expect(run(code), source).toBe(value)
      expect(asked.at(-1), source).toBe('typescript')
    }
  })

  test('a type that kept two statements apart still does', async () => {
    // Without semicolons, as Prettier can write it. Joined, each of these is a call or an index.
    const before = `const f = Object.assign(() => [0], { 0: 'joined' }), out: any = [1]\n`
    for (const between of [
      'let a = f\ntype R = { id: number }\n;(out as any).push(1)',
      'let a = f\ntype R = { id: number }\n(out as any).push(1)',
      'let a = f\ninterface X {}\n[1].forEach(() => {})',
      'let a = f\ndeclare const z: number\n;[1].forEach(() => {})',
      'let a = f as any\n;(out as any).push(1)',
      'let a = f as any\n(out as any).push(1)',
      'let a = f!\n\n// a remark\n;[1].forEach(() => {})',
      'let a = f satisfies object\n[1].forEach(() => {})',
      'let a = f as any // that one\n// a remark\n(out as any).push(1)',
      'class A { x = 1\ndeclare y: number\n*z() {} }\nlet a = new A().x',
    ]) {
      const source = before + between
      const { code } = await compile(source)
      const { outputText } = typescript.transpileModule(source, {
        compilerOptions: { module: 99, target: 99 },
      })
      const run = (js: string) => {
        try {
          return typeof new Function(`${js}\nreturn a`)()
        } catch (error) {
          return String(error)
        }
      }
      expect(run(code), source).toBe(run(outputText))
    }
    const { code } = await compile(
      `interface P { a: number }\nfunction g() {\n  return <\n    P\n  >{ a: 1 }\n}\nconst a = g()`
    )
    expect(new Function(`${code}\nreturn a`)()).toEqual({ a: 1 })
  })

  test('and it isn’t asked for the sake of a line that only begins like that', async () => {
    for (const source of [
      `const a: number[][] = [\n  [1, 2],\n  [3, 4],\n]`,
      `interface A { x: number }\nconst a = f(\n  (x: A): number => x.x,\n  [1]\n)`,
      `type T = string\nconst a: T = b\n  ? 'c'\n  : 'd'\n;(a)`,
      `const t: string =\n  \`a \${b}\`\nfoo(t as string)\nbar()`,
    ])
      expect((await compile(source)).asked, source).toEqual(['sucrase'])
  })

  test('a constructor’s parameters are still properties', async () => {
    const { code } = await compile(
      `class C { constructor(private readonly p: number, public q = 'x') {} }`
    )
    expect(new Function(`${code}\nreturn { ...new C(1) }`)()).toEqual({
      p: 1,
      q: 'x',
    })
  })

  test('and both agree on what people write', async () => {
    const plain = (code: string) =>
      typescript
        .transpileModule(code, {
          compilerOptions: { module: 99, target: 99, removeComments: true },
        })
        .outputText.replace('export {};', '')
        .replace(/\s+/g, ' ')
        .replace(/\{ ;/g, '{') // where a declaration was
        .trim()
    for (const source of [
      `import { Foo, bar } from 'x'\nconst a: Foo = bar`,
      `import type { Foo } from 'x'\nexport type { Bar } from 'y'`,
      `class A<T extends B = C> extends D<T> implements E { static #p?: T; [k: string]: any; override m<U>(): void {} }`,
      `abstract class D { abstract z(): void; declare w: string; x?: string = 'x' }`,
      `const f = async <T,>(a: T, ...r: string[]): Promise<T> => a`,
      `function over(a: string): void\nfunction over(a: any) { return a }`,
      `const is = (a: unknown): a is string => typeof a === 'string'`,
      `const r = a < b && c > (d); const s = { n: 1 } satisfies P`,
      `a?.b!.c![0]!(); let x!: number; for (const y of z as number[]) {}`,
      `function g(this: Window) { return this }\ndeclare global { interface Window { a: 1 } }`,
      `const t = /<T>/.test(\`a \${b as string} <T>\`); const type = 2; const u = <number>b`,
      `class A { @log x = 1; accessor y: number = 1; get z(): number { return 1 } }`,
    ]) {
      const { code, asked } = await compile(source)
      expect(asked, source).toEqual(['sucrase'])
      expect(plain(code), source).toBe(plain(source))
    }
  })
})

/*
Double-quoted specifiers (#141).

The three context rewrites hardcoded `'${m}'`, so the identical import failed on quote style
alone. That is a papercut on its own — what made it serious is Prettier: it formats fenced code
inside markdown and normalises quotes to double, so on any project that formats its `.md`,
EVERY live example silently became a non-running one. The only symptom was a build warning that
reads as advisory. Reported from tosijs-3d-ensemble, where the README's headline example had
never run for the life of the repo — and because it never ran, nothing noticed it also called a
function the package does not export.
*/
describe('#141: quote style must not decide whether an example runs', () => {
  const CTX = ['tosijs', 'tosijs-ui']

  test.each([
    [
      'named',
      `import { elements } from %Qtosijs%Q`,
      'const { elements } = tosijs',
    ],
    ['namespace', `import * as X from %Qtosijs%Q`, 'const X = tosijs'],
    ['default', `import Foo from %Qtosijs-ui%Q`, 'const Foo = tosijsui'],
    [
      'the .elements accessor',
      `import { div } from %Qtosijs%Q.elements`,
      'const { div } = tosijs.elements',
    ],
  ])('%s reads the same single- or double-quoted', (_label, tpl, expected) => {
    expect(rewriteImports(tpl.replace(/%Q/g, "'"), CTX)).toBe(expected)
    expect(rewriteImports(tpl.replace(/%Q/g, '"'), CTX)).toBe(expected)
  })

  test('a part of tosijs-ui is the page’s own copy of it (#6016)', () => {
    // What an app writes for what the root leaves out, so the example can be pasted.
    for (const [clause, target] of [
      ['{ tosiQr }', '{ tosiQr }'],
      ['{ tosiQr as qr }', '{ tosiQr: qr }'],
      ['* as qr', 'qr'],
    ])
      for (const from of ['tosijs-ui/qr', 'tosijs-ui/qr.js'])
        expect(rewriteImports(`import ${clause} from '${from}'`, CTX)).toBe(
          `const ${target} = tosijsui`
        )
    expect(() =>
      assertContextProvided(`import { tosiQr } from 'tosijs-ui/qr'`, {
        'tosijs-ui': undefined,
      })
    ).toThrow(/imports from 'tosijs-ui'/)
  })

  test('a page whose bundle has no such part fetches it, if it can', async () => {
    /** `a` and `b`, in an example that is run on a page with `page` for tosijs-ui. */
    const taken = (statement: string, page: object) => {
      const code = rewriteImports(statement, CTX, {})
      const load = async (from: string) => ({ default: from, a: from, b: from })
      // @ts-expect-error AsyncFunction constructor typing
      return new AsyncFunction(
        'tosijsui',
        'load',
        `${code.replace('import(', 'load(')}\nreturn [a, b]`
      )(page, load)
    }
    const both = `import { a, bee as b } from 'tosijs-ui/qr'`
    const fetched = importUrl('tosijs-ui/qr')
    // One copy is enough: a second would register each element twice.
    expect(await taken(both, { a: 1, bee: 2 })).toEqual([1, 2])
    expect(await taken(both, { a: 1 })).toEqual([fetched, undefined])
    expect(
      await taken(`import a, { b } from 'tosijs-ui/qr'`, { b: 2 })
    ).toEqual([fetched, fetched])
    // The root is always the page's, and so is any other package it has.
    expect(rewriteImports(`import { a } from 'tosijs-ui'`, CTX, {})).toBe(
      'const { a } = tosijsui'
    )
    expect(rewriteImports(`import { a } from '@x/core'`, ['@x/core'], {})).toBe(
      'const { a } = xcore'
    )
  })

  test('or it says which name is missing, and from where', () => {
    const says = (statement: string) => () =>
      assertContextProvided(statement, { 'tosijs-ui': { tosiSelect: 1 } })
    expect(
      says(`import { tosiQr, type QrOptions } from 'tosijs-ui/qr'`)
    ).toThrow(/`tosiQr` from 'tosijs-ui\/qr'/)
    expect(says(`import { tosiSelect } from 'tosijs-ui/select'`)).not.toThrow()
    expect(says(`import type { Q } from 'tosijs-ui/qr'`)).not.toThrow()
    // A name the root hasn't got is undefined there, as it always was.
    expect(says(`import { tosiQr } from 'tosijs-ui'`)).not.toThrow()
  })

  test('a type is not a name that a page can lack, though nothing says it is one', async () => {
    // Right in a `ts` example, and `tsc` agrees (1.22.0 re-review).
    const page = { 'tosijs-ui': { popMenu: 1 } }
    const says = (code: string) => () => assertContextProvided(code, page)
    const both = `import { popMenu, MenuItem } from 'tosijs-ui/menu'\n`
    for (const use of [
      `const items: MenuItem[] = []`,
      `const items = [] as MenuItem[]\nconst m = new Map<string, MenuItem>()`,
      `interface Mine extends MenuItem { a: 1 }`,
      `const f = (item: MenuItem) => item.caption // a MenuItem.caption`,
      `const f = <T extends MenuItem>(item: T) => 'new MenuItem()'`,
    ]) {
      expect(says(both + use), use).not.toThrow()
      // And no reason to fetch a second copy of the part.
      expect(rewriteImports(both + use, CTX, {})).toContain(
        `= ["popMenu"].every((n) => n in tosijsui) ? tosijsui : `
      )
    }
    expect(
      rewriteImports(`import { MenuItem } from 'tosijs-ui/menu'`, CTX, {})
    ).toBe('const { MenuItem } = tosijsui')
    // A class has a capital too, and the code can't do without one that it uses.
    for (const use of [
      `new TosiQr()`,
      `class Mine extends TosiQr {}`,
      `const a = b instanceof TosiQr`,
      `TosiQr.elementCreator()`,
      `TosiQr?.name`,
      `TosiQr({})`,
    ])
      expect(
        says(`import { TosiQr } from 'tosijs-ui/qr'\n${use}`),
        use
      ).toThrow(/`TosiQr` from 'tosijs-ui\/qr'/)
    expect(
      says(`import { TosiQr as Code } from 'tosijs-ui/qr'\nnew Code()`)
    ).toThrow(/`TosiQr`/)
  })

  test('every type we export has a capital, which is how that is told', async () => {
    const src = path.resolve(import.meta.dir, '..')
    const small: string[] = []
    let types = 0
    for (const file of new Bun.Glob('**/*.ts').scanSync(src)) {
      const text = await Bun.file(path.join(src, file)).text()
      for (const [, name] of text.matchAll(
        /^export (?:declare )?(?:type|interface) ([\w$]+)/gm
      )) {
        types++
        if (!/^[A-Z]/.test(name)) small.push(`${file}: ${name}`)
      }
    }
    expect(small).toEqual([])
    expect(types).toBeGreaterThan(100)
  })

  test('but not what no page has, nor a part of any other package', () => {
    for (const from of [
      'tosijs-ui/site',
      'tosijs-ui/test-setup',
      'tosijs-ui/inline-tests',
      'tosijs-ui/qr-svg',
      'tosijs-ui/codemirror',
      'tosijs-ui/icons/data/menu',
      'tosijs-ui/no-such-part',
      'tosijs-uix',
      'tosijs/state',
    ]) {
      const statement = `import { a } from '${from}'`
      expect(() => rewriteImports(statement, CTX), from).toThrow(
        /not in the example context/
      )
      expect(rewriteImports(statement, CTX, {})).toBe(
        `const { a } = await import('${importUrl(from)}')`
      )
    }
    // `three/examples/…` is not `three`.
    expect(
      rewriteImports(`import { O } from 'three/examples/O.js'`, ['three'], {})
    ).toBe(`const { O } = await import('${importUrl('three/examples/O.js')}')`)
  })

  test('a part the site provides itself is that', () => {
    const own = [...CTX, 'tosijs-ui/mine']
    expect(rewriteImports(`import { a } from 'tosijs-ui/mine'`, own)).toBe(
      'const { a } = tosijsuimine'
    )
    // Also where it is asked whether the page has it, and there it was looked for in the root.
    const statement = `import { tosiQr } from 'tosijs-ui/qr'`
    const page = { 'tosijs-ui': {}, 'tosijs-ui/qr': { tosiQr: 1 } }
    expect(() => assertContextProvided(statement, page)).not.toThrow()
    expect(() =>
      assertContextProvided(statement, { ...page, 'tosijs-ui/qr': undefined })
    ).toThrow(/imports from 'tosijs-ui\/qr'/)
    // And the root isn't what is missing, when it is only the root that is.
    expect(() =>
      assertContextProvided(statement, { ...page, 'tosijs-ui': undefined })
    ).not.toThrow()
  })

  test('the error names the specifier, not the grammar', () => {
    // A package the context does not carry: say THAT, and say which ones it does.
    let msg = ''
    try {
      rewriteImports(`import { x } from "no-such-pkg"`, CTX)
    } catch (e) {
      msg = (e as Error).message
    }
    expect(msg).toContain('no-such-pkg')
    expect(msg).toContain('not in the example context')
    expect(msg).toContain('tosijs-ui')
  })

  test('a context package in an unhandled CLAUSE says the clause is the problem', () => {
    let msg = ''
    try {
      // `import a, * as b from` is valid JS the rewriter does not handle.
      rewriteImports(`import a b from 'tosijs'`, CTX)
    } catch (e) {
      msg = (e as Error).message
    }
    expect(msg).toContain('IS in the example context')
    expect(msg).toContain('CLAUSE')
  })
})

// #210 item 4: a context key with no value used to surface as a destructuring error.
describe('assertContextProvided', () => {
  test('an import from a listed-but-missing module fails with a sentence naming it', () => {
    expect(() =>
      assertContextProvided(`import { tosiTabs } from 'tosijs-ui'`, {
        tosijs: {},
        'tosijs-ui': undefined,
      })
    ).toThrow(/imports from 'tosijs-ui'.*bundleEntry/s)
  })

  test('either quote style counts', () => {
    expect(() =>
      assertContextProvided(`import * as ui from "tosijs-ui"`, {
        'tosijs-ui': undefined,
      })
    ).toThrow(/tosijs-ui/)
  })

  test('a missing module nobody imports is not an error', () => {
    expect(() =>
      assertContextProvided(`import { elements } from 'tosijs'`, {
        tosijs: {},
        'tosijs-ui': undefined,
      })
    ).not.toThrow()
  })

  test('a commented-out or quoted import is not an import (1.16.7 review)', () => {
    // An example carrying either ran fine before this check existed, so it must still.
    const context = { 'tosijs-ui': undefined }
    for (const code of [
      `// import { tosiTabs } from 'tosijs-ui'\nconsole.log(1)`,
      `const s = "see: import x from 'tosijs-ui'"`,
      `/*\n * import { a } from 'tosijs-ui'\n */`,
    ]) {
      expect(() => assertContextProvided(code, context)).not.toThrow()
    }
  })

  test('a multi-line import and one after a semicolon both count', () => {
    const context = { 'tosijs-ui': undefined }
    expect(() =>
      assertContextProvided(`import {\n  a,\n  b,\n} from 'tosijs-ui'`, context)
    ).toThrow(/tosijs-ui/)
    expect(() =>
      assertContextProvided(
        `const x = 1; import { a } from 'tosijs-ui'`,
        context
      )
    ).toThrow(/tosijs-ui/)
  })

  test('rewriteContextImports checks, then rewrites', () => {
    expect(() =>
      rewriteContextImports(`import { a } from 'tosijs-ui'`, {
        'tosijs-ui': undefined,
      })
    ).toThrow(/tosijs-ui/)
    expect(
      rewriteContextImports(`import { a } from 'tosijs-ui'`, {
        'tosijs-ui': { a: 1 },
      })
    ).toBe('const { a } = tosijsui')
  })

  test("'tosijs' missing does not blame an import from 'tosijs-ui'", () => {
    // The name is matched whole: 'tosijs' is a prefix of 'tosijs-ui'.
    expect(() =>
      assertContextProvided(`import { x } from 'tosijs-ui'`, {
        tosijs: undefined,
        'tosijs-ui': {},
      })
    ).not.toThrow()
  })
})

/*
The parts that an example may import (PAGE_PARTS), held against the bundle that the pages run (1.22.0
review, M1). In a process of its own: that bundle registers every element, and sets for everybody
what other tests set for themselves.
*/
test('every part an example may import is on the page, all of it', async () => {
  const src = path.resolve(import.meta.dir, '..')
  const script = `
    const src = ${JSON.stringify(src)}
    const { rewriteImports } = await import(src + '/live-example/code-transform.ts')
    await import(src + '/index-iife.ts')
    const may = (part) => {
      try {
        rewriteImports("import { a } from 'tosijs-ui/" + part + "'", ['tosijs-ui'])
        return true
      } catch {
        return false
      }
    }
    // The parts whose file has another name.
    const elsewhere = {
      'live-example': 'live-example/index',
      'doc-browser': 'doc-browser-entry',
      'checklist-panel': 'doc-system/checklist-panel',
    }
    const files = [...new Bun.Glob('*.ts').scanSync(src)]
      .map((file) => file.slice(0, -3))
      .filter((file) => !/[.](test|d)$|-entry$|^(index|index-iife|version|test-setup)$/.test(file))
    const answer = { right: [], wrong: [] }
    for (const part of new Set([...files, ...Object.keys(elsewhere)])) {
      const names = Object.keys(await import(src + '/' + (elsewhere[part] ?? part) + '.ts'))
      if (!names.length) continue
      const missing = names.filter((name) => !(name in globalThis.xinjsui))
      if (may(part) === !missing.length) answer.right.push(part)
      else answer.wrong.push(may(part) ? part + ': no ' + missing : part + ': is on the page')
    }
    console.log('ANSWER' + JSON.stringify(answer))
  `
  const child = Bun.spawn(
    ['bun', '--preload', `${src}/test-setup.ts`, '-e', script],
    { cwd: path.dirname(src), stdout: 'pipe', stderr: 'pipe' }
  )
  const [out, err] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ])
  const answer = out.split('\n').find((line) => line.startsWith('ANSWER'))
  expect(answer, err).toBeTruthy()
  const { right, wrong } = JSON.parse(answer!.slice('ANSWER'.length))
  expect(wrong).toEqual([])
  expect(right.length).toBeGreaterThan(60)
}, 60_000)
