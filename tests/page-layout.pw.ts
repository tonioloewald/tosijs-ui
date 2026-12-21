import { test, expect } from './fixtures'

/*
Cover for the `layout` page metadata (#105): a route can opt out of the reading column.

The measure is the default for a reason — 44em is roughly what people read comfortably — so
these assert BOTH directions. A feature that makes every page wide would pass a test that only
ever checks the wide one.
*/

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('tosijs-ui-tests-enabled', 'false')
  )
})

/*
Reads the attribute off `<tosi-doc-system>`, which is where BOTH the static generator and the
doc-browser put it — and specifically not off `.doc-content`'s parent, which is a wrapper div
that hydration inserts. An earlier version of this helper read the div and reported a layout
the styles were not using, which made a broken navigation look fine.
*/
/*
Click a nav link, and FAIL if it is not there.

`document.querySelector(sel)?.click()` silently does nothing when the element is absent — so a
click that never happened presents as a navigation that never completed, and the test blames the
wrong thing fifteen seconds later. That is exactly how this suite failed intermittently on
webkit: under load the nav had not been populated yet, the optional chain swallowed it, and the
error pointed at the URL wait.

Waits for the link, then clicks it, then waits for the URL — three steps that each say which one
broke.
*/
async function clickNavLink(page: any, href: string) {
  await page.waitForFunction(
    (h: string) => !!document.querySelector(`a.doc-link[href="${h}"]`),
    href,
    { timeout: 15_000 }
  )
  await page.evaluate((h: string) => {
    const a = document.querySelector(
      `a.doc-link[href="${h}"]`
    ) as HTMLElement | null
    if (!a) throw new Error(`nav link ${h} vanished between wait and click`)
    a.click()
  }, href)
  await page.waitForFunction((h: string) => location.pathname === h, href, {
    timeout: 15_000,
  })
}

/** Click the nav toggle, failing if it is not offered rather than silently doing nothing. */
async function clickNavButton(page: any) {
  await page.waitForFunction(
    () => {
      const b = document.querySelector(
        'button.iconic[title="navigation"]'
      ) as HTMLElement | null
      return !!b && b.getBoundingClientRect().width > 0
    },
    undefined,
    { timeout: 15_000 }
  )
  await page.evaluate(() => {
    const b = document.querySelector(
      'button.iconic[title="navigation"]'
    ) as HTMLElement | null
    if (!b) throw new Error('nav button vanished between wait and click')
    b.click()
  })
}

const contentWidth = (page: any) =>
  page.evaluate(() => {
    const el = document.querySelector('.doc-content') as HTMLElement
    const host = el.closest('tosi-doc-system') as HTMLElement
    return {
      content: Math.round(el.getBoundingClientRect().width),
      // The box the content sits IN, which excludes the nav. `full-width` keeps the nav by
      // design, so measuring against the whole doc-system would be measuring the nav too.
      available: Math.round(
        (el.parentElement as HTMLElement).getBoundingClientRect().width
      ),
      host: Math.round(host.getBoundingClientRect().width),
      layout: host.getAttribute('data-layout') ?? null,
    }
  })

test('a page with layout: full-width fills the available width', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/')
  const m = await contentWidth(page)
  expect(m.layout).toBe('full-width')
  /*
  Measured against the HOST rather than a pixel count: the point is "it is not held to the
  reading column", and the host box already accounts for the nav and the padding. A hard number
  would encode this viewport and this nav width, neither of which the feature is about.
  */
  expect(
    m.content,
    `full-width content should fill its container: ${JSON.stringify(m)}`
  ).toBeGreaterThan(m.available * 0.95)
  // And it must actually be wide — filling a container that happens to be narrow would
  // satisfy the line above while proving nothing.
  expect(m.content).toBeGreaterThan(900)
})

test('a page without it keeps the reading column', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/data-table/')
  /*
  Wait for hydration before measuring, and the reason is worth knowing.

  Two things constrain the content and neither covers the whole load. The stylesheet's
  `tosi-doc-system:not(:defined) .doc-content` rule holds until the custom element is defined;
  the doc-browser's inline `max-width` takes over after it runs. Between those two moments
  nothing applies, and a measurement landing there reads full width — which is exactly how this
  test failed once on webkit while passing everywhere else.

  (That gap is also a real, if sub-frame, flash of unmeasured prose on every load. Pre-existing,
  not introduced here, and noted in TODO.md rather than fixed under cover of this change.)
  */
  await page.waitForFunction(
    () => !!document.querySelector('tosi-sidenav'),
    undefined,
    { timeout: 15_000 }
  )
  const m = await contentWidth(page)
  expect(m.layout).toBe(null)
  // 44em at a normal root size is well under 900px; the host at this viewport is far wider.
  expect(
    m.content,
    `prose must stay in its measure: ${JSON.stringify(m)}`
  ).toBeLessThan(900)
  expect(m.content).toBeLessThan(m.available * 0.9)
})

test('the layout is right on FIRST PAINT, before hydration', async ({
  page,
}) => {
  /*
  The reason it is stamped into the served HTML rather than applied on load. A layout applied
  by script shows the reading column first and snaps wide — the same flicker class the
  nav-hydration fix chased in 1.7.3. Asserting it on the raw markup is the only way to catch a
  regression to "apply it in showDoc and hope".
  */
  const html = await (await page.request.get('/')).text()
  expect(html).toContain('data-layout="full-width"')
})

