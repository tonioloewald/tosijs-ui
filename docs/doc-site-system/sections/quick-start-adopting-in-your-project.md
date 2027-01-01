From https://ui.tosijs.net/doc-site-system/#quick-start-adopting-in-your-project

## Quick start (adopting in your project)

> **First time?** Read **[Adopting the doc system](/adopting-the-doc-system/)** first. This
> section is the configuration; that one is the narrow path plus the four things that fail
> silently while the site still serves 200s — most of which cost a real adopter an afternoon
> each ([#144](https://github.com/tonioloewald/tosijs-ui/issues/144),
> [#145](https://github.com/tonioloewald/tosijs-ui/issues/145),
> [#146](https://github.com/tonioloewald/tosijs-ui/issues/146)).


**1. `site.config.ts`** at your repo root:

```typescript
import { defineSiteConfig } from 'tosijs-ui/site'

export default defineSiteConfig({
  name: 'my-lib',
  description: 'What my library does.',
  baseUrl: 'https://my-lib.example.com',
  host: 'github-pages', // emits .nojekyll + CNAME (domain from baseUrl)
  bundleEntry: 'demo/site.ts', // omit to use tosijs-ui's published iife.js
  navbarLinks: [
    { href: 'https://github.com/me/my-lib', label: 'github', icon: 'github' },
  ],
})
```

**2. `bin/site.ts`** — the only build file you write:

```typescript
import { buildSite, devServer } from 'tosijs-ui/site'
import config from '../site.config'

if (process.argv.includes('--build')) {
  // buildSite reports a failed build by returning false: exit 1, or CI sees a pass.
  if (!(await buildSite(config))) process.exit(1)
} else {
  await devServer(config)
}
```

> **If your build does more than `buildSite`** — e.g. you bundle your own
> hydration `iife.js` separately (needed when the bundle requires a Bun plugin,
> which `bundleEntry` can't take) — wrap the whole pipeline in one function and
> pass it to `devServer` as `{ build }`. `buildSite` begins with
> `rm -rf <outputDir>`, so any artifact your extra steps wrote is deleted on the
> first file-change rebuild; without `build`, the watcher only re-runs
> `buildSite` and never regenerates it, so `/iife.js` 404s into the SPA fallback
> and "loads as html". The server runs `build` once on start too:
>
> ```typescript
> const build = async () => {
>   if (!(await buildSite(config))) throw new Error('site build failed')
>   await buildMyIifeBundle() // re-create what buildSite's rm -rf removed
> }
> if (process.argv.includes('--build')) {
>   await build()
> } else {
>   await devServer(config, { build }) // ← builds on start, then on every change
> }
> ```

`devServer` **builds once on start** when it is watching (since 1.16.39; `DEV_NO_WATCH=1` and `{ test: true }` serve what is there; before that it served whatever the last run
left in the output dir, so a config change showed nothing until a source file changed). If your
script has just built, pass `initialBuild: false` to skip the second build. The config file
itself is not watched: the server holds the config it was started with, so restart it after
editing `site.config.ts`.

**3. scripts** in `package.json`:

```json
{
  "scripts": { "start": "bun bin/site.ts", "build": "bun bin/site.ts --build" }
}
```

**4. build-time dependencies.** The build (not your shipped library) needs a few
tools installed alongside tosijs-ui. `marked` is a peer; the rest are optional peers the
build or the dev server reports when missing (`chokidar` is what the dev server watches with):

```bash
bun add -d happy-dom marked chokidar
```

`happy-dom` powers the theme-stylesheet step (the build runs with no real DOM), and `marked`
renders markdown. If one
is absent the build fails mid-run with a `Cannot find package …` from inside
`node_modules/tosijs-ui/dist/…` — that means a build-time peer isn't installed.

Examples in `js` and `ts` need nothing more. Add `tjs-lang` if you have `tjs` ones, or use the
[import resolver](#bundle).

**5. dev-server TLS (once).** `devServer` serves over HTTPS and looks for
`tls/key.pem` + `tls/certificate.pem`; if they're missing it tells you to run:

```bash
bunx tosijs-dev-certs
```

This ships with tosijs-ui — it uses [mkcert](https://github.com/FiloSottile/mkcert)
to write a **locally-trusted** cert into `./tls/` (no browser warnings), valid
for `localhost`, `127.0.0.1`, `::1`, and your machine's `.local` name. Run it as
your normal user (it prompts for sudo itself only to install its CA); re-run to
add hostnames. Requires `mkcert` — the command prints install instructions if
it's missing.
