import { test, expect, type Page } from './fixtures'

/*
<tosi-list> and listRow() in a browser (#4684): the look inherited from a container, swipes made
with real pointer drags, the Actions menu by keyboard, and rows readable in dark mode under a
theme preset (the colours were light-only fallbacks in tosijs-native's copy).
*/

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('tosijs-ui-tests-enabled', 'false')
  )
  await page.route('**/zz-bare.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html><head></head><body><script src="/iife.js"></script></body></html>',
    })
  )
})

async function bare(page: Page) {
  await page.goto('/zz-bare.html')
  await page.waitForFunction(() => !!(window as any).xinjsui?.tosiList)
}

test('the doc example follows the look its container is given', async ({
  page,
}) => {
  await page.goto('/list/')
  const list = page.locator('.list-demo tosi-list')
  await expect(list).toHaveAttribute('nav-style', 'ios')
  const height = () =>
    list
      .locator('.tosi-list-row')
      .first()
      .evaluate((row) => row.getBoundingClientRect().height)
  expect(await height()).toBeCloseTo(44, 0)
  await page.locator('[data-look="material"]').click()
  await expect(list).toHaveAttribute('nav-style', 'material')
  expect(await height()).toBeCloseTo(56, 0)
})

async function swipeRow(page: Page) {
  await bare(page)
  await page.evaluate(() => {
    const ui = (window as any).xinjsui
    ;(window as any).ran = []
    const record = (label: string) => ({
      label,
      run: () => (window as any).ran.push(label),
    })
    document.body.append(
      ui.tosiList(
        { style: 'width: 360px' },
        ui.listRow({
          title: 'Swipe me',
          swipe: { leading: [record('Pin')], trailing: [record('Delete')] },
        })
      )
    )
  })
  const row = page.locator('.tosi-list-row').first()
  await expect(row).toBeVisible()
  const box = (await row.boundingBox())!
  return { box, y: box.y + box.height / 2 }
}

const ran = (page: Page) => page.evaluate(() => (window as any).ran)

test('a long swipe runs the first action', async ({ page }) => {
  const { box, y } = await swipeRow(page)
  // past half the row, towards the start: the first trailing action runs
  await page.mouse.move(box.x + box.width - 10, y)
  await page.mouse.down()
  await page.mouse.move(box.x + 20, y, { steps: 12 })
  await page.mouse.up()
  await expect.poll(() => ran(page)).toEqual(['Delete'])
})

test('a short swipe leaves the row open, and a tap runs the action', async ({
  page,
}) => {
  const { box, y } = await swipeRow(page)
  // towards the end, a little: the leading side opens, and stays open
  await page.mouse.move(box.x + 20, y)
  await page.mouse.down()
  await page.mouse.move(box.x + 110, y, { steps: 8 })
  await page.mouse.up()
  const pin = page.locator('.tosi-list-row-action', { hasText: 'Pin' })
  await expect(pin).toBeVisible()
  expect(await ran(page)).toEqual([])
  await pin.click()
  await expect.poll(() => ran(page)).toEqual(['Pin'])
})

test('the Actions button offers the swipe actions by keyboard', async ({
  page,
}) => {
  await bare(page)
  await page.evaluate(() => {
    const ui = (window as any).xinjsui
    ;(window as any).ran = []
    document.body.append(
      ui.tosiList(
        ui.listRow({
          title: 'Row',
          swipe: {
            trailing: [
              {
                label: 'Delete',
                run: () => (window as any).ran.push('Delete'),
              },
            ],
          },
        })
      )
    )
  })
  const more = page.locator('.tosi-list-row-more')
  await more.focus()
  await page.keyboard.press('Enter')
  const item = page.getByRole('menuitem', { name: 'Delete' })
  await expect(item).toBeVisible()
  await page.keyboard.press('Enter')
  await expect
    .poll(() => page.evaluate(() => (window as any).ran))
    .toEqual(['Delete'])
})

for (const preset of ['glassTheme', 'materialTheme']) {
  test(`rows are readable in dark mode under ${preset}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await bare(page)
    const ratio = await page.evaluate(async (name) => {
      const ui = (window as any).xinjsui
      ui.applyThemePreset(ui[name])
      const list = ui.tosiList(
        { inset: true },
        ui.listRow({ title: 'Readable', subtitle: 'in the dark' })
      )
      document.body.append(list)
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      )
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
      const pageBg = getComputedStyle(document.documentElement).backgroundColor
      const background = paint(
        pageBg === 'rgba(0, 0, 0, 0)' ? '#000' : pageBg,
        getComputedStyle(list).backgroundColor
      )
      const title = list.querySelector('.tosi-list-row-title') as HTMLElement
      const text = paint(getComputedStyle(title).color)
      const [light, dark] = [luminance(text), luminance(background)].sort(
        (a, b) => b - a
      )
      return (light + 0.05) / (dark + 0.05)
    }, preset)
    expect(ratio).toBeGreaterThan(4.5)
  })
}
