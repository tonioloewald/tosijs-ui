import { test, expect } from './fixtures'

// Paths are relative to playwright.config.ts's baseURL (the E2E lane's own server).
const BASE = ''

/*
The pages' own inline doc tests are OFF for this whole file.

A doc page under test is also a page RUNNING tests: the background runner executes every
```test block on load, in hidden iframes, and that work competes with whatever the spec is
waiting for. Four specs in 1.11.0 flaked for this reason and were fixed one at a time —
`hash-state`, `table-edit`, `crud`, and the nested-doc-system test below — before it was
obvious the fix belonged at the file level rather than per test. `page.goBack()` timing out
after 30s is the same shape: the navigation is not slow, the page is busy.
*/
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('tosijs-ui-tests-enabled', 'false')
  )
})

test('static page hydrates and navigates client-side', async ({ page }) => {
  // 1. Static page loads with correct SEO head + pre-rendered content
  await page.goto(`${BASE}/carousel/`)
  await expect(page).toHaveTitle('carousel — tosijs-ui')

  // pre-rendered markdown is present BEFORE any hydration
  await expect(page.locator('article.doc-content h1')).toHaveText('carousel')

  // 2. Component upgrades and mounts the interactive browser
  await page.waitForFunction(() => !!customElements.get('tosi-doc-system'))
  // the doc-browser builds a header + sidenav inside the element
  await expect(page.locator('tosi-doc-system header')).toBeVisible()
  await expect(page.locator('tosi-doc-system tosi-sidenav')).toBeAttached()

  // 3. Live examples hydrated from the pre-rendered code blocks
  await page.waitForFunction(
    () => document.querySelectorAll('tosi-example').length > 0
  )

  // 4. Content was ADOPTED, not re-rendered: the original <article> node survives
  const adopted = await page.evaluate(() => {
    const article = document.querySelector('article.doc-content')
    return {
      stillThere: !!article,
      heading: article?.querySelector('h1')?.textContent,
    }
  })
  expect(adopted).toMatchObject({ stillThere: true, heading: 'carousel' })

  // 5. Client-side navigation: clicking a nav link swaps content without reload
  await page.evaluate(() => ((window as any).__noReload = true))
  const dialogLink = page.locator('a.doc-link', { hasText: 'dialog' }).first()
  await dialogLink.click()

  await page.waitForFunction(() => location.pathname === '/dialog/')
  // its headTitle, applied on client-side navigation as on a direct load
  await expect(page).toHaveTitle(
    '<tosi-dialog> modal dialogs and prompts — tosijs-ui'
  )
  await expect(page.locator('article.doc-content h1')).toHaveText('dialog')
  // still the same document — no full reload happened
  expect(await page.evaluate(() => (window as any).__noReload)).toBe(true)

  // 6. Back button restores the previous page
  await page.goBack()
  await page.waitForFunction(() => location.pathname === '/carousel/')
  await expect(page).toHaveTitle('carousel — tosijs-ui')
})

test('internal content links navigate client-side without reload', async ({
  page,
}) => {
  await page.goto(`${BASE}/menu/`)
  await page.waitForFunction(() => !!customElements.get('tosi-doc-system'))

  // The menu doc links to the table example with the legacy `?data-table.ts`
  // form; both the static generator and the hydrated browser rewrite it to the
  // clean `/data-table/` path.
  const contentLink = page
    .locator('article.doc-content a[href="/data-table/"]')
    .first()
  await expect(contentLink).toBeVisible()

  // Clicking it should navigate in-app, not reload the page.
  await page.evaluate(() => ((window as any).__noReload = true))
  await contentLink.click()

  await page.waitForFunction(() => location.pathname === '/data-table/')
  await expect(page).toHaveTitle('<tosi-table> virtual data table — tosijs-ui')
  await expect(page.locator('article.doc-content h1')).toHaveText('table')
  // same document — no full reload happened
  expect(await page.evaluate(() => (window as any).__noReload)).toBe(true)
})

