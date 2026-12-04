# theme presets

A preset is a whole look, given as theme data. There are two: **Glass** (translucent, blurred
surfaces with a bright rim over a gradient backdrop) and **Material** (Material 3 colours,
shapes, elevation and easing). Each is a `ThemeData` for `componentThemeGenerator`: three base
colours and the `--tosi-*` variables every component reads (corners, surfaces, blur, rim,
elevation, easing, backdrop, font). The stock look needs no preset: it is `createTheme`.

## In an app

`applyThemePreset` puts one on the page, light and dark, and paints the backdrop on `<html>`:

```typescript
import { glassTheme, materialTheme } from 'tosijs-ui/theme-presets'
import { applyThemePreset } from 'tosijs-ui/theme-data'

applyThemePreset(isAndroid ? materialTheme : glassTheme, { accent: '#0b7a5c' })
```

**Tree-shaking.** `tosijs-ui/theme-presets` is data and nothing else: it imports no code, so
importing `materialTheme` brings in Material's values and not Glass's, and neither brings in
the doc system. `applyThemePreset` lives in `tosijs-ui/theme-data` (about 3.4 kB gzip with its
colour maths), apart from the data.

Options:

- `accent` replaces the preset's accent. Everything derived from it (hover and pressed fills,
  Material's tonal surfaces, dark mode's accent) follows.
- `scheme: 'system'` (the default) follows the device's dark and contrast settings
  (`prefers-color-scheme`, `prefers-contrast`) in CSS, so the right mode is there at first
  paint. `scheme: 'classes'` reads `.darkmode` and `.high-contrast` on `<html>` or `<body>`
  instead, as the doc site does: use it if your app has its own dark-mode switch, or uses a
  component that follows `.darkmode` (the code editor's highlighting does).
- `root: false` leaves `<html>` and `<body>` alone. Otherwise the backdrop goes on `<html>`
  and the preset's font and text colour on `<body>`, at zero specificity (`:where()`), so any
  rule of your own wins.
- `selectors` writes a mode under another selector (in place of `:root`, or of the mode's
  class), to scope a preset to part of a page, as below.
- `themePresetStyleSheet` takes the same options and returns the stylesheet without applying
  it: for CSS written at build time, or a page that manages its own `<style>` elements.

**Fonts are left to you.** Material names Roboto first and falls back to the system font
(which on Android is Roboto). The presets link no web font, so an app's
Content-Security-Policy never meets a request it refuses; to load Roboto from Google Fonts, add
`fonts: ['https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=swap']` to
the theme.

### A press

Each theme says what a pressed control looks like, and a press shows at once and fades out
when it ends, as a native control's does (easing it in puts it over before a quick tap shows
anything):

- `--tosi-press-bg`, a layer over the control. Material's is the content colour at 12%, its
  state layer, which also lightens a filled button; `createTheme`'s is the same.
- `--tosi-press-opacity`, a dim. Glass's is 0.55 (iOS dims a pressed control rather than
  tinting it, so Glass's layer is transparent).
- `--tosi-press-release`, the fade when the press ends: 0.25s.

`<tosi-segmented>`'s options, `<tosi-tabs>`' tabs and the doc site's borderless buttons wear it.
For your own controls, spread `chainPressable` into the control's rule (last: it sets
`background-image` and `transition`) and `chainPressed` into its `:active` rule:

```typescript
import { chainPressable, chainPressed } from 'tosijs-ui'

const styles = {
  '.app-button': { background: 'var(--app-button-bg)', ...chainPressable },
  '.app-button:active': chainPressed,
}
```

The layer is a background image, so the control's own background, focus ring and shadows stay.
On a touch screen WebKit applies `:active` only when the page has a touch listener;
`applyThemePreset` adds one (a passive, empty `touchstart` on the document), as the components
that wear the press do when they connect. Without either, call `enablePressFeedback()` yourself.

