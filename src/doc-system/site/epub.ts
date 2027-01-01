/*
Build-time ePub (EPUB 3) generator for the doc system.

Walks the same extracted corpus the static site uses and emits a valid .epub:
one XHTML chapter per doc (in nav-tree order), a readable Contents page in the
spine (after the cover) plus the machine navigation (EPUB3 `nav.xhtml` +
EPUB2 `toc.ncx` fallback) that powers the reader's Contents drawer, a
customizable stylesheet, and the package document. Live examples are NOT executed — their fenced blocks
render as pretty-printed, force-wrapped code listings (a book has no JS).

The one ePub gotcha that breaks readers/validators is the zip layout: the
`mimetype` entry must be first and STORED (uncompressed). We get that for free
with the canonical `zip -X0` / `zip -Xr9D` two-step (see `zipEpub`).

Build-time only (Bun APIs + the `zip` CLI); never import from browser code.
*/

import * as fs from 'fs'
import * as path from 'path'
import { renderDocMarkdown } from '../render.js'
import { highlightHtml } from '../highlight.js'
import {
  buildSlugMap,
  pathForSlug,
  resolveParent,
  siteUrl,
  slugForPath,
  wikilinkTargets,
} from '../routing.js'
import { buildNavTree, NavNode } from '../nav-tree.js'
import { buildDocLinks, repoFileUrl } from './repo-files.js'
import type { Doc } from './docs.js'
import {
  partitionByBook,
  placeInBook,
  bookTextOf,
  DEFAULT_BOOK,
} from '../book-target.js'
import {
  COVER_MEDIA_TYPES,
  EPUB_IMAGE_EXIT,
  coverStem,
  epubVolumeIdentity,
} from './epub-volumes.js'
import type { SiteConfig } from './site-config.js'
import { isLiveFence, languageOfClass } from '../example-policy.js'
import type { ExamplePolicy } from '../example-policy.js'
import {
  DEFAULT_BOOK_CSS,
  stripDocMeta,
  flatten,
  slugify,
} from '../book-html.js'
import { selectBookDocs } from '../book-manifest.js'
import { accessibilityFindings } from './a11y-report.js'
import {
  accessibilityMetadata,
  runAce,
  type EpubAccessibilityOptions,
} from './epub-a11y.js'

// Re-exported for back-compat (tosijs-ui/site's public surface + tests).
export { DEFAULT_BOOK_CSS, stripDocMeta }

declare global {
  var Bun: any
}

export interface BookMeta {
  title: string
  author: string
  language: string
  /** unique identifier (a URL or urn:) */
  identifier: string
  /** dcterms:modified timestamp, e.g. 2026-06-28T00:00:00Z */
  modified: string
}

export interface BuildEpubOptions {
  /** corpus path; default config.docsJson ?? 'demo/docs.json' */
  docsJson?: string
  /** output .epub path; default `${outputDir}/${slug(name)}.epub` */
  output?: string
  /**
   * Which book to bind: a doc `book` name, or omitted for the default volume.
   *
   * Distinct from `config.book`, which is the MANIFEST (include/exclude/order) applied
   * within a volume. This selects WHICH volume; that shapes it.
   */
  bookTarget?: string
  /** book title; default config.name */
  title?: string
  /** per-volume titles, keyed by `book` name — for volumes with real book names */
  volumeTitles?: Record<string, string>
  /** author / publisher line */
  author?: string
  /** BCP-47 language; default 'en' */
  language?: string
  /** override the whole book stylesheet */
  css?: string
  /** extra CSS appended to the default stylesheet (ignored if `css` is set) */
  extraCss?: string
  /** ISO timestamp for dcterms:modified; default now (seconds precision) */
  modified?: string
  /**
   * Cover image path (png/jpeg/gif). If omitted, a cover is generated from the
   * book title + a glyph (see `coverIcon`), rasterized to PNG via @resvg/resvg-js.
   */
  cover?: string
  /**
   * SVG glyph embedded into the GENERATED cover, in place of the site favicon.
   * A root-relative served path (e.g. '/tosi-book.svg', resolved from the output
   * dir) or a repo-relative path. Must be a flat, self-contained SVG with
   * concrete colors (no CSS vars / <foreignObject>), since resvg rasterizes plain
   * SVG. Ignored when `cover` (a full image) is set.
   */
  coverIcon?: string
  /** background color for the generated cover, default '#1f2933' */
  coverColor?: string
  /**
   * `false` keeps the cover out of Print as PDF, which otherwise opens with the default
   * volume's cover. The ePub's own cover is unaffected.
   */
  printCover?: boolean
  /**
   * With the site's `accessibility` mode on (#3522): what the package metadata says about the
   * book beyond what the build derives. A summary is generated and hazards default to none.
   */
  accessibility?: EpubAccessibilityOptions
  /**
   * Check the finished book with DAISY Ace, when the project has it, and claim conformance only
   * if it passes. `buildSite` sets it on release builds (never under a dev server).
   */
  verifyAccessibility?: boolean
}

// ── XML / XHTML helpers ─────────────────────────────────────────────────────

const VOID_ELEMENTS = [
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]

export function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Best-effort normalize marked's HTML output to well-formed XHTML: self-close
 * void elements and escape bare `&` that isn't already part of an entity.
 */
