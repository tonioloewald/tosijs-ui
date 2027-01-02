/*#
# theme

The theme system provides consistent CSS variables across all tosijs-ui components,
with support for automatic dark mode via tosijs's `Color` class and `invertLuminance`.

## Base Variables

All components use these foundational CSS variables with the `--tosi-` prefix:

| Variable | Default | Description |
|----------|---------|-------------|
| `--tosi-spacing-xs` | 4px | Extra small spacing |
| `--tosi-spacing-sm` | 8px | Small spacing |
| `--tosi-spacing` | 12px | Default spacing |
| `--tosi-spacing-lg` | 16px | Large spacing |
| `--tosi-spacing-xl` | 24px | Extra large spacing |
| `--tosi-bg` | #fafafa | Background color |
| `--tosi-bg-inset` | derived | Inset/recessed background |
| `--tosi-text` | #222 | Text color |
| `--tosi-accent` | #d92270 | Accent/brand color (9% darker than the original #EE257B, from 1.9.2. The brand pink sat at 4.05:1 against white and 4.3:1 against the `#fafafa` page background — both under WCAG AA's 4.5:1 for normal text. This value clears AA in BOTH directions: as text on the page, and as a fill carrying white text.) |
| `--tosi-accent-text` | derived | Text on accent background |
| `--tosi-font-family` | system-ui | Font family |
| `--tosi-font-size` | 16px | Base font size |
| `--tosi-line-height` | 1.5 | Line height |
| `--tosi-touch-size` | 44px | Minimum touch target |
| `--tosi-focus-ring` | derived | Focus outline style |

## Creating Themes

```typescript
import { Color } from 'tosijs'
import { createTheme, applyTheme } from 'tosijs-ui'

const myTheme = createTheme({
  accent: Color.fromCss('#0064d2'),
  background: Color.fromCss('#ffffff'),
  text: Color.fromCss('#1a1a1a'),
})

applyTheme(myTheme, 'my-theme')
```

## Dark Mode

Toggle between light and dark themes. `createTheme` and `createDarkTheme` return
`XinStyleSheet` objects — ordinary CSS variable maps you can apply however you like:

```html
<label><input type="checkbox" class="dark-toggle"> Dark mode</label>
<div class="theme-sample">
  <span>Sample text</span>
  <button>Button</button>
</div>
```
```css
.preview .theme-sample {
  padding: 12px;
  background: var(--sample-bg);
  color: var(--sample-text);
  border-radius: 8px;
  display: flex;
  gap: 12px;
  align-items: center;
  transition: all 0.3s;
}
.preview .theme-sample button {
  background: var(--sample-accent);
  color: var(--sample-accent-text);
  border: none;
  padding: 8px 16px;
  border-radius: 4px;
  cursor: pointer;
}
```
```js
import { Color } from 'tosijs'
import { createTheme, createDarkTheme } from 'tosijs-ui'

const colors = {
  accent: Color.fromCss('#0064d2'),
  background: Color.fromCss('#ffffff'),
  text: Color.fromCss('#1a1a1a'),
}

function applyToPreview(theme) {
  const vars = theme[':root']
  const sample = preview.querySelector('.theme-sample')
  sample.style.setProperty('--sample-bg', String(vars._tosiBg))
  sample.style.setProperty('--sample-text', String(vars._tosiText))
  sample.style.setProperty('--sample-accent', String(vars._tosiAccent))
  sample.style.setProperty('--sample-accent-text', String(vars._tosiAccentText))
}

applyToPreview(createTheme(colors))

preview.querySelector('.dark-toggle').addEventListener('change', (e) => {
  applyToPreview(e.target.checked ? createDarkTheme(colors) : createTheme(colors))
})
```

## Component Variables

Each component reads variables of its own, defaulting to the base ones. The gap in
`<tosi-select>`, for example, is

    var(--tosi-select-gap, var(--tosi-spacing-sm, 8px))

so setting `--tosi-select-gap` on `:root`, on any element around the select, or on the select
itself changes it, and leaving it unset keeps the select in step with the theme's spacing.

## CSS canary

A smoke test for the whole styling chain — `StyleSheet()` injection → the `vars`
proxy → scaled-var math → `createTheme`/`applyTheme` → the cascade → real
`getComputedStyle`. Each link is **silent when it breaks** (no throw, no unit-test
failure — happy-dom can't resolve `var()` or the cascade), so it needs a real
browser, which is exactly where this inline test runs. Green here means "styling is
fundamentally working"; a red means a **system-level** CSS break, not a component
quirk — the signal that keeps a debugging session out of a blind alley.

```test
import { StyleSheet, vars, Color } from 'tosijs'
import { createTheme, createDarkTheme } from 'tosijs-ui'

// Let the style/layout system apply an injected StyleSheet before we measure.
const raf = () => new Promise((r) => requestAnimationFrame(() => r(null)))

test('css canary: StyleSheet injects and vars (incl. scaled) resolve to computed px', async () => {
  // Define our OWN var so the check is deterministic, not hostage to the page theme.
  StyleSheet('css-canary-vars', {
    '.css-canary-vars': {
      _canarySpace: '20px', // → --canary-space: 20px
      padding: vars.canarySpace, // var(--canary-space) → 20px
      marginLeft: vars.canarySpace50, // calc(var(--canary-space) * 0.5) → 10px
    },
  })
  const box = document.createElement('div')
  box.className = 'css-canary-vars'
  preview.append(box)
  await raf()
  const cs = getComputedStyle(box)
  expect(cs.paddingTop).toBe('20px') // StyleSheet injected + vars proxy resolved
  expect(cs.marginLeft).toBe('10px') // scaled-var calc() machinery works
})

test('css canary: a theme color change reaches computed style', async () => {
  const scope = document.createElement('div')
  scope.className = 'css-canary-scope'
  const swatch = document.createElement('div')
  swatch.className = 'css-canary-swatch'
  scope.append(swatch)
  preview.append(scope)
  StyleSheet('css-canary-swatch', {
    '.css-canary-swatch': { color: vars.tosiAccent }, // var(--tosi-accent)
  })
  // Scope each theme's :root vars onto our container (not the whole page); the later
  // sheet wins by cascade order, so this is robust to StyleSheet's dedup behavior.
  const applyAccent = (hex, id) => {
    const theme = createTheme({
      accent: Color.fromCss(hex),
      background: Color.fromCss('#ffffff'),
      text: Color.fromCss('#000000'),
    })
    StyleSheet(id, { '.css-canary-scope': theme[':root'] })
  }
  applyAccent('#ff0000', 'css-canary-theme-1')
  await raf()
  const red = getComputedStyle(swatch).color
  applyAccent('#0000ff', 'css-canary-theme-2')
  await raf()
  const blue = getComputedStyle(swatch).color
  expect(red).toMatch(/^rgb/) // resolved to a real color, not an unresolved var()
  expect(red).not.toBe(blue) // the bound color change propagated to computed style
})

test('css canary: dark mode recomputes the background', async () => {
  const el = document.createElement('div')
  el.className = 'css-canary-dark'
  preview.append(el)
  StyleSheet('css-canary-dark-bg', {
    '.css-canary-dark': { background: vars.tosiBg }, // var(--tosi-bg)
  })
  const colors = {
    accent: Color.fromCss('#d92270'),
    background: Color.fromCss('#ffffff'),
    text: Color.fromCss('#111111'),
  }
  StyleSheet('css-canary-light-theme', {
    '.css-canary-dark': createTheme(colors)[':root'],
  })
  await raf()
  const light = getComputedStyle(el).backgroundColor
  StyleSheet('css-canary-dark-theme', {
    '.css-canary-dark': createDarkTheme(colors)[':root'],
  })
  await raf()
  const dark = getComputedStyle(el).backgroundColor
  expect(light).not.toBe(dark) // luminance inversion actually recomputed the value
})

test('css canary: Color math (inverseLuminance) yields a distinct valid color', () => {
  const white = Color.fromCss('#ffffff')
  const inv = white.inverseLuminance
  expect(inv).toBeInstanceOf(Color)
  expect(String(inv)).not.toBe(String(white)) // the color polyfill computed something
})
```
*/

