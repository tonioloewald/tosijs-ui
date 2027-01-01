import { test, expect } from 'bun:test'
import {
  buildSlugMap,
  pathForSlug,
  legacyQueryPath,
  rewriteDocLinks,
  rewriteSlugLinks,
  relativeDocLink,
  filenameForPath,
} from './routing.js'

const docs = [
  { filename: 'README.md' },
  { filename: 'foo.ts' },
  { filename: 'bar.ts' },
  { filename: 'bar.css' }, // collides with bar.ts -> bar-ts / bar-css
]
const slugMap = buildSlugMap(docs)

test('pathForSlug: root and nested', () => {
  expect(pathForSlug('')).toBe('/')
  expect(pathForSlug('foo')).toBe('/foo/')
})

test('legacy ?foo.ts -> /foo/', () => {
  expect(legacyQueryPath('?foo.ts', slugMap)).toBe('/foo/')
})

test('legacy ?README.md -> / (root)', () => {
  expect(legacyQueryPath('?README.md', slugMap)).toBe('/')
})

test('legacy redirect resolves collisions via the slug map', () => {
  expect(legacyQueryPath('?bar.ts', slugMap)).toBe('/bar-ts/')
  expect(legacyQueryPath('?bar.css', slugMap)).toBe('/bar-css/')
})

test('url-encoded legacy filename', () => {
  expect(legacyQueryPath('?' + encodeURIComponent('foo.ts'), slugMap)).toBe(
    '/foo/'
  )
})

test('real query strings (key=value) are not treated as legacy', () => {
  expect(legacyQueryPath('?x=1', slugMap)).toBe(null)
  expect(legacyQueryPath('?foo.ts&utm=1', slugMap)).toBe(null)
})

test('unknown filename and empty search -> null', () => {
  expect(legacyQueryPath('?nope.ts', slugMap)).toBe(null)
  expect(legacyQueryPath('', slugMap)).toBe(null)
})

const hrefFor = (filename: string): string | null =>
  slugMap[filename] !== undefined ? pathForSlug(slugMap[filename]) : null

test('rewriteDocLinks: ?filename and /?filename -> /slug/', () => {
  expect(rewriteDocLinks('<a href="?foo.ts">foo</a>', hrefFor)).toBe(
    '<a href="/foo/">foo</a>'
  )
  expect(rewriteDocLinks('<a href="/?foo.ts">foo</a>', hrefFor)).toBe(
    '<a href="/foo/">foo</a>'
  )
})

test('rewriteDocLinks: collisions, README, and url-encoding resolve', () => {
  expect(rewriteDocLinks('<a href="?bar.css">x</a>', hrefFor)).toBe(
    '<a href="/bar-css/">x</a>'
  )
  expect(rewriteDocLinks('<a href="?README.md">home</a>', hrefFor)).toBe(
    '<a href="/">home</a>'
  )
  expect(
    rewriteDocLinks(
      '<a href="?' + encodeURIComponent('foo.ts') + '">f</a>',
      hrefFor
    )
  ).toBe('<a href="/foo/">f</a>')
})

test('rewriteDocLinks: leaves unknown, external, and real query links alone', () => {
  const unknown = '<a href="?nope.ts">x</a>'
  expect(rewriteDocLinks(unknown, hrefFor)).toBe(unknown)
  const external = '<a href="https://example.com/?foo.ts">x</a>'
  expect(rewriteDocLinks(external, hrefFor)).toBe(external) // host before ? — not href="?…"
  const realQuery = '<a href="?x=1&y=2">x</a>'
  expect(rewriteDocLinks(realQuery, hrefFor)).toBe(realQuery)
})

test('a doc marked home is the root and README moves to readme (#225)', () => {
  const map = buildSlugMap([
    { filename: 'README.md' },
    { filename: 'host.md', home: true },
    { filename: 'foo.ts' },
  ])
  expect(map['host.md']).toBe('')
  expect(map['README.md']).toBe('readme')
  expect(map['foo.ts']).toBe('foo')
})

