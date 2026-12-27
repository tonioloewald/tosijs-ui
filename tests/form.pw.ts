import { test, expect } from './fixtures'

test.beforeEach(async ({ page }) => {
  // Go straight to the form doc. Its nav link lives inside a collapsed nav
  // section, and this test is about the form component, not navigation —
  // nav-link navigation is covered by doc-system.pw.ts.
  await page.goto('/form/')
  // await page.goto('https://ui.tosijs.net/form/')
})

test('forms work', async ({ page }) => {
  await expect(page.locator('h1')).toHaveText('forms')

  // The doc's first example has <tosi-field caption="Required field">; the
  // field renders a real <label>, so it's reachable by its caption.
  await expect(page.getByLabel('Required field').first()).toHaveValue('')
  // await expect(page.locator('tosi-form')).toBeVisible()
})

type Page = import('@playwright/test').Page

const example = (page: Page) => page.locator('tosi-example tosi-form').first()
const field = (page: Page, key: string) =>
  example(page).locator(`tosi-field[key="${key}"]`)

test("a field's content is its caption, and it keeps its input", async ({
  page,
}) => {
  const caption = (key: string) => field(page, key).locator('[part="caption"]')
  for (const [key, words] of [
    ['optional', 'Optional Field'],
    ['text', 'Tell us a long story'],
    ['boolean', '😃 Agreed?!'],
    ['color', 'favorite color'],
    ['tags', 'Tag List'],
    ['rating', 'Rate this form!'],
    ['amount', "What's it worth?"],
  ])
    await expect(caption(key)).toHaveText(words)
  // These two showed their caption where the input goes, and no input at all.
  await expect(example(page).getByLabel('Optional Field')).toBeVisible()
  await example(page).getByLabel('Agreed?!').check()
  expect(await field(page, 'boolean').evaluate((el: any) => el.value)).toBe(
    true
  )
})

test('a prefix and a suffix show beside the input', async ({ page }) => {
  const amount = field(page, 'amount').locator('[part="field"]')
  await expect(amount).toHaveAttribute('suffix', '(USD)')
  expect(
    await amount.evaluate((el) =>
      ['::before', '::after'].map((at) => getComputedStyle(el, at).content)
    )
  ).toEqual(['"$"', '"(USD)"'])
})

test('content that is a control is the input, slotted or not', async ({
  page,
}) => {
  await expect(example(page)).toBeVisible()
  const read = await page.evaluate(async () => {
    const { tosiField, tosiRating } = (window as any).xinjsui
    const { b, div, input, select, span } = (window as any).xinjs.elements
    const fields = [
      // With a caption already, whatever is loose is what it is the caption of.
      tosiField({ caption: 'Name' }, input({ id: 'loose' })),
      tosiField({ caption: 'Wealth' }, div('a host for something')),
      tosiField({ key: 'a' }, b('Rate'), ' it', tosiRating()),
      tosiField({ key: 'b' }, 'Pick', span(select())),
      tosiField({ key: 'c' }, 'Slotted', div({ slot: 'input' }, 'mine')),
      tosiField({ key: 'd' }),
    ]
    document.body.append(...fields)
    const frame = () => new Promise((done) => requestAnimationFrame(done))
    await frame()
    await frame()
    // A field that is moved keeps them where they were.
    document.body.append(...fields)
    await frame()
    const result = fields.map((f) => [
      f.parts.caption.textContent,
      f.parts.input.children[0]?.localName ?? '',
      f.parts.valueHolder.classList.contains('hidden'),
    ])
    fields.forEach((f) => f.remove())
    return result
  })
  expect(read).toEqual([
    ['Name', 'input', true],
    ['Wealth', 'div', true],
    ['Rate it', 'tosi-rating', true],
    ['Pick', 'span', true],
    ['Slotted', 'div', true],
    ['d', '', false],
  ])
})

test('on a phone the form lines up on the left', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 })
  const left = async (part: string, key = 'tags') =>
    (await field(page, key).locator(part).first().boundingBox())!.x
  await expect(field(page, 'tags').locator('[part="tagMenu"]')).toBeVisible()
  await expect(field(page, 'tags').locator('[part="caption"]')).toHaveCSS(
    'text-align',
    /^(left|start)$/
  )
  // The tag list has its own layout: the button is at its end, not in the middle.
  const list = (await field(page, 'tags')
    .locator('tosi-tag-list')
    .boundingBox())!
  const menu = (await field(page, 'tags')
    .locator('[part="tagMenu"]')
    .boundingBox())!
  expect(Math.abs(list.x + list.width - (menu.x + menu.width))).toBeLessThan(2)
  const start = await left('[part="caption"]')
  for (const [key, part] of [
    ['rating', 'tosi-rating svg'],
    ['color', '[part="rgb"]'],
  ])
    expect((await left(part, key)) - start).toBeLessThan(16)
})

test('a rating in a field shows what you choose', async ({ page }) => {
  // The field hands its control the value as text, and text drew no stars at all.
  const rating = field(page, 'rating').locator('tosi-rating')
  const stars = () =>
    rating.evaluate(({ parts }: any) =>
      Math.round((parts.filled.offsetWidth / parts.empty.offsetWidth) * 5)
    )
  await expect.poll(stars).toBe(0)
  await rating.locator('[part="empty"] svg').nth(1).click({ force: true })
  await page.mouse.move(0, 0)
  await expect.poll(stars).toBe(2)
  await page.keyboard.press('ArrowRight')
  await expect.poll(stars).toBe(3)
  expect(
    await example(page).evaluate((form: any) => Number(form.value.rating))
  ).toBe(3)
})