test('SPA navigation moves the layout with the page, both ways', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/')
  expect((await contentWidth(page)).layout).toBe('full-width')

  // full-width -> prose: the measure must come BACK, which is the direction a naive
  // "set the attribute when the doc asks for it" implementation forgets.
  await clickNavLink(page, '/data-table/')
  await expect
    .poll(async () => (await contentWidth(page)).layout, { timeout: 15_000 })
    .toBe(null)
  const prose = await contentWidth(page)
  expect(prose.content).toBeLessThan(prose.available * 0.9)

  // prose -> full-width again
  await clickNavLink(page, '/')

  await expect
    .poll(async () => (await contentWidth(page)).layout, { timeout: 15_000 })
    .toBe('full-width')
})

const fullScreenShape = (page: any) =>
  page.evaluate(() => {
    const nav = document.querySelector('.doc-nav') as HTMLElement | null
    const el = document.querySelector('.doc-content') as HTMLElement
    const host = document.querySelector('tosi-doc-system') as HTMLElement
    const nr = nav?.getBoundingClientRect()
    const er = el.getBoundingClientRect()
    return {
      // The nav is moved OFF-SCREEN rather than shrunk — compact mode slides it out with a
      // negative margin — so its width says nothing and its right edge says everything.
      navRight: nr ? Math.round(nr.right) : -1,
      contentLeft: Math.round(er.left),
      content: Math.round(er.width),
      host: Math.round(host.getBoundingClientRect().width),
    }
  })

test('full-screen gives the content the whole viewport and puts the nav away', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/full-screen-demo/')
  await page.waitForFunction(
    () => !!document.querySelector('tosi-sidenav'),
    undefined,
    {
      timeout: 15_000,
    }
  )
  await expect
    .poll(async () => (await fullScreenShape(page)).content, {
      timeout: 15_000,
    })
    .toBe(1400)

  const m = await fullScreenShape(page)
  expect(m.content, `content is the viewport: ${JSON.stringify(m)}`).toBe(
    m.host
  )
  expect(m.contentLeft).toBe(0)
  expect(
    m.navRight,
    `the nav must be entirely off-screen: ${JSON.stringify(m)}`
  ).toBeLessThanOrEqual(0)
})

test('full-screen is right before hydration too', async ({ page }) => {
  /*
  With the bundle blocked there is no `<tosi-sidenav>` at all — the markup is a plain `<nav>` —
  so this is the stylesheet's half of the job, and the half that decides the FIRST paint.
  */
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.route('**/hydrate*.js*', (r: any) => r.abort())
  await page.goto('/full-screen-demo/')
  const navWidth = await page.evaluate(() => {
    const nav = document.querySelector('.doc-nav') as HTMLElement | null
    return nav ? Math.round(nav.getBoundingClientRect().width) : -1
  })
  expect(navWidth, 'no nav before hydration either').toBe(0)
})

test('navigating away from full-screen brings the nav back', async ({
  page,
}) => {
  /*
  The direction that gets forgotten. `alwaysCompact` is sticky by nature — nothing resets it on
  its own — so leaving a full-screen page has to explicitly put the sidenav back, or every page
  after it inherits a layout it never asked for.
  */
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/full-screen-demo/')
  await expect
    .poll(async () => (await fullScreenShape(page)).content, {
      timeout: 15_000,
    })
    .toBe(1400)

  await clickNavLink(page, '/data-table/')
  /*
  Wait for the NAVIGATION first, then for the nav to return — two waits, not one budget covering
  both. Polling `navRight` alone conflates "the click did not navigate" with "the layout did not
  update", and under a loaded lane the single budget expired on firefox with no way to tell which
  had happened. Splitting them means the failure names itself; 6/6 in isolation said the logic
  was fine and only the test's phrasing was not.
  */
  await page.waitForFunction(
    () => location.pathname === '/data-table/',
    undefined,
    { timeout: 15_000 }
  )
  await expect
    .poll(async () => (await fullScreenShape(page)).navRight, {
      timeout: 15_000,
    })
    .toBeGreaterThan(0)
  const back = await contentWidth(page)
  expect(back.layout).toBe(null)
  expect(
    back.content,
    `the measure is back: ${JSON.stringify(back)}`
  ).toBeLessThan(900)
})

const navState = (page: any) =>
  page.evaluate(() => {
    const sn = document.querySelector('tosi-sidenav') as any
    const nav = document.querySelector('.doc-nav') as HTMLElement | null
    const btn = document.querySelector(
      'button.iconic[title="navigation"]'
    ) as HTMLElement | null
    return {
      alwaysCompact: sn?.alwaysCompact ?? null,
      value: sn?.value ?? null,
      toggleVisible: btn ? btn.getBoundingClientRect().width > 0 : false,
      navRight: nav ? Math.round(nav.getBoundingClientRect().right) : -1,
    }
  })