test('two docs marked home leave README at the root rather than share it', () => {
  // The build refuses this corpus; the runtime must still not give two docs '/'.
  const map = buildSlugMap([
    { filename: 'README.md' },
    { filename: 'a.md', home: true },
    { filename: 'b.md', home: true },
  ])
  expect(map['README.md']).toBe('')
  expect(map['a.md']).toBe('a')
  expect(map['b.md']).toBe('b')
})

test('filenameForPath: an alias opens its page, and never takes a page’s own path (#3513)', () => {
  const slugMap = { 'README.md': '', 'guide.md': 'guide' }
  expect(filenameForPath('/readme/', slugMap, { readme: '' })).toBe('README.md')
  expect(filenameForPath('/readme/', slugMap)).toBe('')
  expect(filenameForPath('/guide/', slugMap, { guide: '' })).toBe('guide.md')
  expect(filenameForPath('/constructor/', slugMap, {})).toBe('')
})

test('rewriteDocLinks keeps the #heading of a link', () => {
  expect(
    rewriteDocLinks('<a href="?foo.ts#a-part">x</a>', (name) =>
      slugMap[name] === undefined ? null : pathForSlug(slugMap[name])
    )
  ).toBe('<a href="/foo/#a-part">x</a>')
})

test('a link between markdown files is followed from the file it is in (#6232)', () => {
  const files = [
    { filename: 'README.md', path: 'README.md' },
    { filename: 'recipes.md', path: './docs/recipes.md' },
    { filename: 'my notes.md', path: 'docs/deep/my notes.md' },
  ]
  const from = (path: string | undefined, href: string) =>
    relativeDocLink(files, path, href)
  expect(from('README.md', 'docs/recipes.md')).toBe('?recipes.md')
  expect(from('README.md', './docs/recipes.md#soup')).toBe('?recipes.md#soup')
  expect(from('docs/recipes.md', '../README.md')).toBe('?README.md')
  expect(from('docs/recipes.md', 'deep/my%20notes.md')).toBe('?my%20notes.md')
  expect(from('docs/deep/my notes.md', '../recipes.md')).toBe('?recipes.md')
  // Not a page here, though one has that file name.
  expect(from('README.md', 'recipes.md')).toBe(null)
  expect(from('README.md', '../../docs/recipes.md')).toBe(null)
  // Other kinds of link.
  for (const href of [
    'https://example.test/docs/recipes.md',
    '//example.test/docs/recipes.md',
    '/docs/recipes.md',
    '?recipes.md',
    '#recipes.md',
    'docs/recipes.txt',
    'mailto:someone@example.test?body=docs/recipes.md',
  ])
    expect(from('README.md', href)).toBe(null)
  expect(from(undefined, 'docs/recipes.md')).toBe(null)
})

test("rewriteSlugLinks: the site's own pages only, whatever follows the path (#6393)", () => {
  const pages = new Set(['', 'foo', 'a/b'])
  const rewrite = (html: string) =>
    rewriteSlugLinks(html, (slug) => (pages.has(slug) ? `../${slug}` : null))
  expect(rewrite('<a href="/foo/">x</a>')).toBe('<a href="../foo">x</a>')
  expect(rewrite('<a class="wikilink" href="/foo#css">x</a>')).toBe(
    '<a class="wikilink" href="../foo#css">x</a>'
  )
  expect(rewrite('<a href="/a/b/">x</a> <a href="/">y</a>')).toBe(
    '<a href="../a/b">x</a> <a href="../">y</a>'
  )
  for (const kept of [
    '<a href="/other/">x</a>',
    '<a href="//foo/">x</a>',
    '<a href="https://example.com/foo/">x</a>',
    '<a href="/foo/?a=1">x</a>',
    '<a data-href="/foo/">x</a>',
  ])
    expect(rewrite(kept)).toBe(kept)
})
