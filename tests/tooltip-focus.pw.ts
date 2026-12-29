import { test, expect } from './fixtures'

type Page = import('@playwright/test').Page

/*
Tab to a control that is off the screen and the browser scrolls to it. A scroll hides a tooltip,
and it was taking away the one still waiting to be shown (#5986).
*/

// Safari's Tab skips buttons; Option+Tab doesn't.
const tab = (page: Page, browserName: string) =>
  page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab')

async function build(page: Page, options: string): Promise<void> {
  await page.goto('/home/?page-tests=off')
  await page.waitForFunction(() => (window as any).xinjsui?.initTooltips)
  await page.evaluate((options) => {
    const { elements } = (window as any).xinjs
    const { initTooltips } = (window as any).xinjsui
    const { div, button } = elements
    initTooltips(options)
    const space = () => div({ style: { height: '3000px' } })
    document.body.replaceChildren(
      button({ id: 'first' }, 'First'),
      space(),
      button({ id: 'far', dataTooltip: 'About far' }, 'Far'),
      space(),
      div(
        // Not a stop itself, as Firefox makes a box that scrolls.
        {
          id: 'scroller',
          tabindex: '-1',
          style: { height: '200px', overflow: 'auto' },
        },
        space(),
        button({ id: 'inside', dataTooltip: 'About inside' }, 'Inside'),
        space()
      )
    )
    // The site's own layout doesn't scroll the page.
    for (const box of [document.documentElement, document.body])
      box.style.cssText = 'height: auto; overflow: visible; display: block'
    document.querySelector<HTMLElement>('#first')!.focus()
  }, JSON.parse(options))
}

for (const [how, options] of [
  ['as it comes', '{}'],
  ['with no delay', '{"delay": 0}'],
]) {
  test(`a control the keyboard scrolls to shows its tooltip, ${how}`, async ({
    page,
    browserName,
  }) => {
    await build(page, options)
    const tooltip = page.locator('.tosi-tooltip')
    for (const id of ['far', 'inside']) {
      const before = await page.evaluate(() => window.scrollY)
      await tab(page, browserName)
      await expect(page.locator(`#${id}`)).toBeFocused()
      await expect(page.locator(`#${id}`)).toBeInViewport()
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(before)
      await expect(tooltip).toHaveText(`About ${id}`)
      // And it stays, beside the control and not where the control was.
      await page.waitForTimeout(400)
      await expect(tooltip).toHaveCount(1)
      const [tip, control] = await Promise.all(
        [tooltip, page.locator(`#${id}`)].map((one) => one.boundingBox())
      )
      expect(Math.abs(tip!.y - control!.y)).toBeLessThan(80)
    }
  })
}

test('when the browser scrolls smoothly, it shows once the page is still', async ({
  page,
  browserName,
}) => {
  await build(page, '{"delay": 0}')
  await page.evaluate(() => {
    document.documentElement.style.scrollBehavior = 'smooth'
  })
  await tab(page, browserName)
  await expect(page.locator('.tosi-tooltip')).toHaveText('About far')
  await page.waitForTimeout(400)
  await expect(page.locator('.tosi-tooltip')).toHaveCount(1)
})

test('a scroll still hides a tooltip that is showing, and it stays hidden', async ({
  page,
  browserName,
}) => {
  await build(page, '{}')
  await tab(page, browserName)
  const tooltip = page.locator('.tosi-tooltip')
  await expect(tooltip).toHaveText('About far')
  await page.evaluate(() => window.scrollBy(0, 40))
  await expect(tooltip).toHaveCount(0)
  await page.waitForTimeout(600)
  await expect(tooltip).toHaveCount(0)
})

test('Escape while it is waiting is the end of it', async ({
  page,
  browserName,
}) => {
  await build(page, '{"delay": 400}')
  await tab(page, browserName)
  await expect(page.locator('#far')).toBeInViewport()
  await page.keyboard.press('Escape')
  await page.evaluate(() => window.scrollBy(0, 40))
  await page.waitForTimeout(800)
  await expect(page.locator('.tosi-tooltip')).toHaveCount(0)
})

// A button that says "Mute" says "Unmute" once it is on: a tooltip already showing kept the old
// word, for the keyboard only (1.21.2's CI caught it).
test('a tooltip that is showing follows its text', async ({
  page,
  browserName,
}) => {
  await build(page, '{}')
  const tooltip = page.locator('.tosi-tooltip')
  const change = (code: string) =>
    page.evaluate(
      (code) => new Function('far', code)(document.querySelector('#far')),
      code
    )
  await tab(page, browserName)
  await expect(tooltip).toHaveText('About far')
  await change(`far.dataset.tooltip = 'Changed'`)
  await expect(tooltip).toHaveText('Changed')
  await change(`far.title = 'A title'; delete far.dataset.tooltip`)
  await expect(tooltip).toHaveText('A title')

  // And under the pointer, where its title is held back.
  await page.locator('#far').hover()
  await change(`far.title = 'Another'`)
  await expect(tooltip).toHaveText('Another')
  await change(`far.dataset.tooltip = 'Its own'`)
  await expect(tooltip).toHaveText('Its own')
  await expect(tooltip).toHaveCount(1)

  await change(`delete far.dataset.tooltip; far.removeAttribute('title')`)
  await expect(tooltip).toHaveCount(0)
})

test('a tooltip a resize took away comes back when pointed at again', async ({
  page,
}) => {
  await build(page, '{"delay": 0}')
  // One that is on the screen: scrolling to it would hide its tooltip.
  const first = page.locator('#first')
  await first.evaluate((el: HTMLElement) => (el.dataset.tooltip = 'About it'))
  const tooltip = page.locator('.tosi-tooltip')
  await first.hover()
  await expect(tooltip).toBeVisible()
  const { width, height } = page.viewportSize()!
  await page.setViewportSize({ width, height: height - 20 })
  await expect(tooltip).toHaveCount(0)
  const { x, y } = (await first.boundingBox())!
  await page.mouse.move(x + 3, y + 3)
  await page.mouse.move(x + 6, y + 6)
  await expect(tooltip).toBeVisible()
})
