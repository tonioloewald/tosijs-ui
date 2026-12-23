import { test, expect } from './fixtures'

/*
#5701: on a phone, tapping an editable <tosi-select> focuses its field, the keyboard comes up
and scrolls the field into view, and that scroll closed the list the tap had just opened (the
owner: "sometimes tapping it seems to dismiss it instantly"). An editable select's list now
follows its field when a scroll moves it; a plain select's still closes, as menus do.

No engine here raises a keyboard, so the spec makes the scroll the keyboard would.
*/
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('tosijs-ui-tests-enabled', 'false')
  )
})

async function scrollPage(page: any, by: number) {
  await page.evaluate((by: number) => {
    const select = document.querySelector('tosi-select[editable]')!
    // The doc layout scrolls an inner container; scroll whatever holds the select.
    let scroller: Element | null = select.parentElement
    while (scroller && scroller.scrollHeight <= scroller.clientHeight + 1)
      scroller = scroller.parentElement
    ;(scroller ?? document.scrollingElement!).scrollBy(0, by)
  }, by)
}

test('an editable select keeps its list beside the field when the page scrolls', async ({
  page,
}) => {
  await page.goto('/select/')
  const select = page.locator('tosi-select[editable]').first()
  const field = select.locator('input[part="value"]')
  await field.scrollIntoViewIfNeeded()
  await field.click()
  const list = page.locator('tosi-float [role="listbox"]')
  await expect(list).toBeVisible()

  await scrollPage(page, 40)
  // A scroll event arrives on the next frame: wait it out, so a list it closed is gone.
  await page.evaluate(
    () =>
      new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  )
  await expect(list).toHaveCount(1)
  await expect(list).toBeVisible()
  // Still beside the field: the list's top edge is at the field's bottom edge, give or take.
  await expect
    .poll(async () => {
      const [f, l] = [(await field.boundingBox())!, (await list.boundingBox())!]
      return Math.min(
        Math.abs(l.y - (f.y + f.height)),
        Math.abs(f.y - (l.y + l.height))
      )
    })
    .toBeLessThan(24)
  await expect(field).toBeFocused()
  await page.keyboard.press('Escape')
})

test('a plain select still closes its list when the page scrolls', async ({
  page,
}) => {
  await page.goto('/select/')
  const select = page.locator('tosi-select:not([editable])').first()
  await select.scrollIntoViewIfNeeded()
  await select.locator('button[part="button"]').click()
  const list = page.locator('tosi-float [role="listbox"]')
  await expect(list).toBeVisible()
  await page.evaluate(() => {
    const select = document.querySelector('tosi-select:not([editable])')!
    let scroller: Element | null = select.parentElement
    while (scroller && scroller.scrollHeight <= scroller.clientHeight + 1)
      scroller = scroller.parentElement
    ;(scroller ?? document.scrollingElement!).scrollBy(0, 40)
  })
  await expect(list).toHaveCount(0)
})

/*
The owner's 👎: "Clicking on the caret does not work; it does work for the select above it." The
doc site makes icons click-through, so a click on the editable select's caret lands on the box
around the field, where nothing listened. The specs above only ever clicked the input.
*/
test('the caret of an editable select opens its list, and closes it again', async ({
  page,
}) => {
  await page.goto('/select/')
  const select = page.locator('tosi-select[editable]').first()
  const input = select.locator('input[part="value"]')
  const list = page.locator('tosi-float [role="listbox"]')
  await select.scrollIntoViewIfNeeded()
  const box = (await select
    .locator('[part="field"] > svg')
    .last()
    .boundingBox())!
  const caret = [box.x + box.width / 2, box.y + box.height / 2] as const

  await page.mouse.click(...caret)
  await expect(list).toBeVisible()
  // The list, not the input: a phone would raise its keyboard.
  await expect(input).not.toBeFocused()
  await page.mouse.click(...caret)
  await expect(list).toHaveCount(0)

  // With the input in use, the caret leaves it focused, so typing goes on filtering.
  await input.click()
  await expect(list).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(list).toHaveCount(0)
  await page.mouse.click(...caret)
  await expect(list).toBeVisible()
  await expect(input).toBeFocused()
})

test('a disabled editable select opens nothing', async ({ page }) => {
  await page.goto('/select/')
  const select = page.locator('tosi-select[editable]').first()
  await select.evaluate((el: any) => (el.disabled = true))
  await expect(select.locator('input[part="value"]')).toBeDisabled()
  const box = (await select
    .locator('[part="field"] > svg')
    .last()
    .boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await page.waitForTimeout(200)
  await expect(page.locator('tosi-float [role="listbox"]')).toHaveCount(0)
})
