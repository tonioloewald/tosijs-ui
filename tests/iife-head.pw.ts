import { test, expect } from './fixtures'

/*
The iife loads from <head>, as a CDN <script> often sits. Before <body> exists, anything the
bundle does to the DOM at import throws, and then nothing in it registers: <tosi-babylon-3d> drew
its XR icon in its static styles, and colouring an icon asks the DOM. Found while testing #5334.
*/

test('the iife loads from <head>, before <body> exists', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/zz-head.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html><head><script src="/iife.js"></script></head><body><tosi-icon icon="check"></tosi-icon></body></html>',
    })
  )
  await page.goto('/zz-head.html')
  await page.waitForFunction(() => !!(window as any).xinjsui)
  expect(errors).toEqual([])
  // and its elements upgrade
  await expect(page.locator('tosi-icon svg')).toHaveCount(1)
})