test('the navigation button works on a full-screen page', async ({ page }) => {
  /*
  It did not, and it looked like it did — which is the worst combination. The button was
  visible and its handler ran, but `applyFullScreen` was also wired to the sidenav's change
  event: the click flipped the state, the sidenav changed, the handler fired, and the layout
  was re-applied over the top. So the nav could not be opened at all on a full-screen page.
  */
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/full-screen-demo/')
  await expect
    .poll(async () => (await navState(page)).value, { timeout: 15_000 })
    .toBe('compact/content')

  /*
  Polled, not read once. The button's visibility rides a separate binding from the sidenav's
  state, so it lands on its own schedule — asserting it the instant the state poll returned
  failed on webkit while passing elsewhere, which is a race in the test rather than a defect.
  */
  await expect
    .poll(async () => (await navState(page)).toggleVisible, { timeout: 10_000 })
    .toBe(true)
  const before = await navState(page)
  expect(before.navRight, 'the nav starts off-screen').toBeLessThanOrEqual(0)

  await clickNavButton(page)

  /*
  It returns to the NORMAL layout rather than taking the nav full-screen: at this width that
  means nav beside content, which is what someone reaching for "navigation" wants. On a narrow
  viewport the same click lands in compact/nav instead.
  */
  await expect
    .poll(async () => (await navState(page)).navRight, { timeout: 10_000 })
    .toBeGreaterThan(0)
  const after = await navState(page)
  expect(after.alwaysCompact, 'the full-screen presentation is left').toBe(
    false
  )
  expect(after.value).toBe('normal')

  /*
  And the button is STILL offered — the whole round trip.

  It used to ride `compact` directly. That is right for a responsive page (wide enough to show
  both, nothing to toggle), but opening the nav on a full-screen page leaves compact mode by
  design, so the button vanished with it and stranded the reader in the normal layout with no
  way back to full screen.
  */
  expect(
    after.toggleVisible,
    `the button must survive its own click: ${JSON.stringify(after)}`
  ).toBe(true)

  await clickNavButton(page)
  await expect
    .poll(async () => (await navState(page)).navRight, { timeout: 10_000 })
    .toBeLessThanOrEqual(0)
})

test('the full-screen demo fills the content area, edge to edge', async ({
  page,
}) => {
  /*
  "The content is the viewport" is the promise, and two inline styles were quietly breaking it.
  `.doc-content` gets its `max-width` AND its `padding` as inline styles from the doc-browser,
  so a stylesheet cannot override either — the page rendered as a demo inset by 32px, in a box
  that collapsed to its own content height instead of filling. Both now route through variables,
  the way the measure already did.
  */
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/full-screen-demo/')
  await page.waitForFunction(
    () => !!document.querySelector('tosi-sidenav'),
    undefined,
    { timeout: 15_000 }
  )
  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          const box = document.querySelector('.fs-demo') as HTMLElement | null
          const el = document.querySelector('.doc-content') as HTMLElement
          if (!box) return null
          const b = box.getBoundingClientRect()
          const c = el.getBoundingClientRect()
          return Math.round(b.width) === Math.round(c.width) &&
            Math.round(b.height) === Math.round(c.height)
            ? 'fills'
            : `${Math.round(b.width)}x${Math.round(b.height)} in ${Math.round(
                c.width
              )}x${Math.round(c.height)}`
        }),
      { timeout: 15_000 }
    )
    .toBe('fills')

  // and the text is actually rendered inside it, not clipped or collapsed away
  const text = await page.evaluate(() => {
    const p = document.querySelector('.fs-demo p') as HTMLElement | null
    const box = document.querySelector('.fs-demo') as HTMLElement
    if (!p) return null
    const pr = p.getBoundingClientRect()
    const br = box.getBoundingClientRect()
    return {
      visible: pr.width > 0 && pr.height > 0,
      inside: pr.top >= br.top && pr.bottom <= br.bottom,
    }
  })
  expect(text?.visible, 'the caption renders').toBe(true)
  expect(text?.inside, 'and sits inside the box').toBe(true)
})

test('the next full-screen page is full-screen again after an override', async ({
  page,
}) => {
  /*
  A reader's override lasts until they navigate, not beyond it. Applying the layout only on
  transition — which is what stopped the button being undone — would otherwise leave the NEXT
  full-screen page un-full-screened, because the wish never changed.
  */
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/full-screen-demo/')
  await expect
    .poll(async () => (await navState(page)).value, { timeout: 15_000 })
    .toBe('compact/content')

  await clickNavButton(page)
  await expect
    .poll(async () => (await navState(page)).alwaysCompact, { timeout: 10_000 })
    .toBe(false)

  /*
  Navigating to a full-screen page WITHOUT passing through a prose one, which is the path the
  reset actually protects. Going via prose resets the flag as a side effect, so a test that took
  that route passed even with the reset removed — mutation testing caught that, and this is the
  version that fails without it.
  */
  await clickNavLink(page, '/full-screen-demo/')
  await expect
    .poll(async () => (await navState(page)).navRight, { timeout: 15_000 })
    .toBeLessThanOrEqual(0)
  await expect
    .poll(async () => (await navState(page)).alwaysCompact, { timeout: 15_000 })
    .toBe(true)
})

