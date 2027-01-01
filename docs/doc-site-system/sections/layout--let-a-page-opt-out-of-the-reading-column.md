From https://ui.tosijs.net/doc-site-system/#layout--let-a-page-opt-out-of-the-reading-column

#### `layout` — let a page opt out of the reading column

Prose wants a measure. 44em is roughly the line length people read comfortably, and it is the
default for good reason. But a doc site is not only prose: a demo, a dashboard, a wide table or
a canvas is _worse_ squeezed into a column, and having to pick one habit for the whole site is
what makes people build a second site.

Set `layout` in a page's metadata — the same place as `pin`, `order` or `parent`:

```markdown
```

```yaml
---
layout: full-width
---
```

The nav and the chrome stay; only the measure goes. Unset means the reading column, so nothing
changes for a corpus that never asks.

It is stamped into the **served HTML**, not applied on load, so the first paint is already
right — a layout applied by script would show the reading column and snap wide, which is the
flicker pre-rendering exists to prevent. Client-side navigation keeps it in step in both
directions.

`layout: "full-screen"` goes further: no measure **and** no nav, so the content is the whole
viewport — for a demo, a canvas, an embedded app. See [the demo page](/full-screen-demo/).

It works by putting `<tosi-sidenav>` into `alwaysCompact` with the content showing. Compact mode
already shows the nav _or_ the content and takes turns between them, which is exactly what a
full-screen page wants, so this reuses that behaviour rather than adding a second layout. Before
hydration there is no sidenav yet — just static markup — so a stylesheet rule covers the first
paint.

`"header": false` removes the site's header bar on a page, before hydration and after, and
gives its space to the page. With `layout: "full-screen"` the page has no site chrome at all,
for an app page with its own toolbar or an installed PWA (#226). The ☰ button lives in the
header, so such a page links back to the docs its own way. See [the demo page](/no-header-demo/).

`"home": true` (or the site's `home` option) makes a page the site root, `/`. README then moves
to `/readme/`, so **README's URL and canonical link change**: inbound links to `/` now reach
the new home page, and anything that linked to README by its root URL needs `/readme/` (#225).

`"continue": true` on a section page says the section is read in order, like a book's chapters.
The section page and every page under it, in nav order, then end with a link to the next one:
**Continue: Functions →**. The last page gets none, and pages outside the section get nothing,
so a reference page never grows a link into an unrelated section. When a page inside the
sequence is itself a section, its pages are part of the same sequence, and its last page
continues to the next chapter. The link is in the static HTML, so it works without JavaScript,
and the ePub has none, because a book turns its own pages (#255).

A page opens at its top, and a link to `/page/#heading` opens at that heading. Back and Forward
return each page to where the reader left it. The doc browser keeps that position per history
entry itself, because the content pane scrolls rather than the page, so the browser's own scroll
restoration has nothing to restore (#256).
