import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test, expect } from './fixtures'
import {
  checklistResults,
  clearChecklist,
  normalizeChecklist,
  postChecklist,
  type Checklist,
} from '../src/doc-system/site/checklist-store'

/*
Test checklists (#4147): an agent posts a list to the store, the page shows a badge, a reader
answers in the panel, and each verdict is saved with a schematic of the page.

The round trip runs in one engine: the lane has one server and one store, and posting a list
replaces the last, so three engines at once would answer each other's lists. What differs by
engine (CompressionStream, the schematic walk) is checked in all three below, without the store.
*/

const DIR = path.resolve('test-results/e2e-checklist')

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('tosijs-ui-tests-enabled', 'false')
  )
})

test('a reader answers a posted list, and each verdict carries a schematic', async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== (process.env.CHECKLIST_ENGINE ?? 'chromium'),
    'one store per server: see above'
  )
  const list = normalizeChecklist({
    title: 'E2E checks',
    id: 'e2e',
    sections: [
      {
        title: 'Desktop',
        items: [
          { id: 'menu', text: 'The menu opens', url: '/menu/' },
          'Second',
        ],
      },
    ],
  }) as Checklist
  postChecklist(DIR, list)
  // Cleared here, not in afterAll: the other engines' workers skip this test and would run
  // an afterAll while this one is still answering.
  try {
    await answerTheList(page)
  } finally {
    clearChecklist(DIR)
  }
})

async function answerTheList(page: import('@playwright/test').Page) {
  await page.goto('/')
  const badge = page.locator('.checklist-badge')
  await expect(badge).toHaveText('2 checks waiting')
  await badge.click()
  const panel = page.locator('.checklist-panel')
  await expect(panel).toBeVisible()
  await expect(badge).toHaveCount(0)

  const item = panel.locator('tosi-checklist [data-id="menu"]')
  const sent = page.waitForResponse('**/__checklist/answer')
  await item.locator('.pass').click()
  const response = await sent
  expect(response.status()).toBe(200)
  await expect
    .poll(() => checklistResults(DIR).answers.menu?.verdict)
    .toBe('pass')
  const answer = checklistResults(DIR).answers.menu
  expect(answer.page).toContain('/')
  const svg = readFileSync(path.join(DIR, answer.schematic!), 'utf8')
  expect(svg).toMatch(/^<svg/)
  expect(Number(/data-nodes="(\d+)"/.exec(svg)![1])).toBeGreaterThan(10)
  // The panel is not the page under test.
  expect(svg).not.toContain('The menu opens')

  // It stays on the item answered, since a comment may follow.
  const second = panel.locator('tosi-checklist [data-id="s1-2"]')
  await expect(item).toBeVisible()
  await expect(second).toBeHidden()
  await panel.getByRole('button', { name: 'Next item' }).click()
  await expect(item).toBeHidden()
  await second.locator('.fail').click()
  // Under 16px, iOS zooms the page into the field when it takes focus.
  const fontSize = await second
    .locator('textarea')
    .evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  expect(fontSize).toBeGreaterThanOrEqual(16)
  // Saved as it is typed: the field keeps focus throughout.
  await second.locator('textarea').fill('does not work')
  await expect(second.locator('textarea')).toBeFocused()
  await expect
    .poll(() => checklistResults(DIR).answers['s1-2']?.comment)
    .toBe('does not work')
  // ...and the reader can go on typing at a person's speed, pausing between words long
  // enough for saves to land mid-sentence, without losing the field.
  for (const word of [' at', ' all', ' on', ' my', ' phone']) {
    await page.keyboard.type(word, { delay: 120 })
    await page.waitForTimeout(800)
    await expect(second.locator('textarea')).toBeFocused()
  }
  await expect(second.locator('textarea')).toHaveValue(
    'does not work at all on my phone'
  )
  await expect
    .poll(() => checklistResults(DIR).answers['s1-2']?.comment)
    .toBe('does not work at all on my phone')
  expect(checklistResults(DIR)).toMatchObject({ pass: 1, fail: 1, open: 0 })

  // A poll landing while a comment waits out its pause does not undo it, and a verdict
  // given then carries it.
  const first = item.locator('textarea')
  await panel.getByRole('button', { name: '1 of 2, passed' }).click()
  await first.fill('keep me')
  await first.blur()
  const polled = page.waitForResponse(
    (r) => new URL(r.url()).pathname === '/__checklist'
  )
  await page.evaluate(() =>
    document.dispatchEvent(new Event('visibilitychange'))
  )
  await polled
  await expect(first).toHaveValue('keep me')
  await item.locator('.fail').click()
  await expect
    .poll(() => checklistResults(DIR).answers.menu)
    .toMatchObject({ verdict: 'fail', comment: 'keep me' })

  // The panel comes back after a reload, with the answers, and on the item it was on.
  await page.reload()
  await expect(panel).toBeVisible()
  await expect(item).toBeVisible()
  await expect(second).toBeHidden()
  await expect(item.locator('.fail')).toHaveAttribute('aria-pressed', 'true')
  await expect(first).toHaveValue('keep me')
  await expect(second.locator('textarea')).toHaveValue(
    'does not work at all on my phone'
  )

  // Closed with nothing left to check, there is no badge.
  await panel.getByRole('button', { name: 'Close the test checklist' }).click()
  await expect(panel).toHaveCount(0)
  await expect(badge).toHaveCount(0)
}

