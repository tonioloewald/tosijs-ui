import { test, expect, type Page } from './fixtures'

/*
A popped menu takes focus and gives it back (#4808), and its colours follow the theme (#4813).

On a bare page that loads only the iife: the doc site sets its own `--menu-item-*`, which
would hide whether the menu's own defaults follow a theme.
*/
const barePage = async (page: Page, baseURL?: string) => {
  await page.goto(`${baseURL}/robots.txt`)
  await page.setContent('<!doctype html><body></body>')
  await page.addScriptTag({ url: `${baseURL}/iife.js` })
}

// The focused element's text, or `#id`, looking inside shadow roots.
const focused = (page: Page) =>
  page.evaluate(() => {
    let el = document.activeElement
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement
    if (!el || el === document.body) return 'body'
    return el.id ? `#${el.id}` : (el.textContent ?? '').trim()
  })

const addTrigger = (page: Page, menuItems: string) =>
  page.evaluate((menuItems) => {
    const { popMenu } = (window as any).xinjsui
    const w = window as any
    w.fired = []
    const field = document.createElement('input')
    field.id = 'field'
    const trigger = document.createElement('button')
    trigger.id = 'trigger'
    trigger.textContent = 'Open'
    document.body.append(trigger, field)
    const items = new Function('fired', 'field', `return ${menuItems}`)(
      w.fired,
      field
    )
    trigger.addEventListener('click', () =>
      popMenu({ target: trigger, menuItems: items })
    )
  }, menuItems)

test('a menu opened from a focused button takes focus, and its keys move it', async ({
  page,
  baseURL,
}) => {
  await barePage(page, baseURL)
  await addTrigger(
    page,
    `[
      { caption: 'Alpha', action() { fired.push('Alpha') } },
      { caption: 'Beta', enabled: () => false, action() {} },
      null,
      { caption: 'Gamma', action() {} },
      { caption: 'Delta', action() {} },
    ]`
  )
  await page.locator('#trigger').focus()
  await page.keyboard.press('Enter')
  expect(await focused(page)).toBe('Alpha')
  await page.keyboard.press('ArrowDown')
  expect(await focused(page)).toBe('Gamma') // Beta is disabled
  await page.keyboard.press('End')
  expect(await focused(page)).toBe('Delta')
  await page.keyboard.press('ArrowDown')
  expect(await focused(page)).toBe('Alpha')
  await page.keyboard.press('ArrowUp')
  expect(await focused(page)).toBe('Delta')
  await page.keyboard.press('Home')
  expect(await focused(page)).toBe('Alpha')
  await page.keyboard.press('Escape')
  await expect(page.locator('.tosi-menu')).toHaveCount(0)
  expect(await focused(page)).toBe('#trigger')
  expect(await page.evaluate(() => (window as any).fired)).toEqual([])
})

test('choosing an item gives focus back, unless its action moved it', async ({
  page,
  baseURL,
}) => {
  await barePage(page, baseURL)
  await addTrigger(
    page,
    `[
      { caption: 'Plain', action() { fired.push('Plain') } },
      { caption: 'To the field', action() { field.focus() } },
    ]`
  )
  await page.locator('#trigger').focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await expect(page.locator('.tosi-menu')).toHaveCount(0)
  expect(await page.evaluate(() => (window as any).fired)).toEqual(['Plain'])
  expect(await focused(page)).toBe('#trigger')

  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page.locator('.tosi-menu')).toHaveCount(0)
  expect(await focused(page)).toBe('#field')
})

test('Right opens a submenu and moves into it; Left closes it and goes back', async ({
  page,
  baseURL,
}) => {
  await barePage(page, baseURL)
  await addTrigger(
    page,
    `[
      { caption: 'More', menuItems: [
        { caption: 'Child one', action() {} },
        { caption: 'Child two', action() {} },
      ] },
      { caption: 'Last', action() {} },
    ]`
  )
  await page.locator('#trigger').focus()
  await page.keyboard.press('Enter')
  expect(await focused(page)).toBe('More')
  await expect(page.locator('.tosi-menu-item').first()).toHaveAttribute(
    'aria-haspopup',
    'menu'
  )
  await page.keyboard.press('ArrowRight')
  expect(await focused(page)).toBe('Child one')
  await page.keyboard.press('ArrowDown')
  expect(await focused(page)).toBe('Child two')
  await page.keyboard.press('ArrowLeft')
  await expect(page.locator('.tosi-menu')).toHaveCount(1)
  expect(await focused(page)).toBe('More')
  await page.keyboard.press('Escape')
  expect(await focused(page)).toBe('#trigger')
})

