/*
Type-checks the examples a site shows: the live `ts`, `js` and `test` blocks of its pages, and the
one-line `@example`s in its source (#6016).

`check-examples` asks whether an example builds. An example can build, run on the page, and still
throw when somebody pastes it into a module: it uses a variable it never declared, or imports a
name the package doesn't export and only the site's bundle has.

A `ts` example is checked in full. A `js` one or a `test` is checked for names only, because in
JavaScript there is no way to say what `querySelector` returned: over this repo's 184 blocks a full
check had 252 complaints, nearly all of that kind, and the names alone had none that was wrong.

It writes the examples to a folder in node_modules/.cache, where the project's packages are found
as its own files find them, and runs the project's `tsc` there. The command and not the compiler's
API, which the `typescript` package no longer has from version 7.
*/

import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
  existsSync,
} from 'fs'
import { createRequire } from 'module'
import * as path from 'path'
import { collectCodeTokens } from '../code-fences.js'
import { isLiveFence, type ExamplePolicy } from '../example-policy.js'
import {
  contextVarName,
  rewriteImports,
  TEST_GLOBALS,
  UnsupportedImportError,
} from '../../live-example/code-transform.js'
import { findFencedBlocks } from '../../live-example/save-to-source.js'
import { inlineExamples } from '../../inline-tests/examples.js'
import { isValid } from '../../inline-tests/files.js'
import { runBounded } from './bounded-child.js'
import type { BoxCheck } from './box-check.js'
import type { Doc } from './docs.js'

export interface ExampleTypeProblem {
  /** The file, relative to the project. */
  file: string
  /** 1-based, in that file. Absent when the block can't be placed in it (inside a blockquote, say). */
  line?: number
  /** `js`, `ts` or `test`; `@example` for a one-line example. */
  lang: string
  message: string
  /** The line of code. */
  code: string
}

export interface ExampleTypeCheck {
  problems: ExampleTypeProblem[]
  /** Where one uses a tosijs box as if it were its value, with `boxes`. */
  boxes: ExampleTypeProblem[]
  /** What wasn't checked, and why: "nobody looked" must not read as "nothing is wrong". */
  unchecked: string[]
  /** Why `tsc` never got to the end, if it didn't: then nothing here says that all is well. */
  stopped?: string
}

/** What `js` is checked for: names nothing declares, and imports that aren't exported. */
const NAMES = new Set([
  2304, 2552, 2580, 2581, 2582, 2583, 2584, 2591, 2592, 2593, 2867, 2868, 18004,
  2305, 2459, 2460, 2613, 2614, 2724,
])

/** What a fence can call a script, to be run or to be read. */
const SCRIPTS = ['js', 'ts', 'test', 'javascript', 'typescript']

/** `Cannot find module`, with and without advice, and one that has no types. */
const NO_MODULE = new Set([2307, 2792, 7016])

/*
Grammar: `check-examples` has the say on that, and fails the build for it. It knows that an example
runs as the body of a function, and so may `return`.
*/
const isGrammar = ({ code }: Complaint): boolean => code >= 1000 && code < 2000

/** `import … from 'tosijs'.elements`: the page's shorthand, which no compiler reads. */
const ACCESSOR_IMPORT = /import\s[^;'"]*?from\s*(['"])([^'"]+)\1(?=\.\w)/g

function asModule(
  code: string,
  contextKeys: string[],
  isTest: boolean
): string {
  const text = code.replace(ACCESSOR_IMPORT, (statement, _, from) => {
    if (!contextKeys.includes(from)) return statement
    const name = contextVarName(from)
    const quoted = `'${from}'`
    return rewriteImports(statement, [from]).replace(
      new RegExp(`= ${name.replace(/\$/g, '\\$')}$`),
      `= (await import(${quoted}))`
    )
  })
  const page = isTest
    ? TEST_GLOBALS.map((name) => `declare const ${name}: any`).join('\n')
    : ''
  return `${text}\nexport {}\n${page}`
}

/** 1-based line in `source` where each code block of the doc starts, in the order of the doc. */
function blockLines(
  root: string,
  doc: Doc,
  count: number
): Array<number | undefined> {
  let source: string
  try {
    source = readFileSync(path.resolve(root, doc.path), 'utf8')
  } catch {
    return []
  }
  const blocks = findFencedBlocks(source, doc.path)
  // Not the same blocks (text left out of the page, say): no line is better than a wrong one.
  if (blocks.length !== count) return []
  return blocks.map(({ writable, codeStart }) =>
    writable ? source.slice(0, codeStart).split('\n').length : undefined
  )
}

