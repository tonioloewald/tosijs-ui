/*
Build configuration for the static doc-system site.

A project drops a `tosijs-site.config.ts` at its root that does
`export default defineSiteConfig({ ... })`; the build (bin/dev.ts) imports it and
feeds it to the generator. This is the single place a consuming repo (tosijs-ui,
tosijs-3d, ...) configures branding, links, theme, SEO defaults, and build paths —
the seam that makes the build system reusable.

Imports here are type-only so this module stays free of runtime/DOM dependencies
(it is loaded by the build, which has no DOM).
*/

import type { LibraryBundle } from './library-bundle.js'
import type { ProjectLinks, LinkItem } from '../../doc-browser.js'
import type { DocSystemTheme } from '../doc-system-styles.js'
import type { Doc } from './docs.js'
import type { PreflightMode } from './preflight.js'
import type { AuditConfig } from './audit-guard.js'
import type { EditableDataOptions } from './data-store.js'
import type { BookManifest } from '../book-manifest.js'
import type { AccessibilityMode } from '../render.js'
import type { AltTextHook } from './alt-text.js'
import type { ExampleTab, ExampleView } from '../example-policy.js'

export type SiteHost = 'github-pages' | 'firebase' | 'static'

/** Resolved paths handed to a `libraryBuild` override (see SiteConfig). */
export interface LibraryBuildContext {
  /** absolute path to the `dist` output dir the artifacts must land in */
  dist: string
  /** project root the build runs from */
  root: string
  /** the configured `libraryTsconfig`, if any (so the override can still run tsc) */
  tsconfig?: string
}

export interface SiteConfig {
  // ── Identity & SEO ────────────────────────────────────────────────────────
  /** project / brand name — header, <title> suffix, og:site_name */
  name: string
  /** one-line site description — home-page meta + structured data */
  description?: string
  /** absolute site origin for canonical/og URLs, e.g. https://ui.tosijs.net */
  baseUrl?: string
  /** <html lang>, default 'en' */
  lang?: string
  /** favicon href, default /favicon.svg */
  favicon?: string
  /**
   * Default social/share image (og:image). A page's own `image` metadata wins, then its card
   * at `/og/<slug>.webp|png|jpg` when the static files have one; with no `ogImage`, a page
   * with neither falls back to the home page's card, `/og/index.*`.
   */
  ogImage?: string
  /** extra raw lines injected into every <head> (analytics, verification, etc.) */
  headExtra?: string

  // ── Branding & chrome ─────────────────────────────────────────────────────
  /** logo + view-source links (createDocBrowser projectLinks) */
  projectLinks?: ProjectLinks
  /**
   * Brand mark shown left of the site title in the header. One of: the name of a
   * known icon (from `tosijs-ui`'s `icons`, e.g. `'tosiUi'`), an image URL / path
   * / `data:` URI, or a raw inline `<svg …>…</svg>` string. A relative image path
   * (`'favicon.svg'`) names a file at the site root and works on every page. Omit to fall back to
   * the tosijs-ui logo when `projectLinks.tosijs` is set, or to no mark otherwise.
   * Size/spacing are CSS-tunable via `--tosi-logo-mark-size` (default 32px) and
   * `--tosi-logo-mark-gap` (default 10px) on the `.logo-mark` element.
   */
  logo?: string
  /** header-bar icon links */
  navbarLinks?: LinkItem[]
  /** base theme colors — most of the palette is derived from `accent` */
  theme?: DocSystemTheme
  /**
   * A theme saved by the theme editor: a JSON file (e.g. `tosijs-theme.json`), relative to the
   * project root. The build writes it into the site's stylesheet, so a page shows the theme on
   * first paint, and in an editing session the settings menu offers "Theme Editor…", which
   * saves back to this file. Its base colours start from `theme`. It need not exist yet.
   *
   * `DEV_THEME_FILE=path.json` makes the dev server read and save it at another path (a test
   * lane's scratch file) without changing what the build writes.
   */
  themeFile?: string
  /**
   * Offer the theme presets (Original, Glass, Material) in the settings menu's Style submenu.
   * Their CSS goes into the site's stylesheet, and a reader's choice applies before first paint.
   */
  themePresets?: boolean
  /** translation table (TSV) powering the settings menu's language picker */
  localizedStrings?: string

