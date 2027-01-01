/*
Rough relevance search over a doc corpus, for the doc browser's palette (board #3454).

The nav filter it replaces was a substring test over each page's title and text: it hid
non-matching pages and ranked nothing. This scores each query word field by field, taking the
best field and adding how often the body uses it:

               whole word   start of a word
  title           100            60
  heading          35            30   (the best heading becomes a deep link)
  keywords         25            10
  description      18             6
  lead             18             6   (the page's first prose paragraph)
  body         4 up to 24 by how often (a whole word counts double a prefix), +10 for any
               whole-word use, code included, so it beats a prefix anywhere but a title
               or heading

A word only ever matches the START of a word, camelCase split: "date" finds "dates" and
"tosiDate" but not "update". Substring matching made "Automatic Updates" a strong match for
"date" and ranked localize above month, and a page that uses "date" nineteen times scored the
same as one that mentions it once (the maintainer's report, 2026-10-21). A whole word beats a
prefix everywhere, in code too (also the maintainer's call): `date` in a code sample is a better
sign than "dates" in passing.

Every word must match somewhere (AND), so adding a word narrows. The whole query being the
title, or appearing in it, earns a bonus, and nav order breaks ties. It is deliberately rough:
the page whose title is the thing you typed comes first.

A page that matched also says WHERE (#6338), for the words its title doesn't account for: the
sections whose heading has them, or the one whose text uses them most, and the live example whose
code does. Those come from the page's own tokens (`pageTokens`, THE naming of a page's anchors),
so a result's anchor is the id the page actually carries.
*/

import { headingText } from './heading-id.js'
import { parseFenceInfo } from './example-policy.js'
import type { ExamplePolicy } from './example-policy.js'
import { pageTokens, walkBlocks } from './render.js'

export interface SearchableDoc {
  filename: string
  title: string
  text: string
  description?: string
  keywords?: string | string[]
  parent?: string
  hidden?: boolean
}

export interface DocHeading {
  text: string
  id: string
  depth: number
}

/** A place on a page a result can open at. */
export interface DocPlace {
  kind: 'section' | 'example'
  id: string
  /** The heading: the section's own, or the one the example is under ('' above the first). */
  text: string
  /** What matched: the heading, or the section's text, or the example's code. */
  by: 'heading' | 'text' | 'code'
  /** The line that matched, for the result's description ('' when only the heading did). */
  snippet: string
}

interface Place {
  kind: 'section' | 'example'
  heading: DocHeading
  id: string
  words: string[]
  source: string
  body: Map<string, number>
}

interface Entry {
  doc: SearchableDoc
  order: number
  title: string
  titleWords: string[]
  headings: (DocHeading & { words: string[] })[]
  places: Place[]
  keywords: string[]
  description: string[]
  lead: string[]
  /** How many times each word appears in the text, code included. */
  body: Map<string, number>
}

export interface DocSearchHit {
  doc: SearchableDoc
  score: number
  /** The heading that matched best, when one did: a deep link into the page. */
  heading?: DocHeading
  /** Where on the page the match is, best first. Empty when the title says it all. */
  places: DocPlace[]
  /** A line of the page around the first match, for the result's description. */
  snippet: string
}

/** Lowercase words, camelCase split: `tosiMonth` is `tosi`, `month`. */
const words = (text: string) =>
  text
    .replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)

/** Is `word` the token itself, give or take a plural? "icon" and "icons" match each other. */
const same = (word: string, token: string) =>
  word === token ||
  word === `${token}s` ||
  word === `${token}es` ||
  token === `${word}s` ||
  token === `${word}es`

/** 2 when `token` (or its plural) is one of `list`, 1 when it starts one, 0 otherwise. */
const fit = (list: string[], token: string): 0 | 1 | 2 =>
  list.some((w) => same(w, token))
    ? 2
    : list.some((w) => w.startsWith(token))
      ? 1
      : 0