test('hiding the nav on a NARROW screen does not outstay the request', async ({
  page,
}) => {
  /*
  The subtle half of `navVisible`. On a wide screen, hiding the nav has to force compact mode —
  nothing else would take it off screen. On a narrow one the width already produces compact, so
  forcing it as well would make the request permanent: the nav would stay away after the window
  was widened, because nothing would ever clear the flag.

  So the setter forces compact only when the width would not have. This asserts the consequence
  rather than the flag: hide the nav while narrow, widen, and the normal layout comes back.
  */
  await page.setViewportSize({ width: 500, height: 900 })
  await page.goto('/data-table/')
  await page.waitForFunction(
    () => !!document.querySelector('tosi-sidenav'),
    undefined,
    { timeout: 15_000 }
  )
  await expect
    .poll(async () => (await navState(page)).value, { timeout: 10_000 })
    .toMatch(/^compact\//)

  await page.evaluate(() => {
    const sn = document.querySelector('tosi-sidenav') as any
    sn.navVisible = false
  })
  await expect
    .poll(async () => (await navState(page)).value, { timeout: 10_000 })
    .toBe('compact/content')

  // Widen: the responsive behaviour must be intact, not overridden for good.
  await page.setViewportSize({ width: 1400, height: 900 })
  await expect
    .poll(async () => (await navState(page)).value, { timeout: 10_000 })
    .toBe('normal')
  const m = await navState(page)
  expect(
    m.alwaysCompact,
    `a narrow-screen request must not have been made permanent: ${JSON.stringify(
      m
    )}`
  ).toBe(false)
})

/*
BACK, which this suite navigated past entirely until a reader noticed.

`doc-system.pw.ts` already covers Back for URL, title and content, so popstate was not
untested — but nothing checked what it does to a page's LAYOUT, and every test here reached its
pages by clicking links. The gap was reported from the keyboard as "sometimes the full-screen
page and the full-screen page with the nav open look like different history entries", which is
the kind of thing only someone actually using it can see: the mechanism turned out to be
different from the guess, but the observation was correct.

These pin what Back does, and it is now a DECIDED behaviour rather than an open question:
metadata wins on arrival. A full-screen page is full-screen however you reach it — link, Back, or
a fresh load — because the override is a transient viewing choice, not a property of the
document, and the nav button is always offered on such a page so restoring it is one tap.

The alternative was weighed and rejected: storing the override in `history.state` would make the
same URL behave differently arrived-at-by-Back than clicked, trading one surprise for another,
and adding state to a path that has none. Scroll restoration was the argument for it, and it did
not carry the day.

They earn their keep differently, and it is worth saying which is which. The second one is a
REGRESSION test: dropping the `removeAttribute('data-layout')` on navigation fails it, so the
popstate path is genuinely covered. The first is a CONTRACT tripwire — it survives every
mutation tried against it, because the paths it walks are already covered elsewhere. Its job is
to make the open decision visible when someone acts on it, not to catch a bug today. A test that
cannot fail is usually decoration; this one is deliberate, and labelling it is the difference.
*/

test('Back to a full-screen page re-asserts full-screen', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/full-screen-demo/')
  await expect
    .poll(async () => (await navState(page)).value, { timeout: 15_000 })
    .toBe('compact/content')

  // Open the nav, so there is an override for Back to discard.
  await clickNavButton(page)
  await expect
    .poll(async () => (await navState(page)).navRight, { timeout: 10_000 })
    .toBeGreaterThan(0)

  await clickNavLink(page, '/data-table/')
  await page.waitForFunction(
    () => location.pathname === '/data-table/',
    undefined,
    { timeout: 15_000 }
  )

  await page.goBack()
  await page.waitForFunction(
    () => location.pathname === '/full-screen-demo/',
    undefined,
    { timeout: 15_000 }
  )
  /*
  The page's declared layout wins over the override you left. Predictable — a full-screen page
  is full-screen whenever you arrive at it — and also the thing that reads as the page
  forgetting. Measured, not asserted from the code: the toggle creates no history entry, so this
  is Back restoring metadata rather than replaying a state.
  */
  await expect
    .poll(async () => (await navState(page)).navRight, { timeout: 15_000 })
    .toBeLessThanOrEqual(0)
  expect((await navState(page)).alwaysCompact).toBe(true)
})

test('Back from full-screen to prose restores the reading column', async ({
  page,
}) => {
  /*
  The direction that would break silently. Arriving at a prose page by Back rather than by a
  link is the same code path in principle and a different one in practice — popstate — and a
  full-screen page leaves state behind it that has to be undone.
  */
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/data-table/')
  await page.waitForFunction(
    () => !!document.querySelector('tosi-sidenav'),
    undefined,
    { timeout: 15_000 }
  )
  const prose = await contentWidth(page)
  expect(prose.content, 'starts in the measure').toBeLessThan(900)

  await clickNavLink(page, '/full-screen-demo/')
  await expect
    .poll(async () => (await contentWidth(page)).layout, { timeout: 15_000 })
    .toBe('full-screen')

  await page.goBack()
  await page.waitForFunction(
    () => location.pathname === '/data-table/',
    undefined,
    { timeout: 15_000 }
  )
  await expect
    .poll(async () => (await contentWidth(page)).layout, { timeout: 15_000 })
    .toBe(null)
  const back = await contentWidth(page)
  expect(
    back.content,
    `the measure must come back on popstate too: ${JSON.stringify(back)}`
  ).toBeLessThan(900)
  await expect
    .poll(async () => (await navState(page)).navRight, { timeout: 10_000 })
    .toBeGreaterThan(0)
})

