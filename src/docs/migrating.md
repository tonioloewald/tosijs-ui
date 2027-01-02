# Migrating from older versions

<!--{ "pin": "bottom", "parent": "Appendices", "order": 60, "description": "Breaking changes in tosijs-ui releases and what to change when you upgrade past them, from the xinjs-ui rename to the current release." }-->

Notices for releases you may be upgrading *past*. If you are starting fresh, none of
this applies — go to the [Quick Start](/) instead.

Current releases are described in [CHANGELOG.md](https://github.com/tonioloewald/tosijs-ui/blob/main/CHANGELOG.md).

## 1.23.0

For an app, two lines. For a doc site, two things to look for as well: `tjs`, and `importResolver`.

- **`createDarkTheme()` makes the browser's own controls dark too**: scrollbars, date pickers, and
  any field you haven't styled. It sets `color-scheme: dark`. If you had set that yourself, you can
  take it out; to keep them light, set `color-scheme: light` after you apply the theme. A page in an
  `<iframe>` that relied on a transparent background turns white: set `color-scheme: light` on the iframe.
- **It needs tosijs `^1.10.14`**, from December 2026: upgrade it alongside.

On a doc site, `bun start` doesn't follow a link inside a folder it watches any more. Name the file or folder it
leads to in [`watchPaths`](/doc-site-system/).

**The built-in support for tjs is gone.** That was live `tjs` examples, the `tjs` and `ajs` modes of
`<tosi-code>` with `tjsAutocomplete`, and the copy of tjs-lang that a site build put in `/tjs/`. A
`tjs` block that nothing registers is shown as code, and doesn't run. The build names the pages that have
one, and a `strict` build fails until there are none; write `tjs:static` for one that is only to be read.
tosijs-ui no longer asks for `tjs-lang`, so take it out of your `package.json` if nothing else uses it.

Most examples can be `ts`, which needs nothing installed: it is ordinary TypeScript.

**Tests in an example's comments** (`/*test 'adds up' { … }*/`) no longer run in `ts`. Put them in a
`test` block after the example. That has a scope of its own: it can check what the example shows, in
`preview`, but it can't call the example's functions.

To keep `tjs`, bring it yourself. Each page that has such an example then loads tjs-lang's compiler, about
200 kB gzipped; the build doesn't check the examples; and they can't run where your
Content-Security-Policy forbids `eval`. If you did this in 1.22, do step 2 again: `testRunner` has changed.

1. Install it: `bun add -d tjs-lang`.
2. Register it in your site's own bundle:

   ```typescript
   import { registerDialect } from 'tosijs-ui/live-example'
   import { registerEditorMode } from 'tosijs-ui/code-editor'

   registerDialect('tjs', {
     transform: async (source) => {
       const { tjs, testUtils } = await import('tjs-lang/browser')
       const made = tjs(source, { runTests: false })
       // The tests written in the source, with the helpers they use
       const testRunner =
         made.testRunner && `(() => { ${testUtils}; return ${made.testRunner} })()`
       return { ...made, testRunner }
     },
   })
   registerEditorMode('tjs', async () => {
     const { tjsEditorExtension } = await import('tjs-lang/editors/codemirror')
     return tjsEditorExtension({ typescript: true })
   })
   // Only if you show `ajs` in an editor:
   registerEditorMode('ajs', async () => {
     const { ajsEditorExtension } = await import('tjs-lang/editors/codemirror')
     return ajsEditorExtension()
   })
   ```

3. Tell the build that the examples are yours, in the site config: `dialects: ['tjs']`. An editor's
   modes need no mention there.

If these lines are in a file of their own, and your `package.json` has a `sideEffects` list, a bundler
drops a file it isn't on. Export a function from it, and call that from the entry.

A site with no `bundleEntry` uses tosijs-ui's own bundle, and needs one of its own for this. Put these lines
above the ones in step 2, in a file such as `site.ts`, and add `bundleEntry: 'site.ts'` to the site config:

```typescript
import 'tosijs-ui/doc-browser'
import * as tosijsUi from 'tosijs-ui'

Object.assign(globalThis, { xinjsui: tosijsUi })
```

Your examples then have what the root of tosijs-ui has. If one imports a part that the root leaves out,
such as `tosijs-ui/qr`, add it: `{ xinjsui: { ...tosijsUi, ...qr } }`, with `import * as qr from
'tosijs-ui/qr'` above. An example says so if its part is missing.

**`importResolver` has no service worker now.** An example's import is fetched from the CDN itself, so it
works on a first visit too, and on a site under a path. The old worker is taken out of a reader's browser
the next time they open a page. Take out `prefix`, and whatever put
`import-resolver-worker.js` in your build. If your site has a Content-Security-Policy, allow
`https://cdn.jsdelivr.net` and `https://esm.sh` in `script-src`.

**If you wrote a dialect, or test your site's examples:**

- These went with tjs: `TJS_VERSION`, `loadTjsDocs`, `loadTjsTestApi`, `loadTjsExtension`, `shapeTjsOutput`,
  `transformAvailable`, and `withScopeCapture`.
- `testRunner` brings its own helpers, apart from `expect`, as in step 2. It used to be given tjs-lang's.
- The tab with a source's own tests is called **inline tests**, and its classes are
  `inline-test-results`, `inline-test-summary`, and `inline-test-error` (they began `tjs-test-`).
- `rewriteImports()` takes the import resolver's options third (`{}` will do), where it took a prefix.

## 1.22.0

An app has little to check. A doc site has a little more.

**In an app:**

- **What a form sends.** A `<tosi-segmented>` without a `name` sends nothing; it was sent under a name
  we made up. If your server reads one, give it that `name`. A `<tosi-map>` with a `name` is sent from
  the start, as its `value`; take the `name` off one that shouldn't be.
- **Icons made with `tosijs-make-icons`.** It stops at an option it doesn't know, and at an `--input` that
  isn't there: correct the command it names. An icon's style now comes from the words in the names of
  your icon folders (`stroked`, `filled`, `color`), and no longer from the rest of the path. Run it, and
  look at what changed in the file it writes.

**In a doc site:**

- **A `strict` build can fail on an example that ran.** Its names and types are checked. The message has
  the file and line: declare the variable, or import what is really exported. For an example that is wrong on
  purpose, put `// @ts-expect-error` on the line above. `checkExamples: { types: false }` in the site
  config turns the check off.
- **A doc test with `toEqual` can fail that passed**, on a Map, Set, Date, RegExp, Error, or element. Any
  two of a kind were equal; now they are compared. Correct what the test expects.

**Before 1.23, if you have `tjs` examples:** see [the next section up](#1230). What it says to do works in
1.22 too.

## 1.21.0

- **The `xin*` and `Xin*` names are gone.** All 33 warned in 1.20.0. Write `tosi` for `xin` and
  `Tosi` for `Xin`: `xinSelect` is `tosiSelect`, `XinMenu` is `TosiMenu`. One is different:
  `XinWord` is `RichText`. To find them, search your code for `xin[A-Z]` and `Xin[A-Z]`. Names
  tosijs exports, such as `XinStyleSheet`, are tosijs's own and still work, and so do the CDN
  globals `xinjs` and `xinjsui`.
- **`liveTheme`, `enableLiveTheme` and `disableLiveTheme` are gone.** Build a theme from your
  colours and apply it, again whenever one changes: `applyTheme(createTheme(colors))`, or
  `createDarkTheme(colors)` in dark mode. See [theme](/theme/).
- **`<tosi-crud>` doesn't save a record that doesn't fit your `schema`**, from the button or from
  `save()`, which rejects. If your store fills in a key the schema lists as `required` (other than
  the id), take it out of `required`, or nobody can save a new record. With no `schema`, or no
  validator registered, nothing is refused.
- **`<tosi-crud>` asks before it drops unsaved edits** when New, another row, or Back leaves the
  record, and its Close button says Discard while there are some. If your app hides that button,
  set `no-unsaved-prompt`. A reload, a closed tab or a link to another page doesn't ask.
- **With hash routing, a change to the hash's query alone doesn't rebuild the route.** From
  `#/people?tab=a` to `#/people?tab=b` the component stays, as it always has for a change made by
  [`hashState`](/hash-state/) itself. A component that read the query once, when it was built, now has to
  observe it: `hashState().observe(…)`.
- **Bun macros are off in the site's bundles** (`bundleEntry`, `libraryBundle`). An import
  `with { type: 'macro' }` fails the build.
- **A `--tosi-icon-*` size or stroke set on `:root` or a container reaches `<tosi-icon>`** as well
  as bare icons. Check any page that set one meaning only the bare icons.

## 1.20.0

1.20.0 removes and renames a few things, and starts the countdown on the old names. In order of
how likely they are to reach you:

- **Every `xin*` / `Xin*` name tosijs-ui exports now warns.** `xinSelect`, `XinMenu`, `xinTabs`
  and the other 30 log one line the first time they are used, naming the `tosi*` replacement,
  and keep working: call them, construct them, extend them, test `instanceof` against them. One
  thing changed: a class alias is no longer `===` its replacement (`XinForm !== TosiForm`), since
  it is now a wrapper that warns. **1.21.0 removed them** (see above). (The `<xin-*>` tags went in 1.3.0; see below.)
- **`liveTheme`, `enableLiveTheme` and `disableLiveTheme` warn too**, and 1.21.0 removed them.
- **`<tosi-tabs>`: `onCloseTab` is gone.** Set `handleCloseTab`, which it forwarded to. Code that
  still sets `tabs.onCloseTab = fn` is no longer called when a tab closes, so a close confirmation
  written that way stops working, with no warning.
- **`<tosi-crud>`: deleting the selected record is `deleteRecord()`.** It was `remove()`, which
  overrode the DOM's `Element.remove()`, so `crud.remove()` deleted a record and left the element
  in the page. `remove()` now takes the element out of the page, as it does for every element.
- **`createDocBrowser()` defaults to `routing: 'memory'`.** It defaulted to `'query'`. A
  memory-routed browser leaves the page alone, which is more than the URL: it never reads or
  writes the URL or history (back and forward do nothing), sets no `window.__docTestResults`,
  starts no background test runner, puts no `role="main"` on its content, and never adopts
  pre-rendered content. **A browser that is the whole page passes `routing: 'query'`** (or
  `'path'`), or it loses all five; CI that awaits `window.__docTestResults` would wait forever.
  `<tosi-doc-system>` and the static doc site name their mode, so they are unaffected.
- **`tosijs-ui/doc-system/site/*` no longer resolves.** The `./*` wildcard used to make every
  dev-server internal importable. Import from `tosijs-ui/site`, which is the API; if something
  you need is only reachable through the old path, file an issue.

## 1.19.0

`tosiThemeEditor` and `TosiThemeEditor` are no longer exported from `tosijs-ui`. Import them from
`tosijs-ui/theme-editor`. The CDN global `xinjsui` still has them.

## tosijs `^1.10.9` — 1.16.21

tosijs-ui now needs **tosijs `^1.10.9`**; upgrade it alongside. `<tosi-table>` relies on that
release to keep a row in place when its detail opens or closes. On an older tosijs the row
jumps, with nothing in the console to say why. `dist/iife.js` already includes 1.10.9.

## `iconSvg()` throws for a name it cannot draw as one SVG — 1.16.19

A stack (`tosi$hat`), a composition rule (`unLock`, `spin90Loader`), a style suffix other
than rotation or flip (`check50o`), a redirect to a missing icon, or a redirect cycle used to
return `undefined`. Each now **throws**, naming the problem. A name nothing would draw still
returns `undefined`. Code that relied on `undefined` for those names should catch, or draw them
with `icons.<name>()` where there is a DOM.

## `tjs` examples compile with tjs-lang 0.14 — 1.16.17

Sites that load tjs-lang from the CDN (no copy of their own installed) now get
**0.14.0-rc.5**. It refuses some code 0.13 accepted, among others `||` in a type (a union is
`|`), `unsafe var` and `unsafe eval`; tjs-lang's
[changelog](https://github.com/tonioloewald/tjs-lang/blob/main/CHANGELOG.md) lists them. Fix
the example. A tjs-lang installed in your project goes with your pages, and they prefer it to the CDN.

## `<tosi-md>` sanitizes by default — 1.16.0

A `<tosi-md>` with no `sanitize` attribute now strips executable content from the rendered
markdown, and **unwraps custom elements** (their content stays, the element goes). 1.15.3 logged a
console warning announcing this.

- **Markdown you control** (your own docs, posts you wrote) that embeds HTML such as a `<form>`,
  `<iframe>`, `<style>` or `<script>`: set `sanitize="off"` on that element to keep the old
  behaviour.
- **Markdown that embeds your own display components** (`<tosi-icon>`, a tag chip): keep
  sanitizing and allow them by name, `allowed-elements="tosi-icon tosi-tag"`.
- **Markdown from anyone else** (comments, issue bodies, API data): leave it sanitized. That is
  the point of the change: unsanitized, such text can run script in your page.

`tosi-md`, `tosi-example` and `tosi-doc-system` can't be allowed; they render raw HTML or run code.

## tosijs 1.10: components are typed from their attributes — 1.16.0

tosijs-ui now needs **tosijs `^1.10.3`**; upgrade it alongside. Nothing changes at runtime. What
changes is what TypeScript knows about a component instance:

```typescript
const rating = tosiRating()
rating.max        // number — was unknown to TypeScript on tosijs 1.9
rating.maxx       // now a type error (a typo)
rating.readonly = 'yes' // now a type error (wrong type)
```

So TypeScript code that read or wrote a property a component does not have, or with the wrong
type, stops compiling. That is the point: those were bugs the old typing hid. (Our own
migration found one: filter-builder read a `selectedIndex` that `<tosi-select>` never had, and
returned an empty string every time.)

**Your own components** built on tosijs `Component` get the same benefit by moving
`static initAttributes` into the class header, as tosijs's migration notes describe:

```typescript
// before
class MyWidget extends Component<MyParts> {
  static initAttributes = { size: 3, label: '' }
}
// after
class MyWidget extends withAttributes({ size: 3, label: '' })<MyParts> {}
```

Element-creator arguments are not typed by this: `tosiRating({ maxx: 1 })` still compiles.

## The doc-system cluster moved off the root barrel — 1.14.0

If you import `<tosi-code>`, the doc browser, `<tosi-doc-system>` or `<tosi-example>` from the
package root, change the import. Everything else is unaffected.

```typescript
// before
import { tosiCode, createDocBrowser } from 'tosijs-ui'

// after — the same things, by subpath
import { tosiCode } from 'tosijs-ui/code-editor'
import { createDocBrowser } from 'tosijs-ui/doc-browser'
```

**This one can fail at RUNTIME rather than at build time.** A bare `import 'tosijs-ui'` used to
register `<tosi-code>`, `<tosi-doc-system>` and `<tosi-example>` as a side effect; it no longer
does, so a page using those tags renders nothing and the console says only that an unknown
element was not upgraded. If a custom element stopped appearing after this upgrade, this is why.

Why: those four modules pull CodeMirror and tjs-lang, and because the package has no
`sideEffects` field (correctly — `elementCreator()` registers elements at import time, so a
blanket `sideEffects: false` would tree-shake a bare import down to zero registrations) a
bundler had to treat them as reachable from *any* import of the barrel. Measured on a real
15 MB app bundle: **1.35 MB / 8.9% saved**. The doc site and CDN `<script>` users are
unaffected — the IIFE imports all four explicitly.

## Validation is supplied, not imported — 1.11.0

If you use `<tosi-schema-form>`, `<tosi-crud>` or an editable `<tosi-table>` **from ESM**, add
one line. Nothing else changes, and nothing breaks silently — a form with no validator warns
in the console and reports `validationAvailable === false`.

```js:static
import { setSchemaValidator } from 'tosijs-ui'
import { validate, inferSchema, unenforcedKeywords } from 'tosijs-schema' // ^1.8.0

setSchemaValidator({ validate, inferSchema, unenforcedKeywords })
```

**Pass all three.** `unenforcedKeywords` is what lets a field ask the validator *"do you
actually check this keyword?"* — omit it and the form falls back to a list frozen at
tosijs-schema 1.7.0 and labels every `oneOf` and `exclusiveMinimum` field "not validated"
while it is being validated.

Nothing to do if you load the CDN `<script>` build or use `tosijs-ui/site` — both register it
themselves.

**Why it changed.** A bare `import('tosijs-schema')` in shipped code is either resolved by
your bundler — which fails the build for anyone who did not install it, including people using
only `<tosi-table>` — or left external, which cannot resolve in a browser and kills validation
for everyone. Both were measured; there is no third option. Asking for two functions instead
of a package also means anything can supply them: an Ajv wrapper, a house validator, a stub.

## `tjs-lang` peer moves to `^0.13.1` — 1.11.0

Only affects you if you have `tjs-lang` installed (it is an optional peer, for live examples
and `.tjs` sources). `^0.12.0` could not reach 0.13.x — caret pins the minor on `0.x` — so an
adopter on current tjs-lang hit a hard `ERESOLVE`.

**0.12.0 is deprecated on npm**, and the deprecation names this exact combination: *"tosijs-schema
>=1.5.0 breaks the battery atoms' output validation in these versions. Upgrade to 0.13.1."*
Since 1.11.0 also floors `tosijs-schema` at `^1.8.0`, staying on 0.12.0 is the pairing the
upstream author deprecated it over.

## Edit links are shorter and shorter-lived — 1.11.0

Only affects `tosijs-ui/site` users running the `tosijs-tunnel` bin. The token is now **7 Crockford
base32 characters** instead of 22, and `linkTtlMinutes` defaults to **5** rather than 15. A
link minted by an older dev server is not redeemable by a newer one; both live in memory, so
this only matters across a restart mid-session.

The token is case-insensitive and forgives the lookalikes — `I`/`L` read as `1`, `O` as `0`,
hyphens ignored — because it is meant to be read off one screen and typed on another.

**Changed again in 1.14.0:** the token is now eight letters with no digits. See
[the token is eight letters](/doc-site-system/#the-token-is-eight-letters-and-you-can-type-it).

## `Cannot find module` under Node — fixed in 1.9.1

If an import of `tosijs-ui` (any entry point) fails under **Node** with something like:

```text
Cannot find module '.../dist/doc-system/site/site-config'
imported from '.../dist/doc-system/site/index.js'
```

you are on **1.9.0 or earlier**. Upgrade to **1.9.1**; there is no workaround on the older
versions and no code change needed on yours.

Shipped `dist/` used extensionless relative imports (`from './site-config'`). Bun resolves
those; Node ESM does not — it requires the extension. So the package worked perfectly
under bun and failed on the very first import under Node, on every entry point, going back
well before 1.8.0.

**Not deprecated, deliberately.** The failure is loud and immediate — it stops your build
on the first import, so nobody is quietly running broken code. A deprecation warning would
only nag the bun users for whom every version worked. If you are pinned to an older line
and need this backported, open an issue; it is a mechanical change.

Worth knowing while you are here, because the error messages name symptoms rather than
causes:

| entry point | runtime it needs |
| --- | --- |
| `tosijs-ui/site` | **bun** — it shells out, builds and spawns. Under Node: `Cannot find package 'bun'` |
| `tosijs-ui`, `tosijs-ui/<component>` | a **browser** or a bundler targeting one. Under bare Node: `HTMLElement is not defined` |
| `tosijs-ui/icon-svg` | anything — deliberately DOM-free, which is why it exists |

Those three are unchanged in 1.9.1 and are not bugs; only the module *resolution* was.

## ⚠️ Breaking change in 1.7.0 — `<tosi-code>` (ACE → CodeMirror 6)

**1.7.0 is a breaking release shipping under a minor version, deliberately.** `<tosi-code>`
moved from ACE to CodeMirror 6. `value`, `mode`, the `change` event, `disabled`, and
`undo`/`redo` are unchanged; the ACE-era **`theme`** and **`options`** props are **removed**: setting
one warns once and does nothing. Dark mode is now automatic (`body.darkmode`) and styling comes from `--code-bg` /
`--text-color`. The `2.0` name is reserved for the tjs-native tosijs port, so this ships as
1.7.0 — **pin `tosijs-ui@1.6` to defer.** Full detail and rationale in
[CHANGELOG.md](https://github.com/tonioloewald/tosijs-ui/blob/main/CHANGELOG.md).

## Migrating to v1.3.0

v1.3.0 completes the rename from `xinjs-ui` to `tosijs-ui`. All custom element
tags now use the `tosi-` prefix and all exports use `Tosi*`/`tosi*` names.

### Breaking changes

- **Custom element tags** have changed from `<xin-*>` to `<tosi-*>`.
  For example: `<xin-select>` is now `<tosi-select>`, `<xin-icon>` is now
  `<tosi-icon>`, `<xin-example>` is now `<tosi-example>`, etc.
- **CSS selectors** targeting old tag names (e.g. `xin-select { ... }`) must
  be updated.
- **CSS custom properties** in component `styleSpec` objects retain `--xin-*`
  fallbacks for backward compatibility, but new code should use `--tosi-*`.

### The old exports went in 1.21.0

The `xin*` / `Xin*` JavaScript exports (`xinSelect`, `xinTabs`, `xinTable`, etc.) worked through
1.20, warning from 1.20.0. **1.21.0 removed them** (see 1.21.0 above).

### Migration checklist

1. Search your HTML for `<xin-` and replace with `<tosi-`
2. Search your CSS for `xin-` selectors and update to `tosi-`
3. Search your JS/TS for `xinSelect`, `xinTabs`, etc. and switch to `tosiSelect`, `tosiTabs`, etc.
4. Search for `--xin-` CSS variable overrides and switch to `--tosi-`
