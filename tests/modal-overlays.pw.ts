import { test, expect, type Page } from './fixtures'

/*
What is popped from inside a modal dialog opens above it, and works (#4357).

A modal dialog is drawn above everything in the page, and makes everything outside itself dead to
the pointer and the keyboard. Menus, lists and tooltips were put on <body>, so a select in a
`<tosi-dialog>` opened its list behind the dialog. A mouse drag was tracked on a sheet on <body>,
and got nothing.

On a bare page that loads only the iife. Clicks are real ones: Playwright refuses to click what
something else covers.
*/
const barePage = async (page: Page, baseURL?: string) => {
  await page.goto(`${baseURL}/robots.txt`)
  await page.setContent('<!doctype html><body></body>')
  await page.addScriptTag({ url: `${baseURL}/iife.js` })
}

// `content(ui, elements)` is what goes in a <tosi-dialog id="dialog">, shown modally.
const inDialog = async (page: Page, content: string) => {
  await page.evaluate((content) => {
    const { xinjs, xinjsui } = window as any
    const dialog = xinjsui.tosiDialog(
      { id: 'dialog' },
      ...new Function('ui', 'elements', `return ${content}`)(
        xinjsui,
        xinjs.elements
      )
    )
    document.body.append(dialog)
    void dialog.showModal()
  }, content)
  await expect(page.locator('#dialog dialog')).toBeVisible()
  // It gives its OK button the focus a frame after it opens.
  await expect(page.locator('#dialog [part=ok]')).toBeFocused()
}

const isOpen = (page: Page) =>
  page.evaluate(
    () => (document.querySelector('#dialog dialog') as HTMLDialogElement).open
  )

const valueOf = (page: Page, selector: string) =>
  page.evaluate(
    (selector) => (document.querySelector(selector) as any).value,
    selector
  )

test('a select in a modal dialog opens its list above it, beside the select', async ({
  page,
  baseURL,
}) => {
  await barePage(page, baseURL)
  await inDialog(
    page,
    `[ui.tosiSelect({ id: 'select', options: 'one,two,three,four,five,six', value: 'one' })]`
  )
  await page.locator('#select button').click()
  const list = page.locator('[role=listbox]')
  await expect(list).toBeVisible()

  const [select, options, dialog] = await Promise.all(
    ['#select', '[role=listbox]', '#dialog dialog'].map((selector) =>
      page.locator(selector).boundingBox()
    )
  )
  expect(Math.abs(options!.x - select!.x)).toBeLessThan(2)
  expect(Math.abs(options!.y - select!.y - select!.height)).toBeLessThan(2)
  // The last option is past the dialog's edge, which cuts off what is in it.
  expect(options!.y + options!.height).toBeGreaterThan(
    dialog!.y + dialog!.height
  )
  await page.getByRole('option', { name: 'six' }).click()
  expect(await valueOf(page, '#select')).toBe('six')
  await expect(list).toHaveCount(0)
  expect(await isOpen(page)).toBe(true)
})

test('the list looks as it does on the page', async ({ page, baseURL }) => {
  await barePage(page, baseURL)
  const look = () =>
    page.evaluate(() => {
      const float = document.querySelector('tosi-float')!
      const style = getComputedStyle(float)
      const { width, height } = float.getBoundingClientRect()
      return {
        width,
        height,
        ...Object.fromEntries(
          [
            'padding',
            'margin',
            'borderWidth',
            'backgroundColor',
            'overflow',
          ].map((name) => [name, (style as any)[name]])
        ),
      }
    })
  await page.evaluate(() => {
    const { tosiSelect } = (window as any).xinjsui
    document.body.append(
      tosiSelect({ id: 'outside', options: 'one,two', value: 'one' })
    )
  })
  await page.locator('#outside button').click()
  const onThePage = await look()
  expect(
    await page.evaluate(() => {
      const float = document.querySelector('tosi-float')!
      return [float.parentElement!.localName, float.hasAttribute('popover')]
    })
  ).toEqual(['body', false])
  await page.keyboard.press('Escape')

  await inDialog(
    page,
    `[ui.tosiSelect({ id: 'inside', options: 'one,two', value: 'one' })]`
  )
  await page.locator('#inside button').click()
  expect(await look()).toEqual(onThePage)
})

test('Escape closes the list, and the next one the dialog', async ({
  page,
  baseURL,
}) => {
  await barePage(page, baseURL)
  await inDialog(
    page,
    `[
      ui.tosiSelect({ id: 'select', options: 'one,two', value: 'one' }),
      ui.tosiSelect({ id: 'editable', options: 'one,two', editable: true }),
    ]`
  )
  for (const control of ['#select button', '#editable input']) {
    await page.locator(control).focus()
    await page.keyboard.press('ArrowDown')
    await expect(page.locator('[role=listbox]')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('[role=listbox]')).toHaveCount(0)
    expect(await isOpen(page), control).toBe(true)
    await expect(page.locator(control)).toBeFocused()
  }
  await page.keyboard.press('Escape')
  await expect.poll(() => isOpen(page)).toBe(false)
})