test("a select's list takes focus on its chosen option and gives it back", async ({
  page,
  baseURL,
}) => {
  await barePage(page, baseURL)
  await page.evaluate(() => {
    const { tosiSelect } = (window as any).xinjsui
    document.body.append(
      tosiSelect({ options: 'one,two,three', value: 'two' }),
      tosiSelect({ id: 'editable', options: 'one,two,three', editable: true })
    )
  })
  const button = page.locator('tosi-select button[part="button"]').first()
  await button.focus()
  await page.keyboard.press('Enter')
  // Not the text alone: the select's own button reads "two" too.
  const chosen = page.locator(
    '.tosi-menu [role="option"][aria-selected="true"]'
  )
  await expect(chosen).toHaveText('two')
  await expect(chosen).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.locator('.tosi-menu')).toHaveCount(0)
  await expect(button).toBeFocused()

  // An editable one is typed into: the list opens beside the field and leaves it focus.
  const field = page.locator('#editable input[part="value"]')
  await field.click()
  await expect(page.locator('.tosi-menu')).toHaveCount(1)
  await page.keyboard.type('t')
  await expect(field).toBeFocused()
  await expect(field).toHaveValue('t')
})

/*
An editable select keeps the focus in its field, where the typing goes, and works its list from
there. The arrow keys did nothing once the list was open, so a filtered option took a mouse.
*/
const fruit = async (page: Page, baseURL: string | undefined) => {
  await barePage(page, baseURL)
  await page.evaluate(() => {
    const w = window as any
    const { input } = w.xinjs.elements
    const select = w.xinjsui.tosiSelect({
      id: 'fruit',
      title: 'Fruit',
      editable: true,
      options: [
        { caption: 'Apple', value: 'a' },
        { caption: 'Banana', value: 'b' },
        { caption: 'Bandana', value: 'd' },
        {
          caption: 'Citrus',
          options: [
            { caption: 'Lemon', value: 'l' },
            { caption: 'Lime', value: 'm' },
          ],
        },
      ],
    })
    w.picked = []
    select.addEventListener('action', () => w.picked.push(select.value))
    document.body.append(select, input({ id: 'after' }))
  })
  const field = page.locator('#fruit input[part="value"]')
  return {
    field,
    value: () => page.locator('#fruit').evaluate((el: any) => el.value),
    items: page.locator('.tosi-menu .tosi-menu-item > :nth-child(2)'),
    // The option the field points a screen reader at, which is also the one that is lit.
    active: () =>
      field.evaluate((el) => {
        const id = el.getAttribute('aria-activedescendant')
        const lit = [...document.querySelectorAll('.tosi-menu-item-active')]
        if (!id) return lit.length ? 'lit, but not pointed at' : ''
        const item = document.getElementById(id)
        return lit.length === 1 && lit[0] === item
          ? item!.children[1].textContent
          : 'pointed at, but not lit'
      }),
  }
}

test("an editable select's arrow keys choose among what is filtered", async ({
  page,
  baseURL,
}) => {
  const { field, value, items, active } = await fruit(page, baseURL)
  await field.click()
  await page.keyboard.type('ban')
  await expect(items).toHaveText(['Banana', 'Bandana'])
  expect(await active()).toBe('')
  for (const [key, option] of [
    ['ArrowDown', 'Banana'],
    ['ArrowDown', 'Bandana'],
    ['ArrowDown', 'Banana'],
    ['ArrowUp', 'Bandana'],
  ]) {
    await page.keyboard.press(key)
    expect(await active()).toBe(option)
    await expect(field).toBeFocused()
  }
  await page.keyboard.press('Enter')
  await expect(items).toHaveCount(0)
  await expect(field).toHaveValue('Bandana')
  await expect(field).toBeFocused()
  expect(await active()).toBe('')
  expect(await value()).toBe('d')

  // Leaving the field made the caption the value, in place of the option's own.
  await page.keyboard.press('Tab')
  await expect(page.locator('#after')).toBeFocused()
  expect(await value()).toBe('d')
  expect(await page.evaluate(() => (window as any).picked)).toEqual(['d'])

  // Opened by the keyboard: the whole list again, on the option that is chosen.
  await field.focus()
  await page.keyboard.press('ArrowDown')
  await expect(items).toHaveCount(4)
  expect(await active()).toBe('Bandana')
  await page.keyboard.press('Escape')
  await expect(items).toHaveCount(0)
  expect(await active()).toBe('')
  await expect(field).toBeFocused()
})

test('typing in an editable select and going on at once is not caught out', async ({
  page,
  baseURL,
}) => {
  const { field, value, items, active } = await fruit(page, baseURL)
  await field.focus()
  // The list is filtered a moment after the typing: the keys act on what is typed.
  await page.keyboard.type('band')
  await page.keyboard.press('ArrowDown')
  expect(await active()).toBe('Bandana')
  await page.keyboard.press('Enter')
  expect(await value()).toBe('d')
  await page.waitForTimeout(600)
  await expect(items).toHaveCount(0)

  // What was typed is still a value of its own, and the list goes when you do.
  await field.fill('')
  await page.keyboard.type('kiwi')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Tab')
  await page.waitForTimeout(600)
  await expect(items).toHaveCount(0)
  expect(await value()).toBe('kiw')
})