  // ── Doc sources ───────────────────────────────────────────────────────────
  /**
   * doc-extraction source paths (dirs scanned for tosijs doc-comment blocks,
   * plus `.md` files). Default ['src', 'README.md']. Include root markdown
   * files explicitly, e.g. ['src', 'README.md', 'Building-Apps.md'].
   */
  docPaths?: string[]
  /**
   * The page served at the site root (`/`), by slug or filename, e.g. `home: 'host'` for a
   * site that is an app. Default: README. README then has its own page at `/readme/`, and
   * the nav, canonical links, sitemap, llms.txt and books follow. The build fails if it
   * names no page. A doc can also claim the root itself with `{"home": true}`.
   */
  home?: string
  /**
   * Extra paths a page is served at, as `{ alias: slug }`; `''` is the root page. With
   * `aliases: { readme: '' }` the README (the root page) is also written to `/readme/`, with its
   * stylesheet, bundle and `docs.json` references computed for that depth, and the browser
   * opens it as the README. Each alias page's canonical link names the page's own path, and
   * aliases stay out of the sitemap and the nav; relative references in the page are rewritten
   * to reach the same files. An alias is one lowercase path segment with no dot; the build fails
   * on one that is not, that takes a page's own path or a static folder's, or that names no page.
   */
  aliases?: Record<string, string>
  /**
   * The hint in the header's search field. Default `'Search'`. It is localized like the rest
   * of the doc system's own text, so a site with translations can translate it.
   */
  searchPlaceholder?: string
  /**
   * Opt in to building to WCAG 2.2 AA, as far as a build can (#3521). Off by default. With
   * `'wcag22-aa'`:
   * - an image alone in its paragraph, followed by an italic-only paragraph, renders as a
   *   `<figure>` with that text as its `<figcaption>` (site, print and ePub);
   * - every page has exactly one `<h1>`, its title: a page with no `#` heading gets one, a later
   *   `#` becomes `##`, and the rest shift so the first level below the title is `##`;
   * - the build reports what it cannot fix (an image with no alt text and no caption, a
   *   skipped heading level, a link named "here"), and fails on it under `strict`.
   */
  accessibility?: AccessibilityMode
  /**
   * With `accessibility` on, asked for a text alternative for each markdown image that has no
   * alt text and no caption (#3521). Return the text, or nothing to leave the image reported.
   * The answer goes into the built site, `docs.json` and the ePub, never into a source file.
   * It is called on every build, watch rebuilds included, so cache anything expensive (a
   * vision model) by `src`.
   */
  altText?: AltTextHook
  /**
   * Directories to skip while scanning `docPaths` — by basename (skipped wherever it
   * appears) or by path (skipped only at that location). Added to the built-in
   * `node_modules` / `dist` / `build` / output-dir set, never replacing it.
   *
   * **`docs/reviews` is excluded by default** (tosijs-ui#153). A `docPaths: ['docs']` took
   * the directory wholesale and published 13 internal pre-release review reports as public
   * pages — including ones whose verdict is BLOCK and which name an adopter. Nothing failed;
   * the discovery mode was reading the output file list after a successful build. This
   * ecosystem's own practices doc tells you to put review reports in `reviews/`, so the safe
   * thing is now the default rather than the informed choice.
   *
   * To publish a directory called `reviews` deliberately, name it in `docPaths` — the
   * basename exclusion is skipped for paths you ask for by name, and applies only to
   * directories found while walking. When a default exclusion does withhold files, the build
   * prints the directory, the count, and how to publish it.
   */
  ignoreDocPaths?: string[]
  /**
   * Directory where the build writes auto-created section ("parent") docs, once,
   * so authors can add intro prose + metadata. A section's `<!-- toc -->` list
   * of its children is filled in the built corpus only, never written into the
   * source file (#3733). Default
   * 'src/docs'. Must sit inside a scanned docPath so the section docs are
   * extracted into the corpus.
   */
  sectionsDir?: string
  /**
   * Path to the intermediate doc corpus the build extracts to and re-reads
   * during a build. Default 'demo/docs.json'. Its directory is created if
   * missing, so a project without a demo/ folder still builds.
   */
  docsJson?: string