interface Complaint {
  /** Relative to the folder it ran in. */
  file: string
  line: number
  code: number
  message: string
}

/** The project's `tsc`, or null when it has no `typescript`. */
export function projectTsc(root: string): string | null {
  try {
    const manifest = createRequire(path.join(root, 'package.json')).resolve(
      'typescript/package.json'
    )
    const { bin } = JSON.parse(readFileSync(manifest, 'utf8'))
    return path.join(path.dirname(manifest), bin.tsc)
  } catch {
    return null
  }
}

/** For each run of `tsc`. This repo's 200 examples take 3 s. */
const LIMIT_MS = 5 * 60_000

type Tsc = (
  cwd: string,
  args: string[]
) => Promise<{ said: string; ended: string | null }>

const tscAt =
  (tsc: string, timeoutMs: number): Tsc =>
  async (cwd, args) => {
    const { stdout, stderr, code, timedOut } = await runBounded(
      ['bun', tsc, ...args],
      { cwd, timeoutMs, graceMs: 0 }
    )
    const said = stdout + stderr
    /*
  No complaint is only good news from a `tsc` that was there to the end: one that is killed, for its
  memory say, has none either, and a `strict` build passed with nothing checked (1.22.0 review, R1).
  */
    const ended = timedOut
      ? `it was not done in ${timeoutMs / 1000} s`
      : code === null
        ? 'it was stopped'
        : code && !said.trim()
          ? `it ended with ${code} and said nothing`
          : null
    return { said, ended }
  }

/** Runs `tsc` over `files` in `dir`. What it says about anything else is in `other`. */
async function complaintsAbout(
  run: Tsc,
  dir: string,
  files: string[],
  config: { extends?: string; compilerOptions: object },
  globals: string[] = []
): Promise<{ complaints: Complaint[]; other: string[] }> {
  const project = path.join(dir, 'tsconfig.json')
  const check = async (checked: string[]) => {
    writeFileSync(
      project,
      JSON.stringify({
        ...config,
        include: [],
        files: [...globals, ...checked],
      })
    )
    const complaints: Complaint[] = []
    const other: string[] = []
    let last: Complaint | undefined
    // In `dir`, so that is where the paths start.
    const { said, ended } = await run(dir, ['-p', '.', '--pretty', 'false'])
    if (ended) other.push(ended)
    for (const text of said.split('\n')) {
      const found = /^(.+?)\((\d+),\d+\): error TS(\d+): (.*)$/.exec(text)
      if (found) {
        last = {
          file: found[1],
          line: Number(found[2]),
          code: Number(found[3]),
          message: found[4],
        }
        complaints.push(last)
      } else if (/^\s+\S/.test(text) && last) last.message += `\n    ${text}`
      else if (text.trim()) other.push(text.trim())
    }
    return { complaints, other }
  }

  const first = await check(files)
  // With one file that doesn't parse, `tsc` says nothing about the types in any of them.
  const broken = new Set(first.complaints.map(({ file }) => file))
  if (!broken.size || !first.complaints.every(isGrammar)) return first
  return check(files.filter((file) => !broken.has(file)))
}

/** How strict an example is, and where the project's own modules are, are the project's to say. */
const PROJECT_OPTIONS = [
  'strict',
  'noImplicitAny',
  'noImplicitThis',
  'strictNullChecks',
  'strictFunctionTypes',
  'strictBindCallApply',
  'strictPropertyInitialization',
  'useUnknownInCatchVariables',
  'exactOptionalPropertyTypes',
  'noUncheckedIndexedAccess',
  'customConditions',
  'jsx',
  'jsxImportSource',
]

