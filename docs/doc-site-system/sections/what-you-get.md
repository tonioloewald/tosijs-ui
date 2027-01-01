From https://ui.tosijs.net/doc-site-system/#what-you-get

## What you get

- **One pre-rendered `/{slug}/index.html` per doc** (README → site root) with
  real `<head>` metadata: `<title>`, description, canonical, Open Graph,
  Twitter card, and `schema.org` JSON-LD: each page a `TechArticle` (a `Chapter` of a
  `Book` under `kind: 'book'`) with its headline, description, dates and author, a
  `BreadcrumbList` for a page inside a nav section, and the home page as the `WebSite`.
  A book's pages also link the previous and next page (`<link rel="prev/next">`).
- **No-JS readable**: the markdown is already rendered to HTML and every nav
  item is a real `<a>`, so crawlers and AI agents see full content and links.
- **Zero-flash hydration**: the theme is burned into a static stylesheet, so
  pages are styled before any JS runs; then `<tosi-doc-system>` hydrates the
  page into the live doc browser (search, live examples, locale switching).
- **`sitemap.xml` + `robots.txt`** (when `baseUrl` is set), and host files
  (`.nojekyll`, `CNAME`, …) appropriate to the chosen host. Each sitemap entry's
  `lastmod`, and each page's `dateModified`, is the last commit that touched its source
  file, or the file's modification time while it has uncommitted edits. Without git there
  is no date, rather than an invented one: a file's mtime alone changes on every checkout,
  so a CI build would date every page today. A page's `date` (frontmatter) is its
  `datePublished`, and its `author` overrides `epub.author`.
