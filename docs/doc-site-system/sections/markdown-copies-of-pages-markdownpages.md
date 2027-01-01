From https://ui.tosijs.net/doc-site-system/#markdown-copies-of-pages-markdownpages

#### Markdown copies of pages (`markdownPages`)

Every page is written twice: `/{slug}/index.html`, and its markdown source as
`/{slug}/index.md` beside it. The HTML carries
`<link rel="alternate" type="text/markdown" href="index.md">`, and `llms.txt` links the
markdown copies.

This is for readers that want the text and not the page: an LLM's URL fetcher, a script,
`curl`. The static HTML already has the whole article in it with no JavaScript needed, but
not every fetcher copes — one reported "no `<body>`" for a page that plainly had one — and
markdown is something none of them can misread.

- The file is the doc's source as extracted: a `.md` file verbatim, or the joined `/*#`
  comment blocks of a source file. Wikilinks, footnotes and metadata comments are left as
  written.
- **A page over 20 kB is also written in sections**, `/{slug}/sections/{heading-id}.md`, with a
  list of them at `/{slug}/sections/index.md`. The part of an address after `#` never reaches the
  server, so an agent that follows `/guide/#routing` gets the whole guide, or as much of it as its
  tool returns. There is a file for each heading, with its subheadings, and one over 8 kB is split at those.
- A `noindex` page gets neither the file nor the link, the same rule the sitemap applies.
  Hidden docs never reach the build at all.
- The build writes an empty `.nojekyll` whenever this is on, whatever `host` is. GitHub
  Pages otherwise runs Jekyll, which renders `guide/index.md` to `guide/index.html`, the
  path of the real page.
- `markdownPages: false` turns all of it off.
