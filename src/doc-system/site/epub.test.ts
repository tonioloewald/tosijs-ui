import { test, expect, describe } from 'bun:test'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import {
  toXhtml,
  escapeXml,
  stripDocMeta,
  DEFAULT_BOOK_CSS,
  buildEpub,
  rewriteInBookLinks,
  embedLocalImages,
} from './epub.js'
import type { BookImage } from './epub.js'
import {
  attachCovers,
  epubVolumeIdentity,
  EPUB_IMAGE_EXIT,
} from './epub-volumes.js'

// ── local images are bound into the book, not left pointing at site paths ─────

describe('embedLocalImages', () => {
  const withRoot = (fn: (root: string) => void) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'epub-img-'))
    try {
      fs.mkdirSync(path.join(root, 'images'))
      fs.writeFileSync(path.join(root, 'images', 'fig 1.jpg'), 'x')
      fs.writeFileSync(path.join(root, 'images', 'fig_1.jpg'), 'y')
      fs.writeFileSync(path.join(root, 'images', 'shot.tiff'), 'z')
      fs.writeFileSync(path.join(root, 'secret.png'), 's')
      fn(root)
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  }

  test('a root-absolute src is rewritten to a book-local file and registered once', () =>
    withRoot((root) => {
      const images = new Map<string, BookImage>()
      const html =
        '<img src="/images/fig%201.jpg" alt="a"><p>x</p><img alt="b" src=\'/images/fig%201.jpg?v=2\'>'
      expect(embedLocalImages(html, root, undefined, images)).toBe(
        '<img src="images/images/fig_1.jpg" alt="a"><p>x</p><img alt="b" src=\'images/images/fig_1.jpg\'>'
      )
      expect([...images.values()]).toEqual([
        {
          file: 'images/images/fig_1.jpg',
          mediaType: 'image/jpeg',
          source: path.join(path.resolve(root), 'images', 'fig 1.jpg'),
        },
      ])
    }))

  test('sanitized names that collide stay distinct', () =>
    withRoot((root) => {
      const images = new Map<string, BookImage>()
      embedLocalImages(
        '<img src="/images/fig%201.jpg"><img src="/images/fig_1.jpg">',
        root,
        undefined,
        images
      )
      expect([...images.values()].map((i) => i.file)).toEqual([
        'images/images/fig_1.jpg',
        'images/images/fig_1-2.jpg',
      ])
    }))

  test('basePath is stripped before resolving', () =>
    withRoot((root) => {
      const images = new Map<string, BookImage>()
      expect(
        embedLocalImages('<img src="/repo/secret.png">', root, '/repo', images)
      ).toBe('<img src="images/secret.png">')
    }))

  test('a relative src resolves against the page path, as the site resolves it', () =>
    withRoot((root) => {
      const images = new Map<string, BookImage>()
      const html =
        '<img src="../images/fig_1.jpg"><img src="images/fig%201.jpg">'
      // from /guide/, ../images/ is /images/; from the root page, images/ is /images/
      expect(
        embedLocalImages(
          '<img src="../images/fig_1.jpg">',
          root,
          undefined,
          images,
          new Set(),
          '/guide/'
        )
      ).toBe('<img src="images/images/fig_1.jpg">')
      expect(
        embedLocalImages(
          '<img src="images/fig%201.jpg">',
          root,
          undefined,
          images,
          new Set(),
          '/'
        )
      ).toBe('<img src="images/images/fig_1-2.jpg">')
      // and from /guide/ a bare images/ is /guide/images/, which is not there
      const unbound = new Set<string>()
      embedLocalImages(html, root, undefined, images, unbound, '/guide/')
      expect([...unbound]).toEqual(['images/fig%201.jpg'])
    }))

  test('raw HTML: entities, unquoted values, srcset, fragments, and src= or > inside another attribute', () =>
    withRoot((root) => {
      fs.writeFileSync(path.join(root, 'images', 'Tom&Jerry.png'), 't')
      fs.writeFileSync(path.join(root, 'images', 'sprite.svg'), '<svg/>')
      const images = new Map<string, BookImage>()
      const unbound = new Set<string>()
      const out = embedLocalImages(
        [
          '<img src="/images/Tom&amp;Jerry.png">',
          '<img src=/images/fig_1.jpg>',
          `<img alt='a > b src="/nope.png"' src="/secret.png">`,
          '<img src="/images/sprite.svg#icon-a">',
          '<img src="/secret.png" srcset="/images/fig_1.jpg 1x, https://x.test/b.png 2x">',
        ].join(''),
        root,
        undefined,
        images,
        unbound
      )
      expect(out).toBe(
        [
          '<img src="images/images/Tom_Jerry.png">',
          '<img src="images/images/fig_1.jpg">',
          `<img alt='a > b src="/nope.png"' src="images/secret.png">`,
          '<img src="images/images/sprite.svg#icon-a">',
          '<img src="images/secret.png" srcset="images/images/fig_1.jpg 1x, https://x.test/b.png 2x">',
        ].join('')
      )
      // the src= inside alt is text, not an image: nothing to report
      expect([...unbound]).toEqual([])
    }))

  test('remote, data:, missing, unsupported and escaping srcs are left alone; local ones reported', () =>
    withRoot((root) => {
      const images = new Map<string, BookImage>()
      const unbound = new Set<string>()
      const html = [
        '<img src="https://example.com/a.png">',
        '<img src="//cdn.example.com/a.png">',
        '<img src="data:image/png;base64,AAAA">',
        '<img src="/images/nope.jpg">',
        '<img src="/images/shot.tiff">',
        '<img src="/../../etc/passwd.png">',
      ].join('')
      expect(embedLocalImages(html, root, undefined, images, unbound)).toBe(
        html
      )
      expect(images.size).toBe(0)
      expect([...unbound]).toEqual([
        '/images/nope.jpg',
        '/images/shot.tiff',
        '/../../etc/passwd.png',
      ])
    }))
})

