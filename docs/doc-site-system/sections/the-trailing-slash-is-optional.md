From https://ui.tosijs.net/doc-site-system/#the-trailing-slash-is-optional

#### The trailing slash is optional

Every page except the root is written a second time as `/{slug}.html` (an alias too, as
`/{alias}.html`), with its references written for `/slug` with no slash. Hosts answer `/slug`
by redirecting to `/slug/`. A browser follows the redirect, but a client that does not, which
is often an agent's URL fetcher, gets a "moved" stub instead of the page. A host that resolves
an extensionless path to its `.html` file answers `/slug` with the page itself: GitHub Pages,
Netlify, Cloudflare Pages, and Firebase Hosting with `"cleanUrls": true` in `firebase.json`.
The dev server does the same. The copy's canonical link is `/slug/`, so search engines see one
page.

If the site already has a file at `/{slug}.html`, the build leaves it alone, writes no copy,
and lists the page in a warning.
