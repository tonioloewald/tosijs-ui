From https://ui.tosijs.net/doc-site-system/#strict-builds-strict

#### Strict builds (`strict`)

Some things the build can see are wrong are also things a project might do on purpose, so
by default it warns and carries on. A warning in scrollback under a green build is easy to
miss — one such reached a release candidate — so a project that never does these on purpose
can say so:

```typescript:static
defineSiteConfig({ strict: true /* … */ })
```

With `strict: true` each of these fails `buildSite` (it throws `SiteMisconfiguredError`,
exported from `tosijs-ui/site`, and the previous build output is restored):

- **`bundleEntry` does not register `<tosi-doc-system>`.** Every page would stay as inert
  pre-rendered markup. Deliberate only for a headless embedding.
- **The corpus has executable fences but `bundleEntry` does not register `<tosi-example>`.**
  The code blocks would render as plain text.
- **The corpus has live `tjs` examples but `tjs-lang/browser` cannot be resolved.**
  No same-origin copy is written to `/tjs/`, so those examples load tjs-lang from a CDN at
  the version tosijs-ui pins, not the one your project has installed. Without `strict` this
  now prints a warning; before 1.16.7 it was silent.
- **The packages the editor is built from resolve two copies of `@codemirror/state` or
  `@codemirror/view`**, on a site with a `bundleEntry`. CodeMirror recognises extensions by
  identity, so every `<tosi-code>` in that bundle renders blank ("Unrecognized extension
  value in extension set" in the console) while the build and the tests pass. It usually
  arrives through an upgrade: the lockfile kept an older hoisted copy and the package manager
  nested the newer one under `node_modules/tosijs-ui/`. The warning lists both locations;
  `bun update @codemirror/state @codemirror/view` (npm: `npm dedupe`) brings them back to
  one. Without a `bundleEntry` the site ships tosijs-ui's prebuilt bundle, which the install
  cannot break, so `buildSite` says it once and never fails on it; `restampSite` does fail
  on it under `strict`, since a project that calls it built a bundle of its own. A copy of your own at the
  project root, for an editor of your own, is not reported.
- **A bundle you wrote over `/iife.js` does not register the doc system**, when you call
  [`restampSite`](#bundles--live-examples-read-this) after replacing it. That one throws from
  `restampSite`, before it writes anything, so there is no build output to restore.

- **An example has a mistake in it**: a name it never declares, an import that isn't exported, or
  in `ts` a type error. See [names and types](#names-and-types).
- **A local image cannot be bound into the ePub** (missing, outside the site, or not an ePub
  image type; see [the book](#the-book-epub--the-book-manifest)). The warning lists them.

- **A page's title or description needs writing** (see
  [the metadata lint](#titles-and-descriptions-the-metadata-lint)).

- **An in-page link points at nothing.** `[text](#some-heading)` where the page has no such
  id is a link that looks live and does nothing. The warning names the page and the anchor.
  Not checked: `#/route` and `#!…` (hash routers), `#top`, and `#example-2`, an example by its
  place on the page. An id that only exists once a script has run (a live
  example rendering its HTML, say) is reported, because the build cannot see it.

One related failure shows up in the browser, not the build. `bundleEntry` replaces the bundle
that supplied `tosijs` and `tosijs-ui` to live examples. Examples still get `tosijs` (the doc
system hands them its own copy). They get `tosijs-ui` only if your entry supplies it:

```typescript:static
import * as tosijsUi from 'tosijs-ui'
;(globalThis as any).xinjsui = tosijsUi
```

An example that imports `tosijs-ui` on a site that has not done this fails with a message
saying exactly that, and the doc-test lane reports it as a failed example.