test('a nested <tosi-doc-system> demo does not hijack the host browser state', async ({
  page,
}) => {
  // The one-source page embeds a live <tosi-doc-system> demo (memory-routed to
  // "data-table"). tosi() registers top-level keys in a GLOBAL registry, so both
  // browsers once collided on `app` — the nested one won, and the OUTER browser's
  // edit-source loaded the nested demo's doc (data-table) instead of this page.
  // Each browser now gets a unique registry key; this guards that isolation.
  await page.goto(`${BASE}/one-source-every-artifact/`)
  await page.waitForFunction(
    () => document.querySelectorAll('tosi-doc-system').length >= 2
  )
  /*
  Open the OUTER browser's Source menu → Edit page source.

  This used to click a floating `.view-source` chip; that button is gone and Source is a
  submenu of the app menu now. The OUTER one is what matters — the nested demo has its own
  header — so target the app-menu button in the page header (top of the viewport) rather
  than the first match in the DOM.
  */
  await page.evaluate(() => {
    const header = [...document.querySelectorAll('button')].filter((b) => {
      const r = b.getBoundingClientRect()
      return r.top < 60 && r.width > 0
    })
    header[header.length - 1].click()
  })
  await page.getByText('Source', { exact: true }).first().click()
  await page.getByText('Edit page source', { exact: true }).last().click()

  // The editor must hold THIS page's markdown, not the nested demo's data-table.
  const editor = page.locator('tosi-code').first()
  await expect(editor).toBeAttached()
  const value = await editor.evaluate((el: any) => el.value as string)
  expect(value).toContain('One Source') // the one-source page's frontmatter title
  expect(value).not.toContain('A virtual data-table') // the nested demo's doc
})

/*
#5461: the source editor's Preview renders the page as a reader sees it. Its own copy of the
mount sequence left out highlighting, so static code blocks lost their colours in Preview.
*/
test("the source editor's Preview highlights static code blocks", async ({
  page,
}) => {
  await page.goto(`${BASE}/adopting-the-doc-system/`)
  // hydrated: the header's buttons are drawn
  await page.waitForFunction(() =>
    [...document.querySelectorAll('button')].some((b) => {
      const r = b.getBoundingClientRect()
      return r.top < 60 && r.width > 0
    })
  )
  const openSourceMenu = async () => {
    await page.evaluate(() => {
      const header = [...document.querySelectorAll('button')].filter((b) => {
        const r = b.getBoundingClientRect()
        return r.top < 60 && r.width > 0
      })
      header[header.length - 1].click()
    })
    await page.getByText('Source', { exact: true }).first().click()
  }
  await openSourceMenu()
  await page.getByText('Edit page source', { exact: true }).last().click()
  await expect(page.locator('tosi-code').first()).toBeAttached()
  await openSourceMenu()
  await page.getByText('Preview', { exact: true }).last().click()
  // static (not live) blocks in the preview carry Prism's tokens
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          [...document.querySelectorAll('.doc-content pre code')].filter(
            (code) =>
              !code.closest('tosi-example') && code.querySelector('.token')
          ).length
      )
    )
    .toBeGreaterThan(0)

  // A preview is not the page, so a link to the page draws the page again (#4347).
  await page.evaluate(() => {
    const mark = document.createElement('i')
    mark.id = 'in-the-preview'
    document.querySelector('.doc-content')!.append(mark)
    document
      .querySelector<HTMLElement>(
        'a.doc-link[href="/adopting-the-doc-system/"]'
      )!
      .click()
  })
  await expect(page.locator('.doc-content h1')).toBeVisible()
  await expect(page.locator('#in-the-preview')).toHaveCount(0)
})