/*{ "headTitle": "Theme, CSS variables and dark mode — tosijs-ui", "parent": "Helper Libraries", "description": "The tosijs-ui theme: CSS variables for spacing, colour and type shared by every component, with dark mode computed from your colours." }*/

import {
  Color,
  css,
  invertLuminance,
  StyleSheet,
  vars,
  XinStyleSheet,
  XinStyleRule,
} from 'tosijs'

// ============================================================================
// Theme Colors Interface
// ============================================================================

export interface ThemeColors {
  accent: Color
  background: Color
  text: Color
  // Optional overrides (derived automatically if not provided)
  accentText?: Color
  backgroundInset?: Color
  border?: Color
  shadow?: Color
  focus?: Color
}

// ============================================================================
// Default Colors
// ============================================================================

export const defaultColors: ThemeColors = {
  accent: Color.fromCss('#d92270'),
  background: Color.fromCss('#fafafa'),
  text: Color.fromCss('#222222'),
}

// ============================================================================
// Base Variables (shared across all components)
// ============================================================================

export const baseVariables: XinStyleRule = {
  // Spacing scale
  _tosiSpacingXs: '4px',
  _tosiSpacingSm: '8px',
  _tosiSpacing: '12px',
  _tosiSpacingLg: '16px',
  _tosiSpacingXl: '24px',

  // Typography
  _tosiFontFamily: 'system-ui, -apple-system, sans-serif',
  _tosiFontSize: '16px',
  _tosiLineHeight: '1.5',
  _tosiCodeFontFamily: 'ui-monospace, monospace',
  _tosiCodeFontSize: '14px',

  // Interactive
  _tosiTouchSize: '44px',
  _tosiBorderRadius: '4px',
  _tosiBorderRadiusLg: '8px',
  _tosiTransition: '0.15s ease-out',

  // A press: a layer over the control, a dim, and how long it takes to fade on release
  // (theme-chain.ts's chainPressable and chainPressed read them).
  _tosiPressBg: 'color-mix(in srgb, currentColor 12%, transparent)',
  _tosiPressOpacity: '1',
  _tosiPressRelease: '0.25s',
}

