From https://ui.tosijs.net/doc-site-system/#share-images

#### Share images

The image a link to a page unfurls with (`og:image`, `twitter:image`) is, in order: the page's
own `image` metadata; its card at `/og/<slug>.webp` (or `.png`/`.jpg`; the home page's is
`/og/index.webp`) when your static files have one; the site's `ogImage`; and the home page's
card. A local image also gets `og:image:width`/`height`, read from its header, so an unfurler
can lay the card out before fetching it; every image gets an alt of the page's title.

Cards are files like any other static asset, so make them however you like. In this repository
`bun run og` screenshots each page's first live example into a 1200×630 card in
`demo/static/og/`. It makes cards only where one shows something the title doesn't: the home
page, and each page with a live example and no `image` of its own. Every other page shares the
home page's card.