/*
#174: one click must cost the reader exactly one Back.

A link to the page you are already on used to PUSH a duplicate entry, so the next Back left
the pathname where it was and looked like a dead button. It now replaces, as a native
same-URL navigation does. Clicked with `el.click()` so the link need not be on screen —
which nav item is visible depends on the viewport, and visibility is not what is under test.
*/
test('a doc-link click costs exactly one Back (#174)', async ({ page }) => {
  await page.goto(`${BASE}/carousel/`)
  await page.waitForFunction(() => !!customElements.get('tosi-doc-system'))
  await expect(page.locator('a.doc-link[href="/menu/"]').first()).toBeAttached()
  const click = (href: string) =>
    page.evaluate((h) => {
      ;(
        document.querySelector(`a.doc-link[href="${h}"]`) as HTMLElement
      ).click()
    }, href)
  const length = () => page.evaluate(() => history.length)

  const start = await length()
  await click('/carousel/')
  expect(await length()).toBe(start)

  await click('/menu/')
  await page.waitForFunction(() => location.pathname === '/menu/')
  expect(await length()).toBe(start + 1)

  await page.goBack()
  await page.waitForFunction(() => location.pathname === '/carousel/')
  await page.goForward()
  await page.waitForFunction(() => location.pathname === '/menu/')

  // With a hash in the URL the same document is a real navigation (`/menu/#x` → `/menu/`),
  // so it pushes, and Back returns to the anchored entry.
  await page.evaluate(() => history.pushState({}, '', '/menu/#somewhere'))
  const anchored = await length()
  await click('/menu/')
  await page.waitForFunction(() => location.hash === '')
  expect(await length()).toBe(anchored + 1)
})

test('a link to the page you are on leaves it, and its examples, as they are (#4347)', async ({
  page,
}) => {
  await page.goto(`${BASE}/carousel/`)
  await page.waitForFunction(() => !!customElements.get('tosi-doc-system'))
  await page.waitForFunction(
    () => document.querySelectorAll('tosi-example').length > 0
  )
  await page.evaluate(() => {
    const at = window as any
    at.__heading = document.querySelector('.doc-content h1')
    at.__example = document.querySelector('.doc-content tosi-example')
    at.__hashes = []
    window.addEventListener('hashchange', () => at.__hashes.push(location.hash))
  })
  const kept = () =>
    page.evaluate(() => {
      const at = window as any
      return at.__heading.isConnected && at.__example.isConnected
    })
  const scrolled = () =>
    page.evaluate(() => {
      let el = document.querySelector('.doc-content') as HTMLElement | null
      while (el && getComputedStyle(el).overflowY !== 'scroll')
        el = el.parentElement
      return el!.scrollTop
    })

  // a heading of this page: there, with nothing rebuilt
  const id = await page.evaluate(() => {
    const last = [...document.querySelectorAll('.doc-content h2[id]')].pop()!
    const link = document.createElement('a')
    link.id = 'to-heading'
    link.href = `/carousel/#${last.id}`
    link.textContent = 'there'
    document.querySelector('.doc-content h1')!.after(link)
    return last.id
  })
  await page.locator('#to-heading').click()
  await expect(page).toHaveURL(new RegExp(`/carousel/#${id}$`))
  await expect.poll(scrolled).toBeGreaterThan(0)
  expect(await kept()).toBe(true)

  // the page itself, from the nav: its top, and what listens to the hash is told
  await page.locator('a.doc-link[href="/carousel/"]').first().click()
  await expect(page).toHaveURL(/\/carousel\/$/)
  await expect.poll(scrolled).toBe(0)
  expect(await kept()).toBe(true)
  expect(await page.evaluate(() => (window as any).__hashes)).toEqual([
    `#${id}`,
    '',
  ])

  // another page is another page
  await page.locator('a.doc-link', { hasText: 'dialog' }).first().click()
  await expect(page).toHaveURL(/\/dialog\/$/)
  expect(await kept()).toBe(false)
})

// The markdown copy is only useful if a fetcher gets it as text, at the URL the page names.
test('a page links to its markdown copy, and the server sends it as markdown', async ({
  page,
  request,
}) => {
  await page.goto(`${BASE}/carousel/`)
  const href = await page
    .locator('link[rel="alternate"][type="text/markdown"]')
    .getAttribute('href')
  expect(href).toBe('index.md')
  const res = await request.get(new URL(href!, page.url()).toString())
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toContain('text/markdown')
  expect(await res.text()).toMatch(/^# carousel/)
})
