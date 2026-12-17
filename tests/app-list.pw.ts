import { test, expect, type Page } from './fixtures'

/*
<tosi-list> and listRow() in a browser (#4684): the look inherited from a container, swipes made
with real pointer drags, the Actions menu by keyboard, and rows readable in dark mode under a
theme preset (the colours were light-only fallbacks in tosijs-native's copy).
*/

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('tosijs-ui-tests-enabled', 'false')
  )
  await page.route('**/zz-bare.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html><head></head><body><script src="/iife.js"></script></body></html>',
    })
  )
})

async function bare(page: Page) {
  await page.goto('/zz-bare.html')
  await page.waitForFunction(() => !!(window as any).xinjsui?.tosiList)
}

test('the doc example follows the look its container is given', async ({
  page,
}) => {
  await page.goto('/list/')
  const list = page.locator('.list-demo tosi-list')
  await expect(list).toHaveAttribute('nav-style', 'ios')
  const height = () =>
    list
      .locator('.tosi-list-row')
      .first()
      .evaluate((row) => row.getBoundingClientRect().height)
  expect(await height()).toBeCloseTo(44, 0)
  await page.locator('[data-look="material"]').click()
  await expect(list).toHaveAttribute('nav-style', 'material')
  expect(await height()).toBeCloseTo(56, 0)
})

async function swipeRow(page: Page) {
  await bare(page)
  await page.evaluate(() => {
    const ui = (window as any).xinjsui
    ;(window as any).ran = []
    const record = (label: string) => ({
      label,
      run: () => (window as any).ran.push(label),
    })
    document.body.append(
      ui.tosiList(
        { style: 'width: 360px' },
        ui.listRow({
          title: 'Swipe me',
          swipe: { leading: [record('Pin')], trailing: [record('Delete')] },
        })
      )
    )
  })
  const row = page.locator('.tosi-list-row').first()
  await expect(row).toBeVisible()
  const box = (await row.boundingBox())!
  return { box, y: box.y + box.height / 2 }
}

const ran = (page: Page) => page.evaluate(() => (window as any).ran)

test('a long swipe runs the first action', async ({ page }) => {
  const { box, y } = await swipeRow(page)
  // past half the row, towards the start: the first trailing action runs
  await page.mouse.move(box.x + box.width - 10, y)
  await page.mouse.down()
  await page.mouse.move(box.x + 20, y, { steps: 12 })
  await page.mouse.up()
  await expect.poll(() => ran(page)).toEqual(['Delete'])
})

test('a short swipe leaves the row open, and a tap runs the action', async ({
  page,
}) => {
  const { box, y } = await swipeRow(page)
  // towards the end, a little: the leading side opens, and stays open
  await page.mouse.move(box.x + 20, y)
  await page.mouse.down()
  await page.mouse.move(box.x + 110, y, { steps: 8 })
  await page.mouse.up()
  const pin = page.locator('.tosi-list-row-action', { hasText: 'Pin' })
  await expect(pin).toBeVisible()
  expect(await ran(page)).toEqual([])
  await pin.click()
  await expect.poll(() => ran(page)).toEqual(['Pin'])
})

/*
#5402, with real pointers: the four ways the swipe state machine stuck. A swipe row with no
onClick, and a plain row whose click is recorded, in one list.
*/
async function mixedList(page: Page) {
  await bare(page)
  await page.evaluate(() => {
    const ui = (window as any).xinjsui
    ;(window as any).ran = []
    const record = (label: string) => ({
      label,
      run: () => (window as any).ran.push(label),
    })
    document.body.append(
      ui.tosiList(
        { style: 'width: 360px' },
        ui.listRow({
          title: 'Swipe me',
          swipe: { leading: [record('Pin')], trailing: [record('Delete')] },
        }),
        ui.listRow({
          title: 'Plain',
          onClick: () => (window as any).ran.push('plain'),
        })
      )
    )
  })
  const row = page.locator('.tosi-list-row-swipe').first()
  await expect(row).toBeVisible()
  const box = (await row.boundingBox())!
  const offset = () =>
    row.evaluate((el) =>
      (el as HTMLElement).style.getPropertyValue('--tosi-list-row-swipe')
    )
  return { row, box, y: box.y + box.height / 2, offset }
}

const isClosed = (value: string) => value === '' || parseFloat(value) === 0

