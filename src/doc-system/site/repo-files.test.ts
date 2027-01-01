import { test, expect, describe } from 'bun:test'
import { buildDocLinks, repoFileUrl } from './repo-files'

const tracked = [
  'LICENSE',
  'README.md',
  'docs/guide.md',
  'docs/PLAN.md',
  'src/a table.ts',
]
const asked: string[][] = []
const git = (args: string[]): string => {
  asked.push(args)
  return args[0] === 'rev-parse' ? '/work/repo\n' : tracked.join('\0') + '\0'
}
const github = 'https://github.com/owner/repo'

describe('a file of the repository, on GitHub (#6377)', () => {
  test('files and folders git tracks, and nothing else', () => {
    const url = repoFileUrl(github, '/work/repo', git)
    expect(url('LICENSE')).toBe(`${github}/blob/HEAD/LICENSE`)
    expect(url('src/a table.ts')).toBe(`${github}/blob/HEAD/src/a%20table.ts`)
    expect(url('docs')).toBe(`${github}/tree/HEAD/docs`)
    for (const file of ['secrets.env', 'docs/PLAN', '../other/LICENSE', ''])
      expect(url(file)).toBe(null)
  })

  test('from a package inside the repository', () => {
    const url = repoFileUrl(`${github}.git`, '/work/repo/docs', git)
    expect(url('PLAN.md')).toBe(`${github}/blob/HEAD/docs/PLAN.md`)
    expect(url('../LICENSE')).toBe(`${github}/blob/HEAD/LICENSE`)
  })

  test('none without a GitHub repository, and git is not asked', () => {
    asked.length = 0
    for (const link of [
      undefined,
      'https://gitlab.com/owner/repo',
      'https://github.com/owner',
      'https://github.com/owner/repo/tree/main/packages/a',
    ])
      expect(repoFileUrl(link, '/work/repo', git)('LICENSE')).toBe(null)
    expect(asked).toEqual([])
  })

  test('none where git has no answer', () => {
    expect(repoFileUrl(github, '/work/repo', () => '')('LICENSE')).toBe(null)
  })

  test('a page comes first, then what the site has, then the repository', () => {
    const docs = [
      { filename: 'README.md', path: 'README.md' },
      { filename: 'guide.md', path: 'docs/guide.md' },
    ]
    const { found, linkFrom } = buildDocLinks(
      docs,
      repoFileUrl(github, '/work/repo', git),
      (_, href) => href === 'src/a%20table.ts'
    )
    expect(linkFrom(docs[0])('docs/guide.md#a')).toBe('?guide.md#a')
    expect(linkFrom(docs[0])('src/a%20table.ts')).toBe(null)
    expect(linkFrom(docs[1])('PLAN.md#next')).toBe(
      `${github}/blob/HEAD/docs/PLAN.md#next`
    )
    expect(linkFrom(docs[1])('../LICENSE')).toBe(`${github}/blob/HEAD/LICENSE`)
    expect(linkFrom(docs[1])('nowhere.md')).toBe(null)
    expect(found).toEqual({
      'docs/PLAN.md': `${github}/blob/HEAD/docs/PLAN.md`,
      LICENSE: `${github}/blob/HEAD/LICENSE`,
    })
  })
})
