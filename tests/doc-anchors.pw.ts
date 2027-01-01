import { test, expect } from './fixtures'

/*
Every heading and live example of a doc page can be linked to, and offers its link (#6338).
/select/ has an example under each of two headings, and headings with none.
*/
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tosijs-ui-tests-enabled', 'false')
    // What was copied, in every browser, whatever its clipboard permissions.
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          ;(window as any).copied = text
        },
      },
    })
  })
})

const copied = (page: any) => page.evaluate(() => (window as any).copied)
const ready = (page: any) =>
  expect(page.locator('tosi-example [part="example"]').first()).toBeAttached()

test('an example can be linked to by name, and by its old number', async ({
  page,
}) => {
  for (const hash of ['form-integration-example', 'example-2']) {
    await page.goto(`/select/#${hash}`)
    await ready(page)
    const example = page.locator('#form-integration-example')
    await expect(example).toHaveCount(1) // its source gave the id up
    await expect(example).toHaveJSProperty('tagName', 'TOSI-EXAMPLE')
    await expect(example).toBeInViewport({ ratio: 0.9 })
    await page.goto('about:blank')
  }
})

test('the page has the names before, and without, its script', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    ignoreHTTPSErrors: true,
    baseURL,
  })
  const page = await context.newPage()
  await page.goto('/select/#form-integration-example')
  const source = page.locator('pre#form-integration-example')
  await expect(source).toBeInViewport()
  // No script, nothing to copy with: no marks.
  await expect(page.locator('.heading-link')).toHaveCount(0)
  await context.close()
})

test("a heading's mark goes there and copies the address", async ({ page }) => {
  await page.goto('/select/')
  await ready(page)
  const heading = page.locator('#naming-a-select')
  const mark = heading.getByRole('link', { name: 'Copy link' })
  await heading.scrollIntoViewIfNeeded()
  await expect(mark).toHaveCSS('opacity', '0')
  await heading.hover()
  await expect(mark).toHaveCSS('opacity', '1')
  await mark.click()
  await expect(page).toHaveURL(/\/select\/#naming-a-select$/)
  await expect.poll(() => copied(page)).toBe(page.url())
  await expect(page.locator('tosi-notification')).toContainText('Link copied')
  // The page's title has none: its link is the page's own.
  await expect(page.locator('h1 .heading-link')).toHaveCount(0)
})

test('the keyboard reaches the mark, and sees it', async ({ page }) => {
  await page.goto('/select/')
  await ready(page)
  const mark = page.locator('#naming-a-select .heading-link')
  await page.locator('#naming-a-select').scrollIntoViewIfNeeded()
  await page.keyboard.press('Shift') // the last input was a key: focus is shown
  await mark.focus()
  await expect(mark).toHaveCSS('opacity', '1')
  await page.keyboard.press('Enter')
  await expect.poll(() => copied(page)).toMatch(/#naming-a-select$/)
})

test('with no clipboard it still goes there, and says where the link is', async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: undefined,
    })
  )
  await page.goto('/select/')
  await ready(page)
  await page.locator('#options').hover()
  await page.locator('#options .heading-link').click()
  await expect(page).toHaveURL(/#options$/)
  await expect(page.locator('tosi-notification')).toContainText(
    'The link is in the address bar'
  )
})

test('a mark never changes where a heading breaks', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/doc-site-system/')
  await expect
    .poll(() => page.locator('.heading-link').count())
    .toBeGreaterThan(20)
  const moved = await page.evaluate(() => {
    const headings = [...document.querySelectorAll('.heading-link')].map(
      (mark) => mark.parentElement!
    )
    const before = headings.map((h) => h.getBoundingClientRect().height)
    document.querySelectorAll('.heading-link').forEach((mark) => mark.remove())
    return headings.filter(
      (h, i) => Math.abs(h.getBoundingClientRect().height - before[i]) > 1
    ).length
  })
  expect(moved).toBe(0)
})

test('where nothing can hover the marks always show', async ({
  browser,
  baseURL,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'only Chromium emulates a phone')
  const context = await browser.newContext({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    ignoreHTTPSErrors: true,
    baseURL,
  })
  const page = await context.newPage()
  await page.goto('/select/')
  await expect(page.locator('#options .heading-link')).toHaveCSS(
    'opacity',
    '0.6'
  )
  await context.close()
})

test("an example's link is on its toolbar, and in its menu", async ({
  page,
}) => {
  await page.goto('/select/')
  await ready(page)
  const example = page.locator('#form-integration-example')
  await example.scrollIntoViewIfNeeded()
  await example.getByRole('link', { name: 'copy link' }).click()
  await expect(page).toHaveURL(/\/select\/#form-integration-example$/)
  await expect.poll(() => copied(page)).toBe(page.url())

  await page.evaluate(() => ((window as any).copied = ''))
  await example.getByTitle('view/edit code', { exact: true }).click()
  await example.locator('.source-menu').click()
  await page.getByText('Copy link', { exact: true }).click()
  await expect.poll(() => copied(page)).toBe(page.url())
})

test('an embedded doc browser has no address to give', async ({ page }) => {
  await page.goto('/select/')
  await page.waitForFunction(() => (window as any).xinjsui?.createDocBrowser)
  await page.evaluate(() => {
    const browser = (window as any).xinjsui.createDocBrowser({
      docs: [
        {
          filename: 'a.md',
          title: 'Alpha',
          path: 'a.md',
          text: '# Alpha\n\n## Beta\n\n```html\n<b>x</b>\n```',
        },
      ],
      projectName: 'probe',
      routing: 'memory',
    })
    browser.id = 'embedded'
    document.body.append(browser)
  })
  const embedded = page.locator('#embedded')
  await expect(embedded.locator('#beta')).toBeAttached()
  const example = embedded.locator('#beta-example [part="permalink"]')
  await expect(example).toBeAttached()
  await expect(example).toHaveAttribute('hidden')
  await expect(embedded.locator('.heading-link')).toHaveCount(0)
})

test('search goes to the example that has the word', async ({ page }) => {
  await page.goto('/select/')
  await ready(page)
  await page.keyboard.press('ControlOrMeta+k')
  const search = page.locator('tosi-palette.doc-search')
  await search.locator('.palette-input').fill('carousel arrows')
  const rows = search.locator('[role="option"]')
  await expect(rows.first().locator('.palette-title')).toHaveText('carousel')
  await rows.filter({ hasText: 'Example: carousel' }).click()
  await expect(page).toHaveURL(/\/carousel\/#carousel-example$/)
  await expect(page.locator('#carousel-example')).toBeInViewport()
})