test('on a narrow screen, tapping a nav link switches to the content', async ({
  page,
}) => {
  /*
  A regression from the full-screen work, reported from a phone-width window: the sidebar fills
  the screen, you tap a link, and the nav stays up — the article you asked for never appears.

  Cause: leaving full-screen was written as the tidy mirror of entering it, `navVisible = true`.
  That setter's show-the-nav branch writes `contentVisible = false`, and it ran on every
  navigation to a non-full-screen page — after the nav click handler had set `contentVisible =
  true` to do precisely this. The layout code was overwriting a decision that belongs to the
  reader.

  Nothing in this suite could catch it. Every layout test ran at 1400px, where normal mode shows
  the nav and the content together and `contentVisible` has no visible effect. The bug was
  invisible at every width the tests used.
  */
  await page.setViewportSize({ width: 500, height: 900 })
  await page.goto('/data-table/')
  await page.waitForFunction(
    () => !!document.querySelector('tosi-sidenav'),
    undefined,
    { timeout: 15_000 }
  )
  await expect
    .poll(async () => (await navState(page)).value, { timeout: 15_000 })
    .toMatch(/^compact\//)

  // Open the nav, the way a reader does to reach the links at this width.
  await page.evaluate(() => {
    const sn = document.querySelector('tosi-sidenav') as any
    sn.navVisible = true
  })
  await expect
    .poll(async () => (await navState(page)).value, { timeout: 10_000 })
    .toBe('compact/nav')

  await clickNavLink(page, '/carousel/')
  await page.waitForFunction(
    () => location.pathname === '/carousel/',
    undefined,
    { timeout: 15_000 }
  )

  /*
  The whole point: having navigated, you are looking at what you navigated TO. Asserted on the
  sidenav's own state rather than on a pixel, because at this width the two panes take turns and
  "which one is showing" is exactly what `value` reports.
  */
  await expect
    .poll(async () => (await navState(page)).value, { timeout: 15_000 })
    .toBe('compact/content')
})

test('a full-screen page still hides the nav at a narrow width', async ({
  page,
}) => {
  // The other side of the asymmetry: entering full-screen must still state what it needs, and
  // the fix above must not have turned that into a no-op at narrow widths.
  await page.setViewportSize({ width: 500, height: 900 })
  await page.goto('/full-screen-demo/')
  await page.waitForFunction(
    () => !!document.querySelector('tosi-sidenav'),
    undefined,
    { timeout: 15_000 }
  )
  await expect
    .poll(async () => (await navState(page)).value, { timeout: 15_000 })
    .toBe('compact/content')
})

test('the sidenav does not animate into its initial layout', async ({
  page,
}) => {
  /*
  `<tosi-sidenav>`'s own defaults are the COMPACT arrangement — 50/50 columns, margin -100% — so
  the first `handleResize` moves it to wherever it actually belongs. With a transition live, that
  move animates and the sidebar visibly slides into place on load.

  Suppression used to be `setTimeout(…, 250)`, which is a race rather than a rule: it assumes the
  first successful layout pass lands within 250ms of the element upgrading. Measured here it
  lands ~70ms after, so the window has ~175ms spare and nothing shows — which is why this
  resisted being pinned down. On a larger corpus, a cold cache or a slower device that margin is
  not guaranteed, and `handleResize` returns early while `offsetParent` is null, so the first
  pass can be deferred arbitrarily. There is no duration that is correct for every page.

  It is released on the first pass that actually computed something, one frame later so the
  corrected values paint before transitions come back.

  WHAT THIS TEST DOES AND DOES NOT COVER, since the difference matters here. It pins the RELEASE:
  removing it fails this test, so the transition cannot be suppressed forever — which would trade
  a load-time flash for a permanently janky toggle, the obvious way to fix this wrongly. It does
  NOT pin the suppression: removing that entirely leaves the settled state identical and this
  test passes. Catching the flash itself needs frame-by-frame sampling during load, and the flash
  did not reproduce on this machine at all — the same two facts that made it resist diagnosis for
  so long. Stated plainly rather than left to be discovered by whoever trusts this test next.
  */
  await page.goto('/data-table/')
  await page.waitForFunction(
    () => !!document.querySelector('tosi-sidenav'),
    undefined,
    { timeout: 15_000 }
  )

  // Settled: the suppression is gone and the layout is the real one, not the 50/50 default.
  await expect
    .poll(
      async () =>
        page.evaluate(
          () =>
            (
              document.querySelector('tosi-sidenav') as HTMLElement
            ).style.getPropertyValue('--side-nav-transition') || '(released)'
        ),
      { timeout: 10_000 }
    )
    .toBe('(released)')

  const settled = await page.evaluate(() => {
    const sn = document.querySelector('tosi-sidenav') as HTMLElement
    return {
      cols: getComputedStyle(sn).gridTemplateColumns,
      duration: getComputedStyle(sn).transitionDuration,
    }
  })
  expect(settled.cols, 'the real layout, not the 50/50 default').not.toContain(
    '50%'
  )
  /*
  And the transition is genuinely BACK — suppressing it forever would trade a load-time flash for
  a permanently janky toggle, which is the obvious way to "fix" this wrongly.
  */
  expect(settled.duration).not.toBe('0s')
})

/*
#119: `layout: "full-screen"` promises a scroll container, and did not deliver one.

`.doc-content`'s `overflow` is an INLINE style set by the doc-browser, so the layout's
`overflow: auto` — declared in the stylesheet, one line below a `padding` that correctly went
through a variable — was competing with an inline style and never applied. The `height: 100%`
landed, the scroller did not: content taller than the box was clipped and unscrollable.

Asserted as the COMPUTED style rather than by reading the CSS, because the whole defect was a
rule that existed and lost. A test that greps the stylesheet would have passed throughout.

Both directions, so a fix that made every page scroll would not pass either.
*/
const contentOverflow = (page: any) =>
  page.evaluate(() => {
    const el = document.querySelector('.doc-content') as HTMLElement
    const host = el.closest('tosi-doc-system') as HTMLElement
    return {
      overflowY: getComputedStyle(el).overflowY,
      layout: host.getAttribute('data-layout') ?? null,
      scrollable: el.scrollHeight > el.clientHeight,
    }
  })

test('#119: a full-screen page gets a real scroll container', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 700 })
  await page.goto('/full-screen-demo/')
  await page.waitForFunction(
    () => !!customElements.get('tosi-doc-system'),
    undefined,
    { timeout: 15_000 }
  )
  /*
  Polled: "defined" is not "hydrated". The doc-browser sets `overflow` inline when it adopts
  the article, and since tests/fixtures.ts stopped a render-blocking font stylesheet the element
  is defined before that happens, so a single read saw `visible`.
  */
  await expect
    .poll(async () => (await contentOverflow(page)).overflowY, {
      timeout: 15_000,
    })
    .toBe('auto')
  const m = await contentOverflow(page)
  expect(m.layout).toBe('full-screen')
  expect(
    m.overflowY,
    `full-screen must scroll its own content, not clip it: ${JSON.stringify(m)}`
  ).toBe('auto')

  // And it must actually scroll when the content is taller than the box — `overflow: auto`
  // on a box with no definite height is a scroller that never scrolls, which is the failure
  // this layout's `height: 100%` exists to prevent.
  const moved = await page.evaluate(() => {
    const el = document.querySelector('.doc-content') as HTMLElement
    const filler = document.createElement('div')
    filler.style.height = '4000px'
    el.appendChild(filler)
    el.scrollTop = 500
    const top = el.scrollTop
    filler.remove()
    return top
  })
  expect(moved, 'the full-screen content box should scroll').toBeGreaterThan(0)
})

