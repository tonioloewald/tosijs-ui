From https://ui.tosijs.net/doc-site-system/#the-book-epub--the-book-manifest

#### The book (ePub) & the `book` manifest

Set `epub: true` (or `{ author, title, css, cover, coverIcon, coverColor, printCover }`) and every build
emits `{name}.epub` into the output dir, one chapter per doc in nav order, with a
Contents page, EPUB3 nav + EPUB2 ncx, and a cover (an explicit `cover` image, or
one generated from the title + `coverIcon`, an SVG, or failing that your `favicon`; install `@resvg/resvg-js` to
render the generated one). The doc-browser's settings menu links to it as
"Download ePub", at the URL the build wrote it to; a site with several volumes gets a
submenu with one entry each, and a site that builds no ePub gets no entry. `bun bin/build-book.ts` builds it standalone. PDF is the
in-browser **Print** button, not a batch job. Print opens with the default volume's
cover, then the title page and contents. It reads the cover from `/epub-volumes.json`
and checks the image loads first, so it prints from the title page as before when there
is nothing to show: a site without `epub`, a build that wrote no cover, or a corpus
where every doc names a volume (there is no default volume). Set
`epub: { printCover: false }` to leave the cover out of Print and keep it in the ePub.

**Images are bound into the book.** A local image (`![alt](…)`, or `<img src>` and `srcset` in
raw HTML) is copied into the ePub,
listed in its manifest once however many chapters use it, and pointed at from each chapter.
The file is the one the page shows: a path starting with `/` (`/images/fig.jpg`, with your
`basePath` or without it) is looked up in the built site, which already holds your
[`staticDirs`](#static-assets); a relative path is resolved against the page's own URL, `/slug/`,
as the browser resolves it on the site. Encode spaces in file names (`/images/fig%201.jpg`),
as a URL needs anyway. Remote and `data:` images stay as they are, and a reader needs a network
connection for a remote one. A local image that is missing, lies outside the site, or is not
JPEG, PNG, GIF, SVG or WebP (the ePub core image types) is left as it was and listed in a
warning; under [`strict`](#strict-builds-strict) it fails the build, an image only your host
serves (a CDN rewrite, a proxied path) included, since the book cannot reach it.
`<picture><source>` and SVG `<image>` are not bound. Before 1.16.38 no image was bound, so
every local figure was a broken image in every reader.

By default **the book is the whole visible corpus** — zero config. To emit a
_subset_ in a _curated order_ (a library that also ships a book, a novel with
front/back matter) add a `book` manifest. It shapes only the book artifact; the
live-site nav is unchanged (one source, two outputs). Every field is an overlay
on the defaults — it never adds a new ordering mechanism, it overlays each doc's
`order` so the same nav sort sequences the book (pins/parents still apply):

```typescript
book: {
  include: ['chapters/**', 'front/**', 'back/**'], // globs (path or filename); default: all
  exclude: ['**/drafts/**'],                        // removed after include
  order: ['title', 'copyright', 'dedication'],      // lead sequence; by filename/slug/title
  sort: 'filename',                                 // 'nav' (default) | 'filename' natural sort
}
```

- **Front/back matter** are just regular docs — name them in `order` (or give
  them a per-doc `order` in frontmatter) to place them; there's no special
  front-matter concept.
- `sort: 'filename'` makes a folder of `01-*.md`, `02-*.md`, … sequence with no
  metadata; a per-doc `order` still wins.
- Identity (title / author / cover) comes from `epub`, not here.
