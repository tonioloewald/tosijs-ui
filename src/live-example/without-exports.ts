/*
An example runs as the body of a function, where `export` is a syntax error, so one written as a
module needs its `export`s taken off (#210). By parsing: a line regex would rewrite a template
literal that happens to have a line starting with `export `.

The parser is the code editor's. It is loaded for the rare example that needs it, and reads
JavaScript, so types have to be gone already.
*/

import type { syntaxTree } from '@codemirror/language'

type SyntaxNode = ReturnType<typeof syntaxTree>['topNode']

/** `code` as it would be if nothing in it were exported. `export … from` is left: it's an import. */
export async function withoutExports(code: string): Promise<string> {
  if (!/\bexport\b/.test(code)) return code
  const { javascriptLanguage } = await import('@codemirror/lang-javascript')
  const script = javascriptLanguage.parser.parse(code).topNode

  let out = ''
  let kept = 0
  /** Put `text` in place of what is between `from` and `to`. */
  const replace = (from: number, to: number, text: string): void => {
    out += code.slice(kept, from) + text
    kept = to
  }
  for (
    let statement: SyntaxNode | null = script.firstChild;
    statement;
    statement = statement.nextSibling
  ) {
    if (statement.name !== 'ExportDeclaration' || statement.getChild('from'))
      continue
    const keyword = statement.firstChild!
    if (statement.getChild('ExportGroup')) {
      // `export { a, b }` says nothing here. Its lines stay, so that no other line moves.
      const lines = code.slice(statement.from, statement.to).split('\n').length
      replace(statement.from, statement.to, ';' + '\n'.repeat(lines - 1))
      continue
    }
    const byDefault = statement.getChild('default')
    if (!byDefault) {
      replace(keyword.from, keyword.nextSibling!.from, '')
      continue
    }
    const value = byDefault.nextSibling!
    if (
      value.name === 'FunctionDeclaration' ||
      value.name === 'ClassDeclaration'
    ) {
      replace(keyword.from, value.from, '')
      // As a statement of its own it has to have a name.
      if (!value.getChild('VariableDefinition')) {
        const after =
          value.getChild('Star') ??
          value.getChild('function') ??
          value.getChild('class')!
        replace(after.to, after.to, ' _default')
      }
      continue
    }
    // An expression: worked out, for whatever it does, and dropped.
    replace(keyword.from, value.from, ';(')
    replace(value.to, value.to, ')')
  }
  return out + code.slice(kept)
}