test('#119: an ordinary page still clips, so the default is unchanged', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 700 })
  await page.goto('/data-table/')
  await page.waitForFunction(
    () => !!customElements.get('tosi-doc-system'),
    undefined,
    { timeout: 15_000 }
  )
  // Polled until the doc-browser has adopted the article (see the test above).
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            !!(document.querySelector('.doc-content') as HTMLElement).style
              .overflow
        ),
      { timeout: 15_000 }
    )
    .toBe(true)
  const m = await contentOverflow(page)
  expect(m.layout).not.toBe('full-screen')
  /*
  `hidden` is load-bearing, not incidental: it establishes a block formatting context so the
  <h1>'s top margin cannot collapse out of the box. Without it the static content sits ~10px
  lower than the hydrated content and the page nudges as it comes alive.
  */
  expect(m.overflowY).toBe('hidden')
})

/*
#113: "tests are off" and "this page has no tests" must not render identically.

Tests default off anywhere but localhost, and the widget is hidden when they are off — so a
page with FAILING tests looked exactly like a page with none. There was a localStorage
override, but you had to know the key, which means you had to already suspect there was
something to see. That bites hardest down the sanctioned remote path: `tosijs-tunnel` serves
from a non-localhost hostname, so the recommended way to view a dev site remotely is exactly
where test state went invisible.

These run with tests DISABLED (the suite's beforeEach sets the flag false), which is the
state the issue is about — asserting this with tests enabled would prove nothing.
*/
async function openAppMenu(page: any) {
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('button')].some((b) => {
        const r = b.getBoundingClientRect()
        return r.top < 60 && r.width > 0
      }),
    undefined,
    { timeout: 15_000 }
  )
  await page.evaluate(() => {
    const header = [...document.querySelectorAll('button')].filter((b) => {
      const r = b.getBoundingClientRect()
      return r.top < 60 && r.width > 0
    })
    header[header.length - 1].click()
  })
}

test('#113: a page WITH tests offers a Tests toggle even when tests are off', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/data-table/')
  await page.waitForFunction(
    () =>
      !!customElements.get('tosi-doc-system') &&
      document.querySelectorAll('tosi-example').length > 0,
    undefined,
    { timeout: 15_000 }
  )
  // Precondition: tests really are disabled here, or the assertion below is vacuous.
  const enabled = await page.evaluate(() =>
    document.body.classList.contains('tests-enabled')
  )
  expect(enabled, 'this test must run with tests DISABLED').toBe(false)

  await openAppMenu(page)
  /*
  Scoped to the menu popup. A bare text match picks up page furniture — the full-screen
  fixture renders its own <span>Tests</span> — which made the negative case below pass for
  the wrong reason and then fail for the right one.
  */
  const item = page.locator('.tosi-menu').getByText(/^Tests \(\d+ not run\)$/)
  await expect(
    item,
    'a page with tests must say so even when they are off'
  ).toBeVisible({ timeout: 5000 })
})

