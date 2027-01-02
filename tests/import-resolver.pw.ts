import { test, expect } from './fixtures'

/*
`importResolver` (#6017): an example imports a package from npm, which the browser fetches from a CDN
at the address the example was compiled with. Until 1.23 a service worker answered for it, and on a
first visit there was none yet.
*/

test.use({ serviceWorkers: 'block' })

const CDN = 'https://cdn.jsdelivr.net/npm/'

test('an example imports a package, in the page, in its console, and in an iframe', async ({
  page,
}) => {
  const fetched: string[] = []
  await page.route(`${CDN}**`, (route) => {
    fetched.push(route.request().url().slice(CDN.length))
    return route.fulfill({
      contentType: 'text/javascript',
      headers: { 'access-control-allow-origin': '*' },
      body: `export const says = 'from the CDN'`,
    })
  })
  await page.goto('/make-sorter/')
  await page.waitForFunction(() => (window as any).xinjsui?.liveExample)
  for (const mode of ['inline', 'iframe'])
    await page.evaluate(async (mode) => {
      const example = (window as any).xinjsui.liveExample({ id: mode })
      example.mode = mode
      example.options = { view: 'console' }
      example.js = `import { says } from 'a-package@1/part'\npreview.textContent = says`
      document.querySelector('main, body')!.prepend(example)
      await example.whenHydrated
    }, mode)
  await expect(page.locator('#inline .preview')).toHaveText('from the CDN')
  await expect(
    page.locator('#iframe').frameLocator('iframe').locator('body')
  ).toContainText('from the CDN')
  expect([...new Set(fetched)]).toEqual(['a-package@1/part/+esm'])

  const inline = page.locator('#inline')
  await inline.evaluate((example: any) =>
    example.consoleEval(
      `import * as b from 'another'; preview.append(', ' + b.says)`
    )
  )
  await expect(inline.locator('.preview')).toHaveText(
    'from the CDN, from the CDN'
  )
})
