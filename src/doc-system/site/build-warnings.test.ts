import { test, expect, spyOn } from 'bun:test'
import {
  bareNameLinks,
  liveFenceLanguages,
  tjsNotice,
  misconfigured,
  missingWikilinks,
  SiteMisconfiguredError,
} from './build-warnings.js'

const doc = (text: string) => [{ text }]

test('liveFenceLanguages finds the languages that will actually run', () => {
  const langs = liveFenceLanguages(
    doc('# x\n\n```tjs\nlet a = 1\n```\n\ntext\n\n```css\n.a{}\n```\n')
  )
  expect([...langs].sort()).toEqual(['css', 'tjs'])
})

test('a :static fence and a display-only language are not live', () => {
  const langs = liveFenceLanguages(
    doc('```tjs:static\nx\n```\n\n```typescript\ny\n```\n\n```js\nz\n```\n')
  )
  expect([...langs]).toEqual(['js'])
})

test('under opt-in a fence must ask; a bare one does not count', () => {
  const text = '```ts\na\n```\n\n```tjs:inline\nb\n```\n'
  expect([...liveFenceLanguages(doc(text), 'opt-in')]).toEqual(['tjs'])
  expect([...liveFenceLanguages(doc(text), 'none')]).toEqual([])
})

test('fenced code is not read as fences: a ``` line inside a block closes it', () => {
  // The body of a `js` block that mentions "tjs" must not register tjs.
  const langs = liveFenceLanguages(doc('```js\nconst s = "tjs"\n```\n'))
  expect([...langs]).toEqual(['js'])
})

test('misconfigured warns by default and throws under strict', () => {
  const warn = spyOn(console, 'warn').mockImplementation(() => {})
  try {
    misconfigured(undefined, 'something is off')
    expect(warn).toHaveBeenCalledTimes(1)
    expect(() => misconfigured(true, 'something is off')).toThrow(
      SiteMisconfiguredError
    )
    expect(() => misconfigured(true, 'something is off')).toThrow(/strict/)
    // Under strict it does not ALSO warn: one report, in the error.
    expect(warn).toHaveBeenCalledTimes(1)
  } finally {
    warn.mockRestore()
  }
})

/*
The 1.16.7 review's blocker, one test per direction. The bundle guard decided "this corpus has
live examples" with a four-language regex that ignored the site's policy, so a `strict` build
could pass with every example inert, or fail on a site with none.
*/
test('REGRESSION: a fence with a mode or an id is live (the regex missed these)', () => {
  for (const info of ['js:iframe', 'js#my-id', 'html', 'css', 'ts:inline']) {
    expect(liveFenceLanguages(doc('```' + info + '\nx\n```\n')).size).toBe(1)
  }
})

test('REGRESSION: a bare js fence on an opt-in or none site is NOT live', () => {
  const text = '```js\nconst a = 1\n```\n'
  expect(liveFenceLanguages(doc(text), 'opt-in').size).toBe(0)
  expect(liveFenceLanguages(doc(text), 'none').size).toBe(0)
  expect(liveFenceLanguages(doc(text), 'auto').size).toBe(1)
})

test('tilde fences and longer backtick fences count, as they do when rendered', () => {
  expect([...liveFenceLanguages(doc('~~~tjs\nx\n~~~\n'))]).toEqual(['tjs'])
  expect([...liveFenceLanguages(doc('````tjs\nx\n````\n'))]).toEqual(['tjs'])
})

test('a fence SHOWN inside a longer block is text, and does not hide the next real one', () => {
  // A four-backtick static block documenting a tjs fence, then a real ts example.
  const text =
    '````md:static\n```tjs\nshown, not run\n```\n````\n\n```ts\nconst real = 1\n```\n'
  expect([...liveFenceLanguages(doc(text))]).toEqual(['ts'])
})

test('a block closes only on a bare fence of its own character', () => {
  // `~~~` inside a backtick block does not close it; the js after it is still inside.
  const text = '```md:static\n~~~\n```\n\n~~~js\nlive\n~~~\n'
  expect([...liveFenceLanguages(doc(text))]).toEqual(['js'])
})

// The re-review's finding: the line scanner that first replaced the regex found NOTHING in a
// CRLF file, and disagreed with the renderer about blockquotes, indentation and HTML blocks.
test('REGRESSION: a CRLF corpus has the same live fences as an LF one', () => {
  const lf = '# x\n\n```js\nconst a = 1\n```\n'
  expect([...liveFenceLanguages(doc(lf.replace(/\n/g, '\r\n')))]).toEqual([
    'js',
  ])
})

test('agrees with the renderer: blockquoted fences count; indented and commented ones do not', () => {
  expect([...liveFenceLanguages(doc('> ```js\n> quoted()\n> ```\n'))]).toEqual([
    'js',
  ])
  // Four spaces of indent is an indented code block containing backticks, not a fence.
  expect(
    liveFenceLanguages(doc('para\n\n    ```js\n    x\n    ```\n')).size
  ).toBe(0)
  expect(liveFenceLanguages(doc('<!--\n```js\nx\n```\n-->\n')).size).toBe(0)
})

test('a fence in a list item counts', () => {
  expect([
    ...liveFenceLanguages(doc('- item\n\n  ```ts\n  x\n  ```\n')),
  ]).toEqual(['ts'])
})

test('a link written as a bare page name is reported; assets and real routes are not', () => {
  const html = [
    '<a href="value-renderer">valueRenderer</a>', // the 1.16 defect: /this-page/value-renderer
    '<a href="popFloat/">positionFloat</a>',
    '<a href="/value-renderer/">fine</a>',
    '<a href="diagram.svg">an asset</a>',
    '<a href="img/x.png">an asset</a>',
    '<a href="https://example.com">external</a>',
    '<a href="#anchor">in page</a>',
    '<a href="?legacy.ts">legacy</a>',
    '<img src="value-renderer">',
  ].join('')
  expect(bareNameLinks(html).sort()).toEqual(['popFloat/', 'value-renderer'])
})

test('missingWikilinks reads the targets the renderer marked, and nothing else', () => {
  const html =
    '<a href="/x/" class="wikilink -missing" data-target="The X &amp; Y">X</a>' +
    '<a href="/ok/" class="wikilink">ok</a>' +
    '<a href="/z/" class="-missing">not a wikilink target</a>'
  expect(missingWikilinks(html)).toEqual(['The X & Y'])
})

test('tjsNotice names the pages that rely on the built-in tjs, and only those (#5972)', () => {
  const page = (filename: string, text: string) => ({ filename, text })
  const docs = [
    page('a.md', '```tjs\nx\n```\n'),
    page('b.md', '```ts\nx\n```\n\n```tjs:static\nx\n```\n'),
  ]
  const said = tjsNotice(docs)!
  expect(said).toContain('1 page(s)')
  expect(said).toContain('a.md')
  expect(said).not.toContain('b.md')
  // Their own, or none that runs.
  expect(tjsNotice(docs, 'auto', ['TJS'])).toBeNull()
  expect(tjsNotice(docs, 'opt-in')).toBeNull()
  expect(tjsNotice([docs[1]])).toBeNull()
  const many = Array.from({ length: 7 }, (_, i) =>
    page(`p${i}.md`, docs[0].text)
  )
  expect(tjsNotice(many)).toContain('p4.md, and 2 more')
})
