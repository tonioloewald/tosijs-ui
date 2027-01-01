From https://ui.tosijs.net/doc-site-system/#titles-and-descriptions-the-metadata-lint

#### Titles and descriptions: the metadata lint

A search result, a link unfurl and an `llms.txt` reader see a page's `<title>` and description
instead of the page. Each page's description is its metadata `description`, else its first
paragraph (inline markdown removed, cut at 155 characters on a sentence boundary where it can
be), else the site `description`.

Every build checks each indexed page and lists what to fix, grouped by problem: no title, or
one under 20 or over 60 characters with the " — project" suffix; no description of its own,
one under 70 or over 155 characters, or one derived from a first paragraph that had to be cut
mid-sentence; and a title or description another page also has. Fix them in the page's
metadata block: `headTitle` sets only the `<title>`, so a terse nav label can stay terse. A
page that should not be found takes `noindex: true`. It warns, once per change under
`bun start`, and fails the build under [`strict`](#strict-builds-strict).
