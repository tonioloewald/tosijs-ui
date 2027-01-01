/*
A big page's markdown, in pieces an agent can fetch (#6358).

The part of an address after `#` never reaches the server, so whoever fetches `/guide/#routing`
gets the whole guide. On this site 7 pages of 85 hold over half of the text, and the longest is
200 kB, which is more than some agents' fetch tools return at all. Beside such a page's `index.md`
the build writes `sections/index.md`, the list of its sections, and a file for each.
*/
import { pageTokens } from '../render.js'
import { stripDocMeta } from '../book-html.js'
import type { ExamplePolicy } from '../example-policy.js'

/** A page longer than this is also written in sections. */
const LONG_PAGE = 20_000
/** A section longer than this is split again at its own headings, if it has any. */
const LONG_SECTION = 8_000

export interface PageSection {
  /** Its file's name, without `.md`: the id of its heading on the page. */
  id: string
  title: string
  /** How deep it sits in the list, from 0. */
  level: number
  /** Its markdown, heading included. */
  text: string
}

interface Part extends PageSection {
  depth: number
  parts: Part[]
}

const lengthOf = (part: Part): number =>
  part.parts.reduce((sum, inner) => sum + lengthOf(inner), part.text.length)

const textOf = (part: Part): string =>
  part.text + part.parts.map(textOf).join('')

/** The sections of a page's markdown, in order; none when it is short enough to read whole. */
export function pageSections(
  markdown: string,
  opts: { policy?: ExamplePolicy; accessible?: boolean; title?: string } = {}
): PageSection[] {
  const text = stripDocMeta(markdown)
  if (text.length <= LONG_PAGE) return []
  const part = (id: string, title: string, depth: number): Part => ({
    id,
    title,
    depth,
    level: 0,
    text: '',
    parts: [],
  })
  const page = part('', opts.title ?? '', 0)
  const open = [page]
  for (const token of pageTokens(text, opts).tokens) {
    if (token.type === 'heading' && token.anchor) {
      while (open.at(-1)!.depth >= token.depth) open.pop()
      const next = part(token.anchor, token.text, token.depth)
      open.at(-1)!.parts.push(next)
      open.push(next)
    }
    open.at(-1)!.text += token.raw
  }

  const sections: PageSection[] = []
  const add = (from: Part, level: number): void => {
    const whole = from.parts.length === 0 || lengthOf(from) <= LONG_SECTION
    const { id, title } = from
    if (id)
      sections.push({
        id,
        title,
        level,
        text: whole ? textOf(from) : from.text,
      })
    if (!whole)
      for (const inner of from.parts) add(inner, id ? level + 1 : level)
  }
  // What comes before the first heading, on a page that doesn't open with one.
  if (page.text.trim()) {
    const ids = new Set(page.parts.map(({ id }) => id))
    page.id = ids.has('start') ? 'start-of-page' : 'start'
  }
  add(page, 0)
  return sections
}

const sizeOf = (text: string): string =>
  text.length < 1000 ? 'under 1 kB' : `${Math.round(text.length / 1000)} kB`

/**
 * The files for a page's sections, by name: the list (`index.md`) and one for each. `url` is the
 * page's own address.
 */
export function sectionFiles(
  sections: PageSection[],
  title: string,
  url: string
): Map<string, string> {
  const files = new Map<string, string>()
  const name = (id: string) => `${encodeURIComponent(id)}.md`
  const total = sections.reduce((sum, { text }) => sum + text.length, 0)
  files.set(
    'index.md',
    [
      `# ${title}: its sections`,
      '',
      `The page, ${url}, is ${Math.round(total / 1000)} kB of markdown. Each section is a file of its own here.`,
      '',
      ...sections.map(
        (section) =>
          `${'  '.repeat(section.level)}- [${section.title.replace(
            /[[\]]/g,
            '\\$&'
          )}](${name(section.id)}) (${sizeOf(section.text)})`
      ),
      '',
    ].join('\n')
  )
  for (const { id, text } of sections)
    files.set(
      `${id}.md`,
      `From ${url}#${encodeURIComponent(id)}\n\n${text.trim()}\n`
    )
  return files
}
