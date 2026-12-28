/*
Keeps inline tests out of what ships (#5963).

A bundler drops `if (import.meta.inlineTest) { … }` by itself, given the define below. `tsc` has
no such thing, and the libraries built with it keep their comments and their source maps, so a
minifier can't be run over the output either. This cuts the guarded statements out of the .js
that tsc wrote and leaves their lines empty, so nothing below them moves and the maps still fit.

It reads them with the code editor's parser, which is installed with this package. TypeScript's own
can't be counted on: from version 7 the package has no compiler API to import.
*/

import { readdirSync, readFileSync, writeFileSync } from 'fs'
import * as path from 'path'
import type { syntaxTree } from '@codemirror/language'

type SyntaxNode = ReturnType<typeof syntaxTree>['topNode']

/** For every `bun build` of something that ships. In `Bun.build`, the same as a `define`. */
export const NO_INLINE_TESTS = '--define=import.meta.inlineTest=false'

/**
 * Whether a bundle still has inline tests in it, because its build forgot the define. The second
 * name is what the first becomes when `bun build` reads the define in bunfig.toml.
 */
export const shipsInlineTests = (js: string): boolean =>
  /\bimport\.meta\.inlineTest\b|\bglobalThis\.__inlineTest\b/.test(js)

const lineAt = (text: string, at: number): number =>
  text.slice(0, at).split('\n').length

/** `js` with its guarded statements gone, and the lines of any guard that couldn't go. */
export async function withoutInlineTests(
  js: string
): Promise<{ js: string; left: number[] }> {
  // When it is needed: whoever imports `tosijs-ui/site` shouldn't load an editor with it.
  const { javascriptLanguage } = await import('@codemirror/lang-javascript')
  const script = javascriptLanguage.parser.parse(js).topNode

  /** The expression itself, or what is left of its `&&`s: `import.meta.inlineTest`. */
  const isGuard = (node: SyntaxNode | null): boolean =>
    node?.name === 'BinaryExpression'
      ? node.getChild('LogicOp') !== null &&
        js.slice(node.firstChild!.to, node.lastChild!.from).trim() === '&&' &&
        isGuard(node.firstChild)
      : node?.name === 'MemberExpression' &&
        /^import\s*\.\s*meta\s*\.\s*inlineTest$/.test(
          js.slice(node.from, node.to)
        )

  const guards = (node: SyntaxNode): boolean =>
    node.name === 'IfStatement'
      ? // Between the parentheses.
        isGuard(
          node.getChild('ParenthesizedExpression')?.firstChild?.nextSibling ??
            null
        )
      : node.name === 'ExpressionStatement' &&
        node.firstChild?.name === 'BinaryExpression' &&
        isGuard(node.firstChild)

  const isWhole = (statement: SyntaxNode): boolean => {
    let whole = statement.getChild('else') === null
    statement.cursor().iterate((node) => {
      if (node.type.isError) whole = false
    })
    return whole
  }

  const left: number[] = []
  let out = ''
  let kept = 0
  for (
    let statement = script.firstChild;
    statement;
    statement = statement.nextSibling
  ) {
    if (!guards(statement) || !isWhole(statement)) {
      const end = statement.to
      statement.cursor().iterate((node) => {
        if (node.from < end && guards(node.node))
          left.push(lineAt(js, node.from))
      })
      continue
    }
    const { from, to } = statement
    out += js.slice(kept, from)
    // The newlines stay, and the width of the last line, for anything that follows on it.
    const lines = js.slice(from, to).split(/\r?\n/)
    const rest = js.slice(to).split(/\r?\n/, 1)[0]
    out += '\n'.repeat(lines.length - 1)
    if (rest.trim()) out += ' '.repeat(lines[lines.length - 1].length)
    kept = to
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
 */
export async function stripInlineTests(dir: string): Promise<string[]> {
  const kept: string[] = []
  for (const file of jsFiles(dir)) {
    const before = readFileSync(file, 'utf8')
    if (!before.includes('import.meta.inlineTest')) continue
    const { js, left } = await withoutInlineTests(before)
    if (js !== before) writeFileSync(file, js)
    kept.push(...left.map((line) => `${path.relative(dir, file)}:${line}`))
  }
  return kept
}

// The build runs this file as a child: a parser in the dev server would be there for days.
if (import.meta.main) {
  const left = await stripInlineTests(process.argv[2])
  if (left.length) {
    console.error(
      `❌ Inline tests would ship: a guard has to be at the top level of its file, with no \`else\`.\n  ` +
        left.join('\n  ')
    )
    process.exit(1)
  }
}
