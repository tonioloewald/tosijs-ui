/*
Keeps inline tests out of what ships (#5963).

A bundler drops `if (import.meta.inlineTest) { … }` by itself, given the define below. `tsc` has
no such thing, and the libraries built with it keep their comments and their source maps, so a
minifier can't be run over the output either. This cuts the guarded statements out of the .js
that tsc wrote and leaves their lines empty, so nothing below them moves and the maps still fit.
*/

import { readdirSync, readFileSync, writeFileSync } from 'fs'
import { createRequire } from 'module'
import * as path from 'path'
import type * as TypeScript from 'typescript'

/** For every `bun build` of something that ships. In `Bun.build`, the same as a `define`. */
export const NO_INLINE_TESTS = '--define=import.meta.inlineTest=false'

/**
 * Whether a bundle still has inline tests in it, because its build forgot the define. The second
 * name is what the first becomes when `bun build` reads the define in bunfig.toml.
 */
export const shipsInlineTests = (js: string): boolean =>
  /\bimport\.meta\.inlineTest\b|\bglobalThis\.__inlineTest\b/.test(js)

/** `js` with its guarded statements gone, and the lines of any guard that couldn't go. */
export function withoutInlineTests(
  js: string,
  ts: typeof TypeScript
): { js: string; left: number[] } {
  const file = ts.createSourceFile('x.js', js, ts.ScriptTarget.Latest, true)

  const isGuard = (condition: TypeScript.Expression): boolean =>
    ts.isBinaryExpression(condition)
      ? condition.operatorToken.kind ===
          ts.SyntaxKind.AmpersandAmpersandToken && isGuard(condition.left)
      : ts.isPropertyAccessExpression(condition) &&
        condition.name.text === 'inlineTest' &&
        ts.isMetaProperty(condition.expression)

  const guards = (node: TypeScript.Node): boolean =>
    ts.isIfStatement(node)
      ? isGuard(node.expression)
      : ts.isExpressionStatement(node) &&
        ts.isBinaryExpression(node.expression) &&
        isGuard(node.expression)

  const left: number[] = []
  const lookInside = (node: TypeScript.Node): void => {
    if (guards(node))
      left.push(file.getLineAndCharacterOfPosition(node.getStart()).line + 1)
    ts.forEachChild(node, lookInside)
  }

  let out = ''
  let kept = 0
  for (const statement of file.statements) {
    if (
      !guards(statement) ||
      (ts.isIfStatement(statement) && statement.elseStatement)
    ) {
      lookInside(statement)
      continue
    }
    const start = statement.getStart()
    out += js.slice(kept, start)
    // The newlines stay, and the width of the last line, for anything that follows on it.
    const lines = js.slice(start, statement.end).split(/\r?\n/)
    const rest = js.slice(statement.end).split(/\r?\n/, 1)[0]
    out += '\n'.repeat(lines.length - 1)
    if (rest.trim()) out += ' '.repeat(lines[lines.length - 1].length)
    kept = statement.end
  }
  return { js: out + js.slice(kept), left }
}

function jsFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return jsFiles(full)
    return /\.[cm]?js$/.test(entry.name) ? [full] : []
  })
}

/**
 * Cut the inline tests out of the .js files that `tsc` wrote in `dir`. Returns the guards it had
 * to leave, as `file:line`: one inside a function, or with an `else`, is part of the program.
 * Needs the project's own `typescript`.
 */
export function stripInlineTests(dir: string): string[] {
  const guarded = jsFiles(dir).filter((file) =>
    readFileSync(file, 'utf8').includes('import.meta.inlineTest')
  )
  if (!guarded.length) return []
  const ts: typeof TypeScript = createRequire(path.resolve('package.json'))(
    'typescript'
  )
  return guarded.flatMap((file) => {
    const before = readFileSync(file, 'utf8')
    const { js, left } = withoutInlineTests(before, ts)
    if (js !== before) writeFileSync(file, js)
    return left.map((line) => `${path.relative(dir, file)}:${line}`)
  })
}

// The build runs this file as a child: a parser in the dev server would be there for days.
if (import.meta.main) {
  const left = stripInlineTests(process.argv[2])
  if (left.length) {
    console.error(
      `❌ Inline tests would ship: a guard has to be at the top level of its file, with no \`else\`.\n  ` +
        left.join('\n  ')
    )
    process.exit(1)
  }
}