// ============================================================================
// Contrast
// ============================================================================

/**
 * WCAG 2 contrast ratio between two opaque colors. Throws on a translucent one: its real
 * contrast depends on what is behind it, and ignoring alpha measured the old 40%-opacity
 * placeholder at 4.74:1 where axe, compositing it, measured 1.88:1.
 */
export function contrastRatio(a: Color, b: Color): number {
  if (a.RGBA[3] < 1 || b.RGBA[3] < 1)
    throw new Error('contrastRatio: composite a translucent color first')
  const lum = (c: Color) => {
    const [r, g, bl] = c.RGBA.map((v) =>
      v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
    )
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/**
 * Black or white, whichever has the higher WCAG contrast against `color`.
 *
 * tosijs's `Color.contrasting()` decides by BT.601 luma, which is not what contrast is measured
 * in: it put white on `#009688` at 3.67:1, where black gives 5.72:1 (#4367). `tag-colors.ts`
 * had already switched its chips to this rule for the same reason.
 */
export function contrastingText(color: Color): Color {
  const c = color.opaque
  return contrastRatio(c, Color.black) >= contrastRatio(c, Color.white)
    ? Color.black
    : Color.white
}

/**
 * `color`, darkened (on a light `bg`) or brightened (on a dark one) just far enough to reach
 * `min` contrast against `bg`, so it keeps as much of its hue as AA allows.
 */
export function readableOn(color: Color, bg: Color, min = 4.5): Color {
  const darkBg = contrastRatio(bg, Color.black) < contrastRatio(bg, Color.white)
  // Measured on the hex the stylesheet will actually carry: rounding to 8-bit channels
  // can drop a ratio just over `min` to just under it.
  const shipped = (c: Color) => Color.fromCss(c.html)
  let c = shipped(color.opaque)
  for (let step = 0; step < 20 && contrastRatio(c, bg) < min; step++) {
    c = shipped(darkBg ? c.brighten(0.1) : c.darken(0.1))
  }
  return contrastRatio(c, bg) < min ? contrastingText(bg) : c
}

// ============================================================================
// Theme Creation Functions
// ============================================================================

/**
 * Creates color variables from ThemeColors
 */
export function createColorVariables(colors: ThemeColors): XinStyleRule {
  const { accent, background, text } = colors

  // Derive colors if not provided
  const accentText = colors.accentText ?? contrastingText(accent)
  const backgroundInset = colors.backgroundInset ?? background.darken(0.03)
  const border = colors.border ?? text.opacity(0.15)
  const shadow = colors.shadow ?? text.opacity(0.1)
  const focus = colors.focus ?? accent.opacity(0.5)

  return {
    // Core colors
    _tosiAccent: accent,
    _tosiAccentLight: accent.brighten(0.15),
    _tosiAccentDark: accent.darken(0.15),
    _tosiAccentText: accentText,

    // Backgrounds
    _tosiBg: background,
    _tosiBgInset: backgroundInset,
    _tosiBgHover: background.darken(0.05),
    _tosiBgActive: background.darken(0.1),

    // Text
    _tosiText: text,
    _tosiTextMuted: text.opacity(0.6),
    _tosiTextDisabled: text.opacity(0.4),

    // Borders and shadows
    _tosiBorder: border,
    _tosiBorderFocus: accent,
    _tosiShadow: shadow,
    _tosiShadowColor: shadow,

    // Focus ring
    _tosiFocusRing: `0 0 0 2px ${focus}`,

    // Input styling
    _tosiInputBg: background,
    _tosiInputBorder: border,
    _tosiInputBorderFocus: accent,

    // Button styling
    _tosiButtonBg: background,
    _tosiButtonText: text,
    _tosiButtonBorder: border,
    _tosiButtonHoverBg: background.darken(0.05),
    _tosiButtonActiveBg: accent,
    _tosiButtonActiveText: accentText,
  }
}

/**
 * Creates a complete theme stylesheet from colors
 */
export function createTheme(colors: ThemeColors): XinStyleSheet {
  return {
    ':root': {
      ...baseVariables,
      ...createColorVariables(colors),
    },
  }
}

/**
 * Creates a dark theme by inverting luminance of all color values. It asks the browser for its own
 * dark parts too (`color-scheme`): scrollbars, and controls that nothing styles.
 */
export function createDarkTheme(colors: ThemeColors): XinStyleSheet {
  const lightTheme = createTheme(colors)
  const rootStyles = lightTheme[':root'] as XinStyleRule

  return {
    ':root': { colorScheme: 'dark', ...invertLuminance(rootStyles) },
  }
}

/**
 * Applies a theme to the document
 * @param theme - The theme stylesheet to apply
 * @param id - Optional ID for the style element (default: 'tosi-theme')
 */
export function applyTheme(theme: XinStyleSheet, id = 'tosi-theme'): void {
  replaceStyleSheet(id, theme)
}

/**
 * Put `sheet` in the `<style id={id}>` element, creating it the first time.
 *
 * tosijs's `StyleSheet()` appends a new element on every call, whatever the id, so applying a
 * theme on every keystroke (or every frame of a colour-well drag) would pile up stylesheets.
 */
export function replaceStyleSheet(
  id: string,
  sheet: XinStyleSheet
): HTMLStyleElement {
  const existing = document.getElementById(id)
  if (existing?.tagName === 'STYLE') {
    existing.textContent = css(sheet)
    return existing as HTMLStyleElement
  }
  return StyleSheet(id, sheet)
}

// ============================================================================
// Pre-built Themes
// ============================================================================

export const baseTheme = createTheme(defaultColors)
export const baseDarkTheme = createDarkTheme(defaultColors)

// ============================================================================
// Backward Compatibility Aliases
// ============================================================================

/**
 * Creates CSS variable aliases for backward compatibility with --xin- prefix
 * Add this to your theme if migrating from older xinjs-ui versions
 */
export const legacyAliases: XinStyleRule = {
  // Icon variables
  '--xin-icon-size': vars.tosiIconSize,
  '--xin-icon-fill': vars.tosiIconFill,
  '--xin-icon-stroke': vars.tosiIconStroke,

  // Tab variables
  '--xin-tabs-bar-color': vars.tosiTabsBarColor,
  '--xin-tabs-bar-height': vars.tosiTabsBarHeight,
  '--xin-tabs-selected-color': vars.tosiTabsSelectedColor,

  // Generic variables that some components used
  '--spacing': vars.tosiSpacing,
  '--gap': vars.tosiSpacingSm,
  '--touch-size': vars.tosiTouchSize,
  '--background': vars.tosiBg,
  '--text-color': vars.tosiText,
  '--brand-color': vars.tosiAccent,
  '--brand-text-color': vars.tosiAccentText,
}

/**
 * Creates a theme with legacy aliases included
 */
export function createThemeWithLegacy(colors: ThemeColors): XinStyleSheet {
  const theme = createTheme(colors)
  return {
    ':root': {
      ...(theme[':root'] as XinStyleRule),
      ...legacyAliases,
    },
  }
}

// ============================================================================
// Component Variable Helpers
// ============================================================================

/**
 * Helper to create component-specific variables that derive from base variables
 *
 * Example usage in a component:
 * ```typescript
 * const selectVars = componentVars('select', {
 *   gap: varDefault.tosiSpacingSm('8px'),
 *   touchSize: varDefault.tosiTouchSize('44px'),
 * })
 * ```
 */
export function componentVars<T extends Record<string, string>>(
  componentName: string,
  defaults: T
): { [K in keyof T]: string } {
  const result = {} as { [K in keyof T]: string }
  for (const [key, value] of Object.entries(defaults)) {
    const varName = `--tosi-${componentName}-${key
      .replace(/([A-Z])/g, '-$1')
      .toLowerCase()}`
    result[key as keyof T] = `var(${varName}, ${value})`
  }
  return result
}