/*
On a phone the panel fits the screen, and a drag cannot lose its title bar. The list comes from
a route, not the store, so every engine can run this beside the round trip above. Desktop
engines cannot show what 100svh fixed (Mobile Safari's toolbars); the drags they can.
*/
test.describe('the panel on a phone-sized screen', () => {
  test.use({ viewport: { width: 390, height: 664 } })

  const items = Array.from({ length: 30 }, (_, i) => ({
    id: `i${i + 1}`,
    text: `Item ${i + 1}`,
  }))

  async function openPanel(page: import('@playwright/test').Page) {
    await page.route('**/__checklist', (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({
            json: {
              list: normalizeChecklist({ id: 'fit', title: 'Fit', items }),
              answers: {},
              total: items.length,
              pass: 0,
              fail: 0,
              open: items.length,
            },
          })
        : route.fallback()
    )
    await page.goto('/')
    await page.locator('.checklist-badge').click()
    const panel = page.locator('.checklist-panel')
    await expect(panel).toBeVisible()
    return panel
  }

  const box = async (locator: import('@playwright/test').Locator) =>
    (await locator.boundingBox())!

  // The last item, by its dot: all of it is on screen, or can be scrolled to inside the panel.
  async function lastItemReachable(
    page: import('@playwright/test').Page,
    panel: import('@playwright/test').Locator
  ) {
    const { height } = page.viewportSize()!
    await panel.getByRole('button', { name: '30 of 30' }).click()
    /*
    Scroll and measure together, until it holds: under load the list can still be laying out
    when it's first scrolled, which scrolled to a stale end (seen once in a full lane, with the
    last item at 3091px; 30/30 alone).
    */
    await expect
      .poll(async () => {
        await panel
          .locator('tosi-checklist')
          .evaluate((list) => (list.scrollTop = list.scrollHeight))
        const last = await box(panel.locator('tosi-checklist [data-id="i30"]'))
        return last.y + last.height
      })
      .toBeLessThanOrEqual(height)
  }

  test('it fits, and its last item can be reached', async ({ page }) => {
    const panel = await openPanel(page)
    const { height } = page.viewportSize()!
    const opened = await box(panel)
    expect(opened.y + opened.height).toBeLessThanOrEqual(height)
    await lastItemReachable(page, panel)
  })

  /*
  The owner, answering a list on a phone (#6285): one item at a time, and open where there is
  something to do. Every item of a list like the ones agents post fits without scrolling.
  */
  test('one item at a time, each without scrolling, from the first open', async ({
    page,
  }) => {
    const list = normalizeChecklist({
      id: 'one',
      title: 'tosijs-ui 1.22.3: three items',
      items: [
        { id: 'a', text: 'A notification shows over a dialog' },
        {
          id: 'b',
          text: 'The slides stay with your finger, every time',
          url: '/carousel/',
          steps: [
            'On your phone. Reload the page, and start at once: this is the moment that was worst.',
            'Drag and flick the first carousel a dozen times, slowly and quickly, in both directions.',
            'Reload, and do it again. Every load should be like the one good one.',
          ],
        },
        { id: 'c', text: 'The dots can be seen in the dark' },
      ],
    })
    // The page is its own server: WebKit's keepalive requests go past page.route().
    await page.addInitScript((list) => {
      const real = window.fetch
      const saved = () =>
        JSON.parse(
          sessionStorage.getItem('answers') ??
            '{"a":{"verdict":"pass","comment":""}}'
        )
      window.fetch = (async (input: string, init?: RequestInit) => {
        const { pathname } = new URL(String(input), location.href)
        if (pathname === '/__checklist') {
          const answers = saved()
          const given = Object.values<any>(answers).filter((a) => a.verdict)
          return Response.json({ list, answers, open: 3 - given.length })
        }
        if (pathname !== '/__checklist/answer') return real(input, init)
        const sent = new Response(init!.body).body!
        const { itemId, verdict, comment } = await new Response(
          sent.pipeThrough(new DecompressionStream('gzip'))
        ).json()
        const answers = { ...saved(), [itemId]: { verdict, comment } }
        sessionStorage.setItem('answers', JSON.stringify(answers))
        return Response.json({})
      }) as typeof fetch
    }, list)
    await page.goto('/')
    const panel = page.locator('.checklist-panel')
    const checklist = panel.locator('tosi-checklist')
    const item = (id: string) => checklist.locator(`[data-id="${id}"]`)
    const next = panel.getByRole('button', { name: 'Next item' })
    const close = panel.getByRole('button', {
      name: 'Close the test checklist',
    })
    const badge = page.locator('.checklist-badge')
    const fits = () =>
      checklist.evaluate((e) => e.scrollHeight - e.clientHeight)

    await badge.click()
    await expect(item('b')).toBeVisible()
    await expect(item('a')).toBeHidden()
    expect(await fits()).toBe(0)
    await item('b').locator('.pass').click()
    await expect(item('b')).toBeVisible()
    await next.click()
    await expect(item('c')).toBeVisible()
    expect(await fits()).toBe(0)
    // By the dots, too, and by the keys along them.
    await panel.getByRole('button', { name: '1 of 3, passed' }).click()
    await expect(item('a')).toBeVisible()
    await page.keyboard.press('ArrowRight')
    await expect(item('b')).toBeVisible()
    await expect(
      panel.getByRole('button', { name: '2 of 3, passed' })
    ).toBeFocused()

    // An item's link loads its page, and the panel there is still on that item.
    await item('b').getByRole('link', { name: 'Open' }).click()
    await expect(page).toHaveURL(/\/carousel\/$/)
    await expect(item('b')).toBeVisible()
    await expect(item('c')).toBeHidden()

    // Closed and opened again, it is on the first still to check.
    await close.click()
    await badge.click()
    await expect(item('c')).toBeVisible()
    await expect(item('b')).toBeHidden()
  })

  test('a mouse drag keeps the title bar on screen', async ({ page }) => {
    const panel = await openPanel(page)
    const title = panel.locator('.checklist-panel-title')
    const { height } = page.viewportSize()!

    // Up past the top of the screen.
    let grab = await box(title)
    await page.mouse.move(grab.x + 40, grab.y + grab.height - 4)
    await page.mouse.down()
    await page.mouse.move(grab.x + 40, 1, { steps: 5 })
    await page.mouse.up()
    expect((await box(title)).y).toBeGreaterThanOrEqual(0)

    // Down the screen: the panel shrinks to the room below it.
    grab = await box(title)
    await page.mouse.move(grab.x + 40, grab.y + grab.height / 2)
    await page.mouse.down()
    await page.mouse.move(grab.x + 40, height * 0.6, { steps: 5 })
    await page.mouse.up()
    const moved = await box(panel)
    expect(moved.y).toBeGreaterThan(height / 2)
    expect(moved.y + moved.height).toBeLessThanOrEqual(height)
    await lastItemReachable(page, panel)
  })

  test.describe('by touch', () => {
    test.skip(
      ({ browserName }) => browserName !== 'chromium',
      'touches are dispatched through CDP'
    )
    test.use({ hasTouch: true })

    test('a touch drag keeps the title bar on screen', async ({ page }) => {
      const panel = await openPanel(page)
      const title = panel.locator('.checklist-panel-title')
      const grab = await box(title)
      const x = grab.x + 40
      const cdp = await page.context().newCDPSession(page)
      const touch = (
        type: 'touchStart' | 'touchMove' | 'touchEnd',
        y?: number
      ) =>
        cdp.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: y === undefined ? [] : [{ x, y }],
        })
      await touch('touchStart', grab.y + grab.height - 4)
      for (const y of [60, 30, 1]) await touch('touchMove', y)
      await touch('touchEnd')
      await expect
        .poll(async () => (await box(title)).y)
        .toBeGreaterThanOrEqual(0)
    })
  })
})

