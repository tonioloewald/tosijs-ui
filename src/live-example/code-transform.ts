import {
  Dialect,
  ExampleContext,
  TransformFn,
  TransformResult,
} from './types.js'
import { importUrl, type ImportResolver } from './import-url.js'
import { withoutExports } from './without-exports.js'

export const AsyncFunction = (async () => {
  /* placeholder */
}).constructor

/**
 * Thrown by `rewriteImports` when an example has a static import the environment
 * can't satisfy (a non-context package with no import-resolver). This is NOT a code
 * defect — the code is fine, the doc environment just doesn't provide the dependency
 * — so the build check treats it as a *warning* (the block is display-only) rather
 * than a fatal error, and can tell it apart from a real syntax/transpile error.
 */
export class UnsupportedImportError extends Error {
  constructor(
    message: string,
    /** The offending `import …` statement. */
    readonly statement: string
  ) {
    super(message)
    this.name = 'UnsupportedImportError'
  }
}

/**
 * Sanitize a context module key into a JS identifier used as the binding name in rewritten
 * imports and as the AsyncFunction parameter. Must be applied consistently on both sides —
 * e.g. `'tosijs-ui'` -> `tosijsui`, `'@babylonjs/core'` -> `babylonjscore`.
 *
 * THE ONE COPY. `test-harness.ts` carried its own `key.replace(/-/g, '')`, which stripped
 * hyphens and left slashes and `@` — so a perfectly ordinary specifier like
 * `'tosijs-3d/demo-utils'` became the parameter name `tosijs3d/demoutils` and every test in
 * that file died with V8's "Arg string terminates parameters early" (tosijs-ui#111/#112).
 * The examples on the same page rendered fine, because THEY used this function. Two copies of
 * one rule, and only one of them maintained.
 *
 * A context key is an import specifier — a string. Nothing about `'@scope/pkg'` suggests it
 * must also be a valid identifier, so this makes one rather than demanding one.
 */
export function contextVarName(key: string): string {
  const stripped = key.replace(/[^a-zA-Z0-9_$]/g, '')
  /*
  A leading digit is still not an identifier, and `'3d-tools'` is a name someone will pick.
  Reserved words are the same problem wearing a different hat — `'class'`, `'new'`, `'import'`
  are all plausible package names. Prefixing is enough for both, and keeps the result readable
  in a stack trace, which a hash would not.
  */
  if (!stripped) return '_ctx'
  if (/^[0-9]/.test(stripped) || RESERVED.has(stripped)) return `_${stripped}`
  return stripped
}

/*
Parameter names, not general JS: only words that cannot appear in a parameter list matter here.
`await` is included because a doc test body is async.
*/
const RESERVED = new Set(
  (
    'break case catch class const continue debugger default delete do else enum export extends ' +
    'false finally for function if implements import in instanceof interface let new null ' +
    'package private protected public return static super switch this throw true try typeof ' +
    'var void while with yield await'
  ).split(' ')
)

/**
 * Turn context keys into a parameter list a Function constructor will accept.
 *
 * Sanitizing each key independently is not sufficient: `'tosijs-3d'` and `'tosijs/3d'` both
 * reduce to `tosijs3d`, and duplicate parameter names are a SyntaxError in a strict body — which
 * a doc test is.
 *
 * A collision THROWS, and deliberately does not quietly rename. `rewriteImports` derives its
 * binding from the same rule, so a suffixed parameter (`tosijs3d2`) would leave one of the two
 * modules bound to a name no rewritten import ever references — importing from it would return
 * undefined, at runtime, with nothing to read. Two specifiers that reduce to one identifier is a
 * genuine ambiguity in the configuration, and the only useful thing to do with an ambiguity is
 * name it. The message is the whole point: "Arg string terminates parameters early" is what this
 * replaces.
 */
export function contextParamNames(keys: string[]): string[] {
  const byName = new Map<string, string>()
  return keys.map((key) => {
    const name = contextVarName(key)
    const already = byName.get(name)
    if (already !== undefined) {
      throw new Error(
        `example context keys ${JSON.stringify(already)} and ${JSON.stringify(
          key
        )} both reduce to the identifier "${name}", so an import from one of them could not be ` +
          `told from the other. Rename one of the context keys.`
      )
    }
    byName.set(name, key)
    return name
  })
}

