import { test, expect } from './fixtures'

/*
A dialog's text follows a theme preset's text colour, as its surface does (#5334, from an
invoicing app). The surface went through the theme chain and the text didn't, so under a preset
in dark mode a confirm drew #222 on a near-black dialog.

On a bare page with only the iife: the doc site defines the legacy `--text-color` itself, which
hid the bug. Colours are read by painting them on a canvas, since a computed colour can be
`color(srgb …)` or `oklab(…)`, and a translucent (Glass) surface is composited over the page.
*/

test.beforeEach(async ({ page }) => {
  await page.route('**/zz-bare.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html><head></head><body><script src="/iife.js"></script></body></html>',
    })
  )
})

for (const preset of ['glassTheme', 'materialTheme']) {
  test(`a dialog's text is readable under ${preset} in dark mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto('/zz-bare.html')
    await page.waitForFunction(() => !!(window as any).xinjsui?.TosiDialog)
    const ratio = await page.evaluate(async (name) => {
      const ui = (window as any).xinjsui
      ui.applyThemePreset(ui[name])
      ui.TosiDialog.confirm('Readable?', 'In the dark')
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      )
      const dialog = document.querySelector('tosi-dialog dialog') as HTMLElement
      const title = dialog.querySelector('h3') as HTMLElement
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 1
      const context = canvas.getContext('2d', { willReadFrequently: true })!
      const paint = (...colors: string[]) => {
        context.clearRect(0, 0, 1, 1)
        for (const color of colors) {
          context.fillStyle = color
          context.fillRect(0, 0, 1, 1)
        }
        return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)]
      }
      const luminance = (rgb: number[]) => {
        const [r, g, b] = rgb.map((v) => {
          const c = v / 255
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
        })
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
      }
      const page = getComputedStyle(document.documentElement).backgroundColor
      const background = paint(
        page === 'rgba(0, 0, 0, 0)' ? '#000' : page,
        getComputedStyle(dialog).backgroundColor
      )
      const text = paint(getComputedStyle(title).color)
      const [light, dark] = [luminance(text), luminance(background)].sort(
        (a, b) => b - a
      )
      return (light + 0.05) / (dark + 0.05)
    }, preset)
    expect(ratio).toBeGreaterThan(4.5)
  })
}

// Two buttons in the footer slot get the gap OK gets; they sat touching (1.20.12).
test('buttons in the footer slot are spaced like OK', async ({ page }) => {
  await page.goto('/zz-bare.html')
  await page.waitForFunction(() => !!(window as any).xinjsui?.TosiDialog)
  const gaps = await page.evaluate(async () => {
    const { tosiDialog } = (window as any).xinjsui
    const { button } = (window as any).xinjs.elements
    const dialog = tosiDialog(
      button({ slot: 'footer' }, 'One'),
      button({ slot: 'footer' }, 'Two')
    )
    document.body.append(dialog)
    void dialog.showModal()
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 50)))
    const boxes = [...dialog.querySelectorAll('footer button')].map((b: any) =>
      b.getBoundingClientRect()
    )
    return boxes.slice(1).map((b, i) => Math.round(b.left - boxes[i].right))
  })
  expect(gaps).toEqual([10, 10])
})
