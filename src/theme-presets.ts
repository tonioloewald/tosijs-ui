/*#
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
*/

/*{ "parent": "Helper Libraries", "description": "Glass and Material as tree-shakeable theme data: applyThemePreset puts one on an app, light and dark; doc sites offer them as Styles." }*/

// Data only. A runtime import here would ride along with every preset that is imported.
import type { ThemeData } from './theme-data.js'

/*
Each preset is one object literal, with no spread and no call: a bundler can drop an unused
literal, but not a spread, which might run a getter. (`...shared` kept Glass in a bundle that
imported only Material.) So the two lines both presets share are written out in each.

Component corners hang from `--tosi-radius`, as on the doc site: 0.8 and 1.6 of the stock 5px
are the 4px and 8px that `createTheme` sets.
*/

/** Glass: translucent, blurred surfaces with a bright rim, over a gradient backdrop. */
export const glassTheme: ThemeData = {
  base: { accent: '#2a46c4', background: '#eef2f8', text: '#1d1d1f' },
  modes: {
    light: {
      'tosi-border-radius': 'calc(var(--tosi-radius) * 0.8)',
      'tosi-border-radius-lg': 'calc(var(--tosi-radius) * 1.6)',
      'tosi-backdrop': 'linear-gradient(160deg, #8fabd6, #d3e0f2)',
      'tosi-bg': '#ffffff40',
      'tosi-bg-inset': '#ffffff59',
      'tosi-surface': '#ffffffb3',
      'tosi-surface-filter': 'blur(16px) saturate(1.4)',
      'tosi-rim': '#ffffffcc',
      'tosi-shadow-color': '#00000033',
      'tosi-elevation-low':
        'inset 0 0 0 1px var(--tosi-rim), 0 1px 2px var(--tosi-shadow-color)',
      'tosi-elevation-mid':
        'inset 0 0 0 1px var(--tosi-rim), 0 4px 8px var(--tosi-shadow-color)',
      'tosi-elevation-high':
        'inset 0 0 0 1px var(--tosi-rim), 0 12px 32px var(--tosi-shadow-color)',
      'tosi-radius': '10px',
      // A press dims the control, as iOS does, rather than tinting it.
      'tosi-press-bg': 'transparent',
      'tosi-press-opacity': '0.55',
      'tosi-font-family':
        "system-ui, -apple-system, 'Helvetica Neue', sans-serif",
    },
    dark: {
      'tosi-backdrop': 'linear-gradient(160deg, #10182c, #2b3a5a)',
      'tosi-bg': '#00000040',
      'tosi-bg-inset': '#ffffff14',
      'tosi-surface': '#1c1c1ecc',
      'tosi-rim': '#ffffff33',
      'tosi-shadow-color': '#00000099',
      'tosi-elevation-mid':
        'inset 0 0 0 1px var(--tosi-rim), 0 8px 24px var(--tosi-shadow-color)',
      'tosi-elevation-high':
        'inset 0 0 0 1px var(--tosi-rim), 0 12px 32px var(--tosi-shadow-color)',
    },
  },
}

/*
Material 3's two shadow layers, the key light at 30% and the ambient at 15%, both from
`--tosi-shadow-color`. No colour is written into an elevation itself: a dark mode inverts
colour literals, and inverted shadows glow white.
*/
const AMBIENT = 'color-mix(in srgb, var(--tosi-shadow-color) 50%, transparent)'
const MATERIAL_MID = `0 1px 2px var(--tosi-shadow-color), 0 2px 6px 2px ${AMBIENT}`

/** Material: Material 3's tonal surfaces, shapes, elevation and easing. */
export const materialTheme: ThemeData = {
  base: { accent: '#6750a4', background: '#fef7ff', text: '#1d1b20' },
  modes: {
    light: {
      'tosi-border-radius': 'calc(var(--tosi-radius) * 0.8)',
      'tosi-border-radius-lg': 'calc(var(--tosi-radius) * 1.6)',
      // Tonal surfaces: the primary, a few percent into the background.
      'tosi-surface':
        'color-mix(in srgb, var(--tosi-accent) 7%, var(--tosi-bg))',
      'tosi-radius': '12px',
      'tosi-shadow-color': '#0000004d',
      'tosi-elevation-low': `0 1px 2px var(--tosi-shadow-color), 0 1px 3px 1px ${AMBIENT}`,
      'tosi-elevation-mid': MATERIAL_MID,
      'tosi-elevation-high': `0 4px 4px var(--tosi-shadow-color), 0 8px 12px 6px ${AMBIENT}`,
      'tosi-hover-bg': 'color-mix(in srgb, var(--tosi-accent) 8%, transparent)',
      // The state layer: the content colour at 12%, which also lightens a filled control.
      'tosi-press-bg': 'color-mix(in srgb, currentColor 12%, transparent)',
      'tosi-easing': 'cubic-bezier(0.2, 0, 0, 1)',
      'tosi-font-family': "'Roboto', system-ui, sans-serif",
    },
    dark: {
      // Shadows stay dark in dark mode, and what floats keeps its shadow: the doc site's own
      // dark mode trades it for an accent ring.
      'tosi-shadow-color': '#0000004d',
      'tosi-elevation-mid': MATERIAL_MID,
    },
  },
}