/*
The parts of tosijs-ui that the page's bundle has all of, by name: `import { tosiQr } from
'tosijs-ui/qr'` is what an app writes, for what the root leaves out, and in an example it is the
page's own copy. Any other part (`tosijs-ui/qr-svg`) is a module like any other package's, and so is
any other package's subpath (`three/examples/…`). code-transform.test.ts compares this with the
bundle.
*/
const PAGE_PARTS = (
  'ab-test affix babylon-3d barcode bodymovin-player carousel checklist checklist-panel ' +
  'code-editor color-input crud css-value css-value-forms data-table dialog diff doc-browser ' +
  'editable-rect filter-builder float form gamepad hash-state header highlight-block icon-core ' +
  'icon-svg icons layout live-example localize make-sorter mapbox markdown-viewer match-shortcut ' +
  'menu month natural-compare notifications otp page-schematic palette password-strength ' +
  'pocket-bar pop-float qr rating rich-text router schema-form search-field segmented select ' +
  'side-nav size-break sizer splitter tab-selector tag tag-list theme theme-chain theme-data ' +
  'theme-editor theme-fonts theme-presets tooltip track-drag value-renderer via-tag'
).split(' ')

const specifierPattern = (key: string): string =>
  key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
  (key === 'tosijs-ui' ? `(?:/(?:${PAGE_PARTS.join('|')})(?:\\.js)?)?` : '')

/** What a `test` block is given beside `preview` and the context's modules. */
export const TEST_GLOBALS = [
  'expect',
  'test',
  'describe',
  'waitMs',
  'waitFor',
] as const