test('buildEpub binds local images into the zip and the manifest', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'epub-img-book-'))
  try {
    fs.mkdirSync(path.join(dir, 'figs'))
    fs.writeFileSync(path.join(dir, 'figs', 'mug.jpg'), 'jpeg-bytes')
    const corpus = path.join(dir, 'docs.json')
    fs.writeFileSync(
      corpus,
      JSON.stringify([
        {
          filename: 'README.md',
          title: 'Home',
          text: '# Home\n\n![a mug](/figs/mug.jpg)\n\n![again](/figs/mug.jpg)',
          path: 'README.md',
        },
      ])
    )
    const out = path.join(dir, 'book.epub')
    await buildEpub(
      { name: 'Img Book', outputDir: dir, docsJson: corpus } as any,
      { output: out }
    )
    const unzipped = path.join(dir, 'unzipped')
    Bun.spawnSync(['unzip', '-o', '-q', out, '-d', unzipped])
    expect(
      fs.readFileSync(path.join(unzipped, 'OEBPS/images/figs/mug.jpg'), 'utf8')
    ).toBe('jpeg-bytes')
    const ch = fs.readFileSync(path.join(unzipped, 'OEBPS/index.xhtml'), 'utf8')
    expect(ch).toContain('src="images/figs/mug.jpg"')
    expect(ch).not.toContain('src="/figs/')
    const opf = fs.readFileSync(
      path.join(unzipped, 'OEBPS/package.opf'),
      'utf8'
    )
    expect(
      opf.match(
        /<item id="img-\d+" href="images\/figs\/mug.jpg" media-type="image\/jpeg"\/>/g
      )?.length
    ).toBe(1)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a link from one markdown file to another opens its chapter (#6232)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'epub-mdlink-'))
  try {
    const corpus = path.join(dir, 'docs.json')
    fs.writeFileSync(
      corpus,
      JSON.stringify([
        {
          filename: 'README.md',
          title: 'Home',
          text: '# Home\n\n[Soup](docs/recipes.md#soup)',
          path: 'README.md',
        },
        {
          filename: 'recipes.md',
          title: 'Recipes',
          text: '# Recipes\n\n## Soup\n\n[back](../README.md)',
          path: 'docs/recipes.md',
        },
      ])
    )
    const out = path.join(dir, 'book.epub')
    await buildEpub(
      { name: 'Linked Book', outputDir: dir, docsJson: corpus } as any,
      { output: out }
    )
    const unzipped = path.join(dir, 'unzipped')
    Bun.spawnSync(['unzip', '-o', '-q', out, '-d', unzipped])
    const chapter = (name: string) =>
      fs.readFileSync(path.join(unzipped, 'OEBPS', name), 'utf8')
    expect(chapter('index.xhtml')).toContain('href="recipes.xhtml#soup"')
    expect(chapter('recipes.xhtml')).toContain('href="index.xhtml"')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

/*
A book whose figure is missing is a broken book: under `strict` that fails the build, through the
real child entry point the build uses (#3519). Without `strict` it warns and the book is still made.
*/
test('a local image the book cannot bind fails a strict build, and only warns otherwise', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'epub-img-strict-'))
  try {
    const corpus = path.join(dir, 'docs.json')
    fs.writeFileSync(
      corpus,
      JSON.stringify([
        {
          filename: 'README.md',
          title: 'Home',
          text: '# Home\n\n![gone](/figs/missing.jpg)',
          path: 'README.md',
        },
      ])
    )
    const run = (strict: boolean) => {
      const payload = path.join(dir, `payload-${strict}.json`)
      fs.writeFileSync(
        payload,
        JSON.stringify({
          config: { name: 'B', outputDir: dir, docsJson: corpus, strict },
          opts: { output: path.join(dir, `b-${strict}.epub`), author: 'T' },
        })
      )
      return Bun.spawnSync(
        ['bun', path.join(import.meta.dir, 'epub-cli.ts'), payload],
        { stdout: 'pipe', stderr: 'pipe' }
      )
    }
    const strict = run(true)
    expect(strict.exitCode).toBe(EPUB_IMAGE_EXIT)
    expect(strict.stderr.toString()).toContain('/figs/missing.jpg')
    expect(fs.existsSync(path.join(dir, 'b-true.epub'))).toBe(false)
    // nor its build folder, which would otherwise land in the site output
    expect(fs.existsSync(path.join(dir, '.epub-build'))).toBe(false)

    const lenient = run(false)
    expect(lenient.exitCode).toBe(0)
    expect(lenient.stderr.toString()).toContain('/figs/missing.jpg')
    expect(fs.existsSync(path.join(dir, 'b-false.epub'))).toBe(true)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}, 60000)

// ── #15: in-book cross-links (/slug/ and ?filename → <slug>.xhtml) ────────────

describe('rewriteInBookLinks', () => {
  // combat.md → 'combat' → combat.xhtml; README → '' → index.xhtml.
  const bookFiles = new Map([
    ['combat', 'combat.xhtml'],
    ['', 'index.xhtml'],
  ])
  const slugMap = { 'combat.md': 'combat', 'README.md': '' }
  const rw = (html: string, basePath?: string) =>
    rewriteInBookLinks(html, bookFiles, slugMap, basePath)

  test('a `/slug/` link to an in-book chapter becomes <slug>.xhtml', () => {
    expect(rw('<a href="/combat/">Combat</a>')).toBe(
      '<a href="combat.xhtml">Combat</a>'
    )
  })

  test('the home path maps to index.xhtml (README)', () => {
    expect(rw('<a href="/">Home</a>')).toBe('<a href="index.xhtml">Home</a>')
  })

  test('a trailing #anchor is preserved', () => {
    expect(rw('<a href="/combat/#stealth">x</a>')).toBe(
      '<a href="combat.xhtml#stealth">x</a>'
    )
  })

  test('legacy ?filename links resolve via the slug map', () => {
    expect(rw('<a href="?combat.md">x</a>')).toBe(
      '<a href="combat.xhtml">x</a>'
    )
  })

  test('basePath is stripped before matching', () => {
    expect(rw('<a href="/foresight/combat/">x</a>', '/foresight')).toBe(
      '<a href="combat.xhtml">x</a>'
    )
  })

  test('external, out-of-book, relative and anchor links are untouched', () => {
    const untouched = [
      '<a href="https://example.com/combat/">ext</a>',
      '<a href="mailto:x@y.z">mail</a>',
      '<a href="/not-in-book/">gone</a>', // no chapter → left as-is
      '<a href="./local.html">rel</a>',
      '<a href="#section">anchor</a>',
    ]
    for (const html of untouched) expect(rw(html)).toBe(html)
  })
})

// ── pure helpers ────────────────────────────────────────────────────────────

test('escapeXml escapes the five XML entities', () => {
  expect(escapeXml(`a<b>&"'`)).toBe('a&lt;b&gt;&amp;&quot;&#39;')
})

test('toXhtml self-closes void elements (and leaves already-closed ones)', () => {
  expect(toXhtml('<img src="x.png"><br><hr>')).toBe(
    '<img src="x.png"/><br/><hr/>'
  )
  expect(toXhtml('<img src="x"/>')).toBe('<img src="x"/>')
})

test('toXhtml escapes stray ampersands but keeps real entities', () => {
  expect(toXhtml('Tom & Jerry &amp; &#160; &nbsp;')).toBe(
    'Tom &amp; Jerry &amp; &#160; &nbsp;'
  )
})

test('stripDocMeta removes <!--{ … }--> directives', () => {
  expect(stripDocMeta('# Title\n\n<!--{ "pin": "top" }-->\n\nbody')).toBe(
    '# Title\n\nbody'
  )
})

test('default book stylesheet force-wraps code listings', () => {
  expect(DEFAULT_BOOK_CSS).toContain('white-space: pre-wrap')
})

// ── end-to-end: build a tiny ePub and verify the critical zip invariant ──────

test('buildEpub emits a mimetype-first, STORED zip with well-formed chapters', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'epub-test-'))
  try {
    const corpus = path.join(dir, 'docs.json')
    fs.writeFileSync(
      corpus,
      JSON.stringify([
        {
          filename: 'README.md',
          title: 'Home',
          text: '# Home\n\nHello & welcome.\n\n```js\nconst home = 1\n```',
          path: 'README.md',
        },
        {
          filename: 'a.ts',
          title: 'A',
          /*
          A `:static` fence AHEAD of the live one, because that ordering is what broke.
          This file used to carry its own copy of the six-language set and never looked at
          `:mode`, so the illustration counted as an example: the book grew a spurious
          "Run this example live" link above a block that has none, and every later link slid
          by one — `#example-2` pointing at an anchor the page never emits.
          */
          text: '# A\n\n```js:static\nconst illustration = 0\n```\n\nProse.\n\n```js\nconst x = 1\n```',
          path: 'a.ts',
        },
        {
          filename: 'b.ts',
          title: 'B',
          text: '# B\n\n```js#cool\nconst y = 2\n```\n\nProse.\n\n```zzz\nnot a language\n```',
          path: 'b.ts',
        },
      ])
    )
    const out = path.join(dir, 'book.epub')
    await buildEpub(
      {
        name: 'Test Book',
        outputDir: dir,
        docsJson: corpus,
        baseUrl: 'https://example.test',
      } as any,
      { output: out, author: 'Tester' }
    )

    const buf = fs.readFileSync(out)
    // Local file header of the FIRST entry: PK\x03\x04, method=STORED(0), name="mimetype".
    expect([...buf.subarray(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04])
    expect(buf.readUInt16LE(8)).toBe(0) // compression method 0 = STORED
    const nameLen = buf.readUInt16LE(26)
    expect(buf.subarray(30, 30 + nameLen).toString()).toBe('mimetype')

    // Unzip and confirm structure + chapter well-formedness.
    Bun.spawnSync(['unzip', '-o', '-q', out, '-d', dir])
    for (const f of [
      'META-INF/container.xml',
      'OEBPS/package.opf',
      'OEBPS/nav.xhtml',
      'OEBPS/index.xhtml',
      'OEBPS/a.xhtml',
    ]) {
      expect(fs.existsSync(path.join(dir, f))).toBe(true)
    }
    // chapters parse as XML (the build-time DOMParser would reject malformed XHTML)
    const home = fs.readFileSync(path.join(dir, 'OEBPS/index.xhtml'), 'utf8')
    expect(home).toContain('Hello &amp; welcome.') // ampersand escaped
    expect(home).toContain('<?xml')

    // a cover was generated (no cover image provided) and registered as cover-image
    expect(fs.existsSync(path.join(dir, 'OEBPS/cover.png'))).toBe(true)
    const opf = fs.readFileSync(path.join(dir, 'OEBPS/package.opf'), 'utf8')
    expect(opf).toContain('properties="cover-image"')
    expect(opf).toMatch(/<itemref idref="cover-page"\/>\s*<itemref/) // cover first in spine

    // a readable Contents page sits in the spine right after the cover
    expect(fs.existsSync(path.join(dir, 'OEBPS/contents.xhtml'))).toBe(true)
    expect(opf).toMatch(
      /<itemref idref="cover-page"\/>\s*<itemref idref="toc-page"\/>/
    )
    const contents = fs.readFileSync(
      path.join(dir, 'OEBPS/contents.xhtml'),
      'utf8'
    )
    expect(contents).toContain('<ol class="toc">')
    expect(contents).toContain('>Home</a>') // links to a chapter

    /*
    The book is HIGHLIGHTED (F10).

    The fix for this was a single argument — `highlightHtml(…, 'none')` — with nothing
    asserting it. Flip that argument back and the book silently reverts to 237 of 284 code
    blocks plain, with every lane green: an ePub renders fine either way, it is just
    unreadable as documentation. `'none'` is what tells the highlighter that a book has no
    live examples to protect, so it may tokenize the executable fences too.
    */
    const chB = fs.readFileSync(path.join(dir, 'OEBPS/b.xhtml'), 'utf8')
    expect(chB).toContain('class="token')
    // Negative control: an unknown language stays plain rather than being mangled, so the
    // assertion above is about highlighting working and not about the string appearing.
    expect(chB).not.toContain('language-zzz"><span class="token')

    // each example links back to its anchor on the live site
    const chA = fs.readFileSync(path.join(dir, 'OEBPS/a.xhtml'), 'utf8')
    expect(chA).toContain('class="example-live-link"')
    expect(chA).toContain('href="https://example.test/a/#a-example"') // named by its heading
    /*
    EXACTLY ONE link in this chapter, to the one example the page has.

    The `:static` block ahead of it is display-only, so the page never makes an example of it.
    Under the old local six-language set the book emitted TWO links here and named the real
    example as the second — a dead anchor, in the one medium where a broken link cannot be
    corrected after publication.
    */
    expect(chA.match(/class="example-live-link"/g)?.length).toBe(1)
    expect(chA).not.toContain('#a-example-2')
    expect(chB).toContain('href="https://example.test/b/#cool"') // ```js#cool override
    // the home doc (README) lives at the site root '/', NOT '/index/'
    const homeCh = fs.readFileSync(path.join(dir, 'OEBPS/index.xhtml'), 'utf8')
    expect(homeCh).toContain('href="https://example.test/#home-example"')
    expect(homeCh).not.toContain('/index/#')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('buildEpub normalises and defaults dcterms:modified for EVERY caller', async () => {
  /*
  The public export is what `bun book` calls, and it defaulted `modified` to `new Date()` with
  no validation — so the determinism fix and the `epub.modified` validation lived at a single
  `buildSite` call site this path never executed. `bun book` stamped a wall clock (re-dirtying
  the committed ePub) and passed `'2026-09-03'` straight into an OPF that EPUBCheck rejects.

  Asserts the OPF TEXT from the public entry point, because that is what was wrong while a
  green test on a helper said otherwise.
  */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'epub-modified-'))
  const corpus = path.join(dir, 'docs.json')
  fs.writeFileSync(
    corpus,
    JSON.stringify([
      { filename: 'a.ts', title: 'A', text: '# A', path: 'a.ts' },
    ])
  )
  const read = async (modified?: string) => {
    const out = path.join(dir, `book-${modified ?? 'default'}.epub`)
    await buildEpub(
      {
        name: 'Date Book',
        outputDir: dir,
        docsJson: corpus,
        baseUrl: 'https://example.test',
      } as any,
      {
        output: out,
        author: 'Tester',
        ...(modified === undefined ? {} : { modified }),
      }
    )
    const opf = await Bun.$`unzip -p ${out} OEBPS/package.opf`.quiet().text()
    return opf.match(/dcterms:modified">([^<]*)</)?.[1] ?? ''
  }

  // A date-only override is normalised to the form EPUB 3 requires.
  expect(await read('2026-09-03')).toBe('2026-09-03T00:00:00Z')
  // Junk does not reach the OPF verbatim.
  expect(await read('not a date')).not.toBe('not a date')
  // Deterministic, not a clock: the same inputs give the same instant.
  expect(await read()).toBe(await read())
  // And it is always the shape a validator accepts.
  expect(await read()).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/)

  fs.rmSync(dir, { recursive: true, force: true })
}, 60000)