  // ── Bundle (the JS that hydrates the static pages) ────────────────────────
  /**
   * Path to YOUR bundle entrypoint. If set, the build bundles it (IIFE) and pages load it
   * **INSTEAD OF** tosijs-ui's own bundle — it REPLACES, it does not extend.
   *
   * **Your entry MUST therefore register the doc system itself:**
   *
   * ```ts
   * import 'tosijs-ui/doc-browser'   // <tosi-doc-system> — the whole site UI
   * import 'tosijs-ui/live-example'  // <tosi-example> — only if you use live examples
   * import './src/index'             // your own components
   * ```
   *
   * Omit those and every page renders its prerendered markup with **no header, no nav, no
   * menu and no live examples** — silently. There is no console error, no build warning and
   * no 404: `<tosi-doc-system>` is right there in the HTML, inert, because nothing ever
   * defined it. Your own elements register fine, which makes the bundle look healthy
   * (tosijs-ui#145). The build now warns when it can tell, but the warning is a safety net,
   * not the contract.
   *
   * Importing the package ROOT (`import 'tosijs-ui'`) does **NOT** cover this. The root
   * barrel deliberately excludes the doc-system cluster (tosijs-ui#133 — it was 77% of the
   * barrel's weight, landing on every app that imported a button), so it registers your
   * buttons and leaves `<tosi-doc-system>` undefined. Use the subpaths above.
   *
   * If omitted, pages fall back to `scriptUrl` (tosijs-ui's published iife.js), which
   * already contains the doc system.
   */
  /*
  `bundleEntry` MUST stay immediately under its own JSDoc.

  `liveExamples` was inserted between them, which silently detached the block above from the
  field it documents: TypeScript attaches a doc comment to the declaration that FOLLOWS it, so
  the emitted `site-config.d.ts` shipped `bundleEntry?: string;` with no comment at all. What
  it lost is the #145 warning — the one that explains why omitting the doc-system import gives
  you a site that serves 200s and shows nothing. Guarded by a test in `site-config.test.ts`.
  */
  bundleEntry?: string
  /**
   * What the site is, for search engines' structured data (#3565). `'documentation'`
   * (default): each page is a `TechArticle` of the `WebSite`. `'book'`: each page is a
   * `Chapter` of a `Book` (authored by `epub.author` unless the page names its own), numbered
   * in reading order, and links the previous and next page with `<link rel="prev/next">`.
   */
  kind?: 'documentation' | 'book'
  /**
   * Whether fenced code runs by default (tosijs-ui#140).
   *
   * - `'auto'` (default) — the six executable languages (`js`, `ts`, `tjs`, `html`, `css`,
   *   `test`) become live examples. Correct for a component library, and unchanged from
   *   every release before 1.15.
   * - `'opt-in'` — nothing runs unless its fence asks: ` ```js:inline `, `:iframe`, `:ide`.
   *
   * Set `'opt-in'` for a prose or book site, where code is overwhelmingly illustration.
   * `html` and `css` are the ones that bite: a fence showing how to style the component in
   * YOUR app is injected as a page-wide stylesheet, and a fence showing the markup something
   * compiles to renders as an unstyled demo. Neither fails the build.
   *
   * - `'no-code'` (1.17.0, #246) — only `html` and `css` run; `js`, `ts`, `tjs`, a dialect
   *   and `test` fences are shown as highlighted code. For a site whose host serves it under a
   *   Content Security Policy without `'unsafe-eval'`: no example constructs a `Function`, so
   *   none trips the policy. Examples default to the `html` and `css` tabs (and `chat` when the
   *   page registers one with `setExampleHooks`), and have no Console.
   *
   * Per-fence, ` ```js:static ` opts a single block out under any policy.
   */
  liveExamples?: 'auto' | 'opt-in' | 'no-code'
  /**
   * The tabs an example's code panel shows (1.17.0, #246), from `'js'` (the source block, with
   * its dialect's generated-JS and Docs tabs), `'html'`, `'css'`, `'test'` (DOM tests),
   * `'console'` and `'chat'`. Default: all of them, or `['html', 'css', 'chat']` under
   * `liveExamples: 'no-code'`. One example overrides it with the fence option
   * `{"tabs": ["html"]}`. A hidden tab's block still runs; it just can't be edited.
   */
  exampleTabs?: ExampleTab[]
  /**
   * The view every live example opens in (1.17.4, #252): `'code'` puts the preview beside its
   * code, `'console'` the console beside the code. Default `'preview'`, the example alone. For
   * a book whose small examples should show their code: set it once here instead of
   * `{"view": "code"}` on every fence. A page overrides it with `exampleView` in its metadata,
   * and one example with the fence option `{"view": "preview"}`.
   */
  exampleView?: ExampleView
  /**
   * Run script examples from same-origin modules (1.17.0, #245), for a site served under a
   * Content Security Policy without `'unsafe-eval'` (`script-src 'self'`).
   *
   * The build already compiles every example to check it; with this it also writes each one
   * to `<outputDir>/_examples/<hash>.js`, and the page runs an example by importing its module
   * instead of compiling its source. Needs `checkExamples` (the default), which produces them.
   *
   * What still compiles, and so still needs `'unsafe-eval'`: an example once a reader EDITS it,
   * the Console tab's REPL, `test` blocks (off on a deployed site), and `:iframe` / `:ide`
   * examples. Under such a policy an edited example says why it cannot run. A site with no
   * script examples at all wants `liveExamples: 'no-code'` instead.
   */
  exampleModules?: boolean
  /**
   * Give live examples a Console tab: what the example logs, and a REPL in its scope (default
   * `true`; a tab since 1.16.4, a panel under the preview in 1.16.2–1.16.3). `false` turns it off site-wide;
   * logs still reach the browser's devtools. One example opts out with the fence option
   * `{"console": false}`.
   */
  exampleConsole?: boolean
  /**
   * The live-example dialects your bundle registers with `registerDialect` (1.16.3, #2463):
   * your own (`['ajs']`) and any built-in you replace (`['tjs']`). Declaring them here is
   * what keeps the build and the page in agreement:
   *
   * - a declared language is a live example at build time too, so the static highlighter
   *   leaves its source alone (otherwise a name that is also a Prism grammar is tokenized);
   * - a declared BUILT-IN (`js`, `tjs`, `ts`) is not checked or pre-transpiled by the build,
   *   because your transform is the one that runs;
   * - on the page, a declared dialect nobody registered is reported in the console, by name.
   */
  dialects?: string[]
  /** modules to leave external in the bundle, e.g. ['jolt-physics'] */
  bundleExternals?: string[]
  /**
   * Where to BUILD the hydration bundle. Defaults to the site output (`outputDir`).
   *
   * Set it only when the bundle is itself a **published** artifact — e.g. tosijs-ui writes
   * its iife to `dist` because `dist/iife.js` is the CDN `<script>` target consumers reach
   * through unpkg/jsdelivr. When set, the `.js` is copied into the site output as well, so
   * pages load it either way.
   *
   * It used to be `dist` unconditionally, which put SITE output in the LIBRARY tree — the
   * same directory `emitLibrary` / `libraryTsconfig` write to. Only the `.js` was copied
   * out, so the sourcemap stayed behind in a directory the project publishes and commits,
   * never served and unreachable by any consumer: 65 MiB across 216 packed blobs in one
   * adopter, ~35% of that repo's entire packed blob store, for a file nothing could load
   * (tosijs-ui#69). Defaulting to the site output also puts the map beside the script it
   * describes, where a browser can use it.
   */
  bundleOutDir?: string
  /**
   * URL of the JS bundle pages load. Default '/iife.js'. Used as the fallback
   * when `bundleEntry` is omitted (point it at a prebuilt/CDN bundle), and as
   * the output name when `bundleEntry` is set.
   */
  scriptUrl?: string

  // ── Static assets ─────────────────────────────────────────────────────────
  /**
   * directories whose contents are copied into the web root (favicon, images,
   * fonts, wasm, models…). Default ['demo/static'] if present, else ['static'].
   */
  staticDirs?: string[]

  // ── Hosting ───────────────────────────────────────────────────────────────
  /** hosting preset; controls which host files are emitted. Default 'static'. */
  host?: SiteHost
  /**
   * custom domain. When host==='github-pages', a CNAME file is written with
   * this value. Derived from `baseUrl`'s hostname when omitted; set explicitly
   * to override (e.g. apex vs www, or a domain differing from the canonical
   * origin). A custom domain serves from root, so it implies basePath '/'.
   */
  domain?: string
  /**
   * URL prefix the site is served under, default '/'. Set to '/<repo>' for a
   * GitHub project page without a custom domain.
   *
   * As of the mount-agnostic build (issue #25), `basePath` only affects
   * *metadata* URLs — `canonical`, `og:url`, `og:image`, and `sitemap.xml` —
   * which need the real absolute served path for SEO. *Functional* URLs (nav /
   * content links, `scriptUrl`, `stylesUrl`, favicon, `docsUrl`) are emitted
   * **relative to each page**, so one build works at `/repo`, at a custom-domain
   * root, or a moved mount with no rebuild. You still want `basePath` correct so
   * search engines see canonical URLs at the real path; getting it wrong now only
   * mis-states metadata, it no longer 404s the page's assets.
   */
  basePath?: string