/*
The imports in a piece of code, found once for everything below that asks (#4350). Comments,
strings, and template literals come first in the pattern, so the word `import` inside one is text.
A regular expression literal with a lone quote in it can hide the rest of its line, and no more.

Not a parser: an example's imports are rewritten before its types are gone, whatever its dialect,
and most examples need nothing else parsed.
*/
const IMPORTS = new RegExp(
  [
    /\/\/[^\n]*/,
    /\/\*[^]*?\*\//,
    /(?<![\w$.])import\s*(?:(?<clause>(?:[\w$\s,*]|\{[^}]*\})+?)\bfrom\s*)?(?<quote>['"])(?<from>[^'"\n]+)\k<quote>/,
    // Anything else that opens a line as one, for the error.
    /(?<=(?:^|\n)[ \t]*)import\s+['"{*\w][^\n]*/,
    /'(?:\\[^]|[^'\\\n])*'/,
    /"(?:\\[^]|[^"\\\n])*"/,
    /`(?:\\[^]|[^`\\])*`/,
  ]
    .map((part) => part.source)
    .join('|'),
  'g'
)

interface ImportStatement {
  /** `import … from 'x'`, without what follows it (`.elements`, a semicolon). */
  text: string
  /** Where it is in the code. */
  at: number
  /** Absent from `import 'x'`, and from what can't be read. */
  clause?: string
  /** Absent from what can't be read. */
  from?: string
}

function* importsIn(code: string): Generator<ImportStatement> {
  for (const match of code.matchAll(IMPORTS)) {
    const { clause, from } = match.groups!
    if (from !== undefined || /^import\b/.test(match[0]))
      yield { text: match[0], at: match.index, clause, from }
  }
}

interface Clause {
  byDefault?: string
  namespace?: string
  /** `a, b: c`, as destructuring says `a, b as c`. */
  named?: string
}

/** What an import binds. `{}` when that is only types, and null when it can't be read. */
function readClause(text: string): Clause | null {
  const clause = text.replace(/\/\*[^]*?\*\/|\/\/[^\n]*/g, ' ').trim()
  // `import type X from`, and not `import type from` or `import type, { X } from`.
  if (/^type\b(?=\s*[\w$*{])/.test(clause)) return {}
  const m = clause.match(
    /^(?:([\w$]+)\s*(?:,\s*|$))?(?:\*\s*as\s+([\w$]+)|\{([^}]*)\})?$/
  )
  if (!m) return null
  const named = m[3]
    ?.split(',')
    .map((name) => name.trim())
    .filter((name) => name && !/^type\s+(?!as\b)/.test(name))
    .map((name) => name.replace(/^(\S+)\s+as\s+([\w$]+)$/, '$1: $2'))
    .join(', ')
  return { byDefault: m[1], namespace: m[2], named }
}

/**
 * The names a clause takes that `code` can't do without, `default` among them. (Not what is read from
 * `* as ns`.) In `import { popMenu, MenuItem }` the second is a type, which no page has, and nothing
 * there says so. Our types have a capital, and so have classes: a name with one counts where the code
 * makes it, extends it, calls it, or asks it for something (1.22.0 re-review).
 */
function namesNeeded({ byDefault, named }: Clause, code: string): string[] {
  const taken = (named ?? '')
    .split(',')
    .map((name) => name.split(':').map((part) => part.trim()))
    .filter(([name]) => name)
  if (byDefault) taken.unshift(['default', byDefault])
  let text: string | undefined
  const isUsed = (name: string): boolean => {
    text ??= code.replace(IMPORTS, ' ')
    const it = `(?<![\\w$.])${name.replaceAll('$', '\\$')}(?![\\w$])`
    return new RegExp(
      `\\b(?:new|instanceof|class\\b[^{]*?\\bextends)\\s+${it}|${it}[ \\t]*(?:\\(|\\?\\.|\\.[\\w$])`
    ).test(text)
  }
  return taken
    .filter(([name, local = name]) => {
      const says = name === 'default' ? local : name
      return !/^[A-Z]/.test(says) || isUsed(local)
    })
    .map(([name]) => name)
}

/**
 * Which of a page's modules an import is from. The longest name first: a subpath the site provides
 * itself is that, and not part of its package.
 */
function moduleFinder(contextKeys: string[]) {
  const modules = [...contextKeys]
    .sort((a, b) => b.length - a.length)
    .map((key) => ({
      key,
      name: contextVarName(key),
      is: new RegExp(`^${specifierPattern(key)}$`),
    }))
  return (from: string | undefined) =>
    from ? modules.find(({ is }) => is.test(from)) : undefined
}

/** What `importResolver` is in the site's config, which its pages are given (absent: off). */
const siteResolver = (): ImportResolver | undefined =>
  (globalThis as { __TOSI_IMPORT_RESOLVER?: ImportResolver })
    .__TOSI_IMPORT_RESOLVER

/**
 * Fail with a sentence, not a destructuring error, when an example imports a module the site
 * listed in its context but never supplied (#210 item 4).
 *
 * `bundleEntry` REPLACES tosijs-ui's bundle, and with it the `xinjs` / `xinjsui` globals the
 * doc system reads its default context from. The key is then present and its value
 * `undefined`, so `import { elements } from 'tosijs-ui'` became `const { elements } =
 * undefined` and the reader was told "Cannot destructure property 'elements' of 'tosijsui'"
 * about a line they did not write.
 *
 * And when it supplies tosijs-ui without a part that an example takes something from: that name
 * would be undefined, and say so wherever it was first used. (With the import resolver on, the part
 * is fetched: see rewriteImport.)
 */
export function assertContextProvided(
  code: string,
  context: Record<string, unknown>
): void {
  const moduleOf = moduleFinder(Object.keys(context))
  for (const { clause, from } of importsIn(code)) {
    const key = clause && moduleOf(from)?.key
    if (!key) continue
    if (context[key] == null)
      throw new Error(
        `This example imports from '${key}', but this site's bundle does not ` +
          `provide '${key}' to examples. A custom bundleEntry replaces the bundle ` +
          `that used to supply it. In the bundle entry, import the module and hand it to ` +
          `the doc system — for tosijs-ui: \`import * as tosijsUi from 'tosijs-ui'\` then ` +
          `\`globalThis.xinjsui = tosijsUi\` (or set <tosi-doc-system>'s \`context\`).`
      )
    if (from === key || siteResolver()) continue
    const missing = namesNeeded(readClause(clause) ?? {}, code).filter(
      (name) => !(name in Object(context[key]))
    )
    if (missing.length)
      throw new Error(
        `This example imports \`${missing.join('`, `')}\` from '${from}', which this page's ` +
          `bundle doesn't have. In the bundle entry, hand it to the examples with the rest: ` +
          `\`import * as part from '${from}'\` then ` +
          `\`globalThis.xinjsui = { ...tosijsUi, ...part }\`. Or turn on importResolver, ` +
          `which fetches it.`
      )
  }
}