export function toXhtml(html: string): string {
  let s = html
  for (const tag of VOID_ELEMENTS) {
    s = s.replace(
      new RegExp(`<${tag}\\b([^>]*?)\\s*/?\\s*>`, 'gi'),
      (_m, attrs: string) => {
        const a = attrs.replace(/\/\s*$/, '').trim()
        return `<${tag}${a ? ' ' + a : ''}/>`
      }
    )
  }
  // escape stray ampersands not part of a named/numeric entity
  s = s.replace(/&(?!#?[a-zA-Z0-9]+;)/g, '&amp;')
  return s
}

// ── Robust HTML→XHTML via a real parser (happy-dom) ─────────────────────────
// marked's output (plus raw HTML in docs) routinely isn't well-formed XML —
// unquoted attributes (`size=256`), HTML named entities (`&trade;`), prose that
// looks like a tag (`Set<Foo>`). A real HTML parser fixes all of it; we walk the
// resulting DOM and re-emit strict XML. Falls back to the regex pass above when
// happy-dom isn't installed.

const VOID_SET = new Set(VOID_ELEMENTS)

function escapeXmlText(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
function escapeXmlAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
}

function serializeXml(node: any): string {
  const TEXT = 3
  const CDATA = 4
  const COMMENT = 8
  const ELEMENT = 1
  switch (node.nodeType) {
    case TEXT:
    case CDATA:
      return escapeXmlText(node.data ?? node.textContent ?? '')
    case COMMENT:
      return `<!--${String(node.data ?? '').replace(/--/g, '- -')}-->`
    case ELEMENT: {
      const tag = String(node.tagName).toLowerCase()
      // drop script/style (meaningless and unsafe in a book)
      if (tag === 'script' || tag === 'style') return ''
      const attrs = Array.from(node.attributes ?? [])
        .map((a: any) => ` ${a.name}="${escapeXmlAttr(String(a.value))}"`)
        .join('')
      const kids = Array.from(node.childNodes ?? [])
      if (kids.length === 0 && VOID_SET.has(tag)) return `<${tag}${attrs}/>`
      return `<${tag}${attrs}>${kids.map(serializeXml).join('')}</${tag}>`
    }
    default:
      return ''
  }
}

let parserOnce: Promise<any> | undefined
/** Lazily load happy-dom's Window (optional — book build only). */
function loadHtmlParser(): Promise<any> {
  return (parserOnce ??= import('happy-dom')
    .then((m: any) => m.Window)
    .catch(() => null))
}

/**
 * Parse HTML in a real parser and re-emit strict XML, using a reused window. An
 * optional `transform` runs on the parsed document before serialization (used to
 * inject the per-example "run this live" links).
 */
function htmlToXhtml(
  html: string,
  win: any,
  transform?: (doc: any) => void
): string {
  win.document.body.innerHTML = html
  if (transform) transform(win.document)
  return Array.from(win.document.body.childNodes).map(serializeXml).join('')
}

// ── Live-example deep links ─────────────────────────────────────────────────
// Each example in the book gets a link to its anchored spot on the live site, so
// a reader is one tap from the real, interactive, editable version. The grouping
// + id derivation MUST match insertExamples (same rendered DOM, same rule) so the
// links line up: consecutive example-language <pre> siblings form one example; its id is on
// the first of them, where the renderer put it (`nameAnchors` in render.ts).

/*
NOT a local set. `isLiveFence` is the shared predicate — see `doc-system/example-policy.ts`.

This file used to carry a verbatim third copy of the six-language set and re-implement the
grouping rule, consulting neither the predicate nor `config.liveExamples`. The consequence was
worst for exactly the audience that builds an ePub: under `liveExamples: 'opt-in'` — the
setting the config docs recommend for book and prose sites — the PAGE produces no live
examples while the book injected "Run this example live" links to all of them, so every link
in the shipped book was dead. With a single `:static` fence the ordinals also slid, putting
`#example-3` on an anchor that does not exist.

A book is the medium where a broken link cannot be corrected after the fact, which is why this
was worth fixing rather than noting.
*/

// NB: traverse the DOM by hand (children / tagName / nextElementSibling) rather
// than querySelector — happy-dom's selector engine throws an internal error on a
// reused build-time window, even for a trivial selector like `pre`.

function exampleLangOf(pre: any, policy: ExamplePolicy): string | null {
  let code: any = null
  for (const c of Array.from(pre.children || [])) {
    if ((c as any).tagName === 'CODE') {
      code = c
      break
    }
  }
  const cls = (code && code.getAttribute('class')) || ''
  // `languageOfClass` is THE pattern — this file used to spell it `[\w-]+`, so a `c++` / `c#`
  // fence was read as `c` here and correctly there, classifying one block two ways. Case
  // preserved, because the live-fence rule is case-sensitive.
  const lang = languageOfClass(cls)
  if (!lang) return null
  // The `:mode` suffix rides on the <pre> as `data-example-mode` — the same place
  // `insertExamples` reads it from.
  const mode = pre.getAttribute('data-example-mode') || undefined
  return isLiveFence(lang, mode, policy) ? lang : null
}

/** Collect example <pre> blocks in document order (any depth), no selectors. */
function collectExamplePres(el: any, out: any[], policy: ExamplePolicy): void {
  for (const child of Array.from(el.children || []) as any[]) {
    if (child.tagName === 'PRE') {
      if (exampleLangOf(child, policy)) out.push(child)
    } else {
      collectExamplePres(child, out, policy)
    }
  }
}

/**
 * Rewrite in-book cross-links so they resolve INSIDE the EPUB (#15). renderDocMarkdown
 * emits site paths — `/slug/` (wikilinks + the auto-generated section TOCs) and legacy
 * `?filename` — which an e-reader can't follow. Any link pointing at a doc that IS in
 * this book becomes its `<slug>.xhtml` chapter (README → `index.xhtml`), preserving a
 * trailing `#anchor`. External, protocol, relative, and out-of-book links are left
 * untouched. `bookFiles` maps in-book slug → chapter filename.
 */
export function rewriteInBookLinks(
  html: string,
  bookFiles: Map<string, string>,
  slugMap: Record<string, string>,
  basePath?: string
): string {
  const bp = basePath && basePath !== '/' ? basePath.replace(/\/$/, '') : ''
  return html.replace(/href="([^"]*)"/g, (match, href: string) => {
    // Leave protocol (http:, mailto:), pure-anchor (#…) and relative (./…) links.
    if (href === '' || /^(?:[a-z][a-z0-9+.-]*:|#|\.)/i.test(href)) return match
    const hashIdx = href.indexOf('#')
    const target = hashIdx === -1 ? href : href.slice(0, hashIdx)
    const hash = hashIdx === -1 ? '' : href.slice(hashIdx)
    let slug: string | null = null
    const legacy = target.match(/^\/?\?([^&=]+)$/) // legacy ?filename
    if (legacy) {
      slug = slugMap[decodeURIComponent(legacy[1])] ?? null
    } else if (target.startsWith('/')) {
      let p = target
      if (bp && (p === bp || p.startsWith(bp + '/')))
        p = p.slice(bp.length) || '/'
      slug = slugForPath(p)
    }
    if (slug === null) return match
    const file = bookFiles.get(slug)
    return file ? `href="${file}${hash}"` : match
  })
}

/*
Images bound INTO the book.

A chapter's `<img src="/images/fig.jpg">` used to ship as-is, pointing at a site path that
does not exist inside the zip: the book carried no image files at all, so every local
figure was a broken image in every reader. Fine for a library whose only images are remote
README badges; fatal for a manual whose content IS its figures.

A root-absolute src (`/images/fig.jpg`) is resolved against the built web root — the output
dir, which already holds the copied `staticDirs` — so the book embeds exactly the file the page
shows. basePath is stripped first, as for links. A relative src (`img/fig.jpg`) is first
resolved against the page's own path (`/slug/`), as a browser on the site resolves it, so it
binds the same file the page shows. Remote and `data:` srcs are left alone. A local image that
is missing, escapes the web root, or is not an EPUB core image type is left as-is and reported,
because a figure that silently vanishes from a book is worse than one that visibly fails; under
`strict` it fails the build.
*/

export { EPUB_IMAGE_EXIT }

/** Thrown by buildEpub under `strict` when a local image cannot be bound into the book. */
export class EpubImageError extends Error {
  name = 'EpubImageError'
}

/** EPUB 3 core media types for images, by extension. */
const IMAGE_MEDIA_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
}

