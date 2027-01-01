From https://ui.tosijs.net/doc-site-system/#the-404-page

#### The 404 page

The build writes `404.html`, which GitHub Pages, Netlify and Firebase serve, with status 404,
for any path the site does not have. It is the home page, site chrome and all, with a note at
the top: "404: there's nothing at /gide/. Did you mean /guide/? Here's the home page instead."
The suggestion appears when a page's path is close to the one asked for. The page hydrates like
any other, its nav lists every page, and the note goes with the first navigation. This is how
tosijs-platform sites answer a bad URL too.

Hosts serve it at whatever URL was asked for, so it carries a `<base>` at the site root
(`basePath` applied), and every reference in it resolves from there however deep the missing
path is. It is `noindex` and has no canonical link. A site's own `404.html`, in its static
files, wins.
