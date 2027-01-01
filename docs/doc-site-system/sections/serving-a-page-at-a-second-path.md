From https://ui.tosijs.net/doc-site-system/#serving-a-page-at-a-second-path

#### Serving a page at a second path

To serve a page at another path as well as its own, name the path in `aliases`. An app at the
root that still wants its README at `/readme/` writes `aliases: { readme: '' }`; a site that keeps
an old address alive writes `aliases: { 'getting-started': 'guide' }`.

Each alias is a copy of the page written where it is served, because a page's stylesheet,
bundle, `docs.json` and nav links are relative to where it sits (that is what lets one build
work under any mount). A host rewrite from `/readme/` to the root page cannot work: it serves the
root page's bytes one level down, those references 404, and the page renders but never
hydrates. The browser is told about the aliases too, so `/readme/` opens as the README rather
than as whichever doc comes first.

An alias page's canonical link names the page's own path, and aliases stay out of the sitemap,
the nav, `llms.txt` and books, so search engines see one page. Links from an alias page go to
the pages' own paths, and a relative reference in the page (a README's `img/logo.png`) is
rewritten so it still reaches the same file. An alias is one lowercase path segment with no dot
(`readme`, `getting-started`); the build fails on one that is not, that takes a page's own path,
that names a static file or folder the site already has, or that names no page (#3513).
