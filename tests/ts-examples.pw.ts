import { test, expect } from './fixtures'

/*
A `ts` example is TypeScript and nothing more (#5972): the build compiles it, so the page it is on
loads no compiler, and one that a reader edits is compiled by TypeScript.
*/

// The site's own fetches modules past what a test blocks.
test.use({ serviceWorkers: 'block' })

type Page = import('@playwright/test').Page

const requests = (page: Page, pattern: RegExp): string[] => {
  const seen: string[] = []
  page.on('request', (request) => {
    if (pattern.test(request.url())) seen.push(request.url())
  })
  return seen
}

/** The example on /component/ whose source is TypeScript. */
const tsExample = (page: Page) =>
  page.locator('tosi-example').filter({ hasText: '3 apples' }).first()

for (const tests of ['on', 'off'])
  test(`it runs without a compiler, with the page's tests ${tests}`, async ({
    page,
  }) => {
    const compilers = requests(page, /esm\.sh|typescript|from-ts/)
    await page.route(/esm\.sh/, (route) => route.abort())
    await page.addInitScript(
      (on) => localStorage.setItem('tosijs-ui-tests-enabled', on),
      String(tests === 'on')
    )
    await page.goto('/component/')
    await expect(tsExample(page).locator('.preview li')).toHaveText([
      '3 apples',
      '2 pears',
    ])
    expect(compilers).toEqual([])
  })

const mount = (page: Page, js: string, options: Record<string, unknown> = {}) =>
  page.evaluate(
    async ({ js, options }) => {
      const example = (window as any).xinjsui.liveExample({ id: 'ts-example' })
      example.dialect = 'ts'
      example.options = options
      example.js = js
      document.querySelector('main, body')!.prepend(example)
      await example.whenHydrated
    },
    { js, options }
  )

test('one the build never saw is compiled by TypeScript, and may be a module', async ({
  page,
}) => {
  await page.goto('/make-sorter/')
  await page.waitForFunction(() => (window as any).xinjsui?.liveExample)
  await mount(
    page,
    `export const five: number = 5\nexport default function next(n: number): number { return n + 1 }\npreview.textContent = 'ts says ' + next(five) + (five == ('5' as any))`
  )
  // Generous: this fetches the compiler.
  await expect(page.locator('#ts-example .preview')).toHaveText(
    'ts says 6true',
    { timeout: 30_000 }
  )
})

/** What the page's `ts` example shows, once it is changed to say this. */
const edited = (page: Page, says: string, save = false) =>
  tsExample(page).evaluate(
    async (example: any, { says, save }) => {
      example.js = `const text: string = '${says}'\npreview.textContent = text`
      await example.refresh()
      if (save) example.saveLocalEdit()
      return example.querySelector('.preview').textContent
    },
    { says, save }
  )

test('a page reached by a link runs what the build compiled too', async ({
  page,
}) => {
  const compilers = requests(page, /esm\.sh|typescript/)
  await page.goto('/')
  await expect(page.locator('tosi-example').first()).toBeVisible()
  // The link may be in a closed menu, so not by a click that needs it to be seen.
  await page
    .locator('a.doc-link[href="/component/"]')
    .first()
    .evaluate((link: HTMLElement) => link.click())
  await expect(tsExample(page).locator('.preview li')).toHaveCount(2)
  expect(compilers).toEqual([])
})

test('an edit is what runs, and one that is saved needs no compiler the next time', async ({
  page,
}) => {
  await page.goto('/component/')
  await expect(tsExample(page).locator('.preview li')).toHaveCount(2)
  expect(await edited(page, 'an edit', true)).toBe('an edit')

  const compilers = requests(page, /esm\.sh|typescript/)
  await page.reload()
  await expect(
    page.locator('tosi-example .preview').filter({ hasText: 'an edit' })
  ).toBeVisible()
  expect(compilers).toEqual([])
})

test('its console speaks TypeScript', async ({ page }) => {
  await page.goto('/make-sorter/')
  await page.waitForFunction(() => (window as any).xinjsui?.liveExample)
  await mount(page, `const x: number = 5\npreview.textContent = 'ready'`, {
    view: 'console',
  })
  const example = page.locator('#ts-example')
  const field = example.locator('textarea.console-field')
  const result = example.locator('.console-result').last()
  await expect(example.locator('.preview')).toHaveText('ready', {
    timeout: 30_000,
  })
  const say = async (line: string) => {
    await field.fill(line)
    await field.press('Enter')
  }
  await say('(x as any) + 1')
  await expect(result).toHaveText('6', { timeout: 30_000 })
  await say('const y: number = x')
  await expect(result).toHaveText('undefined')
})

test('when TypeScript can’t be had, the example says so', async ({ page }) => {
  await page.route(/esm\.sh/, (route) => route.abort())
  await page.goto('/make-sorter/')
  await page.waitForFunction(() => (window as any).xinjsui?.liveExample)
  await mount(page, `const x: number = 5`)
  await expect(page.locator('#ts-example')).toContainText(
    'TypeScript could not be loaded',
    { timeout: 20_000 }
  )
})
