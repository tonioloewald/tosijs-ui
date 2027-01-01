import { test, expect, describe } from 'bun:test'
import { inlineExamples, isLiteral, withExamplesRun } from './examples'

describe('one-line examples in doc comments', () => {
  test('on one line, or among the lines of a longer comment', () => {
    const source = [
      `/** @example double(2) // 4 */`,
      `export const double = (n: number) => n * 2`,
      ``,
      `/**`,
      ` * An IBAN in fours.`,
      ` *`,
      ` * @param text as typed`,
      ` * @example formatIban('FI58 10') // 'FI58 10'`,
      ` * @example formatIban('') // => ''`,
      ` */`,
      `export const formatIban = (text: string) => text`,
    ].join('\n')
    expect(inlineExamples(source)).toEqual([
      { line: 1, call: 'double(2)', expected: '4' },
      { line: 8, call: `formatIban('FI58 10')`, expected: `'FI58 10'` },
      { line: 9, call: `formatIban('')`, expected: `''` },
    ])
  })

  test('after a sentence on the same line (#6282)', () => {
    const source = [
      `/** Twice as much. @example double(2) // 4 */`,
      `/**`,
      ` * Mail me@example.com. Write \`@example double(3) // 7\` for a test.`,
      ` * Half of it. @example half(4) // 2`,
      ` */`,
    ].join('\n')
    expect(inlineExamples(source)).toEqual([
      { line: 1, call: 'double(2)', expected: '4' },
      { line: 4, call: 'half(4)', expected: '2' },
    ])
  })

  test('a URL is not the start of the expected value', () => {
    expect(
      inlineExamples(`/** @example host('https://a.b//c') // 'a.b' */`)
    ).toEqual([{ line: 1, call: `host('https://a.b//c')`, expected: `'a.b'` }])
  })

  test('any other @example is ordinary TSDoc', () => {
    for (const comment of [
      `/** @example double(2) */`,
      `/** @example double(2) // four, as it happens */`,
      `/** @example double(2) // see {@link triple} */`,
      `/**\n * @example\n * const a = double(2)\n * a // 4\n */`,
      `// @example double(2) // 4`,
      `const s = 'me@example.com' // 4`,
    ])
      expect([comment, inlineExamples(comment)]).toEqual([comment, []])
  })

  test('what counts as a literal', () => {
    for (const text of [
      `'a, b'`,
      `"it's"`,
      '`plain`',
      '-1.5e3',
      '0xff',
      '10n',
      'null',
      'undefined',
      `[1, 'two', { three: true }]`,
      `{ a: { b: [] } }`,
    ])
      expect([text, isLiteral(text)]).toEqual([text, true])
    for (const text of ['four', 'f(1)', '`${x}`', '3 items', '', 'new Date()'])
      expect([text, isLiteral(text)]).toEqual([text, false])
  })

  test('they run after the last line, so no line moves', () => {
    const source = `/** @example f(1) // 1 */\nconst f = (n: number) => n // end`
    const run = withExamplesRun(source, () => true)
    expect(run.startsWith(`${source}\n`)).toBe(true)
    expect(run.split('\n').length).toBe(3)
    expect(withExamplesRun('const a = 1', () => true)).toBe('const a = 1')
  })
})
