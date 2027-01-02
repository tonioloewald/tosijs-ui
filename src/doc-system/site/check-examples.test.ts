import { describe, expect, test } from 'bun:test'
import { checkExamples, exampleModuleSource } from './check-examples.js'
import type { Doc } from './docs.js'

const doc = (filename: string, text: string): Doc => ({
  filename,
  title: filename,
  path: filename,
  text,
})

describe('checkExamples', () => {
  test('clean js example produces no problems', async () => {
    const { problems } = await checkExamples([
      doc(
        'ok.md',
        "# ok\n\n```js\nimport { elements } from 'tosijs'\nconst { div } = elements\n```\n"
      ),
    ])
    expect(problems).toHaveLength(0)
  })

  test('an unsupported (non-context) import WARNS, not fails — display-only, build survives', async () => {
    const { problems, warnings } = await checkExamples([
      doc('bad.md', "```js\nimport { x } from './relative'\n```\n"),
    ])
    // Not a code defect — the environment just can't provide the dep. Warn, don't
    // fail the build (this is the fragility fix: illustrative snippets don't break it).
    expect(problems).toHaveLength(0)
    expect(warnings).toHaveLength(1)
    expect(warnings[0].filename).toBe('bad.md')
    expect(warnings[0].lang).toBe('js')
    expect(warnings[0].error).toMatch(/unsupported import/)
  })

  test('a syntax error FAILS — real breakage stays fatal', async () => {
    const { problems, warnings } = await checkExamples([
      doc('syntax.md', '```js\nconst broken = (\n```\n'),
    ])
    expect(problems).toHaveLength(1)
    expect(problems[0].lang).toBe('js')
    expect(warnings).toHaveLength(0)
  })

  test('the two are separated: a syntax error fails while an unsupported import only warns', async () => {
    const { problems, warnings } = await checkExamples([
      doc('syntax.md', '```js\nconst broken = (\n```\n'),
      doc('import.md', "```ts\nimport { x } from 'ngx-tosijs'\n```\n"),
    ])
    expect(problems.map((p) => p.filename)).toEqual(['syntax.md'])
    expect(warnings.map((w) => w.filename)).toEqual(['import.md'])
  })

  test('valid TypeScript (type annotations) transpiles clean — no false positive', async () => {
    const { problems } = await checkExamples([
      doc('ts.md', "```ts\nconst xs: string[] = ['a']\nvoid xs.length\n```\n"),
    ])
    expect(problems).toHaveLength(0)
  })

  test('display-only `typescript` and html/css blocks are not executed', async () => {
    const { problems } = await checkExamples([
      // `typescript` (not `ts`) is illustrative — a bare object fragment that
      // would never build as a statement is fine because it never runs.
      doc('display.md', '```typescript\nbook: { include: ["**"] }\n```\n'),
      doc(
        'markup.md',
        '```html\n<tosi-widget></tosi-widget>\n```\n```css\n.x { color: red }\n```\n'
      ),
    ])
    expect(problems).toHaveLength(0)
  })

  test('recurses into blockquotes (where fences hide from a line-anchored grep)', async () => {
    const { problems } = await checkExamples([
      doc('quote.md', '> intro\n>\n> ```js\n> const broken = (\n> ```\n'),
    ])
    expect(problems).toHaveLength(1)
    expect(problems[0].filename).toBe('quote.md')
  })

  test('bakes a ts block (keyed by source text) but not js', async () => {
    const jsSrc = "import { elements } from 'tosijs'\nconst { div } = elements"
    const tsSrc = "const s: string = 'a'\nvoid s"
    const { problems, bakes } = await checkExamples([
      doc('js.md', '```js\n' + jsSrc + '\n```\n'),
      doc('ts.md', '```ts\n' + tsSrc + '\n```\n'),
    ])
    expect(problems).toHaveLength(0)
    // Bakes are grouped per doc filename. js needs no compiling.
    expect(bakes.has('js.md')).toBe(false)
    const ts = bakes.get('ts.md')?.get(tsSrc)
    expect(ts?.dialect).toBe('ts')
    expect(ts?.js).toBe('const s = "a";\nvoid s;\n')
  })
})

// ── contextKeys reach the check from config (tosijs-ui#71) ───────────────────

test('REGRESSION: a library documenting ITSELF can keep the guard on', async () => {
  /*
  The check resolves example imports against the doc-system's example context, which
  defaults to tosijs / tosijs-ui. A library whose own pages `import … from 'my-lib'` failed
  every example, and the only escape was `checkExamples: false`.

  With the guard off, broken snippets ship. One adopter published a page teaching its own
  core contract with a hard SyntaxError in the example, and ten pages importing a symbol
  their barrel did not export — exactly what this check exists to catch.
  */
  const corpus = [
    {
      filename: 'guide.md',
      title: 'Guide',
      text: "# Guide\n\n```js\nimport { thing } from 'my-lib'\nconsole.log(thing)\n```\n",
    },
  ]
  const withoutKey = await checkExamples(corpus as any)
  expect(
    withoutKey.problems.length + withoutKey.warnings.length
  ).toBeGreaterThan(0)

  const withKey = await checkExamples(corpus as any, {
    contextKeys: ['tosijs', 'tosijs-ui', 'my-lib'],
  })
  expect(withKey.problems).toEqual([])
  expect(withKey.warnings).toEqual([])
})

test('the default context is still tosijs / tosijs-ui', async () => {
  const corpus = [
    {
      filename: 'g.md',
      title: 'G',
      text: "# G\n\n```js\nimport { tosi } from 'tosijs'\nvoid tosi\n```\n",
    },
  ]
  const out = await checkExamples(corpus as any)
  expect(out.problems).toEqual([])
})

