import typescript from 'typescript'
import { test, expect, describe } from 'bun:test'
import * as path from 'path'
import {
  rewriteImports,
  assertContextProvided,
  rewriteContextImports,
  executeCode,
  AsyncFunction,
  loadTransform,
  setTypeScriptForTests,
  shapeTjsOutput,
  TJS_VERSION,
  transformAvailable,
  TYPESCRIPT_VERSION,
  TYPESCRIPT_URL,
} from './code-transform.js'

describe("loadTransform('js')", () => {
  test('returns identity without loading the tjs transpiler', async () => {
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
  const fetched = (code: string) => rewriteImports(code, KEYS, '/lib/')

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
      "const b = await import('/lib/pkg'), a = b.default"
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
  const P = '/lib/'
  test('named/default/namespace/side-effect + `as` rename', () => {
    expect(
      rewriteImports("import confetti from 'canvas-confetti'", [], P)
    ).toBe("const confetti = (await import('/lib/canvas-confetti')).default")
    expect(rewriteImports("import { nanoid } from 'nanoid'", [], P)).toBe(
      "const { nanoid } = await import('/lib/nanoid')"
    )
    expect(rewriteImports("import { a as x, b } from 'pkg'", [], P)).toBe(
      "const { a: x, b } = await import('/lib/pkg')"
    )
    expect(rewriteImports("import * as ns from 'pkg'", [], P)).toBe(
      "const ns = await import('/lib/pkg')"
    )
    expect(rewriteImports("import def, { a } from 'pkg'", [], P)).toBe(
      "const { default: def, a } = await import('/lib/pkg')"
    )
    expect(rewriteImports("import 'side-effect'", [], P)).toBe(
      "await import('/lib/side-effect')"
    )
  })
  test('context imports still const-inject; only the rest hit /lib/', () => {
    const out = rewriteImports(
      "import { tosi } from 'tosijs'\nimport confetti from 'canvas-confetti'",
      ['tosijs'],
      P
    )
    expect(out).toContain('const { tosi } = tosijs')
    expect(out).toContain("await import('/lib/canvas-confetti')")
  })
  test('preserves the newline — does not glue the next statement on', () => {
    expect(
      rewriteImports(
        "import { nanoid } from 'nanoid'\npreview.textContent = nanoid()",
        [],
        P
      )
    ).toBe(
      "const { nanoid } = await import('/lib/nanoid')\npreview.textContent = nanoid()"
    )
  })
  test('without a prefix, a non-context import is still unsupported', () => {
    expect(() => rewriteImports("import x from 'pkg'", [])).toThrow(
      /unsupported import/
    )
  })
})

/*
The CDN pin and the dev dep must not drift (#135).

`TJS_VERSION` is what the PUBLISHED site fetches from jsdelivr/unpkg; the devDependency is what
the tests and the local build run against. They live in different files, so nothing stops them
diverging — and the failure is invisible in exactly the place it matters: every lane here would
stay green while the deployed site transpiled with a different version of tjs-lang.

Found because we had sat on `0.13.4` long enough for it to be deprecated.

An exact PRERELEASE (`0.14.0-rc.0`) is still an exact version, and verifying a tjs-lang rc means
pinning one — so the check admits a prerelease suffix and rejects only ranges.
*/
test('#135: the CDN pin matches the installed tjs-lang', async () => {
  const pkg = await Bun.file(`${import.meta.dir}/../../package.json`).json()
  const declared = pkg.devDependencies['tjs-lang']
  expect(
    declared,
    'the dev dep should be an EXACT version — a range would make this check meaningless'
  ).toMatch(/^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/)
  expect(
    TJS_VERSION,
    `TJS_VERSION (${TJS_VERSION}) is what the published site fetches; package.json says ${declared}`
  ).toBe(declared)
})

/*
The same drift, one level down (the 1.14.0 review's F10a).

tjs-lang's `fromTS` defaults to `https://esm.sh/typescript@5` — an unpinned major range, the
only hop in the live-example chain that was neither same-origin nor pinned, and invisible to
`bun.lock` and `bun audit`. We now pass an exact `typescriptUrl`, which means a second pin that
can silently diverge from the compiler this repo actually type-checks with.

`typescript` is a CARET dev dep here (unlike tjs-lang), so the assertion is against the
INSTALLED version — a `bun update` moving 5.9.3 → 5.9.4 must fail this, not slip past a range
check that would call `^5.9.3` satisfied.
*/
test('F10a: the TypeScript pin matches the installed compiler, and is exact', async () => {
  const installed = (
    await Bun.file(
      `${import.meta.dir}/../../node_modules/typescript/package.json`
    ).json()
  ).version
  expect(
    TYPESCRIPT_VERSION,
    `live \`ts\` examples load typescript@${TYPESCRIPT_VERSION}; this repo type-checks with ${installed}`
  ).toBe(installed)
  expect(TYPESCRIPT_URL).toBe(`https://esm.sh/typescript@${installed}`)
  expect(
    TYPESCRIPT_URL,
    'a range or tag here defeats the point of pinning'
  ).toMatch(/@\d+\.\d+\.\d+$/)
})

// #5972: TypeScript alone, and not by way of tjs-lang.
describe("loadTransform('ts')", () => {
  const compile = async (code: string) => {
    setTypeScriptForTests(typescript as any)
    try {
      return await (
        await loadTransform('ts')
      )(code)
    } finally {
      setTypeScriptForTests()
    }
  }

  test('the types go, and nothing else changes', async () => {
    const { code, body, prelude } = await compile(
      `enum Size { small, large }\ninterface A { x: number }\nexport const a = ({ x }: A): boolean => x == ('1' as any)\nnew Map<string, Size>()`
    )
    expect(code).toContain('const a = ({ x }) => x == ')
    expect(code).toContain('new Map()')
    expect(code).not.toContain('export')
    // The console evaluates and shows this as what a line became.
    expect([prelude, body]).toEqual(['', code])
  })

  test('what isn’t TypeScript says so, with its line', async () => {
    await expect(compile(`const a = 1\nconst b: = 2`)).rejects.toThrow(
      'Type expected. (line 2)'
    )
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
      const code = rewriteImports(statement, CTX, '/lib/')
      const load = async (from: string) => ({ default: from, a: from, b: from })
      // @ts-expect-error AsyncFunction constructor typing
      return new AsyncFunction(
        'tosijsui',
        'load',
        `${code.replace('import(', 'load(')}\nreturn [a, b]`
      )(page, load)
    }
    const both = `import { a, bee as b } from 'tosijs-ui/qr'`
    const fetched = '/lib/tosijs-ui/qr'
    // One copy is enough: a second would register each element twice.
    expect(await taken(both, { a: 1, bee: 2 })).toEqual([1, 2])
    expect(await taken(both, { a: 1 })).toEqual([fetched, undefined])
    expect(
      await taken(`import a, { b } from 'tosijs-ui/qr'`, { b: 2 })
    ).toEqual([fetched, fetched])
    // The root is always the page's, and so is any other package it has.
    expect(rewriteImports(`import { a } from 'tosijs-ui'`, CTX, '/lib/')).toBe(
      'const { a } = tosijsui'
    )
    expect(
      rewriteImports(`import { a } from '@x/core'`, ['@x/core'], '/lib/')
    ).toBe('const { a } = xcore')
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
      expect(rewriteImports(both + use, CTX, '/lib/')).toContain(
        `= ["popMenu"].every((n) => n in tosijsui) ? tosijsui : `
      )
    }
    expect(
      rewriteImports(`import { MenuItem } from 'tosijs-ui/menu'`, CTX, '/lib/')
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
      expect(rewriteImports(statement, CTX, '/lib/')).toBe(
        `const { a } = await import('/lib/${from}')`
      )
    }
    // `three/examples/…` is not `three`.
    expect(
      rewriteImports(
        `import { O } from 'three/examples/O.js'`,
        ['three'],
        '/lib/'
      )
    ).toBe(`const { O } = await import('/lib/three/examples/O.js')`)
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

/*
Never diagnose a dialect you cannot parse (#154).

`loadTransform` degrades to identity when tjs-lang is unresolvable — right at RUNTIME, where
an example should still render something. It is wrong for a build-time check: identity means
valid TJS gets parsed as raw JavaScript and the author is told to fix correct code. The
reporter got ~30 such errors, each ending "Fix the code", about code their own toolchain
accepts.

`transformAvailable` is the question `checkExamples` must ask first. The SKIP itself is only
reachable with tjs-lang absent, so it is covered at integration level rather than here — this
pins the predicate the skip depends on.
*/
test('#154: transformAvailable reports what can actually be parsed', async () => {
  // `js` needs no transpiler, so it is always available.
  expect(await transformAvailable('js')).toBe(true)
  // tjs-lang IS installed here, so these are true; the point of the function is that it
  // returns FALSE rather than silently handing back an identity transform.
  expect(await transformAvailable('tjs')).toBe(true)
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
#210 item 5 and #216: what an example keeps of a tjs-lang transpile. The installed tjs-lang
may predate both `stripExports` and `prelude`/`body`, so the rule is tested on its own.
*/
describe('shapeTjsOutput', () => {
  const strip = (code: string) => code.replace(/export (default )?/g, '')

  test('export is removed from the code, and from the body, when tjs-lang can', () => {
    const out = shapeTjsOutput(
      {
        code: 'const rt = 1\nexport const a = 1',
        prelude: 'const rt = 1\n',
        body: 'export const a = 1',
        testRunner: 'run()',
      },
      strip
    )
    expect(out).toEqual({
      code: 'const rt = 1\nconst a = 1',
      prelude: 'const rt = 1\n',
      body: 'const a = 1',
      testRunner: 'run()',
    })
  })

  test('with an older tjs-lang the code is left as it is', () => {
    expect(shapeTjsOutput({ code: 'export const a = 1' }, null)).toEqual({
      code: 'export const a = 1',
    })
  })

  test('code with no export is never handed to the parser', () => {
    let calls = 0
    shapeTjsOutput({ code: 'const exported = 1' }, (code) => {
      calls += 1
      return code
    })
    expect(calls).toBe(0)
  })

  test('prelude and body are kept only as a pair', () => {
    expect(shapeTjsOutput({ code: 'x', body: 'x' }, undefined)).toEqual({
      code: 'x',
    })
    // '' is a real prelude: the line needed no runtime.
    expect(
      shapeTjsOutput({ code: 'x', prelude: '', body: 'x' }, undefined)
    ).toEqual({ code: 'x', prelude: '', body: 'x' })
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
