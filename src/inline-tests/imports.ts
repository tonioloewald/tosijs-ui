/*
An import at the top of a file ships even when only the file's inline tests use it: with the tests
gone it is still an import, and a bundler keeps whatever its module does as it loads. Most modules
do nothing then and cost nothing, so what is reported is what was measured, never the import alone.
*/

import { readFileSync } from 'fs'
import { isBuiltin } from 'module'
import * as path from 'path'
import type { PluginBuilder } from 'bun'
import { loaderOf, transpile } from './files.js'

export interface TestOnlyImport {
  file: string
  /** What it imports, as the file spells it. */
  from: string
  /** The same import, written for the inside of a test. */
  instead: string
}

/** What one adds to a minified bundle of its file, in bytes. Null when it can't be bundled. */
type Cost = number | null

const BARE = /^import\s*(["'])(.+?)\1;?$/gm
const bare = (code: string) =>
  new Set([...code.matchAll(BARE)].map((match) => match[2]))

/** `def, { a as b }`, as what is on the left of `= await import(…)`. */
function pattern(clause: string): string {
  const all = /\* as ([\w$]+)/.exec(clause)
  if (all) return all[1]
  const [, first, names] = /^([\w$]+)?(?:, )?(?:{ (.+) })?$/.exec(clause)!
  return `{ ${[first && `default: ${first}`, names?.replace(/ as /g, ': ')]
    .filter(Boolean)
    .join(', ')} }`
}

/**
 * The imports only a file's inline tests use: without the tests, none of their names is left.
 * `guarded` is the file's code with them, from `guardIn`.
 */
export function testOnlyImports(
  file: string,
  source: string,
  guarded: string
): TestOnlyImport[] {
  const without = transpile(source, loaderOf(file), 'false')
  const asked = bare(guarded)
  return [...bare(without)]
    .filter((from) => !asked.has(from))
    .map((from) => {
      const clause = [
        ...guarded.matchAll(/^import (.+?) from (["'])(.+?)\2;?$/gm),
      ].find((match) => match[3] === from)?.[1]
      const quoted = `'${from}'`
      return {
        file,
        from,
        instead: `${clause ? `const ${pattern(clause)} = ` : ''}await import(${quoted})`,
      }
    })
}

/** A file's bundle with this as its code, or null when it can't be made for a browser. */
async function bundle(
  file: string,
  contents: string,
  identifiers: boolean
): Promise<string | null> {
  const filter = new RegExp(`^${file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`)
  try {
    const { outputs } = await Bun.build({
      entrypoints: [file],
      target: 'browser',
      minify: { whitespace: true, syntax: true, identifiers },
      define: { 'import.meta.inlineTest': 'false' },
      plugins: [
        {
          name: 'without-its-tests',
          setup(build: PluginBuilder) {
            build.onLoad({ filter }, () => ({ contents, loader: 'js' }))
          },
        },
      ],
    })
    return await outputs[0].text()
  } catch {
    return null
  }
}

/** What each of them costs. In a process of its own: `Bun.build` never gives its memory back. */
export async function costsOf(imports: TestOnlyImport[]): Promise<Cost[]> {
  const costs: Cost[] = []
  for (const { file, from } of imports) {
    const code = transpile(readFileSync(file, 'utf8'), loaderOf(file), 'false')
    const only = new Set(
      imports.filter((other) => other.file === file).map((other) => other.from)
    )
    const cost = async (identifiers: boolean): Promise<Cost> => {
      const [without, with_] = await Promise.all(
        [undefined, from].map((keep) =>
          bundle(
            file,
            code.replace(BARE, (line, _, spec) =>
              only.has(spec) && spec !== keep ? '' : line
            ),
            identifiers
          )
        )
      )
      // Code that can't be bundled for a page isn't sent to one, so its size is nobody's problem.
      if (without === null || without === with_) return 0
      return with_ === null
        ? null
        : Buffer.byteLength(with_) - Buffer.byteLength(without)
    }
    // With short names a file's size changes by a few bytes when nothing was added to it.
    costs.push((await cost(false)) && (await cost(true)))
  }
  return costs
}

/** Whether a file is server code by its own account: it uses something only Node or Bun has. */
const onServer = (file: string): boolean =>
  [
    ...transpile(readFileSync(file, 'utf8'), loaderOf(file), 'false').matchAll(
      /^(?:import|export) .+? from ["'](.+?)["'];?$/gm
    ),
  ].some(([, from]) => from === 'bun' || isBuiltin(from))

const size = (bytes: number): string =>
  bytes < 1000
    ? `${bytes} bytes`
    : `${(bytes / 1000).toFixed(bytes < 10_000 ? 1 : 0)} kB`

/** Says which of these imports make what ships bigger, by how much, and what to write instead. */
export async function warnOfCosts(
  all: TestOnlyImport[],
  root: string
): Promise<void> {
  const imports = all.filter(({ file }) => !onServer(file))
  if (!imports.length) return
  const child = Bun.spawn(
    [
      process.execPath,
      '-e',
      `import { costsOf } from ${JSON.stringify(path.join(import.meta.dir, 'imports'))}\n` +
        `console.log(JSON.stringify(await costsOf(await Bun.stdin.json())))`,
    ],
    {
      stdin: new Blob([JSON.stringify(imports)]),
      stdout: 'pipe',
      stderr: 'pipe',
    }
  )
  const [out, problem, exit] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ])
  if (exit)
    throw new Error(
      `Couldn't measure the imports only inline tests use:\n${problem}`
    )
  const costs: Cost[] = JSON.parse(out)
  imports.forEach(({ file, from, instead }, i) => {
    const cost = costs[i]
    if (cost !== null && cost <= 0) return
    console.warn(
      `${path.relative(root, file)}: only its inline tests use '${from}', and ` +
        (cost === null
          ? `a bundle for the browser can't be made with it.`
          : `it adds ${size(cost)} to a bundle.`) +
        `\n  Inside the test, it doesn't ship: ${instead}`
    )
  })
}