/*
A fence that will never run must not fail a build (review major M2).

`collectCodeTokens` reduced the info string with `dialectOf`, so ` ```js:static ` became `js`
and the only gate was "is the language executable". A block marked illustrative — or any block
under `liveExamples: 'opt-in'` that never asked to run — hard-failed the build over its syntax,
and the failure message advised retagging it as `typescript`: exactly the mislabelling this
release exists to abolish.

Now gated on the SAME `isLiveFence` the highlighter and `insertExamples` use, which is what
`example-policy.ts` exists to guarantee.
*/
describe('#M2: checkExamples honours the example policy', () => {
  // Not JavaScript, so it fails only when it is actually checked.
  const SRC = 'function foo(! a: 0) { }'
  const docs = (fence: string) =>
    [
      {
        filename: 'a.md',
        title: 'A',
        text: '# A\n\n```' + fence + '\n' + SRC + '\n```\n',
      },
    ] as never

  test('a plain executable fence is still checked — the gate did not go away', async () => {
    const r = await checkExamples(docs('js'), {})
    expect(r.problems.length).toBe(1)
  })

  test('`:static` is illustration — not checked, not failed', async () => {
    const r = await checkExamples(docs('js:static'), {})
    expect(r.problems).toEqual([])
  })

  test("under 'opt-in', an unmarked fence is illustration too", async () => {
    const r = await checkExamples(docs('js'), { liveExamples: 'opt-in' })
    expect(r.problems).toEqual([])
  })

  test("under 'opt-in', a fence that ASKS to run is still checked", async () => {
    const r = await checkExamples(docs('js:inline'), { liveExamples: 'opt-in' })
    expect(r.problems.length).toBe(1)
  })
})

describe('overridden built-in dialects (#2463)', () => {
  const doc = (lang: string, text: string) =>
    [
      {
        filename: 'd.md',
        title: 'D',
        text: '```' + lang + '\n' + text + '\n```\n',
      },
    ] as any

  test('a built-in the site replaces is not checked or baked: the site transform runs it', async () => {
    // syntax the build's compiler rejects, but the site's own accepts
    const r = await checkExamples(doc('ts', 'this is (not valid js'), {
      overriddenDialects: ['ts'],
    })
    expect(r.problems).toEqual([])
    expect(r.bakes.size).toBe(0)
  })

  test('test blocks are still checked: they are plain js whatever the site overrides', async () => {
    const r = await checkExamples(doc('test', 'this is (not valid js'), {
      overriddenDialects: ['js'],
    })
    expect(r.problems.length).toBe(1)
  })
})

describe('module-style examples (#210)', () => {
  test('a ts example may export; a js one may not, and is told', async () => {
    const { problems } = await checkExamples([
      doc(
        'm-ts.md',
        '```ts\nexport const n: number = 1\nexport function f(): number { return n }\n```\n'
      ),
      doc('m-js.md', '```js\nexport const n = 1\n```\n'),
    ])
    expect(problems.map((p) => p.filename)).toEqual(['m-js.md'])
  })
})

describe('#245: exampleModules', () => {
  test('every script example is baked with a module; test blocks and the default are not', async () => {
    const corpus = [
      doc(
        'm.md',
        "```js\nimport { elements } from 'tosijs'\npreview.append(elements.b('hi'))\n```\n```test\ntest('x', () => {})\n```\n"
      ),
    ]
    const plain = await checkExamples(corpus)
    expect(plain.bakes.size).toBe(0) // js needs no compiling
    const { bakes, problems } = await checkExamples(corpus, { modules: true })
    expect(problems).toEqual([])
    const docBakes = [...bakes.get('m.md')!.values()]
    expect(docBakes).toHaveLength(1)
    expect(docBakes[0].dialect).toBe('js')
    expect(docBakes[0].moduleSource).toStartWith(
      'export default async function ({ preview, console, tosijs, tosijsui }) {'
    )
  })

  test('the module body starts on line 1, so error lines are the example’s own', () => {
    const source = exampleModuleSource('a()\nb()', ['tosijs'])
    expect(source.split('\n')[1]).toBe('b()')
  })

  test('an example with its own console is built without the injected one, as at run time', () => {
    expect(
      exampleModuleSource('const console = { log() {} }', ['tosijs'])
    ).toStartWith('export default async function ({ preview, tosijs }) {')
  })

  test('code a module cannot hold is a problem with the example, not a broken file', async () => {
    const { problems } = await checkExamples(
      [doc('s.md', "```js\n'use strict'\npreview.textContent = 'x'\n```\n")],
      { modules: true }
    )
    expect(problems).toHaveLength(1)
    expect(problems[0].error).toContain('cannot run as a module')
  })
})

describe('#245: writeExampleModules', () => {
  test('writes each module once, by content hash, and points the bake at its URL', async () => {
    const { mkdtempSync, readdirSync, readFileSync } = await import('fs')
    const { tmpdir } = await import('os')
    const { writeExampleModules } = await import('./orchestrator.js')
    const dir = `${mkdtempSync(`${tmpdir()}/ex-mod-`)}/_examples`
    const same = 'export default async function ({ preview }) {}\n'
    const bakes = new Map([
      [
        'a.md',
        new Map([
          ['x', { dialect: 'js', js: '', moduleSource: same }],
          ['y', { dialect: 'js', js: '', moduleSource: same }],
        ]),
      ],
    ])
    expect(writeExampleModules(bakes, dir, '/docs/_examples/')).toBe(1)
    const [file] = readdirSync(dir)
    expect(readFileSync(`${dir}/${file}`, 'utf8')).toBe(same)
    const bake = bakes.get('a.md')!.get('x')!
    expect(bake).toEqual({
      dialect: 'js',
      js: '',
      module: `/docs/_examples/${file}`,
    } as any)
  })
})
