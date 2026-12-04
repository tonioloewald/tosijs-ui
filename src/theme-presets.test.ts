import { afterAll, describe, expect, test } from 'bun:test'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import path from 'path'
import { gzipSync } from 'zlib'
import { glassTheme, materialTheme } from './theme-presets'
import {
  applyThemePreset,
  deriveTheme,
  resolveTheme,
  componentThemeGenerator,
  themePresetStyleSheet,
  unsafeThemeValues,
} from './theme-data'
import { DOC_THEME_PRESETS } from './doc-system/theme-presets'
import { docSystemThemeGenerator } from './doc-system/doc-system-styles'

const PRESETS = { glass: glassTheme, material: materialTheme }

/*
#4670: tosijs-native's apps want these looks without the doc system. Importing the presets from
the doc system cost 32 KB gzip (the icon set and the doc-site stylesheet came with them), so the
owner's requirement was that the export be tree-shakeable. These bundle the real sources with
the `bun build` CLI and read the sourcemap for what came along.
*/
describe('tree-shaking (#4670)', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'tosi-presets-shake-'))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const src = (file: string) => JSON.stringify(path.resolve('src', file))

  function bundle(name: string, code: string) {
    const entry = path.join(dir, `${name}.js`)
    writeFileSync(entry, code)
    const out = path.join(dir, `out-${name}`)
    const build = Bun.spawnSync([
      'bun',
      'build',
      entry,
      '--minify',
      '--external',
      'tosijs',
      '--outdir',
      out,
      '--sourcemap=external',
    ])
    if (build.exitCode !== 0) throw new Error(build.stderr.toString())
    const js = readFileSync(path.join(out, `${name}.js`), 'utf8')
    const map = JSON.parse(
      readFileSync(path.join(out, `${name}.js.map`), 'utf8')
    )
    const sources = (map.sources as string[])
      .map((source) => path.basename(source))
      .filter((source) => source !== `${name}.js`)
    return { js, sources, gzip: gzipSync(js).length }
  }

  test('the presets module is data: it imports no code', () => {
    // Outside comments: the page's examples import code, as an app would.
    const source = readFileSync('src/theme-presets.ts', 'utf8').replace(
      /\/\*[\s\S]*?\*\//g,
      ''
    )
    const imports = source.match(/^import .*$/gm) ?? []
    expect(imports.length).toBeGreaterThan(0)
    expect(imports.filter((line) => !line.startsWith('import type'))).toEqual(
      []
    )
  })

  test('importing one preset bundles that preset alone', () => {
    const { js, sources } = bundle(
      'material-only',
      `import { materialTheme } from ${src('theme-presets.ts')}\nconsole.log(materialTheme)`
    )
    expect(sources).toEqual(['theme-presets.ts'])
    expect(js).toContain('#6750a4')
    expect(js).not.toContain('blur(16px)') // Glass's
  })

  test('applying a preset brings the theme maths, never the doc system or the icons', () => {
    const { sources, gzip } = bundle(
      'apply-glass',
      `import { glassTheme } from ${src('theme-presets.ts')}\n` +
        `import { applyThemePreset } from ${src('theme-data.ts')}\n` +
        `applyThemePreset(glassTheme)`
    )
    expect(sources.sort()).toEqual([
      'theme-chain.ts', // enablePressFeedback (#4739)
      'theme-data.ts',
      'theme-fonts.ts',
      'theme-presets.ts',
      'theme.ts',
    ])
    // Measured at 4.1 kB when this was written; the doc-system path was 32 kB.
    expect(gzip).toBeLessThan(6000)
  })
})

