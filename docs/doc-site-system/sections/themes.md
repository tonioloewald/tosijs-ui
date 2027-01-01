From https://ui.tosijs.net/doc-site-system/#themes

### Themes

`theme` sets the base colours (`accent`, `background`, `text`, and optionally `codeBg`,
`inputBg`, `buttonBg`); everything else derives from them. Most derived colours are written as
`color-mix()` and relative colour syntax over those roots, so they follow a root wherever it
changes, and dark mode inverts only the roots and lifts the brand. The corner radii
(`--button-radius`, `--input-radius`, `--quote-radius`, `--code-radius`) are plain lengths, not
multiples of `--spacing`.

**`themeFile`** names a JSON file of [theme data](/theme-data/), such as `'site-theme.json'`.
It need not exist yet: an absent file is an unsaved theme. The build writes it into the site's
stylesheet, so a saved theme paints on first load with no flash, and links its web fonts from
every page. A file that does not parse fails the build.

In an editing session (the same gate as save-to-source: this machine, an edit session over the
tunnel, or the LAN under `trustLan`), the settings menu offers **Theme Editor…**, a floating
[`<tosi-theme-editor>`](/theme-editor/) that previews as you edit and saves back to the file
through `/__docstore/source`. Only a `.json` file inside the project can be the theme file, never
a dot-path or a name tools read as configuration (`package.json`, `tsconfig.json`, …), and a
save must be a JSON object. A `themeFile` that breaks those rules gets a warning at launch and no
editor. A deployed site has no source endpoint, so the item never appears there.

`DEV_THEME_FILE` makes the dev server read and save the theme somewhere else (the same rules
apply) without changing what the build writes: the Playwright lane uses it to keep test saves
out of the repository.

**`themePresets: true`** adds a **Style** submenu offering Original, Glass and Material (see
[theme presets](/theme-presets/)). Their CSS is in the stylesheet, scoped to a `tosi-style-*`
class that the head script sets before first paint. A reader's Style wins over the site's theme
wherever they set the same variable; the theme editor's **Load preset…** copies a preset into
the theme being edited, and takes the reader's Style off the page while it is open. Glass and
Material are also exported for apps, as tree-shakeable data, from `tosijs-ui/theme-presets`.
