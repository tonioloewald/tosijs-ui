From https://ui.tosijs.net/doc-site-system/#nothing-the-dev-server-serves-is-cacheable

#### Nothing the dev server serves is cacheable

Every page, script, stylesheet and asset it serves carries `Cache-Control: no-store`. Not yet
every API response does: the source endpoint and some refusals don't. That is not paranoia — sending no
`Cache-Control` is not neutral, because a browser is free to invent a freshness lifetime when
you decline to state one, and Safari is the most willing to. The failure mode is a dev server
that rebuilds correctly while the browser keeps showing the previous build, which presents as
"my fix did not work" and is only escaped by emptying the cache by hand.

It applies to the **dev server only**. The built site in `docs/` carries no such header — that
is a static site for a real host, and telling a CDN never to store it would be actively wrong.

> If a page looks stale anyway, the other suspect is the **server**, not the browser: a running
> dev server keeps executing the code it loaded at launch, so a change to the server itself
> needs a restart, not a reload.
