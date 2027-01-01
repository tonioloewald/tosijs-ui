import { test, expect, settled } from './fixtures'

/*
A memory-routed doc browser follows `/slug/` links in memory (tosijs-ui#243).

`/slug/` is the form the site build's pages link with, and the browser rewrites every internal
link into it; memory routing did not resolve it, so every doc-to-doc link in an embedded
browser did a full page load of a path the host usually does not have.
*/
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('tosijs-ui-tests-enabled', 'false')
  )
})

test('a memory-routed browser follows /slug/ and ?filename links in memory', async ({
  page,
}) => {
  await page.goto('/readme/')
  await page.waitForFunction(() => (window as any).xinjsui?.createDocBrowser)
  const before = page.url()
  const result = await page.evaluate(async () => {
    const ui: any = (window as any).xinjsui
    const docs = [
      {
        filename: 'a.md',
        title: 'Alpha',
        path: 'a.md',
        text: '# Alpha\n\n[slug](/beta/) [query](?gamma.md) [heading](/beta/#second)',
      },
      { filename: 'beta.md', title: 'Beta', path: 'beta.md', text: '# Beta' },
      {
        filename: 'gamma.md',
        title: 'Gamma',
        path: 'gamma.md',
        text: '# Gamma',
      },
    ]
    docs[1].text +=
      '\n\n' + 'filler\n\n'.repeat(80) + '## Second\n\n' + 'more\n\n'.repeat(80)
    const settle = () => (globalThis as any).__settled()
    const box = document.createElement('div')
    box.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#fff'
    document.body.append(box)
    const routes: string[] = []
    const browser = ui.createDocBrowser({
      docs,
      projectName: 'probe',
      routing: 'memory',
      initialRoute: 'a',
      onRouteChange: (slug: string) => routes.push(slug),
    })
    box.append(browser)
    await settle()
    const h1 = () => browser.querySelector('.doc-content h1')?.textContent
    const click = async (text: string) => {
      ;[...browser.querySelectorAll('.doc-content a')]
        .find((a: any) => a.textContent === text)
        ?.click()
      await settle()
    }
    const shown: string[] = [h1()]
    await click('slug')
    shown.push(h1())
    browser.navigate('a')
    await settle()
    await click('query')
    shown.push(h1())
    browser.navigate('a')
    await settle()
    await click('heading')
    shown.push(h1())
    const second = browser.querySelector('#second') as HTMLElement
    let scroller: HTMLElement | null = second.parentElement
    while (scroller && scroller.scrollHeight <= scroller.clientHeight + 5)
      scroller = scroller.parentElement
    const offset =
      second.getBoundingClientRect().top -
      (scroller as HTMLElement).getBoundingClientRect().top
    return { shown, routes, headingAtTop: Math.abs(offset) < 80 }
  })
  expect(result.shown).toEqual(['Alpha', 'Beta', 'Gamma', 'Beta'])
  expect(result.routes).toEqual(['beta', 'gamma', 'beta'])
  // The heading link lands on the heading, not the top of the page.
  expect(result.headingAtTop).toBe(true)
  // Memory routing never touches the page URL.
  expect(page.url()).toBe(before)
})

test('under path routing, a /slug/#heading link lands on the heading and keeps the hash (#3859)', async ({
  page,
}) => {
  await page.goto('/readme/')
  await page.waitForSelector('tosi-doc-system .doc-content h1')
  await page.evaluate(() => {
    const link = document.createElement('a')
    link.href = '/data-table/#row-detail'
    link.id = 'heading-link'
    link.textContent = 'row detail'
    document.querySelector('.doc-content')!.prepend(link)
  })
  await page.click('#heading-link')
  await page.waitForFunction(() => location.pathname === '/data-table/')
  await settled(page)
  const landed = await page.evaluate(() => {
    const heading = document.querySelector('#row-detail') as HTMLElement
    let scroller: HTMLElement | null = heading.parentElement
    while (scroller && scroller.scrollHeight <= scroller.clientHeight + 5)
      scroller = scroller.parentElement
    return {
      hash: location.hash,
      offset: Math.abs(
        heading.getBoundingClientRect().top -
          (scroller as HTMLElement).getBoundingClientRect().top
      ),
    }
  })
  expect(landed.hash).toBe('#row-detail')
  expect(landed.offset).toBeLessThan(80)
})