/**
 * `rewriteImports` for code that is about to RUN against a context: checks first that every
 * module it imports was actually supplied (`assertContextProvided`). Tests and
 * `executeCode` go through this. The example itself pairs the two calls by hand in
 * execution.ts, because a pre-compiled example skips the rewrite but still needs the check.
 * The REPL deliberately uses plain `rewriteImports`: a REPL line is not a module.
 */
export function rewriteContextImports(
  code: string,
  context: Record<string, unknown>
): string {
  assertContextProvided(code, context)
  return rewriteImports(code, Object.keys(context))
}

/**
 * An example's imports as `const`s, since it runs as the body of a function:
 *
 *   import { x, y as z } from 'tosijs'  →  const { x, y: z } = tosijs
 *   import * as B from '@babylonjs/core' →  const B = babylonjscore
 *   import Foo from 'my-lib'             →  const Foo = mylib
 *   import type { T } from 'tosijs'      →  nothing
 *   import { q } from 'tosijs-ui/qr'     →  const { q } = tosijsui, if the page has it there
 *
 * `import { x } from 'tosijs'.elements` keeps its accessor. With the import resolver on, a module
 * that isn't the page's own becomes `await import('<its address on a CDN>')` (import-url.ts); without
 * it, such an import is an error that says so. Each keeps its number of lines, so an error's line is
 * the one the author wrote.
 */
export function rewriteImports(
  code: string,
  contextKeys: string[],
  resolver: ImportResolver | undefined = siteResolver()
): string {
  const moduleOf = moduleFinder(contextKeys)
  let out = ''
  let kept = 0
  for (const { text, at, clause, from } of importsIn(code)) {
    const own = moduleOf(from)
    const statement = rewriteImport(clause, from, own, resolver, code)
    if (statement === null)
      throw unsupportedImport(code, at, from, !!own, contextKeys, resolver)
    const lines = '\n'.repeat(text.split('\n').length - 1)
    out +=
      code.slice(kept, at) +
      (statement ? statement.replace(/^\w+/, `$&${lines}`) : lines)
    kept = at + text.length
  }
  return out + code.slice(kept)
}

/** One import, on one line; '' for one that only names types, null for one nothing can do. */
function rewriteImport(
  clause: string | undefined,
  from: string | undefined,
  own: { key: string; name: string } | undefined,
  resolver: ImportResolver | undefined,
  code: string
): string | null {
  if (from === undefined) return null
  const binds = clause === undefined ? undefined : readClause(clause)
  if (binds === null) return null
  // Types only: gone, wherever they are from.
  if (binds && !Object.values(binds).some((part) => part !== undefined))
    return ''
  if (own) {
    // The page's own copy is loaded, so an import for its side effects has had them.
    if (!binds) return ''
    const { byDefault, namespace, named } = binds
    const { key, name: page } = own
    const names = from === key ? [] : namesNeeded(binds, code)
    if (resolver && names.length) {
      // A site's own bundle may have only the root. The page knows, and not the build.
      const quoted = `'${importUrl(from, resolver)}'`
      const source = `${JSON.stringify(names)}.every((n) => n in ${page}) ? ${page} : await import(${quoted})`
      const wanted = [byDefault && `default: ${byDefault}`, named]
      return `const { ${wanted.filter(Boolean).join(', ')} } = ${source}`
    }
    // Under the name it already has, there is nothing to declare, and declaring it is an error.
    const bound = [byDefault, namespace, named && `{ ${named} }`]
      .filter((target) => target && target !== page)
      .map((target) => `${target} = ${page}`)
    return bound.length ? `const ${bound.join(', ')}` : ''
  }
  if (!resolver) return null
  const url = importUrl(from, resolver)
  // Quoted apart from the `import`, or the shipped code reads as importing `${url}` itself.
  const quoted = `'${url}'`
  const module = `await import(${quoted})`
  if (!binds) return module
  const { byDefault, namespace, named } = binds
  if (namespace)
    return (
      `const ${namespace} = ${module}` +
      (byDefault ? `, ${byDefault} = ${namespace}.default` : '')
    )
  if (named === undefined) return `const ${byDefault} = (${module}).default`
  const names = [byDefault && `default: ${byDefault}`, named]
  return `const { ${names.filter(Boolean).join(', ')} } = ${module}`
}