/** An image bound into the book: where it lives in OEBPS, and where it came from. */
export interface BookImage {
  /** path inside OEBPS, e.g. `images/figs/a.jpg` */
  file: string
  mediaType: string
  /** absolute path of the source file */
  source: string
}

/** The five entities an attribute value can carry, and numeric references. */
function decodeAttr(value: string): string {
  return value.replace(
    /&(?:#(\d+)|#x([\da-f]+)|(amp|lt|gt|quot|apos));/gi,
    (match, dec?: string, hex?: string, name?: string) =>
      dec
        ? String.fromCodePoint(Number(dec))
        : hex
          ? String.fromCodePoint(parseInt(hex, 16))
          : (({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" } as any)[
              name!.toLowerCase()
            ] ?? match)
  )
}

// An `<img>` tag, with `>` allowed inside quoted attribute values (`alt="a > b"`).
const IMG_TAG = /<img\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi
// One attribute of a tag: name, then a double-, single- or un-quoted value.
const ATTRIBUTE =
  /(\s)([^\s=>/"']+)(\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g

/**
 * Rewrite the local images in `html` (`<img src>` and each `srcset` candidate) to book-local
 * paths, registering each file in `images` (keyed by absolute source path, so a figure used
 * twice is bound once). Root-absolute srcs have `basePath` stripped; relative ones resolve
 * against `pagePath`, the page's own site path. Local srcs that cannot be bound are added to
 * `unbound` and left untouched. Not handled: `<picture><source>` and SVG `<image>`.
 */
export function embedLocalImages(
  html: string,
  webRoot: string,
  basePath: string | undefined,
  images: Map<string, BookImage>,
  unbound: Set<string> = new Set(),
  // the page's own site path, for relative srcs; '/' for the root page
  pagePath = '/'
): string {
  const root = path.resolve(webRoot)
  const bp = basePath && basePath !== '/' ? basePath.replace(/\/$/, '') : ''

  // the book-local path for one src, or null to leave it as it is
  const bind = (src: string): string | null => {
    // remote (any scheme, or protocol-relative) and data: stay as they are
    if (!src || /^[a-z][a-z\d+.-]*:/i.test(src) || src.startsWith('//'))
      return null
    const fragment = /#.*$/.exec(src)?.[0] ?? ''
    let p = src.replace(/[?#].*$/, '')
    if (!p) return null
    if (p.startsWith('/')) {
      if (bp && (p === bp || p.startsWith(bp + '/'))) p = p.slice(bp.length)
    } else {
      // keep the raw percent-encoding: decoded once below, like a root-absolute src
      p = new URL(p, `https://book.invalid${pagePath}`).pathname
    }
    let decoded: string
    try {
      decoded = decodeURIComponent(p)
    } catch {
      decoded = p
    }
    const source = path.join(root, decoded)
    const mediaType = IMAGE_MEDIA_TYPES[path.extname(source).toLowerCase()]
    if (
      !source.startsWith(root + path.sep) ||
      !mediaType ||
      !fs.existsSync(source) ||
      !fs.statSync(source).isFile()
    ) {
      unbound.add(src)
      return null
    }
    let image = images.get(source)
    if (!image) {
      const rel = path
        .relative(root, source)
        .split(path.sep)
        .map((seg) => seg.replace(/[^\w.-]/g, '_'))
        .join('/')
      // Sanitizing can make two sources collide (`a b.jpg`, `a_b.jpg`); keep both.
      const taken = new Set([...images.values()].map((i) => i.file))
      let file = `images/${rel}`
      const ext = path.extname(file)
      for (let n = 2; taken.has(file); n += 1) {
        file = `images/${rel.slice(0, rel.length - ext.length)}-${n}${ext}`
      }
      image = { file, mediaType, source }
      images.set(source, image)
    }
    // A fragment names a part of the file (an SVG sprite), so it travels with it.
    return image.file + fragment
  }

  return html.replace(IMG_TAG, (tag) =>
    tag.replace(
      ATTRIBUTE,
      (
        match,
        space: string,
        name: string,
        eq: string,
        dq?: string,
        sq?: string,
        bare?: string
      ) => {
        const attr = name.toLowerCase()
        if (attr !== 'src' && attr !== 'srcset') return match
        const raw = dq ?? sq ?? bare ?? ''
        const quote = dq !== undefined ? '"' : sq !== undefined ? "'" : '"'
        const value = decodeAttr(raw)
        let rewritten: string | null
        if (attr === 'src') {
          rewritten = bind(value)
        } else {
          // `url 2x, url 640w`: bind each candidate, keep its descriptor
          let changed = false
          const candidates = value.split(',').map((candidate) => {
            const [url, ...descriptor] = candidate.trim().split(/\s+/)
            const bound = bind(url)
            if (bound === null) return candidate.trim()
            changed = true
            return [bound, ...descriptor].join(' ')
          })
          rewritten = changed ? candidates.join(', ') : null
        }
        // decoded above, so escaped again: a fragment or an untouched srcset candidate may
        // carry `&` or a quote
        return rewritten === null
          ? match
          : `${space}${name}${eq}${quote}${escapeXml(rewritten)}${quote}`
      }
    )
  )
}

// `pageUrl` is the live-site URL of THIS doc (already including baseUrl, basePath
// and the correct root for README → '/'); each example link just appends `#id`.
function injectExampleLinks(
  doc: any,
  pageUrl: string,
  policy: ExamplePolicy = 'auto'
): void {
  const pres: any[] = []
  collectExamplePres(doc.body, pres, policy)
  for (let i = 0; i < pres.length; i += 1) {
    const group: any[] = [pres[i]]
    while (
      i < pres.length - 1 &&
      (pres[i] as any).nextElementSibling === pres[i + 1]
    ) {
      group.push(pres[i + 1])
      i += 1
    }
    const id = group[0].getAttribute('id')
    const p = doc.createElement('p')
    p.setAttribute('class', 'example-live-link')
    const a = doc.createElement('a')
    a.setAttribute('href', `${pageUrl}#${id}`)
    a.textContent = '▶ Run this example live ↗'
    p.appendChild(a)
    group[0].parentNode.insertBefore(p, group[0])
  }
}

/*
Every document carries the book's language. It was hard-coded "en", so a French book told a
screen reader to read every chapter with English pronunciation (#3522).
*/
function langAttrs(language: string): string {
  const lang = escapeXml(language)
  return `xml:lang="${lang}" lang="${lang}"`
}

function xhtmlPage(title: string, bodyHtml: string, language = 'en'): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" ${langAttrs(language)}>
<head>
  <meta charset="utf-8"/>
  <title>${escapeXml(title)}</title>
  <link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body>
${bodyHtml}
</body>
</html>
`
}

// ── Package document, nav, ncx ──────────────────────────────────────────────

interface Chapter {
  id: string
  href: string // e.g. button.xhtml
  title: string
}

function containerXml(): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/package.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
`
}

function packageOpf(
  meta: BookMeta,
  chapters: Chapter[],
  cover: Cover | null,
  images: BookImage[] = [],
  /** `<meta>` lines from `accessibilityMetadata`, or '' (#3522) */
  accessibility = ''
): string {
  const manifestItems = [
    `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
    `<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>`,
    `<item id="css" href="style.css" media-type="text/css"/>`,
    `<item id="toc-page" href="contents.xhtml" media-type="application/xhtml+xml"/>`,
    ...(cover
      ? [
          `<item id="cover-image" href="${cover.file}" media-type="${cover.mediaType}" properties="cover-image"/>`,
          `<item id="cover-page" href="cover.xhtml" media-type="application/xhtml+xml"/>`,
        ]
      : []),
    ...chapters.map(
      (c) =>
        `<item id="${c.id}" href="${c.href}" media-type="application/xhtml+xml"/>`
    ),
    ...images.map(
      (img, i) =>
        `<item id="img-${i + 1}" href="${escapeXml(img.file)}" media-type="${
          img.mediaType
        }"/>`
    ),
  ]
  const spine = [
    ...(cover ? [`<itemref idref="cover-page"/>`] : []),
    `<itemref idref="toc-page"/>`,
    ...chapters.map((c) => `<itemref idref="${c.id}"/>`),
  ]
  // EPUB2 cover fallback (older readers find the thumbnail via this meta).
  const coverMeta = cover
    ? `\n    <meta name="cover" content="cover-image"/>`
    : ''
  return `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id" xml:lang="${escapeXml(
    meta.language
  )}">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="book-id">${escapeXml(meta.identifier)}</dc:identifier>
    <dc:title>${escapeXml(meta.title)}</dc:title>
    <dc:language>${escapeXml(meta.language)}</dc:language>
    <dc:creator>${escapeXml(meta.author)}</dc:creator>
    <meta property="dcterms:modified">${
      meta.modified
    }</meta>${coverMeta}${accessibility}
  </metadata>
  <manifest>
    ${manifestItems.join('\n    ')}
  </manifest>
  <spine toc="ncx">
    ${spine.join('\n    ')}
  </spine>
</package>
`
}

function renderNavList(
  nodes: NavNode<Doc>[],
  hrefFor: (d: Doc) => string
): string {
  const items = nodes
    .map((node) => {
      const label = escapeXml(node.doc.title)
      const link = `<a href="${hrefFor(node.doc)}">${label}</a>`
      const kids = node.children.length
        ? `\n<ol>\n${renderNavList(node.children, hrefFor)}\n</ol>\n`
        : ''
      return `<li>${link}${kids}</li>`
    })
    .join('\n')
  return items
}

/**
 * A readable "Contents" page that sits IN the reading flow (spine), right after
 * the cover. The EPUB3 `nav.xhtml` only powers the reader's Contents *drawer*;
 * this is the visible TOC page a reader can actually page to (and what most
 * people mean by "the book has no table of contents").
 */
function tocPageXhtml(
  roots: NavNode<Doc>[],
  hrefFor: (d: Doc) => string,
  language = 'en'
): string {
  const body = `<h1 class="toc-title">Contents</h1>
<ol class="toc">
${renderNavList(roots, hrefFor)}
</ol>`
  return xhtmlPage('Contents', body, language)
}

/*
The landmarks nav tells a reading system where the cover, the contents and the text begin, so
"go to start" skips the front matter (#3522). Hidden: it is for the reading system, not a page.
*/
function landmarksNav(
  hasCover: boolean,
  firstChapter: string | undefined
): string {
  const items = [
    hasCover && `<li><a epub:type="cover" href="cover.xhtml">Cover</a></li>`,
    `<li><a epub:type="toc" href="contents.xhtml">Contents</a></li>`,
    firstChapter &&
      `<li><a epub:type="bodymatter" href="${escapeXml(
        firstChapter
      )}">Start of content</a></li>`,
  ].filter(Boolean)
  return `
  <nav epub:type="landmarks" id="landmarks" hidden="hidden">
    <h2>Landmarks</h2>
    <ol>
      ${items.join('\n      ')}
    </ol>
  </nav>`
}

function navXhtml(
  meta: BookMeta,
  roots: NavNode<Doc>[],
  hrefFor: (d: Doc) => string,
  landmarks = ''
): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" ${langAttrs(
    meta.language
  )}>
<head><meta charset="utf-8"/><title>${escapeXml(meta.title)}</title></head>
<body>
  <nav epub:type="toc" role="doc-toc" id="toc">
    <h1>${escapeXml(meta.title)}</h1>
    <ol>
${renderNavList(roots, hrefFor)}
    </ol>
  </nav>${landmarks}
</body>
</html>
`
}

function renderNavPoints(
  nodes: NavNode<Doc>[],
  hrefFor: (d: Doc) => string,
  counter: { n: number }
): string {
  return nodes
    .map((node) => {
      /*
      Capture the order BEFORE recursing.

      This read `counter.n` inside the template literal, which the template evaluates AFTER
      `kids` has already run — so every parent inherited its deepest descendant's number. In
      a two-level corpus that produced 4 duplicate `playOrder` values across 72 navPoints; at
      four levels a single branch collapsed all four onto one. NCX `playOrder` is the LINEAR
      reading position and the spec requires it unique and increasing, so a reader's "next
      chapter" and progress indicator were working from a sequence that went backwards.

      `id` was always correct because it captured `++counter.n` into a const. `playOrder`
      needs the same treatment, which is all this is.
      */
      const order = ++counter.n
      const id = `np-${order}`
      const kids = node.children.length
        ? '\n' + renderNavPoints(node.children, hrefFor, counter)
        : ''
      return `<navPoint id="${id}" playOrder="${order}">
  <navLabel><text>${escapeXml(node.doc.title)}</text></navLabel>
  <content src="${hrefFor(node.doc)}"/>${kids}
</navPoint>`
    })
    .join('\n')
}

function tocNcx(
  meta: BookMeta,
  roots: NavNode<Doc>[],
  hrefFor: (d: Doc) => string
): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="${escapeXml(meta.identifier)}"/>
    <meta name="dtb:depth" content="2"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle><text>${escapeXml(meta.title)}</text></docTitle>
  <navMap>
${renderNavPoints(roots, hrefFor, { n: 0 })}
  </navMap>
</ncx>
`
}