describe('the presets', () => {
  test('set only --tosi-* variables, every one safe to write', () => {
    for (const theme of Object.values(PRESETS)) {
      for (const values of Object.values(theme.modes ?? {})) {
        for (const name of Object.keys(values)) expect(name).toMatch(/^tosi-/)
      }
      expect(
        unsafeThemeValues(resolveTheme(theme, componentThemeGenerator))
      ).toEqual([])
      expect(theme.fonts).toBeUndefined() // web fonts are the app's call
    }
  })

  test('Material’s shadows stay dark in dark mode, in an app and on the doc site', () => {
    // A dark mode inverts colour literals, and the site's Material dark once had white shadows.
    const app = deriveTheme(materialTheme, componentThemeGenerator)
    expect(app.dark['tosi-shadow-color']).toBe('#0000004d')
    const doc = DOC_THEME_PRESETS.find(({ name }) => name === 'material')!
    const site = deriveTheme(doc.theme!, docSystemThemeGenerator)
    expect(site.dark['tosi-shadow-color']).toBe('#0000004d')
    for (const level of ['low', 'mid', 'high']) {
      expect(site.dark[`tosi-elevation-${level}`]).not.toMatch(/#fff/i)
      expect(site.dark[`tosi-elevation-${level}`]).toBe(
        app.dark[`tosi-elevation-${level}`]
      )
    }
  })

  test('the doc site’s presets carry every app value (one copy), less the colours it bridges', () => {
    const bridged = ['tosi-accent', 'tosi-bg', 'tosi-text', 'tosi-bg-inset']
    for (const [name, theme] of Object.entries(PRESETS)) {
      const doc = DOC_THEME_PRESETS.find((preset) => preset.name === name)!
      expect(doc.theme!.base).toMatchObject(theme.base!)
      for (const [mode, values] of Object.entries(theme.modes ?? {})) {
        for (const [variable, value] of Object.entries(values)) {
          if (bridged.includes(variable)) continue
          expect(doc.theme!.modes![mode][variable]).toBe(value)
        }
      }
    }
  })
})

describe('themePresetStyleSheet', () => {
  const OUTRANK = ':not(#tosi-theme-outrank)'

  test('scheme system: light on :root, the other modes under the device’s settings', () => {
    const sheet = themePresetStyleSheet(glassTheme)
    expect(Object.keys(sheet)).toEqual([
      `:root${OUTRANK}`,
      '@media (prefers-color-scheme: dark)',
      '@media (prefers-contrast: more) and (prefers-color-scheme: light)',
      '@media (prefers-contrast: more) and (prefers-color-scheme: dark)',
      ':where(:root)',
      ':where(body)',
    ])
    const dark = sheet['@media (prefers-color-scheme: dark)'] as Record<
      string,
      Record<string, string>
    >
    expect(dark[`:root${OUTRANK}`]._tosiBackdrop).toBe(
      glassTheme.modes!.dark['tosi-backdrop']
    )
    expect(sheet[':where(:root)']).toMatchObject({ colorScheme: 'light dark' })
  })

  test('scheme classes: the modes under .darkmode and .high-contrast, as on the doc site', () => {
    const sheet = themePresetStyleSheet(materialTheme, { scheme: 'classes' })
    expect(Object.keys(sheet)).toContain(`.darkmode${OUTRANK}`)
    expect(sheet[':where(.darkmode)']).toEqual({ colorScheme: 'dark' })
  })

  test('root: false writes only the variables; selectors scope them', () => {
    const sheet = themePresetStyleSheet(materialTheme, {
      root: false,
      selectors: { light: '.box' },
    })
    expect(Object.keys(sheet)[0]).toBe(`.box${OUTRANK}`)
    expect(Object.keys(sheet).some((key) => key.startsWith(':where'))).toBe(
      false
    )
  })

  test('accent replaces the preset’s, and what derives from it follows', () => {
    const sheet = themePresetStyleSheet(materialTheme, { accent: '#0b7a5c' })
    const light = sheet[`:root${OUTRANK}`] as Record<string, unknown>
    expect(String(light._tosiAccent)).toBe('#0b7a5c')
    // Material's tonal surface is a mix of the accent, so it follows without being rewritten.
    expect(light._tosiSurface).toContain('var(--tosi-accent)')
  })
})

describe('applyThemePreset', () => {
  test('writes one stylesheet, updated in place, and links no web font', () => {
    applyThemePreset(glassTheme, { id: 'preset-test' })
    const resolved = applyThemePreset(materialTheme, { id: 'preset-test' })
    const styles = document.querySelectorAll('style#preset-test')
    expect(styles.length).toBe(1)
    expect(styles[0].textContent).toContain('--tosi-radius: 12px')
    expect(resolved.light['tosi-radius']).toBe('12px')
    expect(document.querySelector('link[data-tosi-theme-font]')).toBe(null)
    styles[0].remove()
  })
})