  // ── Build toggles & dev server ────────────────────────────────────────────
  /**
   * Project-specific codegen run first, before doc extraction and the build
   * (e.g. stamp a version file, regenerate icon data). The output dir is always
   * reset after this runs, so never emit there.
   *
   * `dist/` is reset only when this build OWNS it — i.e. `emitLibrary` or
   * `libraryTsconfig` is set. With a `libraryBuild` function, or with no library
   * configured at all, `dist/` is left alone and cleaning it is yours (#130).
   */
  prebuild?: () => void | Promise<void>
  /**
   * Build the library as a BUNDLE — the recommended library build (#169). `bun build` bundles
   * `entries` with splitting into `dist/` (declared dependencies and peers stay imports), then
   * `tsc` emits declarations only. The output is checked for relative imports without a file
   * extension, which Node cannot load, and the build fails on any. Owns `dist/` (cleaned each
   * build). Takes precedence over `libraryTsconfig` / `emitLibrary`; a `libraryBuild`
   * function takes precedence over it.
   *
   * ```ts
   * libraryBundle: { entries: ['src/index.ts', 'src/core.ts'] }
   * ```
   */
  libraryBundle?: LibraryBundle
  /**
   * Also build the library: `tsc --declaration --outDir dist` (ESM + types). Default false.
   * **Prefer `libraryBundle`:** a bare tsc copies bundler-style specifiers (`from './model'`)
   * into `dist/` unchanged, and Node cannot load that; the build warns when it happens.
   * Ignored when `libraryTsconfig` is set.
   */
  emitLibrary?: boolean
  /**
   * Path to a tsconfig for the library build, run as `tsc -p <path>` instead of
   * the fixed `emitLibrary` command. Use this when the root tsconfig has
   * `noEmit: true`, or to control `removeComments`/`outDir`/`declaration`
   * yourself (e.g. keep doc comments in the published JS for AI readers).
   */
  libraryTsconfig?: string
  /**
   * Fully override the library build (the `tsc` step that `libraryTsconfig` /
   * `emitLibrary` run). Receives the resolved paths and is responsible for emitting
   * `dist/*.js` + `*.d.ts` for ALL sources. Use this when some sources aren't `.ts`
   * — e.g. native tjs-lang `.tjs` modules, which `tsc` can't compile: run `tsc` for
   * the `.ts` graph and `tjs convert` + `generateDTS` for the `.tjs` files, into the
   * same `dist`. Takes precedence over `libraryTsconfig` and `emitLibrary`. Pairs
   * with `generateCssPreload` (below) for the CSS-extraction eval. See
   * BUILD-TJS-HOOK.md.
   */
  libraryBuild?: (ctx: LibraryBuildContext) => void | Promise<void>
  /**
   * A module to `--preload` into the CSS-extraction subprocess (`generate-css`),
   * which imports your library to burn the theme stylesheet. Needed when that import
   * graph reaches non-`.ts` sources (e.g. `.tjs`) that require a Bun loader plugin
   * to evaluate — point this at a module that registers it (via `Bun.plugin({...})`
   * at import time). Without it the subprocess throws `Cannot find module './x.tjs'`.
   */
  generateCssPreload?: string
  /**
   * Emit the llms.txt index (llmstxt.org shape, pages in nav order) and llms-full.txt (the
   * whole corpus as one markdown file). Default true (uses `name` / `description` /
   * `baseUrl` / `projectLinks`). Set false to skip both, or pass a function for a fully
   * custom index — it receives the doc corpus and returns the file contents.
   *
   * The generated index is written at the project root only when the file there is the
   * build's own (it ends with the build's mark) or absent; a hand-written `llms.txt` is left
   * as it is and the site serves the generated one. A function is always written.
   */
  llmsTxt?: boolean | ((docs: Doc[]) => string)
  /**
   * Make the build FAIL on misconfigurations it would otherwise only warn about. Default
   * false. Each of these is a legitimate thing to do on purpose, which is why they warn; set
   * this when your project never does them on purpose, so a green build means they are absent:
   *
   * - `bundleEntry` does not register `<tosi-doc-system>` (every page stays inert markup), or
   *   the corpus has executable fences and it does not register `<tosi-example>`.
   * - The corpus has live `tjs` examples but `tjs-lang/browser` cannot be resolved, so
   *   they would load a CDN copy at tosijs-ui's pinned version instead of yours.
   * - An example uses a name it never declares, imports one that isn't exported, or (in `ts`)
   *   has a type error.
   */
  strict?: boolean
  /**
   * Write each page's markdown beside its HTML (`/slug/index.md`), linked from the page with
   * `<link rel="alternate" type="text/markdown">` and mentioned in `llms.txt`. Default true.
   * It is for readers that want the text and not the page — an LLM's URL fetcher, a script,
   * `curl` — some of which fail to read perfectly ordinary HTML. `noindex` pages get no
   * markdown copy. Set false to ship HTML only.
   */
  markdownPages?: boolean
  /**
   * Emit an ePub of the whole doc site into the output dir on every build (so it
   * stays in sync with the corpus and is served alongside the static pages, e.g.
   * for a "Download ePub" link). `true` uses defaults; pass options to customize.
   * Default false. Requires `happy-dom` (dev dep) + the `zip` CLI.
   */
  epub?:
    | boolean
    | {
        /**
         * `dcterms:modified` for the generated ePub — the only date a reader can surface, since
         * the OPF carries no `dc:date`.
         *
         * Unset, it is derived from the project VERSION, deterministically and with no clock, so
         * a rebuild produces identical bytes. That is synthetic and looks like a date without
         * being one; set this to publish the truth.
         */
        modified?: string
        author?: string
        /** base title; a named volume becomes "<title> — <volume>" unless overridden */
        title?: string
        /**
         * Per-volume titles, keyed by `book` name — for volumes with real book names
         * rather than "<project> — <volume>". Each volume also gets its own
         * `dc:identifier` and cover art, because a shared identifier makes readers
         * treat two volumes as one book and silently replace it.
         */
        volumeTitles?: Record<string, string>
        css?: string
        /** cover image path; omit to generate one from the title + a glyph */
        cover?: string
        /**
         * SVG glyph embedded into the generated cover (in place of the favicon).
         * Root-relative served path or a repo path; must be flat, self-contained
         * SVG with concrete colors (resvg rasterizes plain SVG). Ignored when
         * `cover` is set.
         */
        coverIcon?: string
        /** background color for the generated cover, default '#1f2933' */
        coverColor?: string
        /**
         * `false` keeps the cover out of Print as PDF, which otherwise opens with the
         * default volume's cover. The ePub's own cover is unaffected.
         */
        printCover?: boolean
      }
  /**
   * Curate the book artifact (ePub, and later print) as a subset / reordering of
   * the corpus, WITHOUT changing the live-site nav — one source, two outputs.
   * Omit it and the book is the whole visible corpus in normal nav order (the
   * zero-config default). Book identity (title / author / cover) comes from
   * `epub`; this only selects and sequences. Every field is an overlay on the
   * defaults (see BookManifest): `include`/`exclude` globs pick docs, `order`
   * lists the lead sequence (front/back matter are just docs you name), and
   * `sort: 'filename'` gives a folder of chapters natural order with no metadata.
   */
  book?: BookManifest

