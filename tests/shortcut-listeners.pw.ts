import { test, expect, type Page } from './fixtures'

/*
Document-level shortcut listeners must go away with their element.

<tosi-menu> added its keydown listener with `capture: true` and removed it WITHOUT, which in a
real browser removes nothing: every menu ever disconnected kept firing its shortcuts. happy-dom
removes the listener regardless, so only a real browser can see this. <tosi-select> gained the
same kind of listener for option shortcuts (#188) and is held to the same rule.
*/

async function open(page: Page) {
  await page.goto('/')
  await page.waitForFunction(() => !!(window as any).xinjsui?.tosiSelect)
}

test('a removed <tosi-menu> no longer fires its shortcut', async ({ page }) => {
  await open(page)
  await page.evaluate(() => {
    const w = window as any
    w.__fired = 0
    const menu = w.xinjsui.tosiMenu({
      menuItems: [
        { caption: 'Go', shortcut: 'ctrl-g', action: () => w.__fired++ },
      ],
    })
    document.body.append(menu)
    menu.remove()
  })
  await page.keyboard.press('Control+g')
  expect(await page.evaluate(() => (window as any).__fired)).toBe(0)
})

test('a <tosi-select> option shortcut picks it; removed, it stops', async ({
  page,
}) => {
  await open(page)
  await page.evaluate(() => {
    const w = window as any
    w.__changes = 0
    const select = w.xinjsui.tosiSelect({
      options: [
        { caption: 'One', value: 'one', shortcut: 'ctrl-1' },
        { caption: 'Two', value: 'two', shortcut: 'ctrl-2' },
      ],
      value: 'one',
    })
    select.id = 'sc'
    select.addEventListener('change', () => w.__changes++)
    document.body.append(select)
  })
  await page.keyboard.press('Control+2')
  await expect
    .poll(() =>
      page.evaluate(() => (document.querySelector('#sc') as any).value)
    )
    .toBe('two')
  // `change` comes from the select's next render (a frame later), for a click as for a
  // shortcut, so wait for the event rather than assume it arrived with the value.
  await expect
    .poll(() => page.evaluate(() => (window as any).__changes))
    .toBe(1)

  await page.evaluate(() => {
    const w = window as any
    w.__removed = document.querySelector('#sc')
    w.__removed.remove()
  })
  await page.keyboard.press('Control+1')
  await page.waitForTimeout(100)
  expect(await page.evaluate(() => (window as any).__removed.value)).toBe('two')
})

test('what is typed in a field is text, not a shortcut', async ({ page }) => {
  await open(page)
  await page.evaluate(() => {
    const w = window as any
    const { tosiMenu, tosiPalette, tosiSelect } = w.xinjsui
    w.__fired = []
    w.__built = 0
    const item = (shortcut: string) => ({
      caption: shortcut,
      shortcut,
      action: () => w.__fired.push(shortcut),
    })
    const field = document.createElement('input')
    field.id = 'typed'
    document.body.replaceChildren(
      field,
      tosiMenu(
        {
          menuItems: [
            item('x'),
            item('F2'),
            {
              caption: 'Made on demand',
              menuItems: () => {
                w.__built += 1
                return [item('ctrl-l')]
              },
            },
          ],
        },
        'Menu'
      ),
      tosiPalette({ shortcut: '/', sources: [] }),
      tosiSelect({
        id: 'picked',
        value: 'one',
        options: [
          { caption: 'One', value: 'one' },
          {
            caption: 'More',
            options: [{ caption: 'Two', value: 'two', shortcut: '2' }],
          },
        ],
      })
    )
  })
  const field = page.locator('#typed')
  await field.focus()
  await page.keyboard.type('ax/2')
  await expect(field).toHaveValue('ax/2')
  const state = () =>
    page.evaluate(() => {
      const w = window as any
      return {
        fired: w.__fired,
        built: w.__built,
        picked: (document.querySelector('#picked') as any).value,
        open: !!document.querySelector('dialog[open]'),
      }
    })
  expect(await state()).toEqual({
    fired: [],
    built: 0,
    picked: 'one',
    open: false,
  })

  // Keys that type nothing, and combinations that don't, still work there.
  await page.keyboard.press('F2')
  await expect.poll(async () => (await state()).fired).toEqual(['F2'])
  await page.keyboard.press('Control+l')
  await expect.poll(async () => (await state()).fired).toEqual(['F2', 'ctrl-l'])

  // And out of the field, they all do.
  await field.blur()
  await page.keyboard.press('2')
  expect((await state()).picked).toBe('two')
  await page.keyboard.press('x')
  await expect.poll(async () => (await state()).fired).toHaveLength(3)
  await page.keyboard.press('/')
  await expect.poll(async () => (await state()).open).toBe(true)
})

test('a keydown with no key is nobody’s shortcut, and no error', async ({
  page,
}) => {
  await open(page)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.evaluate(() => {
    const { tosiMenu, tosiSelect } = (window as any).xinjsui
    const shortcut = '⌘⇧1'
    document.body.append(
      tosiMenu({ menuItems: [{ caption: 'Go', shortcut, action() {} }] }),
      tosiSelect({ options: [{ caption: 'One', value: 'one', shortcut }] })
    )
    // Chrome's autofill sends one of these.
    document.body.dispatchEvent(new Event('keydown', { bubbles: true }))
  })
  await page.waitForTimeout(100)
  expect(errors).toEqual([])
})