export async function typeCheckExamples(
  docs: Doc[],
  {
    root: project,
    tsc,
    contextKeys = [],
    liveExamples = 'auto',
    overriddenDialects = [],
    limitMs = LIMIT_MS,
    boxes: checkBoxes,
  }: {
    /** The project: imports resolve from here, and its tsconfig.json has the options. */
    root: string
    tsc: string
    /** The modules a page provides beside `tosijs` and `tosijs-ui`. */
    contextKeys?: string[]
    liveExamples?: ExamplePolicy
    /** Built-ins the site gives a meaning of its own: not ours to check. */
    overriddenDialects?: string[]
    /** How long each run of `tsc` may take. */
    limitMs?: number
    /** Looks for misused boxes, in the files of a tsconfig: in the examples that are only shown, too. */
    boxes?: (root: string, tsconfig: string) => Promise<BoxCheck>
  }
): Promise<ExampleTypeCheck> {
  const root = realpathSync(project)
  let stopped: string | undefined
  const runs = tscAt(tsc, limitMs)
  const run: Tsc = async (cwd, args) => {
    const result = await runs(cwd, args)
    if (result.ended) stopped = result.ended
    return result
  }
  const provided = [...new Set(['tosijs', 'tosijs-ui', ...contextKeys])]
  const problems: ExampleTypeProblem[] = []
  const boxes: ExampleTypeProblem[] = []
  const unchecked: string[] = []

  // As `tsc` reads it: `extends` followed, and `include` made a list of files.
  let config: { compilerOptions?: any; files?: string[] } = {}
  if (existsSync(path.join(root, 'tsconfig.json'))) {
    const { said, ended } = await run(root, ['--showConfig', '-p', '.'])
    try {
      config = JSON.parse(said)
    } catch {
      unchecked.push(
        `tsconfig.json was not used in checking the examples: ${ended ?? said.trim()}`
      )
    }
  }
  const own = (config.files ?? []).map((name) => path.resolve(root, name))

  const seen = new Set<string>()
  const report = (block: string, problem: ExampleTypeProblem): void => {
    // A name nothing declares is wrong at each use. Once is enough.
    const key = `${block}\n${problem.message}`
    if (!seen.has(key)) problems.push(problem)
    seen.add(key)
  }
  const reportOther = (other: string[]): void => {
    if (other.length)
      unchecked.push(`tsc could not check the examples: ${other.join(' ')}`)
  }

  /** The live `js`, `ts` and `test` blocks of the pages. */
  const checkPages = async (dir: string): Promise<void> => {
    interface Block {
      file: string
      lang: string
      text: string
      start?: number
    }
    const blocks = new Map<string, Block>()
    // Code that is only to be read: an excerpt, often, so nobody says that its types are right.
    const shown = new Map<string, Block>()
    for (const doc of docs) {
      const tokens = collectCodeTokens(doc.text)
      let lines: Array<number | undefined> | undefined
      tokens.forEach(({ lang, mode, text }, index) => {
        if (!SCRIPTS.includes(lang) || overriddenDialects.includes(lang)) return
        const live =
          (lang === 'js' || lang === 'ts' || lang === 'test') &&
          isLiveFence(lang, mode, liveExamples)
        if (!live && !checkBoxes) return
        lines ??= blockLines(root, doc, tokens.length)
        const into = live ? blocks : shown
        const name = `${live ? 'example' : 'shown'}-${into.size}.ts`
        let code: string
        try {
          code = asModule(text, provided, lang === 'test')
        } catch (error) {
          // An import that isn't one, where nothing says that it has to be.
          if (!live && error instanceof UnsupportedImportError) return
          throw error
        }
        writeFileSync(path.join(dir, name), code)
        into.set(name, {
          file: path.relative(root, path.resolve(root, doc.path)),
          lang,
          text,
          start: lines[index],
        })
      })
    }
    if (!blocks.size && !shown.size) return
    const place = ({ file, lang, text, start }: Block, line: number) => ({
      file,
      line: start && start + line - 1,
      lang,
      code: text.split('\n')[line - 1]?.trim() ?? '',
    })

    writeFileSync(
      path.join(dir, 'page.d.ts'),
      'declare const preview: HTMLElement\n'
    )
    // Which of the modules the page provides TypeScript can find, one to a line.
    writeFileSync(
      path.join(dir, 'provided.ts'),
      provided.map((from, i) => `export * as _${i} from '${from}'`).join('\n')
    )
    // A global the site's pages have is one the project's own declarations can tell us about.
    const globals = [
      'page.d.ts',
      ...own.filter((name) => /\.d\.[cm]?ts$/.test(name)),
    ]
    const { compilerOptions = {} } = config
    const { complaints, other } = await complaintsAbout(
      run,
      dir,
      ['provided.ts', ...blocks.keys()],
      {
        compilerOptions: {
          ...Object.fromEntries(
            PROJECT_OPTIONS.filter((key) => key in compilerOptions).map(
              (key) => [key, compilerOptions[key]]
            )
          ),
          ...(compilerOptions.paths && {
            paths: Object.fromEntries(
              Object.entries<string[]>(compilerOptions.paths).map(
                ([key, to]) => [
                  key,
                  to.map((one) =>
                    path.resolve(root, compilerOptions.baseUrl ?? '.', one)
                  ),
                ]
              )
            ),
          }),
          // The rest is what a page is, whatever the project's own code runs on.
          noEmit: true,
          skipLibCheck: true,
          allowJs: true,
          resolveJsonModule: true,
          allowImportingTsExtensions: true,
          module: 'esnext',
          moduleResolution: 'bundler',
          moduleDetection: 'force',
          target: 'esnext',
          lib: ['esnext', 'dom', 'dom.iterable'],
          types: [],
        },
      },
      globals
    )
    reportOther(other)

    const unknown = new Set(
      complaints
        .filter(
          ({ file, code }) => file === 'provided.ts' && NO_MODULE.has(code)
        )
        .map(({ line }) => provided[line - 1])
    )
    // A page can provide `lib` and `lib/demo`, and the second is not a part of the first.
    const longestFirst = [...provided].sort((a, b) => b.length - a.length)
    for (const { file, line, code, message } of complaints) {
      const block = blocks.get(file)
      if (!block) continue
      if (NO_MODULE.has(code)) {
        // What the page can load is `check-examples`' business. A part of a package it provides,
        // that the package hasn't got, is ours.
        const from = /module '([^']+)'/.exec(message)?.[1] ?? ''
        const whole = longestFirst.find(
          (key) => from === key || from.startsWith(`${key}/`)
        )
        if (!whole || unknown.has(whole)) continue
      } else if (block.lang !== 'ts' ? !NAMES.has(code) : code < 2000) continue
      report(file, { ...place(block, line), message })
    }
    for (const from of unknown)
      if (
        [...blocks.values()].some(({ text }) =>
          new RegExp(`from\\s*['"]${from}['"/]`).test(text)
        )
      )
        unchecked.push(
          `TypeScript can't find '${from}' from this project, so what the examples use from it wasn't checked.`
        )

    if (!checkBoxes) return
    const withShown = path.join(dir, 'boxes.json')
    writeFileSync(
      withShown,
      JSON.stringify({
        extends: './tsconfig.json',
        files: [...globals, ...blocks.keys(), ...shown.keys()],
      })
    )
    for (const { file, line, message } of (await checkBoxes(root, withShown))
      .mistakes) {
      const name = path.basename(file)
      const block = blocks.get(name) ?? shown.get(name)
      if (block) boxes.push({ ...place(block, line), message })
    }
  }

  /** The one-line `@example`s, at the end of a copy of their file, where they can reach all of it. */
  const checkInline = async (dir: string): Promise<void> => {
    const files = new Map<
      string,
      { lines: number; examples: ReturnType<typeof inlineExamples> }
    >()
    for (const name of own) {
      if (!/\.[cm]?tsx?$/.test(name) || name.endsWith('.d.ts')) continue
      const source = readFileSync(name, 'utf8')
      // One that isn't an expression fails `bun test`, and would hide the others here.
      const examples = inlineExamples(source).filter(({ call }) =>
        isValid(call)
      )
      const file = path.relative(root, name)
      if (!examples.length || file.startsWith('..')) continue
      mkdirSync(path.join(dir, path.dirname(file)), { recursive: true })
      writeFileSync(
        path.join(dir, file),
        `${source}\n${examples.map(({ call }) => `;async () => (${call})`).join('\n')}`
      )
      files.set(file, { lines: source.split('\n').length, examples })
    }
    if (!files.size) return

    const { complaints, other } = await complaintsAbout(
      run,
      dir,
      [...files.keys()],
      {
        extends: path.join(root, 'tsconfig.json'),
        compilerOptions: {
          noEmit: true,
          composite: false,
          incremental: false,
          tsBuildInfoFile: null,
          rootDir: root,
          // So `./other` in the copy is the file beside the original.
          rootDirs: [root, dir],
        },
      }
    )
    reportOther(other)
    for (const { file, line, message } of complaints) {
      const found = files.get(path.normalize(file))
      const example = found?.examples[line - found.lines - 1]
      // The rest of the file is for the project's own `tsc` run.
      if (!example) continue
      report(`${file}:${example.line}`, {
        file,
        line: example.line,
        lang: '@example',
        message,
        code: example.call,
      })
    }
  }

  const cache = path.join(root, 'node_modules/.cache/tosijs-ui')
  mkdirSync(cache, { recursive: true })
  const work = mkdtempSync(path.join(cache, 'examples-'))
  try {
    const [pages, inline] = ['pages', 'inline'].map((name) => {
      mkdirSync(path.join(work, name))
      return path.join(work, name)
    })
    await Promise.all([checkPages(pages), checkInline(inline)])
  } finally {
    rmSync(work, { recursive: true })
  }
  return { problems, boxes, unchecked, stopped }
}

export const formatTypeProblems = (problems: ExampleTypeProblem[]): string =>
  problems
    .map(
      ({ file, line, lang, message, code }) =>
        `  ${file}${line ? `:${line}` : ''} (${lang}) ${message}\n      | ${code}`
    )
    .join('\n')