test.describe('the swipe state machine (#5402)', () => {
  test('a press on an action released elsewhere never runs it later', async ({
    page,
  }) => {
    const { box, y, offset } = await mixedList(page)
    // open the trailing side a little
    await page.mouse.move(box.x + box.width - 20, y)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width - 110, y, { steps: 8 })
    await page.mouse.up()
    const remove = page.locator('.tosi-list-row-action', { hasText: 'Delete' })
    await expect(remove).toBeVisible()
    // press Delete, drag off the row, let go there
    const at = (await remove.boundingBox())!
    await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2)
    await page.mouse.down()
    await page.mouse.move(at.x + at.width / 2, box.y + box.height * 4, {
      steps: 4,
    })
    await page.mouse.up()
    // then tap the row's body to close it: the abandoned Delete must not run
    await page.mouse.click(box.x + 20, y)
    await expect.poll(async () => isClosed(await offset())).toBe(true)
    await page.waitForTimeout(300)
    expect(await ran(page)).toEqual([])
  })

  test('a press released just off the row leaves no drag to hover-swipe', async ({
    page,
  }) => {
    const { box, offset } = await mixedList(page)
    // less than the 10px that starts a swipe, but off the row's bottom edge
    await page.mouse.move(box.x + box.width / 2, box.y + box.height - 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height + 6)
    await page.mouse.up()
    // a plain hover across the row, no button down
    await page.mouse.move(box.x + box.width - 10, box.y + box.height / 2)
    await page.mouse.move(box.x + 10, box.y + box.height / 2, { steps: 12 })
    await page.waitForTimeout(200)
    expect(isClosed(await offset())).toBe(true)
    expect(await ran(page)).toEqual([])
  })

  test('a press released just off an open row still lets a scroll close it', async ({
    page,
  }) => {
    const { box, y, offset } = await mixedList(page)
    // room to scroll
    await page.evaluate(() =>
      document.body.append(
        Object.assign(document.createElement('div'), {
          style: 'height: 3000px',
        })
      )
    )
    await page.mouse.move(box.x + 20, y)
    await page.mouse.down()
    await page.mouse.move(box.x + 110, y, { steps: 8 })
    await page.mouse.up()
    expect(isClosed(await offset())).toBe(false)
    // press the open row, slip off its bottom edge by less than a swipe, let go there
    await page.mouse.move(box.x + box.width - 20, box.y + box.height - 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width - 20, box.y + box.height + 6)
    await page.mouse.up()
    await page.evaluate(() => window.scrollBy(0, 200))
    await expect.poll(async () => isClosed(await offset())).toBe(true)
  })

  test('a tap on an open row with no onClick closes it', async ({ page }) => {
    const { box, y, offset } = await mixedList(page)
    await page.mouse.move(box.x + 20, y)
    await page.mouse.down()
    await page.mouse.move(box.x + 110, y, { steps: 8 })
    await page.mouse.up()
    await expect(
      page.locator('.tosi-list-row-action', { hasText: 'Pin' })
    ).toBeVisible()
    expect(isClosed(await offset())).toBe(false)
    // the body, clear of the revealed action on the leading side
    await page.mouse.click(box.x + box.width - 20, y)
    await expect.poll(async () => isClosed(await offset())).toBe(true)
    expect(await ran(page)).toEqual([])
  })

  test('a plain row ignores the tap that closes an open swipe row', async ({
    page,
  }) => {
    const { box, y, offset } = await mixedList(page)
    await page.mouse.move(box.x + 20, y)
    await page.mouse.down()
    await page.mouse.move(box.x + 110, y, { steps: 8 })
    await page.mouse.up()
    expect(isClosed(await offset())).toBe(false)
    const plain = page.locator('.tosi-list-row', { hasText: 'Plain' })
    await plain.click()
    await expect.poll(async () => isClosed(await offset())).toBe(true)
    expect(await ran(page)).toEqual([])
    // once the moment has passed, the plain row takes a tap again
    await page.waitForTimeout(800)
    await plain.click()
    await expect.poll(() => ran(page)).toEqual(['plain'])
  })
})