/*
Name the token we choked on, not the grammar we accept (#141).

The old message listed the supported FORMS and the context keys — so a failing
`import { x } from "pkg"`, which is a listed package in the `{ named }` form, was
answered with a sentence that ruled out its own cause and pointed at three things that
were all fine. It cost the reporter ~40 minutes and sent them to rewrite a multiline
import that was never the problem.

The two causes are different and now say so: a specifier the context does not carry, vs
a clause shape the rewriter does not handle.
*/
function unsupportedImport(
  code: string,
  at: number,
  from: string | undefined,
  known: boolean,
  contextKeys: string[],
  resolver: ImportResolver | undefined
): UnsupportedImportError {
  const statement = code.slice(at).trimStart().split('\n')[0].trim()
  const detail =
    known || (from !== undefined && resolver)
      ? `\`${from}\` IS ${known ? 'in the example context' : 'one the import-resolver can fetch'}, ` +
        `so the import CLAUSE is what could not be rewritten — supported forms are ` +
        `\`{ named }\`, \`* as ns\`, \`default\`, and \`default, { named }\`.`
      : `${
          from ? `\`${from}\` is not` : 'that specifier is not'
        } in the example context (${contextKeys.join(', ')})` +
        (resolver
          ? `, and the import-resolver did not rewrite it.`
          : `. Enable importResolver to import other packages.`)
  return new UnsupportedImportError(
    `live example: unsupported import \`${statement}\` — ${detail}`,
    statement
  )
}

/**
 * Execute code as an async function with injected context
 */
export async function executeCode(
  code: string,
  context: ExampleContext,
  transform: TransformFn
): Promise<void> {
  const rewrittenCode = rewriteContextImports(code, context)
  const transformedCode = (
    await transform(rewrittenCode, {
      transforms: ['typescript'],
    })
  ).code

  const contextKeys = contextParamNames(Object.keys(context))
  const contextValues = Object.values(context)

  // @ts-expect-error AsyncFunction constructor typing
  const func = new AsyncFunction(...contextKeys, transformedCode)
  await func(...contextValues)
}

/*
What compiles a `ts` example in the browser. The build has compiled the one the author wrote
(check-examples.ts), so this is for one a reader has edited, and for the console.

There are two. sucrase is 56 kB gzipped and takes nearly everything. TypeScript is 1 MB, which on a
phone was a long wait with nothing to see (#6466), so it is asked only where sucrase won't do: code
it refuses, which makes the error TypeScript's own; a `namespace`, which it drops in silence; an
`enum`, whose strings it may take for numbers; and where a type was all that kept two lines apart.

Exact versions, so that "which compiler ran in a reader's browser" has an answer, and the ones this
repo has (dev deps), so that the tests are about them. **Bump each with its dev dep** (TypeScript
within 5 or 6: from 7 the package has no compiler to import). From esm.sh, which tjs-lang measured
as the only CDN that reliably serves typescript as a module: jsDelivr's `+esm` times out on its
10 MB of CommonJS.
*/
export const TYPESCRIPT_VERSION = '5.9.3'
export const TYPESCRIPT_URL = `https://esm.sh/typescript@${TYPESCRIPT_VERSION}`
export const SUCRASE_VERSION = '3.35.1'
export const SUCRASE_URL = `https://esm.sh/sucrase@${SUCRASE_VERSION}?bundle`

/** The part of TypeScript this uses. */
interface TypeScript {
  transpileModule(
    code: string,
    options: { compilerOptions: object; reportDiagnostics: boolean }
  ): {
    outputText: string
    diagnostics?: Array<{
      messageText: string | { messageText: string }
      start?: number
    }>
  }
  ModuleKind: { ESNext: number }
  ScriptTarget: { ESNext: number }
}

/** And of sucrase. */
interface Sucrase {
  transform(
    code: string,
    options: { transforms: ['typescript']; disableESTransforms: true }
  ): { code: string }
}

/** A compiler that is fetched once, by the first who asks. */
class Fetched<T extends object> {
  private once?: Promise<T>

  constructor(
    private readonly url: string,
    private readonly has: keyof T
  ) {}

  /** For TESTS: `stand` in place of the one from the CDN. */
  set(stand?: T): void {
    this.once = stand && Promise.resolve(stand)
  }

