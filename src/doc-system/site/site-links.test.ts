import { test, expect, describe, afterAll } from 'bun:test'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { deadLinksWarning, deadSiteLinks } from './site-links'

const made: string[] = []
afterAll(() => made.forEach((dir) => rmSync(dir, { recursive: true })))

const site = async (files: Record<string, string>): Promise<string> => {
  const dir = mkdtempSync(join(tmpdir(), 'site-links-'))
  made.push(dir)
  for (const [name, body] of Object.entries(files))
    await Bun.write(
      join(dir, name),
      name.endsWith('.html') && !name.startsWith('app/')
        ? `<body><tosi-doc-system>${body}</tosi-doc-system></body>`
        : body
    )
  return dir
}
const deadOn = async (
  files: Record<string, string>,
  basePath?: string
): Promise<Record<string, string[]>> =>
  Object.fromEntries(await deadSiteLinks(await site(files), basePath))

describe('the links of the built site, followed (#6377)', () => {
  const guide = '<h1 id="guide">Guide</h1><h2 id="caf&eacute;">x</h2>'

  test('pages, files, folders and anchors that are there', async () => {
    const files = {
      'index.html':
        '<a href="guide/">a</a><a href="/guide">b</a><a href="guide/#guide">c</a>' +
        '<a href="./">d</a><a href="book.epub">e</a><img src="img/a%20b.png">' +
        '<a href="https://example.test/no/">f</a><a href="mailto:a@b.test">g</a>' +
        '<a href="?guide.md">h</a><a href="#nowhere">said elsewhere</a>' +
        '<a href="guide/#example-3">i</a><a href="guide/#/route">j</a>',
      'guide/index.html': guide,
      'guide.html': guide,
      'book.epub': '',
      'img/a b.png': '',
    }
    expect(await deadOn(files)).toEqual({})
  })

  test('a link that is dead from one of the two addresses of a page', async () => {
    expect(
      await deadOn({
        'menu/index.html': '<a href="../table/">table</a>',
        'menu.html': '<a href="menu/table/">table</a>',
        'table/index.html': '',
      })
    ).toEqual({ '/menu': ['menu/table/'] })
  })

  test('each once, as it is written on the page itself', async () => {
    expect(
      await deadOn({
        'a/index.html':
          '<a href="../gone/">1</a><a href="../gone/">2</a><img src="../no.png">' +
          '<a href="../b/#gone">3</a>',
        'a.html':
          '<a href="gone/">1</a><img src="no.png"><a href="b/#gone">3</a>',
        'b/index.html': guide,
      })
    ).toEqual({ '/a': ['../gone/', '../no.png', '../b/#gone'] })
  })

  test('a site under a path, linked with that path or without', async () => {
    const files = {
      'index.html': '<a href="/repo/a/">1</a><a href="/a/">2</a>',
      'a/index.html': '<a href="/repo/">1</a><a href="/repo/no/">2</a>',
    }
    expect(await deadOn(files, '/repo')).toEqual({ '/a': ['/repo/no/'] })
  })

  test('what has a check of its own is left to it, from both addresses', async () => {
    const files = {
      'a/index.html': '<a href="table">1</a><a href="PLAN.md">2</a>',
      'a.html': '<a href="a/table">1</a><a href="a/PLAN.md">2</a>',
    }
    expect(await deadOn(files)).toEqual({})
  })

  test('an app in a static folder is not ours to check', async () => {
    expect(await deadOn({ 'app/index.html': '<a href="x/">1</a>' })).toEqual({})
  })

  test('the warning is short, however many there are', () => {
    expect(deadLinksWarning(new Map())).toBe(null)
    const many = new Map(
      Array.from({ length: 50 }, (_, n) => [`/p${n}`, ['x/', 'y/']])
    )
    const text = deadLinksWarning(many)!
    expect(text).toContain('    /p0: x/, y/\n')
    expect(text).toContain('… and 20 more page(s)')
  })
})