A preset is ordinary theme data, so it is also a starting point: spread it and change what you
like, or pass it to `<tosi-theme-editor>` as a preset (`{ name: 'glass', label: 'Glass',
theme: glassTheme }`).

## On a doc site

Set `themePresets: true` in the site config and the settings menu gains a **Style** submenu:
Original (the site's own theme), Glass and Material. The site's presets are these, plus the doc
site's own variables (navigation, header, code, buttons and inputs), and the site links Material's
Roboto. Every preset's CSS is in the site's stylesheet, scoped to a class (`tosi-style-glass`) on
`<html>` and `<body>`, and the page's head script sets the class before first paint, so a reader
who picked Glass never sees the original look flash first.

A reader's Style wins over the site's own theme (`themeFile`) wherever the two set the same
variable, so a preset looks the same on every site that offers it. In the theme editor,
**Load preset…** copies a preset into the theme being edited, and saving makes it the site's
own. While the editor is open it takes the reader's Style off the page, so what you see is the
theme you are editing.

```js
import {
  themePresetStyleSheet,
  replaceStyleSheet,
  glassTheme,
  materialTheme,
} from 'tosijs-ui'
import { elements } from 'tosijs'

const { div, button, h4, p } = elements
const presets = { Glass: glassTheme, Material: materialTheme }

const boxes = div({ class: 'preset-demos' })
for (const [label, theme] of Object.entries(presets)) {
  const box = `.preset-demo.${label.toLowerCase()}`
  // Scoped to the box, following the page's own mode classes.
  replaceStyleSheet(
    `preset-demo-${label}`,
    themePresetStyleSheet(theme, {
      scheme: 'classes',
      root: false,
      selectors: {
        light: box,
        dark: `.darkmode ${box}`,
        highContrast: `.high-contrast:not(.darkmode) ${box}`,
        darkHighContrast: `.darkmode.high-contrast ${box}`,
      },
    })
  )
  boxes.append(
    div(
      { class: box.replace(/\./g, ' ').trim() },
      div(
        { class: 'preset-card' },
        h4(label),
        p('A surface over the backdrop, in the preset’s corners and elevation.'),
        button({ class: 'preset-button' }, 'Action')
      )
    )
  )
}
preview.append(boxes)
```
```css
.preset-demos {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(14em, 1fr));
  gap: 10px;
}
.preset-demo {
  padding: 24px;
  background: var(--tosi-backdrop, var(--tosi-bg));
  font-family: var(--tosi-font-family);
  color: var(--tosi-text);
  border-radius: var(--tosi-radius);
}
.preset-card {
  padding: 16px;
  background: var(--tosi-surface);
  backdrop-filter: var(--tosi-surface-filter);
  -webkit-backdrop-filter: var(--tosi-surface-filter);
  border-radius: calc(var(--tosi-radius) * 1.6);
  box-shadow: var(--tosi-elevation-high, var(--tosi-elevation-mid));
}
.preset-card h4 {
  margin: 0 0 8px;
}
.preset-button {
  border: 0;
  padding: 8px 20px;
  border-radius: 999px;
  background: var(--tosi-accent);
  color: var(--tosi-accent-text);
  font: inherit;
}
```
```test
test('each box wears its preset: corners, accent, and Glass’s blur', () => {
  const glass = preview.querySelector('.preset-demo.glass')
  const material = preview.querySelector('.preset-demo.material')
  expect(getComputedStyle(glass).borderRadius).toBe('10px')
  expect(getComputedStyle(material).borderRadius).toBe('12px')
  const card = glass.querySelector('.preset-card')
  const filter = getComputedStyle(card).backdropFilter || getComputedStyle(card).webkitBackdropFilter
  expect(filter).toContain('blur(16px)')
  if (!document.body.matches('.darkmode, .high-contrast')) {
    const accent = getComputedStyle(material.querySelector('.preset-button')).backgroundColor
    expect(accent).toBe('rgb(103, 80, 164)')
  }
})
```