  get(): Promise<T> {
    return (this.once ??= import(
      // not a literal, so that a bundler leaves it to the browser
      /* webpackIgnore: true */ /* @vite-ignore */ this.url
    ).then(
      (m) => (this.has in m ? m : m.default) as T,
      (cause) => {
        // Not remembered: the next edit may find the network back.
        this.once = undefined
        throw new Error(
          `The TypeScript compiler could not be loaded from ${this.url}, so this example can't be compiled here.`,
          { cause }
        )
      }
    ))
  }
}
const typeScript = new Fetched<TypeScript>(TYPESCRIPT_URL, 'transpileModule')
const sucrase = new Fetched<Sucrase>(SUCRASE_URL, 'transform')

/** @internal For TESTS: compilers in place of the ones from the CDN. */
export function setCompilersForTests(stand?: {
  typescript: TypeScript
  sucrase: Sucrase
}): void {
  typeScript.set(stand?.typescript)
  sucrase.set(stand?.sucrase)
}

/*
Whether `js`, which is `source` with the types cut out of it, may have a statement that runs on into
the next line. `type A = B` between `const a = f` and `(g)()` ends the first of them, and once it is
gone they are a call. TypeScript puts in the semicolon, and sucrase doesn't.

It answers yes too often, and that only costs time: TypeScript is asked.
*/
function mayRunOn(source: string, js: string): boolean {
  const before = source.split('\n').map((line) => line.trim())
  const after = js.split('\n').map((line) => line.trim())
  if (before.length !== after.length) return true
  let last = -1
  for (const [i, line] of after.entries()) {
    // Nothing, or a comment.
    if (/^(?:$|\/[/*]|\*(?:$|[\s/]))/.test(line)) continue
    if (last >= 0) {
      const end = after[last].match(/[\w$]+$|.$/)![0]
      const cutBetween =
        before[i][0] !== line[0] ||
        before
          .slice(last + 1, i)
          .some((gone, n) => gone !== after[last + 1 + n]) ||
        !before[last].endsWith(end) ||
        // `x as x` ends as it did
        (before[last] !== after[last] &&
          /\b(?:as|satisfies)\b/.test(before[last]))
      if (
        cutBetween &&
        (/^[([`/+*-]/.test(line) || /^(?:return|throw|yield)$/.test(end))
      )
        return true
    }
    last = i
  }
  return false
}

/** What sucrase makes of it, or undefined where it won't do. */
async function compileQuickly(code: string): Promise<string | undefined> {
  // One in a comment or a string only means that TypeScript is asked.
  if (/\b(?:enum|namespace|module)\s[^=;'"`()]*\{/.test(code)) return undefined
  const { transform } = await sucrase.get()
  try {
    const js = transform(code, {
      transforms: ['typescript'],
      disableESTransforms: true,
    }).code
    return mayRunOn(code, js) ? undefined : js
  } catch {
    return undefined
  }
}

async function compileFully(code: string): Promise<string> {
  const ts = await typeScript.get()
  const { outputText, diagnostics = [] } = ts.transpileModule(code, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ESNext,
    },
    reportDiagnostics: true,
  })
  const [problem] = diagnostics
  if (problem) {
    const { messageText, start = 0 } = problem
    throw new SyntaxError(
      `${typeof messageText === 'string' ? messageText : messageText.messageText} ` +
        `(line ${code.slice(0, start).split('\n').length})`
    )
  }
  return outputText
}

/** The types go, and nothing else changes. */
async function compileTypeScript(code: string): Promise<TransformResult> {
  const js = await withoutExports(
    (await compileQuickly(code)) ?? (await compileFully(code))
  )
  return { code: js, prelude: '', body: js }
}

/** An edit is coming: fetch what will compile it. If that fails, the compile will say so. */
export function prepareTransform(dialect: Dialect): void {
  if (dialect === 'ts') sucrase.get().catch(() => {})
}

/**
 * What turns a built-in dialect's source into JavaScript: `js` is it already, and `ts` has its
 * types taken off by a compiler that is loaded when the first one is compiled.
 */
export async function loadTransform(
  dialect: Dialect = 'js'
): Promise<TransformFn> {
  return dialect === 'ts' ? compileTypeScript : (code) => ({ code })
}
