import { test, expect } from './fixtures'

/*
A page's tests run on the examples the reader is looking at. crud's selected a record, renamed
it, searched for 'ada', and left all of it there and in the URL. On a phone the open record
covers the list, so the search boxes seemed to do nothing, and a reload brought the search back
from the URL and failed the first test ("Expected 1 to be 3"). Every other spec turns the page
tests off, which is why none of them saw it.
*/
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('tosijs-ui-tests-enabled', 'true')
  )
})

const settled = async (page: any) => {
  const examples = page.locator('tosi-example:has(tosi-crud)')
  await expect(examples).toHaveCount(4)
  await expect(
    page.locator('tosi-example:has(tosi-crud):is(.-test-passed, .-test-failed)')
  ).toHaveCount(4, { timeout: 30_000 })
  const failed = await page
    .locator('tosi-example:has(tosi-crud).-test-failed .test-fail')
    .allTextContents()
  expect(failed).toEqual([])
  // As a reader first meets them: no record open, no search, nothing in the URL.
  const state = await page.evaluate(() =>
    [...document.querySelectorAll('tosi-crud')].map((crud: any) => ({
      search: crud.search,
      open: Boolean(crud.value),
    }))
  )
  expect(state).toEqual(
    Array.from({ length: 4 }, () => ({ search: '', open: false }))
  )
  expect(await page.evaluate(() => location.hash)).not.toMatch(/(id|q)=/)
}

test("crud's page tests leave its examples as they found them, and pass again on a reload", async ({
  page,
}) => {
  test.setTimeout(90_000)
  await page.goto('/crud/')
  await settled(page)
  await page.reload()
  await settled(page)
})