test('NCX playOrder is unique and increasing through NESTED sections', async () => {
  /*
  `playOrder` is the NCX's LINEAR reading position, and the spec requires it unique and
  increasing. It was read inside a template literal AFTER the recursive `kids` call had
  already advanced the shared counter, so every parent inherited its deepest descendant's
  number. Our own two-level corpus shipped 4 duplicates across 72 navPoints and a sequence
  that went backwards; a four-level branch collapsed all four onto one value.

  `id` was always right because it captured `++counter.n` into a const — the bug was that
  `playOrder` did not.

  Nesting is the point of this test: a flat corpus cannot reproduce it, which is why it
  shipped.
  */
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'epub-ncx-'))
  try {
    const corpus = path.join(dir, 'docs.json')
    fs.writeFileSync(
      corpus,
      JSON.stringify([
        {
          filename: 'README.md',
          title: 'Home',
          text: '# Home\n\nhi',
          path: 'README.md',
        },
        { filename: 'l1.md', title: 'L1', text: '# L1\n\none', path: 'l1.md' },
        {
          filename: 'l2.md',
          title: 'L2',
          text: '# L2\n\ntwo',
          path: 'l2.md',
          parent: 'L1',
        },
        {
          filename: 'l3.md',
          title: 'L3',
          text: '# L3\n\nthree',
          path: 'l3.md',
          parent: 'L2',
        },
        {
          filename: 'l4.md',
          title: 'L4',
          text: '# L4\n\nfour',
          path: 'l4.md',
          parent: 'L3',
        },
        {
          filename: 'sib.md',
          title: 'Sib',
          text: '# Sib\n\nsib',
          path: 'sib.md',
          parent: 'L1',
        },
      ])
    )
    const out = path.join(dir, 'book.epub')
    await buildEpub(
      {
        name: 'Nest Book',
        outputDir: dir,
        docsJson: corpus,
        baseUrl: 'https://example.test',
      } as any,
      { output: out, author: 'Tester' }
    )
    Bun.spawnSync(['unzip', '-o', '-q', out, '-d', dir])
    const ncx = fs.readFileSync(path.join(dir, 'OEBPS/toc.ncx'), 'utf8')
    const order = [...ncx.matchAll(/playOrder="(\d+)"/g)].map((m) =>
      Number(m[1])
    )

    expect(order.length).toBeGreaterThan(4) // the nesting actually rendered
    expect(
      new Set(order).size,
      `duplicate playOrder values: ${order.join(',')}`
    ).toBe(order.length)
    expect(order, 'playOrder must increase in reading order').toEqual(
      [...order].sort((a, b) => a - b)
    )

    // And the nesting itself survived — a flat NCX would pass the checks above trivially.
    expect(ncx).toMatch(
      /<navPoint[^>]*>[\s\S]*<navPoint[^>]*>[\s\S]*<navPoint[^>]*>/
    )
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

/*
1.16.3 review F3: the ePub is built in a child process (epub-cli), and it numbers examples with
`isLiveFence` to link each one back to its anchor on the page. Without the site's declared
dialects that child didn't know an `ajsdemo` fence was an example, so every later link on the
page pointed one example too early. Runs the real child entry point with a real payload.
*/
test('the ePub child counts declared dialects as examples, so live links match the page', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tosi-epub-dialects-'))
  const corpus = path.join(dir, 'docs.json')
  fs.writeFileSync(
    corpus,
    JSON.stringify([
      {
        filename: 'a.ts',
        title: 'A',
        text: '# A\n\n```ajsdemo\nagent()\n```\n\nProse.\n\n```js\nconst x = 1\n```',
        path: 'a.ts',
      },
    ])
  )
  const out = path.join(dir, 'book.epub')
  const payload = path.join(dir, 'payload.json')
  fs.writeFileSync(
    payload,
    JSON.stringify({
      config: {
        name: 'Book',
        outputDir: dir,
        docsJson: corpus,
        baseUrl: 'https://example.test',
        dialects: ['ajsdemo'],
      },
      opts: { output: out, author: 'Tester' },
    })
  )
  const run = Bun.spawnSync(
    ['bun', path.join(import.meta.dir, 'epub-cli.ts'), payload],
    { stdout: 'pipe', stderr: 'pipe' }
  )
  expect(run.exitCode).toBe(0)
  Bun.spawnSync(['unzip', '-o', '-q', out, '-d', dir])
  const chapter = fs.readFileSync(path.join(dir, 'OEBPS/a.xhtml'), 'utf8')
  // on the page the ajsdemo example is the first under its heading, and the js one the second
  expect(chapter.match(/class="example-live-link"/g)?.length).toBe(2)
  expect(chapter).toContain('href="https://example.test/a/#a-example-2"')
  fs.rmSync(dir, { recursive: true, force: true })
})

