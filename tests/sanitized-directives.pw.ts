import { test, expect } from './fixtures'

type Page = import('@playwright/test').Page

/*
Sanitized HTML has no say in what the library does to it (1.21.1's second review). The sanitizer
took out event handlers and unsafe links, and left `data-tosi-localized`, which names attributes
for the library to write: `onerror` among them, as soon as the element was on the page. In 1.21.0
and before.
*/
const HANDLER = `<img alt="x" data-tosi-localized='{"onerror":"window.ran=(window.ran||0)+1","src":"x:y"}'>`
const LINK = `<a data-tosi-localized='{"href":"javascript:window.ran=1"}'>a link</a>`
const HOSTILE = `hello ${HANDLER} ${LINK}`

const setUp = async (page: Page, code: string) => {
  await page.addInitScript(() =>
    localStorage.setItem('tosijs-ui-tests-enabled', 'false')
  )
  await page.goto('/migrating/')
  await page.waitForFunction(() => !!(window as any).xinjsui?.tosiMd)
  await page.evaluate(
    ([source, hostile]) => {
      const host = document.createElement('div')
      host.id = 'host'
      host.style.cssText =
        'position:fixed;inset:0;z-index:5000;background:#fff;padding:20px'
      document.body.append(host)
      new Function('ui', 'elements', 'host', 'hostile', source)(
        (window as any).xinjsui,
        (window as any).xinjs.elements,
        host,
        hostile
      )
    },
    [code, HOSTILE]
  )
}
const outcome = async (page: Page) => {
  await page.waitForTimeout(400)
  return page.evaluate(() => ({
    ran: (window as any).ran ?? 0,
    unsafe: [...document.querySelectorAll('[onerror], [href^="javascript"]')]
      .length,
  }))
}
const SAFE = { ran: 0, unsafe: 0 }

test('markdown can’t have attributes written for it', async ({ page }) => {
  await setUp(page, `host.append(ui.tosiMd({ value: hostile }))`)
  await expect(page.locator('#host tosi-md img')).toHaveCount(1)
  expect(await outcome(page)).toEqual(SAFE)
  await page.evaluate(() => (window as any).xinjsui.updateLocalized())
  expect(await outcome(page)).toEqual(SAFE)
})

test('nor can a tooltip', async ({ page }) => {
  await setUp(
    page,
    `const { button } = elements
     ui.initTooltips({ delay: 0 })
     host.append(button({ id: 'first' }, 'first'), button({ id: 'b', title: hostile }, 'Hover'))`
  )
  await page.locator('#b').hover()
  await expect(page.locator('.tosi-tooltip')).toBeVisible()
  expect(await outcome(page)).toEqual(SAFE)
  await page.mouse.move(1, 700)
  await page.mouse.move(2, 700)
  await page.locator('#first').focus()
  await page.keyboard.press('Tab')
  await page.locator('#b').focus()
  await expect(page.locator('.tosi-tooltip')).toBeVisible()
  expect(await outcome(page)).toEqual(SAFE)
})

test('nor can HTML dropped on the page', async ({ page }) => {
  await setUp(
    page,
    `const { div } = elements
     ui.dragAndDrop.init()
     host.append(div({ id: 'zone', dataDrop: 'text/html', class: 'drag-target' }, 'drop here'))
     const data = new DataTransfer()
     data.setData('text/html', hostile)
     document.getElementById('zone').dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer: data }))`
  )
  expect(await page.locator('#zone').textContent()).toContain('hello')
  expect(await outcome(page)).toEqual(SAFE)
})

/*
The second lock: markup some other sanitizer passed (most keep `data-` attributes) still can't
have the directive write anything that runs.
*/
test('data-tosi-localized writes nothing that runs', async ({ page }) => {
  await setUp(
    page,
    `host.innerHTML = hostile + \`
       <iframe data-tosi-localized='{"srcdoc":"<script>parent.ran=1</script>"}'></iframe>
       <iframe data-tosi-localized='{"SRC":" java\\\\nscript:parent.ran=1"}'></iframe>
       <form><button id="act" data-tosi-localized='{"formaction":"javascript:window.ran=1","title":"Send"}'>go</button></form>
       <a id="help" data-tosi-localized='{"href":"/help/","title":"Help"}'>help</a>\``
  )
  expect(await outcome(page)).toEqual(SAFE)
  await expect(page.locator('#act')).toHaveAttribute('title', 'Send')
  await expect(page.locator('#act')).not.toHaveAttribute('formaction')
  // What it is for still works.
  await expect(page.locator('#help')).toHaveAttribute('href', '/help/')
  await expect(page.locator('#help')).toHaveAttribute('title', 'Help')
})