/*
#5454: the list uses the library's own helpers, and each side gets its own safe area.
*/
test('each side of a list takes its own safe area', async ({ page }) => {
  await bare(page)
  const pads = await page.evaluate(() => {
    const ui = (window as any).xinjsui
    const host = document.createElement('div')
    // a notch on the left in landscape: the left inset is bigger than the right
    host.style.cssText = '--tosi-inset-left: 50px; --tosi-inset-right: 20px'
    const heading = document.createElement('h3')
    heading.className = 'tosi-list-heading'
    heading.textContent = 'Heading'
    const footer = document.createElement('p')
    footer.className = 'tosi-list-footer'
    footer.textContent = 'Footer'
    // a plain list puts the safe area in its rows; an inset one, in its own margin
    const plain = ui.tosiList(ui.listRow({ title: 'Row' }))
    const inset = ui.tosiList({ inset: true }, ui.listRow({ title: 'Row' }))
    host.append(heading, plain, inset, footer)
    document.body.append(host)
    const css = (el: Element) => getComputedStyle(el)
    const row = plain.querySelector('.tosi-list-row')!
    return {
      heading: [css(heading).paddingLeft, css(heading).paddingRight],
      footer: [css(footer).marginLeft, css(footer).marginRight],
      row: [css(row).paddingLeft, css(row).paddingRight],
      inset: [css(inset).marginLeft, css(inset).marginRight],
    }
  })
  expect(pads.heading).toEqual(['50px', '20px'])
  expect(pads.footer).toEqual(['50px', '32px'])
  expect(pads.row).toEqual(['50px', '20px'])
  expect(pads.inset).toEqual(['50px', '20px'])
})

test('a list turns on press feedback, so :active shows on iOS', async ({
  page,
}) => {
  await bare(page)
  const amount = () =>
    page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue(
        '--tosi-press-amount'
      )
    )
  // registered (with its 0% initial value) only once something asks for press feedback
  expect(await amount()).toBe('')
  await page.evaluate(() => {
    const ui = (window as any).xinjsui
    document.body.append(ui.tosiList(ui.listRow({ title: 'Row' })))
  })
  await expect.poll(amount).toBe('0%')
})

test('the Actions button offers the swipe actions by keyboard', async ({
  page,
}) => {
  await bare(page)
  await page.evaluate(() => {
    const ui = (window as any).xinjsui
    ;(window as any).ran = []
    document.body.append(
      ui.tosiList(
        ui.listRow({
          title: 'Row',
          swipe: {
            trailing: [
              {
                label: 'Delete',
                run: () => (window as any).ran.push('Delete'),
              },
            ],
          },
        })
      )
    )
  })
  const more = page.locator('.tosi-list-row-more')
  await more.focus()
  await page.keyboard.press('Enter')
  const item = page.getByRole('menuitem', { name: 'Delete' })
  await expect(item).toBeVisible()
  await page.keyboard.press('Enter')
  await expect
    .poll(() => page.evaluate(() => (window as any).ran))
    .toEqual(['Delete'])
})

for (const preset of ['glassTheme', 'materialTheme']) {
  test(`rows are readable in dark mode under ${preset}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await bare(page)
    const ratio = await page.evaluate(async (name) => {
      const ui = (window as any).xinjsui
      ui.applyThemePreset(ui[name])
      const list = ui.tosiList(
        { inset: true },
        ui.listRow({ title: 'Readable', subtitle: 'in the dark' })
      )
      document.body.append(list)
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      )
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 1
      const context = canvas.getContext('2d', { willReadFrequently: true })!
      const paint = (...colors: string[]) => {
        context.clearRect(0, 0, 1, 1)
        for (const color of colors) {
          context.fillStyle = color
          context.fillRect(0, 0, 1, 1)
        }
        return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)]
      }
      const luminance = (rgb: number[]) => {
        const [r, g, b] = rgb.map((v) => {
          const c = v / 255
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
        })
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
      }
      const pageBg = getComputedStyle(document.documentElement).backgroundColor
      const background = paint(
        pageBg === 'rgba(0, 0, 0, 0)' ? '#000' : pageBg,
        getComputedStyle(list).backgroundColor
      )
      const title = list.querySelector('.tosi-list-row-title') as HTMLElement
      const text = paint(getComputedStyle(title).color)
      const [light, dark] = [luminance(text), luminance(background)].sort(
        (a, b) => b - a
      )
      return (light + 0.05) / (dark + 0.05)
    }, preset)
    expect(ratio).toBeGreaterThan(4.5)
  })
}