  /**
   * Fail the build when a live example can't transpile — a real syntax/import
   * error, or illustrative code mistakenly tagged with an executable language
   * (`js`/`ts`/`tjs`/`test`) instead of the display-only `typescript`. Catches it
   * at build time, on every page, instead of only when someone opens that page.
   * Default true.
   *
   * The check resolves example imports against the doc-system's example context, which is
   * `tosijs` / `tosijs-ui` by default. A library that documents ITSELF imports its own
   * package name, so pass `contextKeys` rather than turning the guard off:
   *
   * ```ts
   * checkExamples: { contextKeys: ['tosijs', 'tosijs-ui', 'my-lib'] }
   * ```
   *
   * `false` disables it entirely, which used to be the only option for a self-documenting
   * library — and with the guard off, broken snippets ship: one adopter published a page
   * teaching its own core contract with a hard `SyntaxError` in the example, plus ten pages
   * importing a symbol their barrel did not export (tosijs-ui#71).
   *
   * A full build also checks the examples' names and types with your project's `typescript`,
   * and warns (or fails, under `strict`): an example can run on the page and still fail when it
   * is pasted into a module. `types: false` turns that part off.
   */
  checkExamples?: boolean | { contextKeys?: string[]; types?: boolean }

  /**
   * Opt in to the import-resolver service worker (tjs-lang 0.11+): live examples can
   * import real npm packages from anywhere — bare specifiers the doc-system doesn't
   * inject become `/<prefix>/<spec>` requests the worker resolves + caches. Copies the
   * worker to the web root and registers it client-side. `true` uses defaults
   * (`prefix: '/lib/'`); pass an object to configure. OFF by default — experimental.
   * See import-resolver-plan.md.
   */
  importResolver?:
    | boolean
    | {
        /** same-origin path prefix bare imports are rewritten to (default '/lib/') */
        prefix?: string
        /** default CDN for unlisted packages */
        defaultCdn?: 'jsdelivr' | 'esmsh'
        /** packages forced through esm.sh (e.g. ones needing its interop) */
        esmShPackages?: string[]
      }

