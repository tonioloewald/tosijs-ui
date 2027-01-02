From https://ui.tosijs.net/doc-site-system/#notes--gotchas

## Notes & gotchas

- **Build-time only.** The orchestrator and generators run under Bun and never
  enter a browser bundle. Only the runtime `<tosi-doc-system>` component ships
  to the page (and is tree-shaken away for consumers that don't use it).
- **Dependency direction for `tosijs` itself.** If the core `tosijs` repo uses
  this to build _its_ docs, that's a **build-time-only** dependency on
  tosijs-ui — the published `tosijs` library still depends on nothing upstream.
  It is not circular, but CI must build/resolve tosijs-ui first.
- **Not every site fits.** This is for reference/doc sites built from markdown. One page of it can be
  [a landing page that moves as you scroll](#a-landing-page-that-moves-as-you-scroll); a site that is
  nothing else may be better off with tosijs-ui's _components_ and a page of its own.
- **Relative asset URLs break (migration gotcha).** Each doc is served at its
  own path (`/{slug}/`), so a `./asset` reference inside a `/*# … */` block now
  resolves under that slug, not the site root. Use **root-absolute** URLs
  (`/asset`) for images and links in doc content.
- **`prebuild` runs before `outputDir` is wiped.** Use it for source-tree codegen
  (version stamp, icon data, …) and write assets into a `staticDirs` folder — not the
  output dir, which the build resets immediately after.
- **`dist/` is reset only when this build owns it (#130).** `libraryBundle`, `emitLibrary` or
  `libraryTsconfig` means the build produces `dist/`, so it clears it first. A
  `libraryBuild` function owns the directory and may deliberately emit a subset, so it is
  never cleared — and with no library configured, the doc build writes nothing into `dist/`
  and does not touch it. **If you supply `libraryBuild`, cleaning `dist/` is yours.** When the
  library fails to build, the `dist/` this build owns is put back as it was.
- **Anything `prebuild` writes into a watched path is an infinite rebuild loop.** The
  file it writes triggers the watcher, which rebuilds, which writes it again. The dev
  server's storm detector will stop you (and name the file), but the fix is on your side:
  write outside the watched paths, or add the file to the watcher's ignore list. This is
  why `version.ts` and `icon-data.ts` — both written by tosijs-ui's own `prebuild` — are
  ignored by the watcher.
