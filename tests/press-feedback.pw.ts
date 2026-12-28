import { test, expect, type Page } from './fixtures'

/*
A press shows at once and fades out on release, in the theme's manner (#4739): from
tosijs-native's apps on the owner's phones, where buttons showed nothing when pressed. Timing
and the registered --tosi-press-amount are what happy-dom cannot check.
*/

async function segmented(page: Page) {
  await page.addInitScript(() =>
    localStorage.setItem('tosijs-ui-tests-enabled', 'false')
  )
  await page.goto('/')
  await page.waitForFunction(() => !!(window as any).xinjsui?.tosiSegmented)
  await page.evaluate(() => {
    const { tosiSegmented } = (window as any).xinjsui
    const control = tosiSegmented({
      id: 'press-probe',
      choices: 'one,two,three',
      value: 'one',
    })
    Object.assign(control.style, {
      position: 'fixed',
      top: '20px',
      left: '20px',
      zIndex: '100000',
    })
    document.body.append(control)
  })
  const label = page.locator('#press-probe .option').nth(1)
  await expect(label).toBeVisible()
  return label
}

const amount = (page: Page) =>
  page.evaluate(() => {
    const label = document
      .querySelector('#press-probe')!
      .shadowRoot!.querySelectorAll('.option')[1]
    return parseFloat(
      getComputedStyle(label).getPropertyValue('--tosi-press-amount')
    )
  })

test('a press shows at once and fades out on release', async ({ page }) => {
  const label = await segmented(page)
  const box = (await label.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  // no easing in: full on the first frame
  expect(await amount(page)).toBe(100)
  // Every frame from here: one look at a guessed moment missed the fade on a busy machine.
  const fade = page.evaluate(async () => {
    const label = document
      .querySelector('#press-probe')!
      .shadowRoot!.querySelectorAll('.option')[1]
    const seen: number[] = []
    const until = performance.now() + 5000
    do {
      await new Promise((done) => requestAnimationFrame(done))
      seen.push(
        parseFloat(
          getComputedStyle(label).getPropertyValue('--tosi-press-amount')
        )
      )
    } while (seen.at(-1) !== 0 && performance.now() < until)
    return seen
  })
  await page.mouse.up()
  const seen = await fade
  expect(seen.at(-1)).toBe(0)
  const partway = seen.filter((amount) => amount > 0 && amount < 100)
  expect(partway.length).toBeGreaterThan(0)
  expect(partway).toEqual([...partway].sort((a, b) => b - a))
})

test('under Glass a press dims the control; under Material it does not', async ({
  page,
}) => {
  const label = await segmented(page)
  const opacityWhilePressed = async (preset: string) => {
    await page.evaluate(async (preset) => {
      const { applyThemePreset, glassTheme, materialTheme } = (window as any)
        .xinjsui
      applyThemePreset(preset === 'glass' ? glassTheme : materialTheme, {
        root: false,
      })
    }, preset)
    const box = (await label.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    const opacity = await label.evaluate((el) => getComputedStyle(el).opacity)
    await page.mouse.up()
    await page.waitForTimeout(400)
    return opacity
  }
  expect(await opacityWhilePressed('glass')).toBe('0.55')
  expect(await opacityWhilePressed('material')).toBe('1')
})