test('memory routing resolves links against its own corpus, whatever the host page is (#3869)', async ({
  page,
}) => {
  // The host page is /data-table/, and the embedded corpus has its own `data-table` page.
  await page.goto('/data-table/')
  await page.waitForFunction(() => (window as any).xinjsui?.createDocBrowser)
  const before = page.url()
  const result = await page.evaluate(async () => {
    const ui: any = (window as any).xinjsui
    const docs = [
      {
        filename: 'a.md',
        title: 'Alpha',
        path: 'a.md',
        text: '# Alpha\n\n[inner](/data-table/) [pricing](/pricing/)',
      },
      {
        filename: 'data-table.md',
        title: 'Inner table',
        path: 'data-table.md',
        text: '# Inner table',
      },
    ]
    const box = document.createElement('div')
    box.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#fff'
    document.body.append(box)
    const browser = ui.createDocBrowser({
      docs,
      projectName: 'probe',
      routing: 'memory',
      initialRoute: 'a',
    })
    box.append(browser)
    await (globalThis as any).__settled()
    // Record whether the browser took each click, and stop the page actually leaving.
    const taken: Record<string, boolean> = {}
    document.addEventListener('click', (event) => {
      const a = (event.target as HTMLElement).closest('a')
      if (a) taken[a.textContent!] = event.defaultPrevented
      event.preventDefault()
    })
    const link = (text: string) =>
      [...browser.querySelectorAll('.doc-content a')].find(
        (a: any) => a.textContent === text
      ) as HTMLElement
    link('pricing').click()
    link('inner').click()
    await (globalThis as any).__settled()
    return {
      taken,
      shown: browser.querySelector('.doc-content h1')?.textContent,
    }
  })
  // A doc slug is a doc, in memory; a path that is not one is left to the browser.
  expect(result.taken).toEqual({ pricing: false, inner: true })
  expect(result.shown).toBe('Inner table')
  expect(page.url()).toBe(before)
})

test('a link to another markdown file, as GitHub follows it, opens its page (#6232)', async ({
  page,
}) => {
  await page.goto('/readme/')
  await page.waitForFunction(() => (window as any).xinjsui?.createDocBrowser)
  await page.evaluate(() => {
    const browser = (window as any).xinjsui.createDocBrowser({
      docs: [
        {
          filename: 'README.md',
          title: 'Home',
          path: 'README.md',
          text: '# Home\n\n[Recipes](docs/recipes.md) [Licence](LICENSE)',
        },
        {
          filename: 'recipes.md',
          title: 'Recipes',
          path: 'docs/recipes.md',
          text: '# Recipes\n\n[Back](../README.md) [Licence](../LICENSE)',
        },
      ],
      fileLinks: { LICENSE: 'https://example.test/LICENSE' },
      projectName: 'probe',
      routing: 'memory',
    })
    browser.id = 'embedded'
    browser.style.cssText =
      'position:fixed;inset:0;z-index:9999;background:#fff'
    document.body.append(browser)
  })
  const url = page.url()
  const content = page.locator('#embedded .doc-content')
  await content.getByRole('link', { name: 'Recipes' }).click()
  await expect(content.locator('h1')).toHaveText('Recipes')
  // A file that is no page goes where the build found it (#6377).
  await expect(content.getByRole('link', { name: 'Licence' })).toHaveAttribute(
    'href',
    'https://example.test/LICENSE'
  )
  await content.getByRole('link', { name: 'Back' }).click()
  await expect(content.locator('h1')).toHaveText('Home')
  expect(page.url()).toBe(url)
})