test('every engine can draw the schematic and gzip it', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('tosi-doc-system')).toBeVisible()
  const result = await page.evaluate(async () => {
    const svg: string = (window as any).xinjsui.pageSchematic()
    const zipped = await new Response(
      new Blob([svg]).stream().pipeThrough(new CompressionStream('gzip'))
    ).arrayBuffer()
    const back = await new Response(
      new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'))
    ).text()
    return { svg, zipped: zipped.byteLength, same: back === svg }
  })
  expect(result.svg).toMatch(/^<svg/)
  expect(result.same).toBe(true)
  expect(result.zipped).toBeLessThan(result.svg.length)
})

test('a comment field grows with what is typed', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('tosi-doc-system')).toBeVisible()
  await page.evaluate(() => {
    const list = (window as any).xinjsui.tosiChecklist({
      id: 'grow-test',
      value: { title: 'Grow', items: [{ id: 'a', text: 'Item' }] },
    })
    document.body.append(list)
  })
  const field = page.locator('#grow-test textarea')
  const height = () => field.evaluate((el) => el.getBoundingClientRect().height)
  await expect(field).toBeVisible()
  const empty = await height()
  await field.fill('one\ntwo\nthree\nfour')
  await expect.poll(height).toBeGreaterThan(empty * 2)
  await page.evaluate(() => document.getElementById('grow-test')!.remove())
})
