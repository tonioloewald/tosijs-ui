import { test, expect } from './fixtures'

/*
Text on everything that floats, and in every field with a fill of its own, is readable under every
kind of theme (#6241).

A surface's background and its text have to come from the same theme. Three times a component took
one from it and not the other: a menu (#4813), a dialog under a preset (#5334), and a dialog under
`createDarkTheme()`, which was near-white on white.

On a bare page with only the iife: the doc site defines the legacy `--background` and
`--text-color` itself, which hid it each time. Colours are read by painting them on a canvas, one
over the other from the page up, since a computed colour can be `oklab(…)` or translucent.
*/

const THEMES = {
  'no theme': () => undefined,
  createTheme: (ui: any) => ui.applyTheme(ui.createTheme(ui.__colors)),
  createDarkTheme: (ui: any) => ui.applyTheme(ui.createDarkTheme(ui.__colors)),
  glass: (ui: any) => ui.applyThemePreset(ui.glassTheme),
  material: (ui: any) => ui.applyThemePreset(ui.materialTheme),
}

for (const [name, apply] of Object.entries(THEMES))
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`text on every surface: ${name}, ${colorScheme}`, async ({ page }) => {
      await page.route('**/zz-bare.html', (route) =>
        route.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><html><head></head><body><script src="/iife.js"></script></body></html>',
        })
      )
      await page.emulateMedia({ colorScheme })
      await page.goto('/zz-bare.html')
      await page.waitForFunction(() => !!(window as any).xinjsui?.TosiDialog)
      await page.evaluate((apply) => {
        const { xinjs, xinjsui } = window as any
        const { Color } = xinjs
        const colors = {
          accent: Color.fromCss('#0064d2'),
          background: Color.fromCss('#ffffff'),
          text: Color.fromCss('#1a1a1a'),
        }
        new Function('ui', `(${apply})(ui)`)(
          new Proxy(xinjsui, {
            get: (ui, key) => (key === '__colors' ? colors : ui[key]),
          })
        )
        // What an app's own page does with a theme.
        document.body.style.cssText =
          'background: var(--tosi-bg); color: var(--tosi-text)'
      }, String(apply))

      const contrast = (selector: string) =>
        page.locator(selector).evaluate((element) => {
          const canvas = document.createElement('canvas')
          canvas.width = canvas.height = 1
          const context = canvas.getContext('2d', { willReadFrequently: true })!
          const luminance = () => {
            const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map(
              (v) => {
                const c = v / 255
                return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
              }
            )
            return 0.2126 * r + 0.7152 * g + 0.0722 * b
          }
          const paint = (color: string) => {
            context.fillStyle = color
            context.fillRect(0, 0, 1, 1)
          }
          const layers: string[] = []
          for (
            let node: Element | null = element;
            node;
            node =
              node.parentElement ??
              (node.getRootNode() as ShadowRoot).host ??
              null
          )
            layers.unshift(getComputedStyle(node).backgroundColor)
          // The page's own: a computed background says nothing of a gradient, which Glass has.
          const page = document.createElement('div')
          page.style.background = 'var(--tosi-bg, #fff)'
          document.body.append(page)
          paint(getComputedStyle(page).backgroundColor)
          page.remove()
          layers.forEach(paint)
          const background = luminance()
          paint(getComputedStyle(element).color)
          const [light, dark] = [luminance(), background].sort((a, b) => b - a)
          return Math.round(((light + 0.05) / (dark + 0.05)) * 10) / 10
        })

      const read: Record<string, number> = {}
      const look = async (what: string, selector: string) => {
        await expect(page.locator(selector)).toBeVisible()
        read[what] = await contrast(selector)
      }

      await page.evaluate(() => {
        const { xinjs, xinjsui } = window as any
        const { div, button } = xinjs.elements
        document.body.append(
          div(
            { style: { padding: '20px' } },
            xinjsui.tosiSelect({ id: 'select', options: 'one,two', value: '' }),
            xinjsui.tosiSearchField({
              id: 'search',
              hints: [
                (text: string) =>
                  ['is ', 'not '].map((word) => ({
                    caption: word + text,
                    tag: { caption: text, value: word + text },
                  })),
              ],
            }),
            button({ id: 'tipped', dataTooltip: 'What it does' }, 'Do it'),
            xinjsui.tosiSelect({
              id: 'editable',
              options: 'one,two',
              value: 'one',
              editable: true,
            }),
            xinjsui.tosiTagList({
              id: 'tags',
              value: ['red'],
              availableTags: ['red', 'blue'],
              editable: true,
            }),
            xinjsui.tosiMonth({ id: 'month', value: '2026-12-15' }),
            xinjsui.tosiPalette({
              id: 'palette',
              sources: [() => [{ id: 'a', title: 'A command' }]],
            })
          )
        )
        xinjsui.initTooltips({ delay: 0 })
      })

      await look('an editable select', '#editable input')
      await look('a tag list’s arrow', '#tags [part=tagMenu]')
      await look('a weekday', '#month [data-date="2026-12-16"]')
      await look('a weekend day', '#month [data-date="2026-12-19"]')
      await look('the palette’s button', '#palette .palette-trigger')

      await page.locator('#select button').click()
      await look(
        'an option',
        '[role=option]:nth-of-type(2) > span:nth-child(2)'
      )
      await page.keyboard.press('Escape')

      await page.locator('#search input').fill('red')
      await look('what is typed in a search', '#search input')
      await look('a suggestion', '[role=option]:has-text("not red") span')
      await page.keyboard.press('ArrowDown')
      await look('the one chosen', '[role=option][aria-selected=true] span')
      await page.keyboard.press('Escape')

      await page.locator('#tipped').hover()
      await look('a tooltip', '[role=tooltip]')

      await page.evaluate(() => {
        const { xinjsui } = window as any
        xinjsui.postNotification({ message: 'A note', type: 'error' })
      })
      await look('a notification', 'tosi-notification .text')

      await page.evaluate(
        () => void (window as any).xinjsui.TosiDialog.confirm('Sure?', 'Title')
      )
      await look('a dialog’s title', 'tosi-dialog h3')
      await look('a dialog’s message', 'tosi-dialog p')

      await page.keyboard.press('Escape')

      await page.evaluate(() =>
        (document.querySelector('#palette') as any).open()
      )
      await page
        .locator('#palette .palette-field :is(input, textarea)')
        .fill('a')
      await look('a result in the palette', '#palette [role=option]')

      const hard = Object.entries(read).filter(([, ratio]) => ratio < 4.5)
      expect(hard, JSON.stringify(read)).toEqual([])
    })
  }
