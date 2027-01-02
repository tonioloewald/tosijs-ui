import { test, expect } from './fixtures'
import { layoutProblems } from '../src/visual-checks'

/*
That `layoutProblems` sees what it is for: each test breaks a good page the way a real change
could, and expects to be told. `examples-show-something.pw.ts` runs it over every page.
*/

test.beforeEach(async ({ page }) => {
  await page.goto('/menu/')
  await page.locator('tosi-doc-system header .site-brand').waitFor()
  await page.locator('tosi-example .preview svg').first().waitFor()
  await expect.poll(() => page.evaluate(layoutProblems)).toEqual([])
})

const addStyle = (content: string) => async (page: any) => {
  await page.addStyleTag({ content })
}

test('an icon whose viewBox is written view-box', async ({ page }) => {
  await page.evaluate(() => {
    const svg = document.querySelector('tosi-example .preview svg')!
    svg.setAttribute('view-box', svg.getAttribute('viewBox')!)
    svg.removeAttribute('viewBox')
  })
  const found = await page.evaluate(layoutProblems)
  expect(found.join('\n')).toContain('has `view-box`, not `viewBox`')
})

for (const [what, breakIt, says] of [
  [
    'icons that lost their size',
    addStyle(
      'header svg { width: 300px !important; height: 150px !important }'
    ),
    /<svg.*> is 300 x 150, more than <\w+/,
  ],
  [
    'something wider than the window',
    addStyle('tosi-doc-system { min-width: 2000px }'),
    /the page is 2000 wide in a window of \d+: .*<tosi-doc-system/,
  ],
  [
    'a heading that runs out of the column',
    addStyle('.doc-content h1 { width: 1500px }'),
    /is \d{4} wide, and cut off at \d+: .*<h1/,
  ],
  [
    'header buttons on top of each other',
    addStyle('header > * { margin-right: -60px !important }'),
    /overlap by/,
  ],
  [
    'an example wider than its column',
    addStyle('tosi-example { width: 150% !important }'),
    /<tosi-example.*wider than the column/,
  ],
] as const) {
  test(what, async ({ page }) => {
    await breakIt(page)
    const found = await page.evaluate(layoutProblems)
    expect(found.join('\n')).toMatch(says)
  })
}

test('a code block that scrolls is not a page that does', async ({ page }) => {
  await page.evaluate(() => {
    document.querySelector('pre')!.textContent = 'x'.repeat(5000)
  })
  expect(await page.evaluate(layoutProblems)).toEqual([])
})