// ── Orchestration ───────────────────────────────────────────────────────────

/** Two-step zip that guarantees mimetype is first + STORED (the ePub gotcha). */
async function zipEpub(buildDir: string, outputAbs: string): Promise<void> {
  const $ = Bun.$
  await $`rm -f ${outputAbs}`.quiet()
  /*
  Fix every entry's mtime before zipping, or the archive is never reproducible.

  A zip stores each file's modification time, and these files were just written — so two
  builds of identical content produced different bytes, and a committed `docs/*.epub`
  was dirty in every diff. `zip` has no flag for this; normalising the inputs is the
  standard fix.

  A constant, not the commit time: the timestamps here are archive plumbing that nothing
  reads, while the date a reader actually sees is `dcterms:modified` in the OPF, which
  IS set from the commit. Tying these to the commit too would make the bytes change on
  every commit for no visible gain — which is the churn this is removing.
  */
  await $`find . -exec touch -t 202001010000 {} +`.cwd(buildDir).quiet()
  // 1) mimetype first, stored (-0), no extra fields (-X)
  await $`zip -X0 ${outputAbs} mimetype`.cwd(buildDir).quiet()
  // 2) everything else, deflated (-9), recursive (-r), no extra fields, no dir entries (-D).
  // Images that are already compressed are stored (-n): deflating a book's worth of JPEGs on
  // every rebuild costs time and saves nothing.
  await $`zip -Xr9D -n .jpg:.jpeg:.png:.gif:.webp ${outputAbs} META-INF OEBPS -x mimetype`
    .cwd(buildDir)
    .quiet()
}

