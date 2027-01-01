From https://ui.tosijs.net/doc-site-system/#doc-sources

### Doc sources

| field         | default                | purpose                                                                                                                                       |
| ------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `docPaths`    | `['src', 'README.md']` | dirs scanned for `/*#` + `.md` files (list root `.md` files explicitly)                                                                       |
| `ignoreDocPaths` | `['reviews']`       | directory basenames skipped while scanning. **`reviews/` is excluded by default** — an adopter listing a docPath whose tree contained one published their internal pre-release review reports, BLOCK verdicts and all, to the open web (#153). Name a directory in `docPaths` explicitly to publish it anyway |
| `home`        | README                 | the page served at `/`, by slug or filename (`home: 'host'` for a site that is an app). README then gets its own page at `/readme/`, and the nav, canonical links, sitemap, `llms.txt` and books follow. The build fails if it names no page, if it names a hidden one, or if a second doc claims the root. A doc can claim the root itself with `{"home": true}` |
| `aliases`     | none                   | extra paths a page is served at, `{ alias: slug }` (`''` is the root page). `aliases: { readme: '' }` also writes the root page to `/readme/`. See [Serving a page at a second path](#serving-a-page-at-a-second-path) |
| `sectionsDir` | `'src/docs'`           | where auto-created section docs are written (must be inside a `docPath`, not named `docs`; outside every `docPath` the build warns and writes no stub). Stubs are created on the first build in a process, never on a watch rebuild. A section's `<!-- toc -->` list of its children is filled in the built page only, never in the source file; a section with no `<!-- toc -->` block gets the list at the end |
| `docsJson`    | `'demo/docs.json'`     | path of the intermediate doc corpus the build writes and re-reads; its directory is created automatically, so you don't need a `demo/` folder |