test('#113: a page with NO tests offers nothing, so the default stays quiet', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/full-screen-demo/')
  await page.waitForFunction(
    () => !!customElements.get('tosi-doc-system'),
    undefined,
    { timeout: 15_000 }
  )
  const count = await page.evaluate(
    () =>
      [...document.querySelectorAll('tosi-example')].filter(
        (el: any) => !!el.test
      ).length
  )
  expect(count, 'fixture must have no tests for this to mean anything').toBe(0)

  await openAppMenu(page)
  await expect(page.locator('.tosi-menu')).toBeVisible({ timeout: 5000 })
  await expect(page.locator('.tosi-menu').getByText(/^Tests\b/)).toHaveCount(0)
})

/*
`header: false` (#226): no site header on the page, before hydration and after, and the header
comes back on the next page. The content box measured is the viewport's full height, so a
header that is hidden but still reserves its space fails too.
*/
const headerShape = (page: any) =>
  page.evaluate(() => {
    const header = document.querySelector('tosi-doc-system header')
    const content = document.querySelector('.doc-content') as HTMLElement
    return {
      header: header ? Math.round(header.getBoundingClientRect().height) : 0,
      contentTop: Math.round(content.getBoundingClientRect().top),
      contentHeight: Math.round(content.getBoundingClientRect().height),
    }
  })

test('header: false drops the site header and gives its space to the page', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/no-header-demo/')
  await page.waitForFunction(() => !!document.querySelector('tosi-sidenav'))
  await expect
    .poll(async () => (await headerShape(page)).contentHeight)
    .toBe(900)
  expect(await headerShape(page)).toEqual({
    header: 0,
    contentTop: 0,
    contentHeight: 900,
  })

  // The next page has its header back.
  await page.click('.nh-demo a')
  await page.waitForURL('**/documentation-system/')
  await expect
    .poll(async () => (await headerShape(page)).header)
    .toBeGreaterThan(0)
})

test('header: false is right before hydration too', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.route('**/hydrate*.js*', (r: any) => r.abort())
  await page.goto('/no-header-demo/')
  const shape = await page.evaluate(() => {
    const host = document.querySelector('tosi-doc-system') as HTMLElement
    return {
      top: Math.round(host.getBoundingClientRect().top),
      bar: getComputedStyle(host, '::before').display,
    }
  })
  expect(shape).toEqual({ top: 0, bar: 'none' })
})

test('a page with its header keeps it (the control)', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/full-screen-demo/')
  await page.waitForFunction(() => !!document.querySelector('tosi-sidenav'))
  await expect
    .poll(async () => (await headerShape(page)).header)
    .toBeGreaterThan(0)
})

/*
The test-status widget sits in the header bar, not over the page (GitHub #233): fixed at the
bottom left, it took the clicks meant for a full-page component's last list row. A page with
no header floats it, since there is nowhere else; the next page puts it back.
*/
const widgetPlace = (page: any) =>
  page.evaluate(() => {
    const widget = document.querySelector('.test-widget') as HTMLElement
    document.body.classList.add('tests-enabled')
    widget.hidden = false
    const header = document.querySelector('tosi-doc-system header')!
    const w = widget.getBoundingClientRect()
    const h = header.getBoundingClientRect()
    return {
      inHeader: widget.parentElement === header,
      withinBar: w.top >= h.top && w.bottom <= h.bottom && w.height > 0,
      position: getComputedStyle(widget).position,
    }
  })

test('the test widget lives in the header, and floats only on a page without one', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/documentation-system/')
  await page.waitForFunction(() => !!document.querySelector('.test-widget'))
  expect(await widgetPlace(page)).toEqual({
    inHeader: true,
    withinBar: true,
    position: 'static',
  })

  await page.goto('/no-header-demo/')
  await page.waitForFunction(() => !!document.querySelector('.test-widget'))
  expect(await widgetPlace(page)).toMatchObject({
    inHeader: false,
    position: 'fixed',
  })

  await page.click('.nh-demo a')
  await expect.poll(async () => (await widgetPlace(page)).inHeader).toBe(true)
})

/*
A pass used to fade the header widget to nothing, leaving an empty rectangle in the bar (the
widget keeps its box). It settles into a muted, monochrome badge that is still there and still
a button. Floating over a page with no header, it still fades: there is no gap to leave.
*/
test('a pass mutes the header test widget instead of blanking it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 900 })
  const settled = async () =>
    page.evaluate(() => {
      const widget = document.querySelector('.test-widget') as HTMLElement
      document.body.classList.add('tests-enabled')
      widget.hidden = false
      widget.classList.remove('-running', '-failed')
      widget.classList.add('-passed')
      // the filter partway through: it turns grey and never fades (faded green on the
      // header's colour is what the user objected to)
      const midway: string[] = []
      for (const a of widget.getAnimations()) {
        a.pause()
        for (const at of [0.2, 0.45, 0.5, 0.6, 0.8]) {
          a.currentTime = 3000 * at
          midway.push(getComputedStyle(widget).filter)
        }
        a.finish()
      }
      const style = getComputedStyle(widget)
      const r = widget.getBoundingClientRect()
      const hit = document.elementFromPoint(
        r.x + r.width / 2,
        r.y + r.height / 2
      )
      return {
        opacity: Number(style.opacity),
        filter: style.filter,
        midway,
        clickable: !!hit && widget.contains(hit),
      }
    })

  await page.goto('/documentation-system/')
  await page.waitForFunction(() => !!document.querySelector('.test-widget'))
  const header = await settled()
  // all of it is a filter over the pass colour: grey, and never translucent. Faded to 0.55 so
  // the header showed through, its label failed contrast at 2.45-2.9:1 (#3642).
  expect(header.opacity).toBe(1)
  expect(header.filter).toBe('grayscale(1)')
  // no animation sampled would make the loop below vacuous
  expect(header.midway.length).toBeGreaterThan(0)
  for (const filter of header.midway) expect(filter).not.toContain('opacity')
  expect(header.clickable).toBe(true)

  await page.goto('/no-header-demo/')
  await page.waitForFunction(() => !!document.querySelector('.test-widget'))
  expect((await settled()).opacity).toBe(0)
})