// ── Cover ───────────────────────────────────────────────────────────────────

interface Cover {
  file: string // e.g. cover.png
  mediaType: string
  data: Buffer
}

/** Rasterize an SVG to a PNG buffer via @resvg/resvg-js (optional dep). */
async function rasterizeSvg(
  svg: string,
  width: number
): Promise<Buffer | null> {
  try {
    const { Resvg } = (await import('@resvg/resvg-js')) as any
    const resvg = new Resvg(svg, {
      font: { loadSystemFonts: true, defaultFontFamily: 'Helvetica' },
      fitTo: { mode: 'width', value: width },
    })
    return Buffer.from(resvg.render().asPng())
  } catch {
    return null
  }
}

/** Greedy word-wrap into at most `maxLines` lines of ~`maxChars` each. */
function wrapTitle(
  title: string,
  maxChars: number,
  maxLines: number
): string[] {
  const lines: string[] = []
  let current = ''
  for (const word of title.split(/\s+/)) {
    if (current && (current + ' ' + word).length > maxChars) {
      lines.push(current)
      current = word
    } else {
      current = current ? current + ' ' + word : word
    }
  }
  if (current) lines.push(current)
  return lines.slice(0, maxLines)
}

interface CoverGlyph {
  inner: string
  viewBox: string
}

/** A 600×800 cover SVG: brand background, glyph, title, author. */
function coverSvg(
  title: string,
  author: string,
  glyph: CoverGlyph | null,
  bg: string
): string {
  const W = 600
  const H = 800
  const titleLines = wrapTitle(title, 16, 4)
  const fontSize = titleLines.length > 2 ? 44 : 56
  const block = (titleLines.length - 1) * fontSize * 1.2
  const startY = 540 - block / 2
  const titleText = titleLines
    .map(
      (line, i) =>
        `<text x="${W / 2}" y="${
          startY + i * fontSize * 1.2
        }" text-anchor="middle" ` +
        `font-family="Helvetica,Arial,sans-serif" font-size="${fontSize}" font-weight="bold" ` +
        `fill="#ffffff">${escapeXml(line)}</text>`
    )
    .join('\n  ')
  const icon = glyph
    ? `<svg x="190" y="150" width="220" height="220" viewBox="${glyph.viewBox}" preserveAspectRatio="xMidYMid meet">${glyph.inner}</svg>`
    : ''
  const authorText = author
    ? `<text x="${
        W / 2
      }" y="710" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" ` +
      `font-size="26" fill="#ffffffcc">${escapeXml(author)}</text>`
    : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${bg}"/>
  ${icon}
  ${titleText}
  ${authorText}
</svg>`
}

/** Cover page (first in spine) showing the cover image full-bleed. */
function coverPageXhtml(
  title: string,
  coverFile: string,
  language = 'en'
): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" ${langAttrs(language)}>
<head>
  <meta charset="utf-8"/>
  <title>Cover</title>
  <style>html,body{margin:0;padding:0;height:100%}
  .cover{display:flex;align-items:center;justify-content:center;height:100vh}
  .cover img{max-width:100%;max-height:100%}</style>
</head>
<body><div class="cover"><img src="${coverFile}" alt="${escapeXml(
    title
  )} cover"/></div></body>
</html>
`
}

/** Read an SVG file and return its inner markup + viewBox, or null if unusable. */
function loadSvgGlyph(absPath: string): CoverGlyph | null {
  if (!fs.existsSync(absPath)) return null
  const raw = fs.readFileSync(absPath, 'utf8')
  const viewBox =
    (raw.match(/<svg[^>]*\bviewBox="([^"]+)"/i) || [])[1] || '0 0 48 48'
  const inner = raw
    .replace(/<\?xml[^>]*\?>/, '')
    .replace(/<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '')
    .trim()
  return inner ? { inner, viewBox } : null
}

/**
 * Resolve the cover: an explicit image (opts.cover) if given, else a generated
 * one from the title + a glyph (opts.coverIcon or the site favicon). Returns null
 * if neither is available.
 */