// ── #217: one corpus, arranged and worded per volume ─────────────────────────

test('a volume binds its own arrangement and its own text; the default keeps the site one', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'epub-placement-'))
  const corpus = path.join(dir, 'docs.json')
  fs.writeFileSync(
    corpus,
    JSON.stringify([
      {
        filename: 'part-two.md',
        title: 'Part Two',
        text: '# Part Two',
        path: 'part-two.md',
        book: 'language',
      },
      {
        filename: 'for-ts.md',
        title: 'For TS',
        text: '# For TS\n\nNext page.',
        bookText: '# For TS\n\nNext chapter.',
        path: 'for-ts.md',
        placement: {
          language: { parent: 'part-two', title: 'Coming from TS' },
        },
      },
    ])
  )
  const build = async (bookTarget?: string) => {
    // A named volume names its own file; `output` is the default volume's.
    const out = await buildEpub(
      { name: 'B', outputDir: dir, docsJson: corpus } as any,
      {
        output: path.join(dir, 'default.epub'),
        author: 'T',
        ...(bookTarget ? { bookTarget } : {}),
      }
    )
    return {
      nav: await Bun.$`unzip -p ${out} OEBPS/nav.xhtml`.quiet().text(),
      chapter: await Bun.$`unzip -p ${out} OEBPS/for-ts.xhtml`.quiet().text(),
    }
  }
  try {
    const language = await build('language')
    // Nested under Part Two, under its volume title.
    expect(language.nav).toMatch(
      /Part Two<\/a>\s*<ol>[\s\S]*Coming from TS[\s\S]*<\/ol>/
    )
    // A book reads the book variant.
    expect(language.chapter).toContain('Next chapter.')
    expect(language.chapter).not.toContain('Next page.')

    const main = await build()
    expect(main.nav).toContain('For TS')
    expect(main.nav).not.toContain('Coming from TS')
    expect(main.nav).not.toContain('Part Two')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}, 60000)

