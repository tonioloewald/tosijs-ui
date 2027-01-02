import { test, expect, spyOn } from 'bun:test'
import {
  bareNameLinks,
  liveFenceLanguages,
  misconfigured,
  missingWikilinks,
  SiteMisconfiguredError,
  undeclaredTjs,
} from './build-warnings.js'

const doc = (text: string) => [{ text }]

test('liveFenceLanguages finds the languages that will actually run', () => {
  const langs = liveFenceLanguages(
    doc('# x\n\n```ts\nlet a = 1\n```\n\ntext\n\n```css\n.a{}\n```\n')
  )
  expect([...langs].sort()).toEqual(['css', 'ts'])
})

test('a :static fence and a display-only language are not live', () => {
  const langs = liveFenceLanguages(
    doc('```ts:static\nx\n```\n\n```typescript\ny\n```\n\n```js\nz\n```\n')
  )
  expect([...langs]).toEqual(['js'])
})

test('under opt-in a fence must ask; a bare one does not count', () => {
  const text = '```js\na\n```\n\n```ts:inline\nb\n```\n'
  expect([...liveFenceLanguages(doc(text), 'opt-in')]).toEqual(['ts'])
  expect([...liveFenceLanguages(doc(text), 'none')]).toEqual([])
})

test('fenced code is not read as fences: a ``` line inside a block closes it', () => {
  // The body of a `js` block that mentions "ts" must not register ts.
  const langs = liveFenceLanguages(doc('```js\nconst s = "ts"\n```\n'))
  expect([...langs]).toEqual(['js'])
})

test('tjs examples that stopped running are named, page by page (1.23)', () => {
  const docs = [
    { filename: 'a.md', text: '```tjs\nlet a = 1\n```\n' },
    { filename: 'b.md', text: '```tjs:static\nlet a = 1\n```\n' },
    { filename: 'c.md', text: '```ts\nlet a = 1\n```\n' },
  ]
  const said = undeclaredTjs(docs)
  expect(said).toContain('1 page(s)')
  expect(said).toContain('a.md')
  expect(undeclaredTjs(docs.slice(1))).toBeNull()
  // The site runs them itself, or runs no script at all.
  expect(undeclaredTjs(docs, 'auto', ['TJS'])).toBeNull()
  expect(undeclaredTjs(docs, 'no-code')).toBeNull()
  // Where a fence has to ask, this one didn't.
  expect(undeclaredTjs(docs, 'opt-in')).toBeNull()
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
  expect([...liveFenceLanguages(doc('~~~ts\nx\n~~~\n'))]).toEqual(['ts'])
  expect([...liveFenceLanguages(doc('````ts\nx\n````\n'))]).toEqual(['ts'])
})

test('a fence SHOWN inside a longer block is text, and does not hide the next real one', () => {
  // A four-backtick static block documenting a js fence, then a real ts example.
  const text =
    '````md:static\n```js\nshown, not run\n```\n````\n\n```ts\nconst real = 1\n```\n'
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
