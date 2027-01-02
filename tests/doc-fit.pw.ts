import { test, expect } from './fixtures'

/*
A page's words stay in its column (#6407): the column cuts off what is too wide for it, so a
table lost its last columns on a phone. `examples-show-something.pw.ts` checks that no page
loses anything; this is that what was cut off can be reached.
*/

const PAGE = '/doc-site-system/'
const phone = { width: 390, height: 800 }

/** How far a wide table's last column is from being in view, scrolled as far as it goes. */
const lastColumn = (box: any) => {
  box.scrollLeft = 1e6
  const cell = box.querySelector('tr').lastElementChild.getBoundingClientRect()
  // `|| 0`: a hair to the left of it rounds to -0, which isn't 0 to `toBe`.
  return Math.round(cell.right - box.getBoundingClientRect().right) || 0
}

test('a table too wide for the page scrolls, by keyboard too', async ({
  page,
  browserName,
}) => {
  await page.setViewportSize(phone)
  await page.goto(PAGE)
  const table = page.locator('.doc-content .table-scroll[tabindex="0"]').first()
  await table.waitFor()
  expect(await table.evaluate((box) => box.scrollLeft)).toBe(0)
  await table.focus()
  await expect(table).toBeFocused()
  // Playwright's WebKit scrolls nothing with the arrow keys, a bare box included.
  if (browserName !== 'webkit') {
    await page.keyboard.press('ArrowRight')
    await expect
      .poll(() => table.evaluate((box) => box.scrollLeft))
      .toBeGreaterThan(0)
  }
  expect(await table.evaluate(lastColumn)).toBe(0)
})

test('and before the page’s script has run', async ({ browser }) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: phone,
    ignoreHTTPSErrors: true,
  })
  const page = await context.newPage()
  await page.goto(PAGE)
  const clipped = await page
    .locator('.doc-content')
    .evaluate((column) => column.scrollWidth - column.clientWidth)
  expect(clipped).toBeLessThanOrEqual(1)
  const scrolls = await page
    .locator('.table-scroll')
    .evaluateAll(
      (boxes) => boxes.filter((b) => b.scrollWidth > b.clientWidth).length
    )
  expect(scrolls).toBeGreaterThan(0)
  await context.close()
})

test('a table that fits is not a stop for the Tab key', async ({ page }) => {
  await page.setViewportSize(phone)
  await page.goto(PAGE)
  const stops = page.locator('.table-scroll[tabindex]')
  await expect.poll(() => stops.count()).toBeGreaterThan(0)
  await page.setViewportSize({ width: 1280, height: 800 })
  // One of this page's tables is 7px too wide even here.
  await expect
    .poll(() =>
      page
        .locator('.table-scroll')
        .evaluateAll((boxes) =>
          boxes
            .filter(
              (b) =>
                b.hasAttribute('tabindex') !== b.scrollWidth > b.clientWidth
            )
            .map((b) => b.textContent!.trim().slice(0, 40))
        )
    )
    .toEqual([])
})

test('a word too long for the line breaks, but not in a live example', async ({
  page,
}) => {
  await page.setViewportSize(phone)
  await page.goto('/localize/')
  await page.locator('tosi-example .preview').first().waitFor()
  const heading = page.locator('.doc-content h2:has(code)').first()
  const past = await heading.evaluate((h) => {
    const words = document.createRange()
    words.selectNodeContents(h.querySelector('code')!)
    return words.getBoundingClientRect().right - h.getBoundingClientRect().right
  })
  expect(past).toBeLessThanOrEqual(0)
  const inExample = await page
    .locator('tosi-example .preview')
    .first()
    .evaluate((e) => getComputedStyle(e).overflowWrap)
  expect(inExample).toBe('normal')
})
