import { test, expect, isolateThirdParty } from './fixtures'

/*
Hydration must be PURELY ADDITIVE — nothing already on the page may move.

That is the whole thesis of the pre-rendered doc-site ("pre-render the chrome, hydrate
in place — drop the opacity gate"), and until now nothing enforced it. Two regressions
shipped underneath it, both found by review rather than by a test:

  - the nav was styled by TWO hand-copied rule sets (static `<a>` vs hydrated
    `<a class="doc-link">`) which drifted, so every page painted brand-coloured
    underlines and 2.5px padding, then reflowed ~4px per row into 5px/15px padding;
  - the title was derived TWICE and flipped from the real headTitle to
    "tosijs-ui — tosijs-ui" the moment the bundle loaded.

Both are invisible to every other lane: the page ends up correct, so nothing is red.
The only way to catch them is to look at the page BEFORE JS and AFTER JS and demand
they agree. Which is what this does.
*/

const NAV_LINK = '.doc-nav a'

/** Geometry + the styling that drove the observed reflow, for the first N nav links. */
const navMetrics = () =>
  Array.from(document.querySelectorAll('.doc-nav a'))
    .slice(0, 8)
    .map((a) => {
      const s = getComputedStyle(a)
      const r = a.getBoundingClientRect()
      return {
        text: (a.textContent || '').trim(),
        padding: s.padding,
        borderBottomWidth: s.borderBottomWidth,
        height: Math.round(r.height),
        x: Math.round(r.x),
      }
    })

test('the nav does not move when the page hydrates', async ({ browser }) => {
  /*
  The page as first painted: JavaScript on (so the pre-paint script has run, and collapsed
  nav sections are collapsed), but the bundle withheld, so nothing has upgraded. This used to
  be a no-JS context, which was the same paint while the nav used <details>; since #3520 a
  no-JS reader deliberately gets every section open, because nothing could open one.
  */
  const noJs = await browser.newContext({ javaScriptEnabled: true })
  await isolateThirdParty(noJs)
  const staticPage = await noJs.newPage()
  await staticPage.route(/\/(hydrate-[^/]*|iife)\.js(\?|$)/, (route) =>
    route.abort()
  )
  await staticPage.goto('/')
  await staticPage.locator(NAV_LINK).first().waitFor()
  const before = await staticPage.evaluate(navMetrics)
  // Otherwise this compares hydrated with hydrated and proves nothing.
  expect(
    await staticPage.evaluate(() => !!customElements.get('tosi-doc-system'))
  ).toBe(false)
  await noJs.close()

  // ...and with JS on, after the component has upgraded.
  const live = await browser.newContext({ javaScriptEnabled: true })
  await isolateThirdParty(live)
  const livePage = await live.newPage()
  await livePage.goto('/')
  await livePage.waitForFunction(
    () => !!customElements.get('tosi-doc-system'),
    undefined,
    { timeout: 20_000 }
  )
  await livePage.locator(NAV_LINK).first().waitFor()
  const after = await livePage.evaluate(navMetrics)
  await live.close()

  expect(before.length).toBeGreaterThan(3) // the static nav is really there
  expect(after.map((m) => m.text)).toEqual(before.map((m) => m.text))

  // The reflow the duplicated stylesheet caused, stated as an assertion.
  for (const [i, b] of before.entries()) {
    expect(after[i].padding, `padding moved for "${b.text}"`).toBe(b.padding)
    expect(after[i].height, `row height moved for "${b.text}"`).toBe(b.height)
    expect(after[i].x, `text shifted for "${b.text}"`).toBe(b.x)
    expect(
      after[i].borderBottomWidth,
      `underline appeared/vanished for "${b.text}"`
    ).toBe(b.borderBottomWidth)
  }
})

test('the nav is still a landmark that says which page this is (#4346)', async ({
  page,
}) => {
  await page.goto('/carousel/')
  await page.waitForFunction(() => !!customElements.get('tosi-doc-system'))
  const nav = page.getByRole('navigation', { name: 'Documentation' })
  await expect(nav.locator('.nav-toggle').first()).toBeVisible()
  const current = nav.locator('[aria-current]')
  await expect(current).toHaveText('carousel')
  await expect(current).toHaveAttribute('aria-current', 'page')

  await nav.locator('a', { hasText: 'dialog' }).first().click()
  await expect(page).toHaveURL(/\/dialog\/$/)
  await expect(current).toHaveText('dialog')
})

test('the page is readable with no JavaScript at all', async ({ browser }) => {
  // The other half of the thesis: pre-rendered means READABLE, not just present.
  const noJs = await browser.newContext({ javaScriptEnabled: false })
  await isolateThirdParty(noJs)
  const page = await noJs.newPage()
  await page.goto('/')

  await expect(page.locator('h1').first()).toBeVisible()
  // Real links, not JS-driven routing — a crawler must be able to walk the corpus.
  const hrefs = await page
    .locator(`${NAV_LINK}`)
    .evaluateAll((as) =>
      as.map((a) => (a as HTMLAnchorElement).getAttribute('href'))
    )
  expect(hrefs.length).toBeGreaterThan(3)
  expect(hrefs.every((h) => !!h && h !== '#')).toBe(true)
  await noJs.close()
})

/*
#8 (from tosijs-product): a doc page that only *references* a custom element in prose
threw `Cannot read properties of undefined (reading 'toggleAttribute')` during
hydration. tosijs-ui adopted the tosijs 1.6.9 parts fix (the class of bug behind it),
so our own doc pages must hydrate with a clean console — a stub upgrade running a
part-reading render() before hydration is exactly what would break this.
*/
test('doc pages hydrate with no console errors', async ({ page }) => {
  // Benign browser notifications that are not code errors: the ResizeObserver
  // "loop" message is fired by spec when a callback resizes and the browser defers
  // delivery to the next frame (WebKit surfaces it as a window error; Chromium
  // suppresses it). Not a hydration failure — the industry-standard thing to ignore.
  const BENIGN =
    /ResizeObserver loop (limit exceeded|completed with undelivered notifications)/
  const REFUSED_FONT =
    /(Cross-Origin Request Blocked|downloadable font: download failed)\b.*https:\/\/(?!localhost|127\.0\.0\.1)[^/\s]+\/\S*\.(woff2?|ttf|otf)\b/
  const errors: string[] = []
  page.on('console', (m) => {
    if (m.type() !== 'error') return
    // Only count errors from OUR pages/scripts. Third-party resources (e.g. the
    // README's badge.fury.io version badge) emit console errors of their own —
    // Firefox and WebKit log a cross-site SameSite-cookie rejection for that SVG
    // that Chromium doesn't — and those are not hydration failures. Same-origin
    // (localhost) messages, and anything with no location, still count.
    const url = m.location()?.url || ''
    if (url && !/^https?:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url)) return
    if (BENIGN.test(m.text())) return
    // The fixtures refuse third-party fonts (tests/fixtures.ts), and Firefox reports each
    // refusal as an error located on OUR page, naming the font's host. Failed about 1 run in 8.
    if (REFUSED_FONT.test(m.text())) return
    errors.push(m.text())
  })
  page.on('pageerror', (e) => {
    if (BENIGN.test(e.message)) return
    errors.push(`PAGEERROR: ${e.message}`)
  })

  // A spread of pages: home, a component page, a prose-heavy page, a data component.
  for (const path of ['/', '/component/', '/doc-browser/', '/data-table/']) {
    await page.goto(path)
    await page.waitForTimeout(1500)
  }
  expect(
    errors,
    `console errors during hydration:\n${errors.join('\n')}`
  ).toEqual([])
})