test('an editable select takes the focus as soon as it is on the page', async ({
  page,
  baseURL,
}) => {
  await barePage(page, baseURL)
  // In one go, so before its first render, as when a dialog opens on it.
  const focused = await page.evaluate(() => {
    const { tosiSelect } = (window as any).xinjsui
    return [true, false].map((editable) => {
      const select = tosiSelect({ editable, options: 'a,b' })
      document.body.append(select)
      select.focus()
      return document.activeElement?.getAttribute('part')
    })
  })
  expect(focused).toEqual(['value', 'button'])
})

test("an editable select's submenus open from the field", async ({
  page,
  baseURL,
}) => {
  const { field, value, items, active } = await fruit(page, baseURL)
  await field.focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowUp')
  expect(await active()).toBe('Citrus')
  await page.keyboard.press('ArrowRight')
  await expect(items).toHaveCount(6)
  expect(await active()).toBe('Lemon')
  await page.keyboard.press('ArrowLeft')
  await expect(items).toHaveCount(4)
  expect(await active()).toBe('Citrus')
  // Closing a submenu told the select that its whole list had closed.
  await expect(field).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowDown')
  expect(await active()).toBe('Lime')
  await page.keyboard.press('Enter')
  await expect(items).toHaveCount(0)
  await expect(field).toBeFocused()
  expect(await value()).toBe('m')
})

test('<tosi-menu> opened with Space takes focus and does not choose an item', async ({
  page,
  baseURL,
}) => {
  await barePage(page, baseURL)
  await page.evaluate(() => {
    const { tosiMenu } = (window as any).xinjsui
    const w = window as any
    w.fired = []
    const menu = tosiMenu(
      {
        menuItems: [
          { caption: 'First', action: () => w.fired.push('First') },
          { caption: 'Second', action: () => w.fired.push('Second') },
        ],
      },
      'Menu'
    )
    document.body.append(menu)
  })
  await page.locator('tosi-menu button[part="trigger"]').focus()
  await page.keyboard.press(' ')
  expect(await focused(page)).toBe('First')
  await page.waitForTimeout(100)
  expect(await page.evaluate(() => (window as any).fired)).toEqual([])
  await page.keyboard.press('Escape')
  await expect(page.locator('tosi-menu button[part="trigger"]')).toBeFocused()
})

const luminance = (css: string): number => {
  // rgb()/rgba(), or color(srgb r g b) from color-mix
  const srgb = css.match(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)/)
  const rgb = srgb
    ? srgb.slice(1, 4).map(Number)
    : css
        .match(/[\d.]+/g)!
        .slice(0, 3)
        .map((n) => Number(n) / 255)
  const [r, g, b] = rgb.map((c) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  )
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

const menuColours = (page: Page, preset?: 'glass' | 'material') =>
  page.evaluate(async (preset) => {
    const ui = (window as any).xinjsui
    if (preset) {
      ui.applyThemePreset(preset === 'glass' ? ui.glassTheme : ui.materialTheme)
    }
    const trigger = document.createElement('button')
    trigger.textContent = 'Open'
    const probe = document.createElement('div')
    probe.style.color = 'var(--tosi-text, #222)'
    document.body.append(trigger, probe)
    ui.popMenu({
      target: trigger,
      menuItems: [
        { caption: 'Alpha', action() {} },
        { caption: 'Beta', action() {} },
      ],
    })
    const item = document.querySelector('.tosi-menu-item') as HTMLElement
    const menu = document.querySelector('.tosi-menu') as HTMLElement
    return {
      item: getComputedStyle(item).color,
      text: getComputedStyle(probe).color,
      bg: getComputedStyle(menu).backgroundColor,
    }
  }, preset)

for (const preset of ['glass', 'material'] as const) {
  test(`under ${preset} in dark mode a menu's items are the theme's text, light on dark`, async ({
    page,
    baseURL,
  }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await barePage(page, baseURL)
    const seen = await menuColours(page, preset)
    expect(seen.item).toBe(seen.text)
    expect(luminance(seen.item)).toBeGreaterThan(0.5)
    expect(luminance(seen.bg)).toBeLessThan(0.1)
    // A hover is a wash of the text, not a light grey flash.
    await page.locator('.tosi-menu-item').nth(1).hover()
    const hover = await page
      .locator('.tosi-menu-item')
      .nth(1)
      .evaluate((el) => getComputedStyle(el).backgroundColor)
    expect(luminance(hover)).toBeGreaterThan(0.5)
    expect(hover).not.toBe('rgb(238, 238, 238)')
  })
}

test('with no theme a menu looks as it did: #222 on #fafafa', async ({
  page,
  baseURL,
}) => {
  await barePage(page, baseURL)
  const seen = await menuColours(page)
  expect(seen.item).toBe('rgb(34, 34, 34)')
  expect(seen.bg).toBe('rgb(250, 250, 250)')
})
