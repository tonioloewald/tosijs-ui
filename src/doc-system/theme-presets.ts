/*
The doc site's Style presets: Original, and the app presets (`../theme-presets.ts`, where the
page documenting both lives) with the doc site's own variables added. Every preset's CSS is in
the site's stylesheet, scoped to a class (`tosi-style-glass`) on `<html>` and `<body>`.
*/

import type { XinStyleSheet } from 'tosijs'
import {
  resolveTheme,
  themeStyleSheet,
  THEME_MODE_SPECS,
  type ThemeData,
  type ThemePreset,
  type ThemeValues,
} from '../theme-data.js'
import { glassTheme, materialTheme } from '../theme-presets.js'
import { DOC_PRESET_NAMES, presetClass } from './preset-names.js'
import {
  docSystemThemeGenerator,
  type DocSystemTheme,
} from './doc-system-styles.js'

// A preset's `name` is also its class: `glass` → `tosi-style-glass`.
export type { ThemePreset }

/*
The doc site's presets are the app presets (`tosijs-ui/theme-presets`), one copy, plus the
doc site's own variables. Four `--tosi-*` colours are not taken from the app preset: the doc
site defines them as references to its own (`--tosi-bg` is `var(--background)`), so a theme
edited from a preset keeps them following its colours. Its own values for them are below.
*/
const BRIDGED = ['tosi-accent', 'tosi-bg', 'tosi-text', 'tosi-bg-inset']

const unbridged = (values: ThemeValues = {}): ThemeValues =>
  Object.fromEntries(
    Object.entries(values).filter(([name]) => !BRIDGED.includes(name))
  )

function onDocSite(app: ThemeData, doc: ThemeData): ThemeData {
  const modes: Record<string, ThemeValues> = {}
  for (const name of new Set([
    ...Object.keys(app.modes ?? {}),
    ...Object.keys(doc.modes ?? {}),
  ])) {
    modes[name] = { ...unbridged(app.modes?.[name]), ...doc.modes?.[name] }
  }
  return {
    base: { ...app.base, ...doc.base },
    modes,
    ...(doc.fonts ? { fonts: doc.fonts } : {}),
  }
}

const GLASS = onDocSite(glassTheme, {
  modes: {
    light: {
      'code-color': '#1f3699',
      'placeholder-color': '#1f3699',
      background: '#ffffff40',
      'background-shaded': '#ffffff26',
      'nav-bg': '#ffffff33',
      'header-bg': 'color-mix(in srgb, var(--brand-color) 72%, transparent)',
      'inset-bg': '#ffffff59',
      'code-bg': '#ffffff8c',
      'button-bg': '#ffffff59',
      'input-bg': '#ffffff73',
      'button-radius': '999px',
      'button-shadow':
        'inset 1px 1.5px 1px 0 #ffffffb3, inset -1px -1.5px 1px 0 #ffffff66, 0 2px 6px #0002',
      'input-border-shadow': 'inset 0 0 0 1px #ffffff99',
      'font-family': glassTheme.modes!.light['tosi-font-family'],
    },
    dark: {
      'brand-color': '#8fa2f5',
      'header-bg': 'color-mix(in srgb, var(--brand-color) 35%, transparent)',
      'header-color': 'var(--text-color)',
      'code-color': '#a9b8ff',
      'placeholder-color': '#a9b8ff',
      background: '#00000040',
      'background-shaded': '#ffffff0a',
      'nav-bg': '#0000004d',
      'inset-bg': '#ffffff14',
      'code-bg': '#00000066',
      'button-bg': '#ffffff1a',
      'input-bg': '#0000004d',
      'button-shadow':
        'inset 1px 1.5px 1px 0 #ffffff33, inset -1px -1.5px 1px 0 #ffffff1a, 0 2px 6px #0006',
      'input-border-shadow': 'inset 0 0 0 1px #ffffff26',
    },
  },
})

const MATERIAL = onDocSite(materialTheme, {
  base: { buttonBg: '#f3edf7', inputBg: '#fef7ff', codeBg: '#f7f2fa' },
  modes: {
    light: {
      'font-family': materialTheme.modes!.light['tosi-font-family'],
      // Material's tonal surfaces: the primary, a few percent into the background.
      'nav-bg': 'color-mix(in srgb, var(--brand-color) 5%, var(--background))',
      'button-radius': '20px',
      'input-radius': '4px',
      'quote-radius': '16px',
      'code-radius': '8px',
      'input-border-shadow': 'inset 0 0 0 1px #79747e',
    },
    dark: {
      'input-border-shadow': 'inset 0 0 0 1px #938f99',
    },
  },
  // The site links Roboto; an app's preset leaves web fonts to the app.
  fonts: [
    'https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=swap',
  ],
})

const PRESETS: Record<
  (typeof DOC_PRESET_NAMES)[number],
  Omit<ThemePreset, 'name'>
> = {
  original: { label: 'Original', theme: null },
  glass: { label: 'Glass', theme: GLASS },
  material: { label: 'Material', theme: MATERIAL },
}

/** The presets the doc site offers, named in preset-names.ts (which the build reads). */
export const DOC_THEME_PRESETS: ThemePreset[] = DOC_PRESET_NAMES.map(
  (name) => ({ name, ...PRESETS[name] })
)

export { presetClass }

/** A mode's selector, narrowed to a preset: `.darkmode` → `.darkmode.tosi-style-glass`. */
const presetSelector = (selector: string, name: string): string =>
  `${selector === ':root' ? '' : selector}.${presetClass(name)}`

/**
 * Every preset's CSS, each scoped to its class. A preset's base colours start from the site's
 * `theme`, as an edited theme's do.
 */
export function presetStyleSheet(
  presets: ThemePreset[] = DOC_THEME_PRESETS,
  base: DocSystemTheme = {}
): XinStyleSheet {
  const sheet: XinStyleSheet = {}
  for (const { name, theme } of presets) {
    if (!theme) continue
    const resolved = resolveTheme(
      {
        ...theme,
        base: { ...(base as Record<string, string>), ...theme.base },
      },
      docSystemThemeGenerator
    )
    const selectors = Object.fromEntries(
      THEME_MODE_SPECS.map((spec) => [
        spec.name,
        presetSelector(spec.selector, name),
      ])
    )
    Object.assign(sheet, themeStyleSheet(resolved, selectors))
  }
  return sheet
}
