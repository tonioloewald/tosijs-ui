From https://ui.tosijs.net/doc-site-system/#bundles--live-examples-read-this

## Bundles & live examples (read this)

The static pages are inert HTML until a JS bundle loads and registers the
custom elements (and powers live `js`/`test` examples). You pick one of two
modes:

- **`bundleEntry` — bring your own (recommended for any project with custom
  components).** The build bundles your entrypoint to IIFE and pages load it.
  **Your entrypoint must import everything your pages and live examples
  reference**, and expose any custom modules to live examples by setting each
  `<tosi-doc-system>`'s `context` property (live examples resolve
  `import { x } from 'my-lib'` against `context['my-lib']`):

  ```typescript
  // demo/site.ts
  // REQUIRED — this is what defines <tosi-doc-system>. The package ROOT
  // (`import 'tosijs-ui'`) does NOT: the root barrel deliberately excludes the
  // doc-system cluster (#133), so it registers your buttons and leaves the doc
  // system undefined — a site that serves 200s and shows nothing.
  import 'tosijs-ui/doc-browser'
  import 'tosijs-ui/live-example' // only if your docs have executable fences
  import * as mylib from '../src/index' // your own components/exports

  // Expose your library to live examples. tosijs / tosijs-ui are provided by
  // default (from the IIFE globals); add your own here.
  for (const el of document.querySelectorAll('tosi-doc-system')) {
    ;(el as any).context = { 'my-lib': mylib }
  }
  ```

  **Where it lands.** The bundle and its sourcemap are written into your **site output**
  (`outputDir`, default `docs/`), so the map sits beside the script it describes and a
  browser can load it.

  Set `bundleOutDir` only when the bundle is itself a _published_ artifact — tosijs-ui does,
  because `dist/iife.js` is the CDN `<script>` target consumers reach via unpkg/jsdelivr.
  When set, the `.js` is also copied into the site output, so pages load it either way.

  > Before 1.9.9 the bundle was written into `dist/` unconditionally — the same directory
  > `emitLibrary` / `libraryTsconfig` use for your **library** — and only the `.js` was
  > copied out. The sourcemap stayed behind in a tree you publish and commit but never
  > serve, unreachable by any consumer. One adopter accumulated `iife.js.map` at **65 MiB
  > across 216 packed blobs, about 35% of the repository's entire packed blob store**, for a
  > file nothing could load ([#69](https://github.com/tonioloewald/tosijs-ui/issues/69)). If
  > you have that history, `git rm --cached dist/iife.js dist/iife.js.map` and gitignore
  > them; new builds will not put them back.

  Without the `import` your custom elements won't upgrade; without the
  `context` entry, `import … from 'my-lib'` in a live example won't resolve.

- **`scriptUrl` fallback — use a prebuilt bundle.** Omit `bundleEntry` and
  pages load `scriptUrl` (default `/iife.js`, i.e. tosijs-ui's published
  bundle). Good for a pure docs site with no custom elements of its own.

**Replacing the bundle after `buildSite`: call `restampSite`.** This is for a site with
**no** `bundleEntry`. Some projects have to build the hydration bundle themselves (one that
aliases a package to its own working source, say, which a `bundleEntry` path cannot express)
and overwrite `/iife.js` once `buildSite` has finished. Two things are then out of date, and
neither says so:

- every page's `iife.js?v=<hash>` was computed from the file `buildSite` wrote, so the stamp
  only moves when tosijs-ui does, and a returning visitor runs the cached bundle against new
  pages;
- nothing has checked that _your_ file registers `<tosi-doc-system>`. A green build, every
  page served, and no header, no nav, no live examples and no doc tests.

```typescript:static
import { buildSite, restampSite } from 'tosijs-ui/site'

if (!(await buildSite(config))) process.exit(1)
await buildMyDocsBundle() // writes <outputDir>/iife.js
await restampSite(config) // checks the file that is served, then re-stamps every page
```

`restampSite` hashes the same assets `buildSite` does, applies the registration checks
listed under [`strict`](#strict-builds-strict) to the file that is actually served, and
rewrites the stamp on the script and the stylesheet in every page. It returns
`{ stamp, previous, pages, changed }`. Run it after every build, watch rebuilds included.

It **throws**, and writes nothing, when:

- no page loads `scriptUrl` with a stamp (a restamp that quietly did nothing is the failure
  it exists to prevent);
- the site has a `bundleEntry`: its pages hydrate from a hash-named bundle and never load
  `scriptUrl`, so there is nothing to replace;
- it cannot read the corpus (`docsJson`), since it could not then tell whether the bundle
  needs `<tosi-example>`. Pass the config `buildSite` was given;
- `strict` is set and the bundle fails a registration check. **The pages are left as the
  build wrote them; nothing is restored**, because nothing was changed. Without `strict` it
  warns and re-stamps.

**Heads-up — IIFE bundle limits.** The bundle is a classic `<script>` (IIFE), so:

- **`import.meta` is illegal** in it — if an isomorphic dep references
  `import.meta.url` in a branch the bundler can't drop, the page dies with a
  `SyntaxError`. Mark that dep external (+ an importmap) or use a browser-only entry.
- **`bundleExternals` are a dynamic `require()` shim** that throws at runtime
  (`Dynamic require of … is not supported`). Load externals via `import()`
  (kept async) or an importmap — never a static top-level import.

The build warns about both, but they fail at page-load, not build-time.
