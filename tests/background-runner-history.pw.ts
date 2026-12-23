import { test, expect } from './fixtures'

/*
The background test runner sent one hidden frame from page to page, and each navigation added a
step to the reader's Back button: 28 in 24 seconds on a page, in Chromium and WebKit alike. Back
then moved a frame nobody could see ("I need to go back twice", 1.20.12's checklist). Each page
gets a frame of its own now, and a push inside one replaces.
*/
test('running tests in the background leaves the Back button alone', async ({
  page,
}) => {
  test.setTimeout(180_000)
  await page.addInitScript(() =>
    localStorage.setItem('tosijs-ui-tests-enabled', 'true')
  )
  const loaded = new Set<string>()
  page.on('framenavigated', (frame) => {
    if (frame.url().includes('_testMode')) loaded.add(frame.url())
  })
  // A page with no tests of its own, so nothing on it writes history either.
  await page.goto('/')
  await expect(page.locator('tosi-doc-system')).toBeVisible()
  await expect(page.locator('iframe[src*="_testMode"]')).toHaveCount(1)
  const before = await page.evaluate(() => history.length)
  // The whole run, so a page whose own examples write history is in it (crud, hash-state).
  const pages = await page.evaluate(
    async () => (await (window as any).__docTestResults).pagesWithTests
  )
  expect(pages).toBeGreaterThan(20)
  expect(loaded.size).toBeGreaterThan(20)
  // One is /router/'s: its hash-routing example assigns `location.hash`, which always adds an
  // entry and can't be made to replace.
  expect(await page.evaluate(() => history.length)).toBeLessThanOrEqual(
    before + 1
  )
})
