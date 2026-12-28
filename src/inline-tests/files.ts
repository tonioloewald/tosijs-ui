/*
Which files have inline tests. Runs under Bun: in `bun test`, and in the child that makes the
browser's bundle.
*/

import { readdirSync } from 'fs'
import * as path from 'path'

const SOURCE = /\.[cm]?tsx?$/
const NOT_SOURCE = /(?:\.(?:test|spec)|_(?:test|spec)|\.d)\.[cm]?tsx?$/

/** The TypeScript files under `dir`, tests and declarations left out. */
export function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap((entry) => {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory())
        return entry.name === 'node_modules' || entry.name.startsWith('.')
          ? []
          : sourceFiles(full)
      return SOURCE.test(entry.name) && !NOT_SOURCE.test(entry.name)
        ? [full]
        : []
    })
}

export const loaderOf = (file: string): 'ts' | 'tsx' =>
  file.endsWith('x') ? 'tsx' : 'ts'

// One of each for the process: a Transpiler's memory is never given back.
// Put together here, so this file isn't one that has it.
const GUARD = ['__THE', 'GUARD__'].join('_')

const transpilers = new Map<string, InstanceType<typeof Bun.Transpiler>>()

/** The JavaScript, with the names nothing uses gone from its imports. */
export function transpile(
  source: string,
  loader: 'ts' | 'tsx',
  guard = GUARD
): string {
  const key = `${loader} ${guard}`
  let transpiler = transpilers.get(key)
  if (!transpiler) {
    transpiler = new Bun.Transpiler({
      loader,
      define: { 'import.meta.inlineTest': guard },
      trimUnusedImports: true,
    })
    transpilers.set(key, transpiler)
  }
  return transpiler.transformSync(source)
}

/**
 * A file's code if it uses the guard, or null: a comment or a string that names it doesn't count.
 * The code comes without its comments. A file that imports `bun:test` runs tests, and has none to
 * be collected.
 */
export function guardIn(file: string, source: string): string | null {
  if (!source.includes('import.meta.inlineTest')) return null
  try {
    const code = transpile(source, loaderOf(file))
    return code.includes(GUARD) && !/from ["']bun:test["']/.test(code)
      ? code
      : null
  } catch {
    // It doesn't parse, so importing it is what says why.
    return source
  }
}

/** Whether an expression parses. */
export function isValid(expression: string): boolean {
  try {
    transpile(`async () => (${expression}\n)`, 'ts')
    return true
  } catch {
    return false
  }
}
