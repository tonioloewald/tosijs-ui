import { test, expect } from './fixtures'

/*
The background test runner loads other pages into a hidden frame, and their examples call
`focus()`. Safari lets a frame take focus from its parent that way, so a reader typing a
checklist comment on a phone was thrown out of the field mid-sentence (1.19.0). The runner
now starts no page while the reader is in a field they focused themselves, and abandons one
it is running when they enter one.
*/

test('the background runner leaves a field the reader is typing in alone', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await page.addInitScript(() =>
    localStorage.setItem('tosijs-ui-tests-enabled', 'true')
  )
  await page.goto('/')
  await expect(page.locator('tosi-doc-system')).toBeVisible()
  await expect(page.locator('iframe[src*="_testMode"]')).toHaveCount(1)
  await page.evaluate(() => {
    const field = document.createElement('textarea')
    field.id = 'reader-field'
    field.style.cssText = 'position: fixed; bottom: 0; left: 0; z-index: 9999'
    document.body.append(field)
  })
  const field = page.locator('#reader-field')
  await field.click()
  // Long enough for the runner to reach pages whose examples focus things.
  for (let word = 0; word < 25; word++) {
    await page.keyboard.type('word ', { delay: 60 })
    await page.waitForTimeout(400)
    await expect(field).toBeFocused()
  }
  await expect(field).toHaveValue('word '.repeat(25))
  // Leaving the field lets the runner go on.
  await field.blur()
  await expect(page.locator('iframe[src*="_testMode"]')).toHaveCount(1, {
    timeout: 10_000,
  })
})

/*
Mobile Safari drops a drag when a composited element with a negative z-index is added, and the
runner's frame is one, new every second or so: on a phone every swipe of a carousel sprang back
for as long as the tests ran (1.22.3's checklist: "It snaps back constantly").
*/
test.describe('on a touch screen', () => {
  test.use({ hasTouch: true })

  test('the background runner loads nothing while a finger is down', async ({
    page,
    browserName,
  }) => {
    test.skip(
      browserName !== 'chromium',
      'only Chromium takes a held touch here'
    )
    test.setTimeout(60_000)
    await page.addInitScript(() =>
      localStorage.setItem('tosijs-ui-tests-enabled', 'true')
    )
    await page.goto('/')
    const frame = page.locator('iframe[src*="_testMode"]')
    await expect(frame).toHaveCount(1)
    const cdp = await page.context().newCDPSession(page)
    const touch = (
      type: 'touchStart' | 'touchEnd',
      points: { x: number; y: number }[] = []
    ) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points })
    const waiting = await frame.getAttribute('src')
    await touch('touchStart', [{ x: 300, y: 400 }])
    await expect(frame).toHaveCount(0, { timeout: 1_000 })
    // Longer than it takes to go from one page to the next.
    for (let n = 0; n < 15; n++) {
      await page.waitForTimeout(300)
      expect(await frame.count()).toBe(0)
    }
    await touch('touchEnd')
    await page.waitForTimeout(800)
    expect(await frame.count()).toBe(0) // it coasts, and another may follow
    // Then the page it gave up is run again.
    await expect(frame).toHaveAttribute('src', waiting!, { timeout: 10_000 })
  })
})