/** The first paragraph that is prose: not a heading, a fence, a list or a metadata block. */
function leadOf(text: string): string {
  const prose = text.replace(/```[\s\S]*?```/g, '\n\n')
  for (const block of prose.split(/\n\s*\n/)) {
    const trimmed = block.trim()
    if (!trimmed || /^(#|<!--|\/\*|[-*+] |\d+\. |\||>)/.test(trimmed)) continue
    return trimmed
  }
  return ''
}

export interface DocIndexOptions {
  /** Which fences are live examples on the site; without it none are offered as results. */
  policy?: ExamplePolicy
  /** The site's accessibility mode, which can add a page's title as its first heading. */
  accessible?: boolean
}

/** A page's sections and live examples, in order, with the anchors the rendered page has. */
function placesOf(
  text: string,
  options: DocIndexOptions & { title?: string } = {}
): Place[] {
  const places: Place[] = []
  let page: ReturnType<typeof pageTokens>
  try {
    page = pageTokens(text, options)
  } catch {
    // A page marked cannot lex has no places to offer; it is still searchable by text.
    return places
  }
  const exampleOf = new Map<any, string>()
  for (const { id, blocks } of page.examples)
    for (const block of blocks) exampleOf.set(block, id)
  const place = (kind: Place['kind'], id: string, heading: DocHeading) => {
    const made: Place = {
      kind,
      id,
      heading,
      words: kind === 'section' ? words(heading.text) : [],
      source: '',
      body: new Map(),
    }
    places.push(made)
    return made
  }
  // The section being read: what a quote or a list holds belongs to the section it is in.
  let section: Place | undefined
  let example: Place | undefined
  let heading: DocHeading = { text: '', id: '', depth: 0 }
  walkBlocks(page.tokens, (token, { top }) => {
    if (token.type === 'heading') {
      const found = {
        text: headingText(token).trim(),
        id: token.anchor ?? '',
        depth: token.depth,
      }
      if (!found.text || !found.id) return
      const made = place('section', found.id, found)
      if (top) [section, heading] = [made, found]
      return
    }
    const id = exampleOf.get(token)
    if (id !== undefined) {
      if (example?.id !== id) example = place('example', id, heading)
      // Its tests are not what a reader looks for an example by.
      if (parseFenceInfo(String(token.lang || '')).lang !== 'test')
        example.source += `${token.text}\n`
    } else if (top && section) section.source += token.raw
  })
  for (const made of places)
    for (const w of words(made.source))
      made.body.set(w, (made.body.get(w) ?? 0) + 1)
  return places
}

/** The headings of a markdown text, with the ids the rendered page gives them. */
export const docHeadings = (text: string): DocHeading[] =>
  placesOf(text).map(({ heading }) => heading)

/** Prepare a corpus for searching. Hidden pages are left out. */
export function buildDocIndex(
  docs: SearchableDoc[],
  options: DocIndexOptions = {}
): Entry[] {
  return docs
    .filter((doc) => !doc.hidden)
    .map((doc, order) => {
      const keywords = Array.isArray(doc.keywords)
        ? doc.keywords
        : String(doc.keywords ?? '').split(',')
      const body = new Map<string, number>()
      for (const w of words(String(doc.text)))
        body.set(w, (body.get(w) ?? 0) + 1)
      const places = placesOf(String(doc.text), {
        ...options,
        title: String(doc.title),
      })
      return {
        doc,
        order,
        title: String(doc.title).toLowerCase(),
        titleWords: words(String(doc.title)),
        headings: places
          .filter(({ kind }) => kind === 'section')
          .map((place) => ({ ...place.heading, words: place.words })),
        places,
        keywords: keywords.flatMap((k) => words(k)),
        description: words(String(doc.description ?? '')),
        lead: words(leadOf(String(doc.text))),
        body,
      }
    })
}

/** A line of markdown without its marks. */
const plain = (s: string) =>
  s
    .replace(/^\s*(?:[-*+]|\d+\.)\s+/, '')
    .replace(/[#*_`>[\]()|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** The line of prose around the first word starting with one of `tokens`. */
function snippetOf(source: string, tokens: string[]): string {
  // Headings are the title and the section rows already; a snippet is body text.
  const text = source
    .replace(/```[\s\S]*?```/g, '\n')
    .replace(/^[ \t]*#{1,6}[ \t].*$/gm, '')
  const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const found = new RegExp(
    `(^|[^\\p{L}\\p{N}])(${escaped.join('|')})`,
    'iu'
  ).exec(text)
  if (!found) return plain(text.slice(0, 200)).slice(0, 140)
  const start = Math.max(0, text.lastIndexOf('\n', found.index) + 1)
  return plain(text.slice(start, start + 240)).slice(0, 160)
}

/** How much a text uses a word: a whole word counts double a prefix, and any at all adds 10. */
function useScore(body: Map<string, number>, token: string): number {
  let whole = 0
  let prefixed = 0
  for (const [w, n] of body) {
    if (same(w, token)) whole += n
    else if (w.startsWith(token)) prefixed += n
  }
  const uses = whole + prefixed / 2
  return uses ? Math.min(24, 4 + 4 * Math.log2(1 + uses)) + (whole ? 10 : 0) : 0
}

/** The line of `source` that has most of the words. */
function lineOf(source: string, tokens: string[]): string {
  let best = ''
  let most = 0
  for (const line of source.split('\n')) {
    const inLine = words(line)
    const found = tokens.reduce((sum, token) => sum + fit(inLine, token), 0)
    if (found > most) [best, most] = [line, found]
  }
  return best.trim().slice(0, 160)
}

/** Pages past this many say where only when a heading matched: the rest is a list of mentions. */
const PAGES_WITH_TEXT_PLACES = 8
const MAX_SECTIONS = 3
/** A word being typed matches half the corpus; its first letters are no reason to go anywhere. */
const SHORTEST_IN_TEXT = 3

/**
 * Where on a page the match is: up to three sections whose heading has the words, otherwise the
 * one whose text uses them most, and the live example whose code does. `tokens` are the words the
 * page's title doesn't have: with none left, the page itself is the answer.
 */
function placesFor(
  entry: Entry,
  tokens: string[],
  inText: boolean
): DocPlace[] {
  if (!tokens.length) return []
  const readable =
    inText && tokens.every((token) => token.length >= SHORTEST_IN_TEXT)
  const scored = entry.places.flatMap((place, order) => {
    let score = 0
    let inHeading = 0
    let found = 0
    for (const token of tokens) {
      const named = fit(place.words, token)
      const used = useScore(place.body, token)
      if (named) inHeading += 1
      if (named || used) found += 1
      score += Math.max(named === 2 ? 35 : named ? 30 : 0, used)
    }
    const all = found === tokens.length
    // A heading with half of the words is still a place to go; a text needs them all.
    const byHeading = inHeading > 0 && inHeading * 2 >= tokens.length
    if (!byHeading && !(all && readable)) return []
    return [{ place, order, byHeading, inHeading, all, score }]
  })
  scored.sort(
    (a, b) =>
      Number(b.all) - Number(a.all) || b.score - a.score || a.order - b.order
  )
  const named = scored.filter(({ byHeading }) => byHeading)
  // With a heading that has every word, one that has some is noise.
  const whole = named.filter(({ inHeading }) => inHeading === tokens.length)
  const complete = whole.length ? whole : named.filter(({ all }) => all)
  const textual = scored.filter(({ byHeading }) => !byHeading)
  const section = textual.find(({ place }) => place.kind === 'section')
  const example = textual.find(({ place }) => place.kind === 'example')
  return [
    ...(complete.length
      ? complete.slice(0, MAX_SECTIONS)
      : section
        ? [section]
        : named.slice(0, 1)),
    ...(example ? [example] : []),
  ].map(({ place, byHeading }) => ({
    kind: place.kind,
    id: place.id,
    text: place.heading.text,
    by: byHeading ? 'heading' : place.kind === 'example' ? 'code' : 'text',
    snippet:
      place.kind === 'example'
        ? lineOf(place.source, tokens)
        : byHeading
          ? ''
          : plain(lineOf(place.source, tokens)),
  }))
}

/** Score every page against `query`; best first, at most `limit`. */
export function searchDocs(
  index: Entry[],
  query: string,
  limit = 20
): DocSearchHit[] {
  const tokens = words(query)
  if (!tokens.length) return []
  const phrase = query.trim().toLowerCase()
  const hits: (DocSearchHit & { order: number; entry: Entry })[] = []
  for (const entry of index) {
    let score = 0
    let heading: Entry['headings'][number] | undefined
    let headingFit = 0
    let all = true
    for (const token of tokens) {
      const title = fit(entry.titleWords, token)
      let best = title === 2 ? 100 : title ? 60 : 0
      // This word's best heading; the page's best heading over all words is the deep link.
      let wordHeadingFit = 0
      for (const h of entry.headings) {
        const f = fit(h.words, token)
        if (f > wordHeadingFit) wordHeadingFit = f
        if (f > headingFit) [heading, headingFit] = [h, f]
      }
      const field = (f: number, whole: number, prefix: number) =>
        f === 2 ? whole : f ? prefix : 0
      best = Math.max(
        best,
        field(wordHeadingFit, 35, 30),
        field(fit(entry.keywords, token), 25, 10),
        field(fit(entry.description, token), 18, 6),
        field(fit(entry.lead, token), 18, 6)
      )
      const body = useScore(entry.body, token)
      if (!best && !body) {
        all = false
        break
      }
      score += best + body
    }
    if (!all) continue
    if (entry.title === phrase) score += 100
    else if (phrase.includes(' ') && entry.title.includes(phrase)) score += 50
    hits.push({
      doc: entry.doc,
      order: entry.order,
      entry,
      places: [],
      score,
      // A heading is worth linking to only when it, not the title, is what matched.
      heading:
        heading && !fit(entry.titleWords, tokens[0])
          ? { text: heading.text, id: heading.id, depth: heading.depth }
          : undefined,
      snippet: entry.doc.description
        ? String(entry.doc.description)
        : snippetOf(String(entry.doc.text), tokens),
    })
  }
  hits.sort((a, b) => b.score - a.score || a.order - b.order)
  return hits.slice(0, limit).map(({ order: _order, entry, ...hit }, rank) => ({
    ...hit,
    places: placesFor(
      entry,
      tokens.filter((token) => !fit(entry.titleWords, token)),
      rank < PAGES_WITH_TEXT_PLACES
    ),
  }))
}
