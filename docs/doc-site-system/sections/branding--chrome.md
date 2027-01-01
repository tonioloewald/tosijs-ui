From https://ui.tosijs.net/doc-site-system/#branding--chrome

### Branding & chrome

| field              | default | purpose                                                               |
| ------------------ | ------- | --------------------------------------------------------------------- |
| `projectLinks`     | —       | view-source links; `tosijs` key also gates the default logo           |
| `logo`             | —       | brand mark left of the title: icon name, image URL, or inline `<svg>` |
| `navbarLinks`      | —       | header-bar icon links                                                 |
| `searchPlaceholder` | `'Search'` | the hint in the header's search field; localized through `localizedStrings` |
| `theme`            | —       | base colors (palette derived from `accent`)                           |
| `themeFile`        | —       | a JSON theme saved by the theme editor (see "Themes" below) |
| `themePresets`     | `false` | offer the Style presets (Original, Glass, Material) in the settings menu |
| `localizedStrings` | —       | TSV table for the language picker                                     |

The header **brand mark** (left of the site title) resolves in this order: an
explicit `logo` — the name of an icon (from `tosijs-ui`'s `icons`, e.g.
`'tosiUi'`), an image URL / `data:` URI, or a raw inline `<svg>…</svg>` string —
otherwise the tosijs-ui logo when `projectLinks.tosijs` is set, otherwise no mark.
A relative image path (`logo: 'favicon.svg'`, `'img/mark.png'`) names a file at the site
root, as one in `staticDirs` would be served: the build makes it root-absolute (with
`basePath`), so the mark shows on `/guide/` as well as `/`.
The same `logo` is accepted by `createDocBrowser({ logo })` and by an embedded
`<tosi-doc-system config='{"logo":"…"}'>`. Its size and spacing are class-driven
(`.logo-mark`), so retune them with one CSS variable each rather than editing the
build: `--tosi-logo-mark-size` (default 32px) and `--tosi-logo-mark-gap` (default
10px).