  /** served web-root output dir, default 'docs' */
  outputDir?: string
  /** dev-server port, default 8787 */
  port?: number
  /** extra dev-server watch paths (added to docPaths + bundleEntry dir). */
  watchPaths?: string[]
  /**
   * RSS ceiling (MB) for the dev server, default 4096. A watch process lives for
   * days across thousands of rebuilds, so anything the build strands per rebuild
   * compounds until the machine swaps itself to death. Past this, the server
   * prints the growth-per-rebuild and exits rather than take the machine with it.
   * Overridden by the DEV_MEMORY_LIMIT_MB env var. Raise it if a genuinely large
   * build needs the headroom — but sustained growth per rebuild is a leak, not a
   * ceiling that's too low.
   */
  memoryLimitMb?: number
  /**
   * Hours of idleness (no request served, no rebuild) after which the dev server
   * exits, default 8. Zero or negative disables it. Overridden by the
   * DEV_IDLE_TIMEOUT_HOURS env var.
   *
   * The memory ceiling above bounds how bad ONE server gets; this bounds how many
   * there are. A dev server is trivially forgotten — the failure that motivated
   * both guards was three servers left running for days, still executing the code
   * they loaded at launch (updating the package does nothing for a process that is
   * already running). An idle server has no value to trade against that, so it goes.
   */
  idleTimeoutHours?: number
  /**
   * Machine-health preflight before each build and at dev-server launch: refuse to add
   * load to a machine that is already dying (a runaway dev server, a VM stall).
   *
   * `'fail'` (default) refuses; `'warn'` prints and proceeds; `false`/`'off'` skips it.
   * Also `DEV_SKIP_PREFLIGHT=1`. A hard failure is **automatically downgraded to a
   * warning in CI and when stdout is not a TTY** — the guard is there to stop a human
   * from making a bad situation worse, and on a throwaway runner there is no human, no
   * stale dev server, and nothing to kill.
   */
  preflight?: PreflightMode | false
  /**
   * Dependency-audit gate. Runs `bun audit` on the INITIAL build (`bun run build`
   * and, asynchronously, at dev-server launch — never on watch rebuilds) and fails
   * the build on any advisory at or above `level` (default 'high') that is not
   * explicitly gated with a reason AND a future expiry date.
   *
   * On by default (`true` / omitted → `mode: 'fail'`). Opt out with `false`,
   * `{ mode: 'off' }`, or the `TOSIJS_AUDIT=off|warn|fail` env var. Unlike
   * `preflight`, it is NOT downgraded in CI — a dependency advisory is deterministic
   * and environment-independent, so CI is exactly where you want it enforced. It
   * fails OPEN when the audit itself can't run (offline, registry down).
   *
   * Time-box accepted risks instead of silencing them:
   *   audit: { allow: [{ advisory: 'GHSA-…', reason: '…', expires: '2026-08-15' }] }
   * An expired or malformed gate stops suppressing, so the build fails again and the
   * risk is re-evaluated. See `doc-site-system.md` → "Dependency audit gate".
   */
  audit?: boolean | AuditConfig
  /**
   * Open the dev page in a browser once the server is listening, REUSING the
   * project's tab instead of piling up a new one on every launch/restart (the
   * create-react-app "open a specific tab" trick). On macOS the server drives the
   * browser by AppleScript: it finds a tab already at this project's dev origin
   * (`https://localhost:<port>`) and brings it to front, else opens a new one. The
   * origin is the per-project "frame id" — because each project runs its own dev
   * port, you get exactly one tab per project (and it survives in-page navigation,
   * which a URL name/hash marker would not).
   *
   * Off by default. `true` = on (auto-detect a running Chrome/Brave/Edge/Chromium/
   * Safari, else hand off to the default browser). A string names the browser
   * (`'Google Chrome'`, `'safari'`, `'brave'`, …). The `BROWSER` env var overrides
   * (`BROWSER=none` disables for one run). Skipped in CI and when stdout isn't a
   * TTY. Reuse is macOS-only; other platforms open via `xdg-open`/`start` (no reuse).
   *
   * macOS note: driving another app by AppleScript triggers a one-time automation
   * permission prompt ("<runtime> wants to control <Browser>") — approve it once.
   */
  openBrowser?: boolean | string
  /**
   * Preview host for `bun bin/deploy-preview.ts` — rsync the built site to a box you
   * control, so a phone, a client, or a reviewer can see it without your dev server
   * (or your laptop) being up.
   *
   * Every field is optional; keep `host` out of the config and supply it from `PREVIEW_HOST`
   * (below). Committed, it looks like this:
   *
   * ```ts
   * preview: { host: 'root@203.0.113.10' }
   * // → rsyncs <outputDir>/ to /srv/preview/<name>/ on that box
   * ```
   *
   * The deploy is a plain `rsync --delete` of static files — the whole artifact is a
   * few MB — so there is no pipeline, no build service, and (because static files
   * have no write endpoint) no meaningful attack surface to design around. See
   * REMOTE-ACCESS-PLAN.md.
   */
  preview?: {
    /**
     * ssh target, e.g. `root@203.0.113.10` or `deploy@preview.example.com`.
     *
     * OPTIONAL, because the documented practice is to keep it out of a committed config and
     * supply it from `PREVIEW_HOST`. The bins resolve `--host=` > `PREVIEW_HOST` >
     * `PREVIEW_SSH` (legacy) > **this** > `~/local-secrets/tosijs-preview.env` — the
     * machine-global file is LAST on purpose, so a project that names its own host can never
     * be silently redirected at someone else's box. Typing it as required made a config that followed
     * the practice fail typecheck, and the workaround (`host: process.env.PREVIEW_HOST ?? ''`)
     * is noise that means nothing at runtime. Every bin that needs a host already checks for
     * one and prints how to supply it, so absence is handled where it is felt (#72).
     */
    host?: string
    /** remote directory; defaults to `/srv/preview/<name>` */
    path?: string
    /** public URL, printed after a successful deploy (e.g. `https://dev.example.com`) */
    url?: string
    /** where the host's Caddyfile imports routes from; defaults to `/srv/preview/_sites` */
    caddySitesDir?: string
    /**
     * Expose THIS machine's dev server at an authenticated public URL, via an SSH
     * reverse tunnel to `host` (`tosijs-tunnel`).
     *
     * The box does no compute — it terminates TLS and routes. The work stays where the
     * data is, which is what lets one small VPS serve many projects.
     *
     * Authorization keys on the LISTENER, not on the peer address or any header.
     * Requests forwarded by the tunnel arrive on a dedicated loopback listener, and
     * anything arriving there needs a valid session to write — and, by default, even to
     * read. Which socket a request landed on is not something a client can forge.
     *
     * This deliberately replaces an earlier "the peer looks like loopback, so it must be
     * local" rule. A tunnel counterfeits loopback by construction, so that reasoning
     * authorized remote writes; see `mayWriteSource` in dev-auth.ts.
     */
    tunnel?: {
      /**
       * Port to bind on the remote box (loopback there), if no other project has it. Defaults to
       * a free one: it starts from a number derived from the project name, and skips any that is
       * in use or that another project's address points at.
       */
      remotePort?: number
      /**
       * Local loopback port the tunnel forwards TO. Requests arriving here are treated
       * as remote — writes always require a session — because which socket a request
       * landed on is not something a client can forge, unlike a header. Defaults to
       * `port + 1`, or a free one when that is taken.
       */
      localPort?: number
      /**
       * The authenticated public URL that fronts it. Defaults to `<name>.edit.<domain>`, from the
       * config's `name` and the box's domain, so `tunnel: {}` is a whole configuration. On a machine
       * with `PREVIEW_TUNNEL=auto` in its preview settings, `bun start` then opens the tunnel too.
       */
      url?: string
      /**
       * Require a valid session even to VIEW the tunnelled workspace.
       *
       * **Defaults to `true`**, because an edit host is yours, not an audience's. If
       * you want to show someone the site, point them at the static preview host —
       * that is what it is for, and it has its own shareable link.
       *
       * The naming convention makes the posture legible without reading config:
       *
       *     <project>.dev.example.com        read-only preview, shareable
       *     <project>.edit.dev.example.com   live workspace, session required
       *
       * The earlier default was `false`, on the reasoning that an expired link should
       * degrade to a readable page rather than a wall "when you open a second window".
       * That reasoning was wrong: a second window **shares the session cookie**, so a
       * holder is never walled. The wall only appears for someone genuinely not
       * authenticated — which is the correct answer for a workspace mirroring an
       * uncommitted tree. Note also that the hostname is not a secret: Let's Encrypt
       * publishes every certificate it issues to public Certificate Transparency logs.
       *
       * Set `false` deliberately if you actually want a live read-only audience: the
       * page becomes readable to anyone with the URL, while writes still require a
       * session.
       */
      requireToken?: boolean
      /**
       * Which of the preview host's GLOBAL keys open this workspace. Default `true`: both.
       *
       * The box can hold two machine-wide keys, `PREVIEW_EDIT_TOKEN` (edit) and
       * `PREVIEW_TOKEN` (view, the static previews' invite secret). `tosijs-tunnel` prints a
       * single-use link per key: it opens this workspace and gives that browser the key for
       * 30 days, so every workspace that accepts it opens from the box's root page, across
       * dev-server restarts, with no further link. This server reads the same two values from the
       * environment or `~/local-secrets/tosijs-preview.env`; without them, nothing changes.
       *
       * `'view'` lets either key browse and neither edit, so the workspace opens from the list
       * but is never edited through it; `false` accepts neither, so only this project's own
       * links open it. Any other value accepts neither and says so at launch.
       *
       * The view key is the static previews' invite secret, so by default everyone you have
       * invited to the previews can also read this workspace while it is up, even with
       * `requireToken`. Set `false` (or rotate the invite secret) if that is not what you want.
       * A dev server that opened its own tunnel (`PREVIEW_TUNNEL=auto`) never accepts it.
       */
      globalKeys?: boolean | 'view'
      /**
       * How a magic link may be redeemed. Default `'window'`.
       *
       * - `'window'` — redeemable repeatedly until `linkTtlMinutes` elapses, so the same
       *   link opens on your laptop AND your phone.
       * - `'single-use'` — spent on first redemption. Ratchet up to this when the link
       *   travels somewhere you do not control, e.g. pasted into a chat that others read.
       *
       * `'single-use'` was the default and it was wrong in practice: glance at a link and
       * close the tab and you need a new one; open it on a laptop then reach for a phone
       * and it is dead — in a feature whose whole point is reading your workspace on a
       * phone. One adopter replaced it with a never-expiring link of their own, which is
       * the tell: security people route around is friction plus a worse system built beside
       * it.
       */
      linkPolicy?: 'window' | 'single-use'
      /**
       * How long a link stays redeemable, in minutes. Default 5.
       *
       * Defaults to 5 minutes — short, because the link is a bearer token for its lifetime
       * and the 8-letter code is what makes that acceptable. A link is redeemed seconds
       * after it is typed, so a longer window buys exposure and nothing else.
       *
       * Do NOT raise it to share with a person — use `tosijs-tunnel --link --share`, which
       * is read-only, and `shareTtlMinutes` below. Raising this one produces a long-lived
       * link that can still WRITE source. Lower it (or use `'single-use'`) to tighten. This
       * bounds the LINK, never the session it hands over — the session cookie is the
       * durable credential and has its own lifetime.
       */
      linkTtlMinutes?: number
      /**
       * How long a SHARE link stays redeemable, in minutes. Default 1440 (24 hours), capped
       * at 7 days (the read-only session horizon).
       *
       * A share link is the one you send to another person — `tosijs-tunnel --link --share`.
       * It is READ ONLY: it browses and cannot save source. That capability is what makes a
       * long life safe, and it is why this is a separate setting rather than a bigger number
       * for `linkTtlMinutes`.
       *
       * The two answer different questions. `linkTtlMinutes` is DEVICE handoff: you type a
       * code off one screen into the headset in your hands, seconds later, and you want to
       * edit. `shareTtlMinutes` is HUMAN handoff: you text a URL to a colleague who opens it
       * after her next meeting, and she only needs to look. Conflating them means either a
       * dead link for her or a month of write access to your working tree living in a chat
       * log.
       */
      shareTtlMinutes?: number
    }
  }
  /**
   * Enable the dev-server source read/write endpoints (`/__docstore/source`) that
   * back in-browser "edit page source". Local dev only — the dev server runs on
   * your own machine over your own files, so there is nothing to secure; writes
   * are confined to the repo root as correctness hygiene. Off by default; opt in.
   */
  editableSources?: boolean
  /**
   * Folders of data an editor running on the dev page may list, read and save (#3365): levels,
   * scenes, fixtures. `editableSources` writes only the pages' own sources, so a level editor
   * had nowhere to save its JSON. Same gate as source: this machine, an edit session over the
   * tunnel, or the LAN under `trustLan`; share links stay read-only.
   *
   * ```ts
   * editableData: ['static/levels', 'static/scenes']
   * editableData: { dirs: ['static/levels'], extensions: ['.json', '.csv'], commit: true }
   * ```
   *
   * - **Folders** are inside the project, not the project itself, not in or around `.git` or
   *   `node_modules`, and not overlapping the build output. Files in subfolders count; a bad
   *   folder stops the server. Name folders that hold only data: they are the boundary.
   * - **Extensions** default to `.json`. Only data formats are allowed (`.json` `.jsonc`
   *   `.json5` `.ndjson` `.txt` `.csv` `.tsv` `.yaml` `.yml` `.toml`); nothing that runs or
   *   renders, so a writer cannot plant a script the dev page would load.
   * - **Never written:** dot-files, symlinks, and common configuration names such as
   *   `package.json`, `tsconfig.json` and `*.config.*` (a backstop, not a complete list). A
   *   `.json` save must parse.
   * - **`commit: true`** commits each save on its own (`data: save <file>`, naming who saved
   *   it), so every save is a version you can `git revert`. Other staged work is left alone,
   *   and the repository's hooks run. Nothing is committed while the repository is mid-rebase,
   *   mid-merge, bisecting or on a detached HEAD, and a save that wrote but did not commit says
   *   why. Each save waits for git, so this suits an explicit Save, not autosave.
   *
   * The endpoint is `/__docstore/data`: `GET ?list`, `GET ?file=F`, `GET ?file=F&at=COMMIT`,
   * `GET ?history=F` and `POST {file, content}`. `tosijs-ui/doc-system/data-client` wraps it.
   * Dev server only: nothing is built into the site.
   */
  editableData?: string[] | EditableDataOptions
  /**
   * Trust the local network for reading and editing source and data (#227). With `editableSources` on,
   * a browser on another device on your LAN (a phone, a headset) can open and save source
   * directly, as one at this keyboard can, instead of needing the tunnel and an invite link.
   * That covers "Edit page source" and a live example's "Save to source", which is offered
   * wherever the server admits the page, and `editableData` folders are open to it too. Every
   * write admitted this way is logged with the device's address and the file.
   *
   * Trusted: a direct peer at a private address (RFC 1918 IPv4, IPv6 unique-local or
   * link-local). Never trusted: tunnel traffic (it needs a session as before) or a request
   * carrying forwarding headers. Writes still have to come from the dev server's own origin,
   * so a page another site serves cannot write through a LAN browser.
   *
   * What it means: ANYONE on the network can change files here, including code that runs on
   * this machine. Turn it on for a network you control, never on shared wifi. And a reverse
   * proxy on your LAN that forwards outside traffic WITHOUT forwarding headers would make that
   * traffic look like a LAN peer. Agent driving, invite links, builds and test reports stay
   * this machine only. Off by default.
   *
   * **Name your network rather than trusting every one.** `true` trusts whatever network the
   * machine is on, including the café's. A network, or a list of them, trusts only private
   * addresses inside it, so a committed setting does nothing elsewhere:
   * `trustLan: '192.168.1.0/24'`, or `['192.168.1.0/24', 'fd00:1::/64']`.
   *
   * **Or leave it out of the config.** `TOSIJS_TRUST_LAN` sets it for one run and wins over the
   * config either way: `TOSIJS_TRUST_LAN=1 bun start`, `=192.168.1.0/24`, or `=0` to turn off a
   * committed setting. A network that cannot be parsed stops the server at launch.
   */
  trustLan?: boolean | string | string[]
  /**
   * Give a coding agent (Claude) eyes + hands on your running dev page via
   * [haltija](https://github.com/tonioloewald/haltija). When on, the dev server
   * injects a tiny localhost-gated loader into served HTML — a runtime
   * `import()` of the local haltija channel's `dev.js` — and spins up (or reuses)
   * a server-only HTTPS channel on port 8701. Because the loader is pulled from
   * the local server at runtime, **haltija is never bundled** (zero build bytes)
   * and self-disables off-localhost, and because injection happens at serve time
   * it never touches the built output. Local dev only; off by default. Can also
   * be toggled with `HALTIJA_DEV=1`. Requires mkcert (already needed for the dev
   * server's HTTPS) so the 8701 cert is trusted with no browser warning.
   *
   * ### `'tunnel'` — drive a page that is NOT on this machine
   *
   * `haltijaDev: 'tunnel'` additionally serves the channel **same-origin over the tunnel**, so
   * an agent can drive a page running on a headset or a phone. This is the case the localhost
   * gate above exists to prevent, so it is a separate opt-in rather than part of `true`:
   * upgrading must never hand anyone an agent-drivable page on the internet.
   *
   * Over the tunnel every piece of it — the loader, the component, and the socket — requires a
   * **live dev session that may write** (not a share link's or the view key's), the same
   * credential that gates source writes, decided by the
   * same predicate (`mayDriveWithAgent`, which delegates to `mayWriteSource`). Driving a page
   * with an agent is at least as powerful as writing source, so it gets no weaker a gate.
   * Redeem a link (`tosijs-tunnel --link`) on the device first, exactly as you do to edit.
   *
   * Why same-origin: over the tunnel, `localhost` is the HEADSET. Every hardcoded
   * `https://localhost:8701` in the upstream loader points at the wrong machine, so the dev
   * server proxies the component and the WebSocket under `/__haltija/` on the page's own
   * origin instead.
   */
  /**
   * An append-only telemetry sink, so a page that is NOT on this machine can send diagnostics
   * back to whoever is driving it.
   *
   * `haltijaDev` is localhost-gated for good reason — an injected drive-my-browser channel
   * reachable from the network is RCE-adjacent — but that leaves a page served to a headset or a
   * phone with no way to say anything at all. In a WebXR session there is no console and
   * `requestAnimationFrame` is suspended, so every usual readback path is gone at once, and the
   * remaining channel is a human reading an in-scene panel aloud.
   *
   * With this on, the page POSTs to `/__debug-sink` and the server appends one line to a JSONL
   * file you can `tail -f`. The path is printed at startup.
   *
   * ```js
   * // fire-and-forget, and survives rAF suspension
   * navigator.sendBeacon('/__debug-sink', JSON.stringify({ t: Date.now(), tag, ...event }))
   * ```
   *
   * **Why this is safe off-loopback when the source endpoint is not.** It appends opaque bytes
   * to a scratch file the build never reads, outside the repo. No code runs, nothing is
   * reconfigured, and nothing it writes is ever served back. `POST /__docstore/source` is
   * remote code execution by design and stays loopback-or-session gated; this is a log.
   *
   * Bounded on purpose: bodies over 64 KB are refused and the file stops growing at 32 MB, so a
   * looping page cannot fill a disk. Off by default — `true` for the default path, or a string
   * to choose one.
   */
  debugSink?: boolean | string
  haltijaDev?: boolean | 'tunnel'
}

