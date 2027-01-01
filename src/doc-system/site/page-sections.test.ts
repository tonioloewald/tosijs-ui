import { test, expect, describe } from 'bun:test'
import { pageSections, sectionFiles } from './page-sections'
import { renderDocMarkdown } from '../render'

const filler = (length: number) =>
  'word '.repeat(Math.ceil(length / 5)) + '\n\n'

const guide = [
  '<!--{"order":1}-->\n# Guide\n\nHello.\n\n',
  '## Short one\n\nshort\n\n### Inside it\n\ninside\n\n',
  '## Long one\n\nlead\n\n' + filler(5000),
  '### First half\n\n' + filler(4000),
  '### Second half\n\n' + filler(4000),
  '```html\n## not a heading\n```\n\n',
  '## Row [height] & more\n\n' + filler(7000),
  '## Short one\n\nagain\n',
].join('')

describe('a big page in sections (#6358)', () => {
  test('one file a section, and a long one is split again at its own headings', () => {
    const sections = pageSections(guide, { title: 'Guide', policy: 'auto' })
    expect(sections.map(({ level, id }) => `${level} ${id}`)).toEqual([
      '0 guide',
      '1 short-one',
      '1 long-one',
      '2 first-half',
      '2 second-half',
      '1 row-height--more',
      '1 short-one-1',
    ])
    expect(sections[1].text).toContain('### Inside it')
    expect(sections[2].text).not.toContain('### First half')
    expect(sections[4].text).toContain('## not a heading')
  })

  test('nothing is lost, and nothing is there twice', () => {
    const sections = pageSections(guide, { title: 'Guide', policy: 'auto' })
    expect(sections.map(({ text }) => text).join('')).toBe(
      guide.slice(guide.indexOf('# Guide'))
    )
  })

  test('every id is one the page has', () => {
    const html = renderDocMarkdown(guide, { policy: 'auto' })
    for (const { id } of pageSections(guide, { policy: 'auto' }))
      expect(html).toContain(`id="${id}"`)
  })

  test('a page short enough to read whole has none', () => {
    expect(pageSections('# Guide\n\n## A\n\n' + filler(9000))).toEqual([])
  })

  test('what comes before the first heading is a section too', () => {
    const [first] = pageSections(filler(12000) + '## A\n\n' + filler(12000), {
      title: 'Guide',
    })
    expect(first).toMatchObject({ id: 'start', title: 'Guide', level: 0 })
  })

  test('the list links every file, and each file says where it is from', () => {
    const files = sectionFiles(
      pageSections(guide, { title: 'Guide', policy: 'auto' }),
      'Guide',
      'https://example.test/guide/'
    )
    const list = files.get('index.md')!
    expect(list).toContain(
      '  - [Row \\[height\\] & more](row-height--more.md) (7 kB)'
    )
    const linked = [...list.matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1])
    expect(linked).toEqual([...files.keys()].filter((f) => f !== 'index.md'))
    expect(files.get('first-half.md')).toStartWith(
      'From https://example.test/guide/#first-half\n\n### First half\n'
    )
  })
})
