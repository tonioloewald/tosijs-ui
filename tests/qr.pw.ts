import { test, expect } from './fixtures'

/*
A branded QR code, as a camera sees it (#5236). The unit tests prove the modules read past
anything drawn in the logo's square; this proves the page draws the logo INSIDE that square
(CSS sizes it, and a bigger logo would hide modules the budget never counted), and that the
pixels, logo and colours and all, read as the URL.
*/

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('tosijs-ui-tests-enabled', 'false')
  )
})

test('the branded code on the docs page reads, and its logo stays in its square', async ({
  page,
}) => {
  await page.goto('/qr/')
  const qr = page.locator('tosi-qr.brand')
  const logo = qr.locator('img')
  await expect(logo).toBeVisible()
  await expect
    .poll(() =>
      logo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)
    )
    .toBeGreaterThan(0)

  const square = (await qr.locator('.logo-area').boundingBox())!
  const drawn = (await logo.boundingBox())!
  expect(drawn.width).toBeGreaterThan(0)
  expect(drawn.x).toBeGreaterThanOrEqual(square.x - 0.5)
  expect(drawn.y).toBeGreaterThanOrEqual(square.y - 0.5)
  expect(drawn.x + drawn.width).toBeLessThanOrEqual(
    square.x + square.width + 0.5
  )
  expect(drawn.y + drawn.height).toBeLessThanOrEqual(
    square.y + square.height + 0.5
  )

  // The rendered pixels through jsQR, in the page.
  const shot = (await qr.screenshot()).toString('base64')
  await page.addScriptTag({ path: 'node_modules/jsqr/dist/jsQR.js' })
  const text = await page.evaluate(async (png) => {
    const image = new Image()
    image.src = `data:image/png;base64,${png}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0)
    const { data, width, height } = context.getImageData(
      0,
      0,
      canvas.width,
      canvas.height
    )
    return (window as any).jsQR(data, width, height)?.data ?? null
  }, shot)
  expect(text).toBe('https://ui.tosijs.net/')
})