test('a placement parent that is not in the volume fails the build', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'epub-placement-bad-'))
  const corpus = path.join(dir, 'docs.json')
  fs.writeFileSync(
    corpus,
    JSON.stringify([
      {
        filename: 'a.md',
        title: 'A',
        text: '# A',
        path: 'a.md',
        placement: { language: { parent: 'no-such-part' } },
      },
    ])
  )
  try {
    await expect(
      buildEpub({ name: 'B', outputDir: dir, docsJson: corpus } as any, {
        output: path.join(dir, 'x.epub'),
        author: 'T',
        bookTarget: 'language',
      })
    ).rejects.toThrow(/placed under "no-such-part"/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}, 60000)

test('the cover is written beside the ePub under its real type, where attachCovers finds it', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'epub-cover-'))
  try {
    const corpus = path.join(dir, 'docs.json')
    fs.writeFileSync(
      corpus,
      JSON.stringify([
        {
          filename: 'README.md',
          title: 'Home',
          text: '# Home',
          path: 'README.md',
        },
      ])
    )
    const art = path.join(dir, 'art.webp')
    const bytes = Buffer.from('not really an image, but ours')
    fs.writeFileSync(art, bytes)
    const config = { name: 'Cover Book', outputDir: dir, docsJson: corpus }

    // Default name, a type the old prediction got wrong.
    await buildEpub(config as any, { cover: art })
    const [volume] = attachCovers(
      [epubVolumeIdentity(config)],
      fs.readdirSync(dir)
    )
    expect(volume.coverFilename).toBe('cover-book-cover.webp')
    expect(
      fs.readFileSync(path.join(dir, volume.coverFilename!)).equals(bytes)
    ).toBe(true)

    // The ePub labels the cover with its real type, from the same table.
    const opf = (
      await Bun.$`unzip -p ${path.join(
        dir,
        'cover-book.epub'
      )} OEBPS/package.opf`.text()
    ).toString()
    expect(opf).toContain('href="cover.webp" media-type="image/webp"')

    // A configured cover that is not there warns, and a generated one stands in.
    fs.rmSync(path.join(dir, 'cover-book-cover.webp'))
    const warned: string[] = []
    const warn = console.warn
    console.warn = (...args: unknown[]) => void warned.push(args.join(' '))
    try {
      await buildEpub(config as any, { cover: path.join(dir, 'gone.jpg') })
    } finally {
      console.warn = warn
    }
    expect(warned.join('\n')).toContain('gone.jpg" not found')
    expect(
      attachCovers([epubVolumeIdentity(config)], fs.readdirSync(dir))[0]
        .coverFilename
    ).toBe('cover-book-cover.png')
    fs.rmSync(path.join(dir, 'cover-book-cover.png'))

    // An explicit output keeps its own stem, so the default volume lists no cover.
    await buildEpub(config as any, {
      cover: art,
      output: path.join(dir, 'custom.epub'),
    })
    expect(fs.existsSync(path.join(dir, 'custom-cover.webp'))).toBe(true)
    expect(
      attachCovers([epubVolumeIdentity(config)], fs.readdirSync(dir))[0]
        .coverUrl
    ).toBeUndefined()
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

// ── #225: a site whose home is not README ─────────────────────────────────────

test('a home doc outside the book leaves README at its site URL, /readme/', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'epub-home-'))
  const corpus = path.join(dir, 'docs.json')
  fs.writeFileSync(
    corpus,
    JSON.stringify([
      {
        filename: 'host.md',
        title: 'Host',
        text: '# Host',
        path: 'host.md',
        home: true,
        book: 'none',
      },
      {
        filename: 'README.md',
        title: 'Readme',
        text: '# Readme\n\nSee [the guide](/guide/).',
        path: 'README.md',
      },
      {
        filename: 'guide.md',
        title: 'Guide',
        text: '# Guide\n\nBack to [the readme](/readme/).',
        path: 'guide.md',
      },
    ])
  )
  try {
    const out = await buildEpub(
      { name: 'B', outputDir: dir, docsJson: corpus } as any,
      { output: path.join(dir, 'b.epub'), author: 'T' }
    )
    const files = (await Bun.$`unzip -Z1 ${out}`.quiet().text()).split('\n')
    expect(files).toContain('OEBPS/readme.xhtml')
    const guide = await Bun.$`unzip -p ${out} OEBPS/guide.xhtml`.quiet().text()
    // The site link /readme/ is rewritten to the README chapter inside the book.
    expect(guide).toContain('href="readme.xhtml"')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}, 60000)
