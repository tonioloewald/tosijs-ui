/*
One-line examples in doc comments, run as tests (#5963):

    /** @example formatIban('FI5810171000000122') // 'FI58 1017 1000 0001 22' *\/

An example is on the `@example` line itself, and what follows `//` is a literal. Any other
`@example` (several lines, prose after the `//`) is ordinary TSDoc and is left alone.
*/

export interface InlineExample {
  /** 1-based line in the source. */
  line: number
  /** The expression, as written. */
  call: string
  /** The literal it should equal, as written. */
  expected: string
}

const DOC_COMMENT = /^[ \t]*\/\*\*(?!\/)[\s\S]*?\*\//gm
// After a sentence too, where editors also take it for an example (#6282).
const EXAMPLE_LINE = /^(?:.*?\s)?@example\s+(.*?)\s*(?:\*\/)?\s*$/
const COMMENT_START = /\s\/\/\s*(?:=>\s*)?/g

const STRINGS =
  /'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\$]|\\.|\$(?!\{))*`/g
const KEYS = /[A-Za-z_$][\w$]*\s*:/g
const CONSTANTS = /\b(?:true|false|null|undefined|NaN|Infinity)\b/g
const NUMBERS = /\b0x[\da-f]+n?\b|\b\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?n?\b/gi

/** Whether text is a literal: strings, numbers, constants, and arrays and objects of them. */
export function isLiteral(text: string): boolean {
  const left = text
    .replace(STRINGS, '0')
    .replace(KEYS, '')
    .replace(CONSTANTS, '0')
    .replace(NUMBERS, '0')
  return left.trim() !== '' && /^[\s0[\]{},:.+-]*$/.test(left)
}

function parseExample(
  text: string
): Pick<InlineExample, 'call' | 'expected'> | null {
  for (const comment of text.matchAll(COMMENT_START)) {
    const call = text.slice(0, comment.index).trim().replace(/;$/, '')
    const expected = text.slice(comment.index + comment[0].length).trim()
    if (call && isLiteral(expected)) return { call, expected }
  }
  return null
}

/** The one-line examples in a source file's doc comments. */
export function inlineExamples(source: string): InlineExample[] {
  if (!source.includes('@example')) return []
  const found: InlineExample[] = []
  for (const comment of source.matchAll(DOC_COMMENT)) {
    const firstLine = source.slice(0, comment.index).split('\n').length
    comment[0].split('\n').forEach((text, index) => {
      const example = EXAMPLE_LINE.exec(text)
      const parsed = example && parseExample(example[1])
      if (parsed) found.push({ line: firstLine + index, ...parsed })
    })
  }
  return found
}

/**
 * The source with its examples run at the end of it, where they can reach what the file keeps
 * private. Nothing above moves, so every line number stays right. `isValid` says whether an
 * expression parses: one that doesn't would stop the whole file loading.
 */
export function withExamplesRun(
  source: string,
  isValid: (expression: string) => boolean
): string {
  const examples = inlineExamples(source)
  if (!examples.length) return source
  const calls = examples.map(({ line, call, expected }) => {
    const label = JSON.stringify(call)
    return isValid(call) && isValid(expected)
      ? `example(${label}, ${line}, async () => (${call}), () => (${expected}))`
      : `example(${label}, ${line})`
  })
  return (
    `${source}\n;import.meta.inlineTest && ` +
    `[import.meta.inlineTest].map(({ example }: any) => { ${calls.join('; ')} })`
  )
}