/*
#5683: on an iPhone held upright the header was over-committed. The nav toggle and the settings
button shrank to their glyph (16px of 36px), the search claimed 16em to show one icon, and the
test widget's word was the widest thing in the bar, so a longer count pushed the settings button
off the edge. On a narrow header only the site name gives way, and the widget shows its count.
*/
test('on a phone the header controls keep their size and nothing leaves the bar', async ({
  page,
}) => {
  const shape = (status: 'running' | 'build-failed') =>
    page.evaluate((status) => {
      const header = document.querySelector('tosi-doc-system header')!
      const widget = header.querySelector('.test-widget') as HTMLElement
      document.body.classList.add('tests-enabled')
      widget.hidden = false
      const label = widget.querySelector('[part="label"]')!
      const count = widget.querySelector('[part="count"]') as HTMLElement
      widget.classList.toggle('-dev-status', status === 'build-failed')
      widget.classList.toggle('-failed', status === 'build-failed')
      widget.classList.toggle('-running', status === 'running')
      label.textContent = status === 'running' ? 'Running' : 'Build failed'
      count.hidden = status === 'build-failed'
      count.textContent = '123'
      // The pulse scales the widget; measure it at rest.
      for (const a of widget.getAnimations()) a.cancel()
      const toggle = header.querySelector('button[title="navigation"]')!
      const settings = header.querySelector('button[title="settings"]')!
      const width = (el: Element) => el.getBoundingClientRect().width
      return {
        overflow: header.scrollWidth - header.clientWidth,
        settingsRight: settings.getBoundingClientRect().right,
        viewport: window.innerWidth,
        toggle: width(toggle),
        settings: width(settings),
        search: width(header.querySelector('tosi-palette.doc-search')!),
        label: width(label),
        accessibleText: widget.textContent,
        widgetHeight: widget.getBoundingClientRect().height,
        settingsHeight: settings.getBoundingClientRect().height,
        countRoom:
          widget.getBoundingClientRect().height -
          count.getBoundingClientRect().height,
      }
    }, status)

  await page.setViewportSize({ width: 1400, height: 900 })
  await page.goto('/documentation-system/')
  await page.waitForFunction(
    () => !!document.querySelector('header button[title="settings"]')
  )
  // With room, the widget says what it is doing (the control).
  expect((await shape('running')).label).toBeGreaterThan(30)

  for (const width of [440, 375, 320]) {
    await page.setViewportSize({ width, height: 800 })
    await expect(page.locator('header')).toHaveClass(/-links-collapsed/)
    // the search folds to its icon on its next render
    await expect(page.locator('header > tosi-palette.doc-search')).toHaveClass(
      /-icon/
    )
    const phone = await shape('running')
    expect(phone.overflow, `${width}px`).toBe(0)
    expect(phone.settingsRight, `${width}px`).toBeLessThanOrEqual(
      phone.viewport
    )
    // the doc theme's touch size is 32px; they had shrunk to the 16px glyph
    expect(phone.toggle, `${width}px`).toBeGreaterThanOrEqual(32)
    expect(phone.settings, `${width}px`).toBeGreaterThanOrEqual(32)
    // the search is its icon, not 16em of empty bar
    expect(phone.search, `${width}px`).toBeLessThan(48)
    // the word is out of the bar but still the button's text
    expect(phone.label, `${width}px`).toBeLessThanOrEqual(1)
    expect(phone.accessibleText).toContain('Running')
    // as tall as the buttons beside it, with room around its count (it had shrunk to the
    // count's height, the owner's 👎 on the follow-up checklist)
    expect(phone.widgetHeight, `${width}px`).toBeCloseTo(
      phone.settingsHeight,
      0
    )
    expect(phone.countRoom, `${width}px`).toBeGreaterThanOrEqual(8)
  }

  // A failed build has no count: its words are the news, so they stay.
  const failed = await shape('build-failed')
  expect(failed.label).toBeGreaterThan(30)
  expect(failed.overflow).toBe(0)
})

/*
A table brings its own bottom margin (#3553). A blockquote's top margin is 0 by design, so it
relies on the element above for the gap, and the table was the one block element that gave none.
*/
test('a blockquote after a table is not flush against it', async ({ page }) => {
  await page.goto('/data-table/')
  const gap = await page.evaluate(() => {
    const content = document.querySelector('.doc-content') as HTMLElement
    const table = document.createElement('table')
    table.innerHTML = '<tbody><tr><td>cell</td></tr></tbody>'
    const quote = document.createElement('blockquote')
    quote.textContent = 'a quote'
    content.append(table, quote)
    return (
      quote.getBoundingClientRect().top - table.getBoundingClientRect().bottom
    )
  })
  expect(gap).toBeGreaterThan(8)
})