async function makeCover(
  config: SiteConfig,
  opts: BuildEpubOptions,
  meta: BookMeta
): Promise<Cover | null> {
  if (opts.cover && !fs.existsSync(opts.cover)) {
    console.warn(
      `epub: cover "${opts.cover}" not found — generating one from the title instead.`
    )
  }
  if (opts.cover && fs.existsSync(opts.cover)) {
    const ext = path.extname(opts.cover).toLowerCase()
    const mediaType = COVER_MEDIA_TYPES[ext] ?? 'image/png'
    return {
      file: `cover${ext || '.png'}`,
      mediaType,
      data: fs.readFileSync(opts.cover),
    }
  }

  // Embed a glyph (svg) into the generated cover: prefer an explicit `coverIcon`,
  // else the site favicon. Preserve the source viewBox so any square-ish icon
  // scales correctly (not just a 48×48 favicon).
  const iconSource = opts.coverIcon ?? config.favicon ?? '/favicon.svg'
  let glyph: CoverGlyph | null = null
  if (iconSource.endsWith('.svg')) {
    // A root-relative served path resolves from the output dir (like the
    // favicon); a repo-relative path resolves from cwd. Try both.
    const rel = iconSource.replace(/^\//, '')
    for (const p of [
      path.resolve(rel),
      path.resolve(config.outputDir ?? 'docs', rel),
    ]) {
      glyph = loadSvgGlyph(p)
      if (glyph) break
    }
  }

  // A missing glyph is fine — the cover renders title-only. The only reason we
  // get here with nothing is @resvg/resvg-js being unavailable; don't fail silently
  // (a book with no cover is a real problem — KDP/Apple require one).
  const svg = coverSvg(
    meta.title,
    meta.author,
    glyph,
    opts.coverColor ?? '#1f2933'
  )
  const png = await rasterizeSvg(svg, 600)
  if (!png) {
    console.warn(
      'epub: no cover generated — @resvg/resvg-js is unavailable. Install it\n' +
        '      (e.g. `bun add -d @resvg/resvg-js`) to render one from the title' +
        (glyph ? ' + glyph' : '') +
        ',\n      or set epub.cover to your own image. Shipping without a cover.'
    )
    return null
  }
  return { file: 'cover.png', mediaType: 'image/png', data: png }
}

/**
 * Build an EPUB 3 book from the extracted corpus. Returns the output path.
 */
export function versionAnchoredDate(
  version: string,
  override?: string
): string {
  /*
  An explicit `epub.modified` always wins — a real publication date beats anything synthetic,
  and it is the supported way to publish the truth.
  */
  if (override !== undefined && !Number.isNaN(Date.parse(override))) {
    return new Date(override).toISOString().replace(/\.\d+Z$/, 'Z')
  }

  /*
  DETERMINISTIC AND DISTINCT. Not ordered — and this comment no longer claims otherwise.

  (A fourth docblock asserting monotonicity survived three rewrites of this function by sitting
  40 lines above it in another file, and shipped in `dist/`. It is gone; this is the only place
  the behaviour is described.)

  `dcterms:modified` must not contain a clock, or a committed ePub differs on every build. Three
  previous attempts tried to encode the version as an ORDERED date and each shipped a docblock
  asserting monotonicity that execution disproved: days/days/hours wrapped so `1.13.24` equalled
  `1.14.0`; a positional base-1000 ordinal made `1.13.1-beta.1` byte-identical to `1.13.0`,
  collided `1.0.1000` with `1.1.0`, and sent a CalVer `2026.9.3` to the year 5872.

  Ordering was never needed — nothing reads these dates as a sequence; a reader sees one date on
  one book. So the promise is narrowed to the two properties that are actually required and can
  actually be held: the same version always yields the same instant, and different version
  STRINGS (prerelease tags included) yield different ones. A hash gives both for any input,
  including CalVer and tags this scheme has never seen.

  The date is synthetic and looks like a date without being one. `epub.modified` is the exit.
  */
  let hash = 0x811c9dc5
  for (let i = 0; i < version.length; i += 1) {
    hash ^= version.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  // A fixed ~30-year window at minute resolution: plausible to a reader, and far from any
  // boundary that could overflow or render as a nonsense year.
  const WINDOW_MINUTES = 30 * 365 * 24 * 60
  return new Date(Date.UTC(1995, 0, 1) + (hash % WINDOW_MINUTES) * 60_000)
    .toISOString()
    .replace(/\.\d+Z$/, 'Z')
}

/**
 * Build the ePub for `config`'s corpus and return its path. Under `config.strict`, throws
 * {@link EpubImageError} when a local image cannot be bound into the book.
 */
export async function buildEpub(
  config: SiteConfig,
  opts: BuildEpubOptions = {}
): Promise<string> {
  const projectVersion = await Bun.file(`${process.cwd()}/package.json`)
    .json()
    .then((p: { version?: string }) => p.version ?? '0.0.0')
    .catch(() => '0.0.0')
  /*
  The SAME policy the site build used. An ePub's "Run this example live" link points at an
  anchor on the web page, so it is only correct if both agree which fences became examples.
  */
  const livePolicy: ExamplePolicy = config.liveExamples ?? 'auto'
  const docsJson = opts.docsJson ?? config.docsJson ?? 'demo/docs.json'
  const corpus: Doc[] = JSON.parse(fs.readFileSync(docsJson, 'utf8'))
  /*
  Select the volume first, then curate within it.

  partitionByBook resolves each doc's `book` up the parent chain and drops both hidden
  docs and anything marked `book: "none"`, so a doc that belongs to no volume cannot leak
  into the default one just by not naming a book.
  */
  const siteSlugs = buildSlugMap(corpus)
  const wikilinks = wikilinkTargets(corpus)
  const { linkFrom } = buildDocLinks(
    corpus,
    repoFileUrl(config.projectLinks?.github)
  )
  const volumes = partitionByBook(corpus, siteSlugs)
  const visible: Doc[] = volumes.get(opts.bookTarget ?? DEFAULT_BOOK) ?? []
  /*
  A volume with no chapters is a failure, not a book.

  Without this, a one-character typo in a `book` name produced a structurally valid ~10KB
  EPUB containing a cover, a nav, and nothing else — and the build exited 0 and logged a
  success line. That is precisely the "never a success log on red" rule this repo runs on.
  Naming the volumes that DO exist turns the typo into a two-second fix.
  */
  if (visible.length === 0) {
    const known = [...volumes.keys()].map((k) => k || '(default)').sort()
    throw new Error(
      `ePub volume ${JSON.stringify(
        opts.bookTarget ?? '(default)'
      )} has no documents.\n` +
        `   Volumes present in the corpus: ${known.join(', ') || '(none)'}\n` +
        `   A doc joins a volume with \`{"book": "<name>"}\` (inherited by its children).\n` +
        `   If this is a typo, note that book names are case- and space-sensitive.`
    )
  }
  /*
  Arrange for THIS volume before curating: a doc's `placement` for this book replaces its
  site parent and order (#217), and the manifest then orders what results.

  A placement parent that is not in the volume is an error. The nav tree would otherwise
  quietly promote the chapter to the top level, which is a book with the wrong outline and a
  green build.
  */
  const book = opts.bookTarget ?? DEFAULT_BOOK
  const placed = placeInBook(visible, book)
  const placedSlugs = buildSlugMap(placed)
  for (const [i, doc] of placed.entries()) {
    if (doc === visible[i] || !doc.parent) continue
    if (doc.parent === visible[i].parent) continue
    if (!resolveParent(doc.parent, placed, placedSlugs)) {
      throw new Error(
        `ePub volume ${JSON.stringify(book || '(default)')}: ${
          doc.filename
        } is placed under "${
          doc.parent
        }", which is not a document in that volume.`
      )
    }
  }
  // Curate/reorder for the book (a no-op when config.book is absent).
  const docs = selectBookDocs(placed, config.book)
  // Slugs come from the whole published corpus, as the site's do: computed from this book's
  // subset, README would take the root whenever the site's `home` doc is outside the book,
  // and the book's links would disagree with the site's URLs.
  const slugMap = siteSlugs
  const roots = buildNavTree(docs, slugMap)

  const fileFor = (d: Doc): string => `${slugMap[d.filename] || 'index'}.xhtml`
  // slug → chapter filename, for the docs actually IN this book — the target set for
  // in-book cross-link rewriting (#15). Out-of-book `/slug/` links stay untouched.
  const bookFiles = new Map<string, string>(
    flatten(roots).map((n) => [slugMap[n.doc.filename] ?? '', fileFor(n.doc)])
  )
  /*
  Each volume needs its OWN identity.

  `bookTarget` used to reach the output filename and nothing else, so every volume from
  one corpus shipped byte-identical `dc:identifier`, `dc:title`, TOC heading and cover
  art. `unique-identifier` is EPUB3's primary key: import two such volumes into Apple
  Books, Calibre or Kobo and the second replaces or merges with the first — the reader
  silently loses a book. The cover renders from `meta.title`, so titling fixes that too.

  A volume title defaults to "<project> — <volume>"; set `epub.title` to override the
  base. `epub.volumeTitles` overrides individual volumes for real book names.
  */
  const volumeLabel = opts.bookTarget
  const baseTitle = opts.title ?? config.name
  const volumeTitle = volumeLabel
    ? (opts.volumeTitles?.[volumeLabel] ?? `${baseTitle} — ${volumeLabel}`)
    : baseTitle
  const baseIdentifier =
    config.baseUrl || `urn:tosijs-book:${slugify(baseTitle)}`
  const meta: BookMeta = {
    title: volumeTitle,
    author: opts.author ?? config.name,
    language: opts.language ?? config.lang ?? 'en',
    identifier: volumeLabel
      ? `${baseIdentifier}#${slugify(volumeLabel)}`
      : baseIdentifier,
    /*
    Defaulted HERE, not at one caller.

    This used to be `opts.modified ?? new Date().toISOString()` with no validation, and
    `buildEpub` is a PUBLIC export — it is what `bun book` calls directly. So the determinism
    fix and the `epub.modified` validation both lived at a single `buildSite` call site that
    this path never executes: `bun book` still stamped a wall clock (re-dirtying the committed
    ePub) and still passed `'2026-09-03'` through to an OPF that EPUBCheck rejects.

    That is the same shape this release names three times — a tested helper whose only consumer
    is one of two shipped paths. Putting it at the choke point every path goes through is the
    actual fix.
    */
    modified: versionAnchoredDate(projectVersion, opts.modified),
  }
  const css =
    opts.css ?? DEFAULT_BOOK_CSS + (opts.extraCss ? '\n' + opts.extraCss : '')

  // Stage the book in a temp dir, then zip it.
  const outDir = config.outputDir ?? 'docs'
  const buildDir = path.resolve(outDir, '.epub-build')
  fs.rmSync(buildDir, { recursive: true, force: true })
  fs.mkdirSync(path.join(buildDir, 'META-INF'), { recursive: true })
  fs.mkdirSync(path.join(buildDir, 'OEBPS'), { recursive: true })

  fs.writeFileSync(path.join(buildDir, 'mimetype'), 'application/epub+zip')
  fs.writeFileSync(
    path.join(buildDir, 'META-INF', 'container.xml'),
    containerXml()
  )
  fs.writeFileSync(path.join(buildDir, 'OEBPS', 'style.css'), css)

  // Prefer a real HTML parser (happy-dom) for strict XHTML; regex fallback.
  const WindowClass = await loadHtmlParser()
  const win = WindowClass ? new WindowClass() : null
  if (!win) {
    console.warn(
      'epub: happy-dom not available — falling back to regex XHTML (some chapters ' +
        'with raw HTML may not be strictly well-formed). `npm i -D happy-dom` to fix.'
    )
  }

  // One XHTML chapter per doc, in spine order. When a baseUrl is configured, each
  // example links back to its anchor on the live site.
  const baseUrl = config.baseUrl?.replace(/\/+$/, '')
  const chapters: Chapter[] = []
  const images = new Map<string, BookImage>()
  const unboundImages = new Set<string>()
  // What the accessibility metadata may claim, from the same report the site build prints.
  let hasImages = false
  let imagesDescribed = true
  for (const node of flatten(roots)) {
    const doc = node.doc
    if (
      config.accessibility &&
      accessibilityFindings(stripDocMeta(bookTextOf(doc)), doc.title).some(
        (f) => f.kind === 'image'
      )
    )
      imagesDescribed = false
    // The doc's live-site URL, matching generate-site's canonical link: README
    // maps to '/' (not '/index/'), others to '/slug/', with basePath applied.
    const pageUrl = siteUrl(config, pathForSlug(slugMap[doc.filename] ?? ''))
    /*
    Highlight before the XHTML pass. An ePub reader may run no JavaScript at all, so the
    token markup has to be IN the file — a runtime highlighter reaches the book never. This
    is the same `highlightHtml` the static pages use, so a code block looks the same on the
    site, in the book and in print.
    */
    const linked = rewriteInBookLinks(
      /*
      `'none'` — an ePub has no live examples, so the live-fence skip that protects the web
      page buys nothing here and cost the reader 237 of 284 code blocks (js, html, css and
      test all plain, which is most of the corpus). Verified the skip was not load-bearing:
      `injectExampleLinks` matches on the `language-*` class, never on the code text, so
      highlighting cannot break the "Run this example live" links.
      */
      await highlightHtml(
        renderDocMarkdown(stripDocMeta(bookTextOf(doc)), {
          wikilinks,
          accessible: !!config.accessibility,
          title: doc.title,
          policy: livePolicy,
          docLink: linkFrom(doc),
        }),
        'none'
      ),
      bookFiles,
      slugMap,
      config.basePath
    )
    hasImages ||= /<img\b/i.test(linked)
    const html = embedLocalImages(
      linked,
      outDir,
      config.basePath,
      images,
      unboundImages,
      pathForSlug(slugMap[doc.filename] ?? '')
    )
    // happy-dom occasionally throws on exotic content (e.g. an internal selector
    // bug); fall back to the regex pass for that doc rather than aborting.
    let bodyHtml: string
    try {
      const transform =
        win && baseUrl
          ? (d: any) => injectExampleLinks(d, pageUrl, livePolicy)
          : undefined
      bodyHtml = win ? htmlToXhtml(html, win, transform) : toXhtml(html)
    } catch {
      bodyHtml = toXhtml(html)
    }
    const file = fileFor(doc)
    fs.writeFileSync(
      path.join(buildDir, 'OEBPS', file),
      xhtmlPage(doc.title, bodyHtml, meta.language)
    )
    chapters.push({
      id: `ch-${slugMap[doc.filename] || 'index'}`,
      href: file,
      title: doc.title,
    })
  }

  for (const img of images.values()) {
    const dest = path.join(buildDir, 'OEBPS', img.file)
    fs.mkdirSync(path.dirname(dest), { recursive: true })
    fs.copyFileSync(img.source, dest)
  }
  if (unboundImages.size) {
    const list = [...unboundImages]
    const report =
      `epub: ${list.length} local image(s) not bound into the book (missing, outside ` +
      `the site, or not jpg/png/gif/svg/webp):\n` +
      list
        .slice(0, 10)
        .map((s) => `      ${s}`)
        .join('\n') +
      (list.length > 10 ? `\n      … and ${list.length - 10} more` : '')
    if (config.strict) {
      // nothing of this book is kept: a stray build folder would land in the site output
      fs.rmSync(buildDir, { recursive: true, force: true })
      throw new EpubImageError(report)
    }
    console.warn(report)
  }

  // Cover (explicit image, or generated from the title + favicon).
  const cover = await makeCover(config, opts, meta)
  if (cover) {
    fs.writeFileSync(path.join(buildDir, 'OEBPS', cover.file), cover.data)
    fs.writeFileSync(
      path.join(buildDir, 'OEBPS', 'cover.xhtml'),
      coverPageXhtml(meta.title, cover.file, meta.language)
    )
  }

  const writeOpf = (verified: boolean) =>
    fs.writeFileSync(
      path.join(buildDir, 'OEBPS', 'package.opf'),
      packageOpf(
        meta,
        chapters,
        cover,
        [...images.values()],
        config.accessibility
          ? accessibilityMetadata(
              { hasImages, imagesDescribed, verified },
              opts.accessibility
            )
          : ''
      )
    )
  writeOpf(false)
  fs.writeFileSync(
    path.join(buildDir, 'OEBPS', 'contents.xhtml'),
    tocPageXhtml(roots, fileFor, meta.language)
  )
  fs.writeFileSync(
    path.join(buildDir, 'OEBPS', 'nav.xhtml'),
    navXhtml(meta, roots, fileFor, landmarksNav(!!cover, chapters[0]?.href))
  )
  fs.writeFileSync(
    path.join(buildDir, 'OEBPS', 'toc.ncx'),
    tocNcx(meta, roots, fileFor)
  )

  const output = path.resolve(
    // An explicit `output` names ONE file, so it can only apply to the default volume —
    // otherwise every volume writes to it and you ship whichever bound last.
    (opts.bookTarget ? undefined : opts.output) ??
      // Named through the SHARED helper, so the manifest, the download links and the file
      // on disk all derive from one function. A link cannot point at a name nothing wrote.
      path.join(
        outDir,
        epubVolumeIdentity(
          { name: baseTitle, epub: { title: baseTitle } },
          opts.bookTarget
        ).filename
      )
  )
  await zipEpub(buildDir, output)
  /*
  Conformance is claimed only for a book a checker passed (#3522). Ace reads the book as built,
  so it is checked first and the claim is added after; the claim itself changes nothing Ace
  checks.
  */
  if (config.accessibility && opts.verifyAccessibility) {
    const ace = await runAce(output)
    if (!ace.ran) {
      console.warn(
        `⚠️  epub: no conformance claimed, because nothing verified it. ${ace.reason}`
      )
    } else if (!ace.passed) {
      console.warn(
        `⚠️  epub: DAISY Ace found problems, so no conformance is claimed:\n` +
          ace.failures.map((f) => `    ${f}`).join('\n')
      )
    } else {
      writeOpf(true)
      await zipEpub(buildDir, output)
      console.log(
        `♿ epub: DAISY Ace passed; conformance to WCAG 2.2 AA claimed`
      )
    }
  }
  // The same cover, as a plain file beside the ePub, so Print can open with it. The site
  // build reads the name back from the output dir (`attachCovers`); nothing predicts it.
  const coverPath = cover
    ? path.join(
        path.dirname(output),
        coverStem(path.basename(output)) + path.extname(cover.file)
      )
    : null
  if (cover && coverPath) fs.writeFileSync(coverPath, cover.data)
  fs.rmSync(buildDir, { recursive: true, force: true })

  // Release the parser window: an unclosed happy-dom Window holds its whole
  // document (every chapter parsed) plus its timers. Hygiene, not a proven win —
  // buildEpub still grows ~1.5MB per call with this in place, so something here
  // is still retained. buildEpub now runs in a child process (see orchestrator),
  // which is what actually bounds it.
  win?.close?.()

  console.log(
    `epub: ${output} (${chapters.length} chapters` +
      (images.size ? `, ${images.size} images` : '') +
      ')' +
      (coverPath ? `, cover ${path.basename(coverPath)}` : '')
  )
  return output
}