test('a menu and its submenu work in a dialog that is in a form', async ({
  page,
  baseURL,
}) => {
  await barePage(page, baseURL)
  await inDialog(
    page,
    `[ui.tosiMenu({
      id: 'menu',
      menuItems: [
        { caption: 'More', menuItems: [{ caption: 'Deep', action() { window.did = 'Deep' } }] },
      ],
    }, 'Menu')]`
  )
  await page.evaluate(() => {
    const w = window as any
    // Moved, a dialog is no longer a modal one, so it is shown again.
    const dialog = document.querySelector('#dialog') as any
    dialog.close()
    const form = document.createElement('form')
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      w.submitted = true
    })
    form.append(dialog)
    document.body.append(form)
    void dialog.showModal()
  })
  await page.locator('#menu button').click()
  await page.getByRole('menuitem', { name: 'More' }).click()
  await page.getByRole('menuitem', { name: 'Deep' }).click()
  expect(
    await page.evaluate(() => {
      const { did, submitted } = window as any
      return { did, submitted }
    })
  ).toEqual({ did: 'Deep', submitted: undefined })
  await expect(page.locator('tosi-float')).toHaveCount(0)
})

test('a tooltip and a search field’s hints show above the dialog', async ({
  page,
  baseURL,
}) => {
  await barePage(page, baseURL)
  await inDialog(
    page,
    `[
      elements.button({ id: 'tipped', dataTooltip: 'What it does' }, 'Do it'),
      ui.tosiSearchField({
        id: 'search',
        hints: [(text) => ({ caption: 'is ' + text, tag: { caption: text, value: text } })],
      }),
    ]`
  )
  await page.evaluate(() => (window as any).xinjsui.initTooltips({ delay: 0 }))
  await page.locator('#tipped').hover()
  await expect(page.getByRole('tooltip')).toBeVisible()
  // A tooltip lets the pointer through, but what it is in does not.
  expect(
    await page.evaluate(() => {
      const { left, top, width, height } = document
        .querySelector('[role=tooltip]')!
        .getBoundingClientRect()
      return document.elementFromPoint(left + width / 2, top + height / 2)
        ?.localName
    })
  ).toBe('tosi-float')

  await page.locator('#search input').fill('red')
  await page.getByRole('option', { name: 'is red' }).click()
  expect((await valueOf(page, '#search')).tags).toHaveLength(1)
})

test('a list left open when its dialog closes is closed too', async ({
  page,
  baseURL,
}) => {
  await barePage(page, baseURL)
  await inDialog(
    page,
    `[ui.tosiSelect({ id: 'select', options: 'one,two', value: 'one' })]`
  )
  const button = page.locator('#select button')
  await button.click()
  await expect(button).toHaveAttribute('aria-expanded', 'true')
  await page.evaluate(() => (document.querySelector('#dialog') as any).close())
  await expect(page.locator('tosi-float')).toHaveCount(0)
  await page.evaluate(
    () => void (document.querySelector('#dialog') as any).showModal()
  )
  await expect(button).toBeVisible()
  await expect(button).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('tosi-float')).toHaveCount(0)
})

test('a select slotted into another library’s modal dialog', async ({
  page,
  baseURL,
}) => {
  await barePage(page, baseURL)
  await page.evaluate(() => {
    customElements.define(
      'their-modal',
      class extends HTMLElement {
        constructor() {
          super()
          this.attachShadow({ mode: 'open' }).innerHTML =
            '<dialog><slot name="body"></slot></dialog>'
        }
      }
    )
    const { tosiSelect } = (window as any).xinjsui
    const modal = document.createElement('their-modal')
    const body = document.createElement('div')
    body.slot = 'body'
    body.append(tosiSelect({ id: 'select', options: 'one,two', value: 'one' }))
    modal.append(body)
    document.body.append(modal)
    modal.shadowRoot!.querySelector('dialog')!.showModal()
  })
  await page.locator('#select button').click()
  await page.getByRole('option', { name: 'two' }).click()
  expect(await valueOf(page, '#select')).toBe('two')
  await expect(page.locator('tosi-float')).toHaveCount(0)
})

test('a select in a popover, which the click on its list leaves open', async ({
  page,
  baseURL,
}) => {
  await barePage(page, baseURL)
  await page.evaluate(() => {
    const { tosiSelect } = (window as any).xinjsui
    const panel = document.createElement('div')
    panel.id = 'panel'
    panel.setAttribute('popover', 'auto')
    panel.append(tosiSelect({ id: 'select', options: 'one,two', value: 'one' }))
    document.body.append(panel)
    panel.showPopover()
  })
  await page.locator('#select button').click()
  await page.getByRole('option', { name: 'two' }).click()
  expect(await valueOf(page, '#select')).toBe('two')
  expect(
    await page.evaluate(() =>
      document.querySelector('#panel')!.matches(':popover-open')
    )
  ).toBe(true)
})

test('a mouse drag works in a modal dialog, and then outside it', async ({
  page,
  baseURL,
}) => {
  await barePage(page, baseURL)
  const box = (id: string) =>
    `elements.div({ id: '${id}', style: { position: 'relative', width: '200px', height: '80px' } }, ui.tosiSizer())`
  const drag = async (id: string) => {
    const { x, y, width, height } = (await page
      .locator(`#${id}`)
      .boundingBox())!
    await page.mouse.move(x + width - 8, y + height - 8)
    await page.mouse.down()
    await page.mouse.move(x + width + 12, y + height + 2, { steps: 4 })
    await page.mouse.up()
    // The button is up, so this moves nothing.
    await page.mouse.move(x + width + 60, y + height + 60)
    return page.evaluate((id) => document.getElementById(id)!.offsetWidth, id)
  }
  await inDialog(page, `[${box('inside')}]`)
  expect(await drag('inside')).toBe(220)

  await page.evaluate((box) => {
    const { xinjs, xinjsui } = window as any
    ;(document.querySelector('#dialog') as any).close()
    document.body.append(
      new Function('ui', 'elements', `return ${box}`)(xinjsui, xinjs.elements)
    )
  }, box('outside'))
  await expect.poll(() => isOpen(page)).toBe(false)
  expect(await drag('outside')).toBe(220)
})