/** Identity helper that gives a site config module full type-checking + IDE help. */
export function defineSiteConfig(config: SiteConfig): SiteConfig {
  return config
}

/*
Port resolution — ONE definition, shared by the dev server and the `tosijs-tunnel` bin.

These lived separately: the server derived the tunnel listener from `PORT + 1` while the
bin fell back to a hard-coded 8788. They agree only when PORT is 8787 — i.e. only on
tosijs-ui itself — so every other adopter got a server listening on one port and a tunnel
probing another. tosijs hit it on their first run (PORT 8018 → listener 8019 → bin probed
8788), and the advice in the failure message documented the bin's stale default rather
than the server's real one.

Deliberately takes a minimal structural shape rather than the full SiteConfig, so the
bins can import it without dragging in the type graph, and `env` is a parameter so it is
testable without touching process state.
*/
export interface PortResolvable {
  port?: number
  preview?: { tunnel?: { localPort?: number } }
}

export function resolveDevPort(
  config: PortResolvable,
  env: Record<string, string | undefined> = process.env
): number {
  return Number(env.PORT || config.port || 8787)
}

/**
 * The loopback port the tunnel forwards to. Defaults to `devPort + 1` so two projects —
 * or a dev server and a test lane — stay disjoint by construction.
 */
export function resolveTunnelLocalPort(
  config: PortResolvable,
  env: Record<string, string | undefined> = process.env
): number {
  return Number(
    config.preview?.tunnel?.localPort ?? resolveDevPort(config, env) + 1
  )
}
