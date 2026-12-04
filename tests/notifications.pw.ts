import { test, expect, type Page } from './fixtures'

/*
Notification layout: a long message cannot push the close button out of the note, and past
`maxVisible` notes the bottom one becomes a stack instead of the list scrolling. Both are
geometry, which happy-dom does not compute.
*/

async function open(page: Page) {
  // The page's own inline tests would post notifications of their own.
  await page.addInitScript(() =>
    localStorage.setItem('tosijs-ui-tests-enabled', 'false')
  )
  await page.goto('/')
  await page.waitForFunction(() => !!(window as any).xinjsui?.postNotification)
}

/** Post `count` notifications, oldest first, and wait for their transitions to settle. */
async function post(
  page: Page,
  count: number,
  message = (i: number) => `note ${i}`
) {
  const messages = Array.from({ length: count }, (_, i) => message(i))
  await page.evaluate((messages) => {
    const w = window as any
    w.__closed = []
    for (const m of messages)
      w.xinjsui.postNotification({
        message: m,
        close: () => w.__closed.push(m),
      })
  }, messages)
  await page.waitForTimeout(700)
}

/** Each open note's message, classes and box, in DOM order (oldest first). */
function notes(page: Page) {
  return page.evaluate(() => {
    const root = document.querySelector('tosi-notification')!.shadowRoot!
    return [...root.querySelectorAll<HTMLElement>('.note:not(.closing)')].map(
      (note) => {
        const r = note.getBoundingClientRect()
        const close = note.querySelector('.close')!.getBoundingClientRect()
        const text = note.querySelector<HTMLElement>('.text')!
        return {
          message: text.textContent,
          stacked: note.classList.contains('stacked'),
          visible: getComputedStyle(note).visibility !== 'hidden',
          inert: note.inert,
          top: r.top,
          bottom: r.bottom,
          left: r.left,
          right: r.right,
          close: { left: close.left, right: close.right },
          clipped: text.scrollHeight > text.clientHeight,
        }
      }
    )
  })
}

test('a long message is clamped and the close button stays inside the note', async ({
  page,
}) => {
  await open(page)
  await post(page, 1, () => 'x'.repeat(400) + ' ' + 'word '.repeat(300))
  const [note] = await notes(page)
  expect(note.close.left).toBeGreaterThanOrEqual(note.left)
  expect(note.close.right).toBeLessThanOrEqual(note.right)
  expect(note.clipped).toBe(true)
  const viewport = page.viewportSize()!
  expect(note.top).toBeGreaterThan(0)
  expect(note.bottom).toBeLessThanOrEqual(viewport.height)
})

test('up to three notes sit in a column, newest on top', async ({ page }) => {
  await open(page)
  await post(page, 3)
  const shown = await notes(page)
  expect(shown.map((n) => n.stacked)).toEqual([false, false, false])
  // oldest (first) at the bottom, each above the one before, no overlap
  expect(shown[1].bottom).toBeLessThanOrEqual(shown[0].top)
  expect(shown[2].bottom).toBeLessThanOrEqual(shown[1].top)
})

test('past three, the bottom note becomes a receding stack', async ({
  page,
}) => {
  await open(page)
  await post(page, 8)
  const shown = await notes(page)
  const named = (m: string) => shown.find((n) => n.message === m)!
  // the three newest stay in view, newest on top; the third newest fronts the stack
  const [front, middle, top] = ['note 5', 'note 6', 'note 7'].map(named)
  expect([front, middle, top].every((n) => !n.stacked && n.visible)).toBe(true)
  expect(middle.bottom).toBeLessThanOrEqual(front.top)
  expect(top.bottom).toBeLessThanOrEqual(middle.top)
  // older ones sit behind it, newest first
  const behind = ['note 4', 'note 3', 'note 2', 'note 1', 'note 0'].map(named)
  // three peek out underneath, straight down, each half as far as the last; the rest hidden
  expect(behind.map((n) => n.stacked)).toEqual([true, true, true, true, true])
  expect(behind.map((n) => n.visible)).toEqual([true, true, true, false, false])
  expect(behind.every((n) => n.inert)).toBe(true)
  const drops = behind
    .slice(0, 3)
    .map((n) => Math.round(n.bottom - front.bottom))
  expect(drops).toEqual([16, 24, 28])
  for (const n of behind.slice(0, 3)) expect(n.left).toBe(front.left)
  // Dismiss all rides over the edges peeking out under the front card
  const button = (await page
    .locator('tosi-notification .dismiss-all')
    .boundingBox())!
  expect(button.y).toBeGreaterThanOrEqual(front.bottom)
  expect(button.y).toBeLessThan(behind[2].bottom)
  const onTop = await page.evaluate(
    ({ x, y }) => {
      const root = document.querySelector('tosi-notification')!.shadowRoot!
      return root.elementFromPoint(x, y)?.className
    },
    { x: button.x + button.width / 2, y: button.y + button.height / 2 }
  )
  expect(onTop).toBe('dismiss-all')
})

test("Dismiss all's × is in the most severe notification's colour, and the pill is not ringed", async ({
  page,
}) => {
  await open(page)
  const accent = () =>
    page.evaluate(
      () =>
        getComputedStyle(
          document
            .querySelector('tosi-notification')!
            .shadowRoot!.querySelector('.dismiss-all svg')!
        ).color
    )
  // The colour of a note of `type`'s icon (a hue mixed into the text colour, not a fixed name).
  const typeColor = (type: string) =>
    page.evaluate(
      (type) =>
        getComputedStyle(
          document
            .querySelector('tosi-notification')!
            .shadowRoot!.querySelector<HTMLElement>(`.note.${type} > svg`)!
        ).color,
      type
    )
  await page.evaluate(() => {
    const { postNotification } = (window as any).xinjsui
    postNotification({ message: 'a', type: 'log' })
    postNotification({ message: 'b', type: 'success' })
  })
  expect(await accent()).toBe(await typeColor('success'))
  const pill = await page.evaluate(() => {
    const dismiss = document
      .querySelector('tosi-notification')!
      .shadowRoot!.querySelector<HTMLElement>('.dismiss-all')!
    return {
      shadow: getComputedStyle(dismiss).boxShadow,
      label: dismiss.textContent!.trim(),
      hidden: dismiss.querySelector('svg')!.getAttribute('aria-hidden'),
    }
  })
  expect(pill.shadow).not.toContain('inset')
  expect(pill.label).toBe('Dismiss all')
  expect(pill.hidden).toBe('true')
  // red once an error is open, even buried in the stack where it cannot be seen
  await page.evaluate(() => {
    const { postNotification } = (window as any).xinjsui
    for (const m of ['x0', 'x1', 'x2']) postNotification({ message: m })
    postNotification({ message: 'boom', type: 'error' })
    // three in view and three ahead of it in the stack, so the error is hidden
    for (const m of ['y0', 'y1', 'y2', 'y3', 'y4', 'y5'])
      postNotification({ message: m })
  })
  const buried = await page.evaluate(() =>
    document
      .querySelector('tosi-notification')!
      .shadowRoot!.querySelector('.note.error')!
      .classList.contains('buried')
  )
  expect(buried).toBe(true)
  expect(await accent()).toBe(await typeColor('error'))
})

/*
In Glass the front card is translucent, and the warning behind it read through it; in any theme
a card behind that was taller than the front one put its second line in the strip below it.
*/
test('a card behind the front one is only its edge; its content fades in as it comes forward', async ({
  page,
}) => {
  await open(page)
  // the two oldest wrap to several lines: taller than the one-line front card
  await post(page, 5, (i) =>
    i < 2
      ? `note ${i} ` + 'a message long enough to wrap '.repeat(5)
      : `note ${i}`
  )
  const look = () =>
    page.evaluate(() => {
      const root = document.querySelector('tosi-notification')!.shadowRoot!
      return [...root.querySelectorAll<HTMLElement>('.note:not(.closing)')].map(
        (note) => {
          const r = note.getBoundingClientRect()
          return {
            message: note.querySelector('.text')!.textContent!.slice(0, 6),
            stacked: note.classList.contains('stacked'),
            top: r.top,
            height: r.height,
            opacity: [...note.children].map((c) => getComputedStyle(c).opacity),
          }
        }
      )
    })
  const shown = await look()
  const front = shown.find((n) => n.message === 'note 2')!
  const behind = shown.filter((n) => n.stacked)
  expect(behind.map((n) => n.message)).toEqual(['note 0', 'note 1'])
  expect(front.opacity.every((o) => o === '1')).toBe(true)
  for (const n of behind) {
    expect(n.opacity.every((o) => o === '0')).toBe(true)
    // the front card's size, so nothing rises above it
    expect(Math.abs(n.height - front.height)).toBeLessThan(1)
    expect(n.top).toBeGreaterThan(front.top)
  }
  // close the front card: note 1 comes forward, empty, and its content fades in
  await page.evaluate(() => {
    const root = document.querySelector('tosi-notification')!.shadowRoot!
    const front = [...root.querySelectorAll<HTMLElement>('.note')].find(
      (n) => n.querySelector('.text')!.textContent === 'note 2'
    )!
    front.querySelector<HTMLElement>('.close')!.click()
  })
  const arriving = await page.waitForFunction(() => {
    const root = document.querySelector('tosi-notification')!.shadowRoot!
    const note = [...root.querySelectorAll<HTMLElement>('.note')].find((n) =>
      n.querySelector('.text')!.textContent!.startsWith('note 1')
    )!
    if (note.classList.contains('stacked')) return false
    return {
      opacity: Number(
        getComputedStyle(note.querySelector('.message')!).opacity
      ),
    }
  })
  // waitForFunction resolves only on a truthy value, so it is the object
  const { opacity } = (await arriving.jsonValue()) as { opacity: number }
  expect(opacity).toBeLessThan(1)
  await page.waitForTimeout(600)
  const forward = (await look()).find((n) => n.message === 'note 1')!
  expect(forward.stacked).toBe(false)
  expect(forward.opacity.every((o) => o === '1')).toBe(true)
  // its own height again, which is more than the one-line front card's
  expect(forward.height).toBeGreaterThan(front.height + 10)
})

test('closing the front card brings the next one forward', async ({ page }) => {
  await open(page)
  await post(page, 5)
  // notes 2–4 are in view, note 2 fronting the stack with notes 1 and 0 behind it
  await page.evaluate(() => {
    const root = document.querySelector('tosi-notification')!.shadowRoot!
    const front = [...root.querySelectorAll<HTMLElement>('.note')].find(
      (n) => n.querySelector('.text')!.textContent === 'note 2'
    )!
    front.querySelector<HTMLElement>('.close')!.click()
  })
  await page.waitForTimeout(1100)
  const shown = await notes(page)
  expect(shown.map((n) => n.message)).toEqual([
    'note 0',
    'note 1',
    'note 3',
    'note 4',
  ])
  // note 1, the newest behind it, came forward
  expect(shown.map((n) => n.stacked)).toEqual([true, false, false, false])
})

test('Dismiss all closes every note and fires each close callback', async ({
  page,
}) => {
  await open(page)
  const dismiss = page.locator('tosi-notification .dismiss-all')
  await post(page, 1)
  await expect(dismiss).toBeHidden()
  await post(page, 6)
  await expect(dismiss).toBeVisible()
  const front = (await notes(page)).find((n) => !n.stacked)!
  const box = (await dismiss.boundingBox())!
  // centred below the bottom note
  expect(box.y).toBeGreaterThanOrEqual(front.bottom)
  expect(
    Math.abs(box.x + box.width / 2 - (front.left + front.right) / 2)
  ).toBeLessThan(2)
  await dismiss.click()
  await page.waitForTimeout(1100)
  expect(await notes(page)).toEqual([])
  const closed = await page.evaluate(() => (window as any).__closed.length)
  // all seven: each callback pushes onto whichever list is current when it fires
  expect(closed).toBe(7)
  await expect(dismiss).toBeHidden()
})

/*
On a phone (#4718): tosijs-native's catalog, on a Galaxy A17 and an iPhone, had them under the
system's navigation bar and the app's tab bar, and wider than a small screen.
*/
test.describe('on a phone', () => {
  test.use({ viewport: { width: 320, height: 568 } })

  test('never wider than the screen', async ({ page }) => {
    await open(page)
    await post(page, 1)
    const [note] = await notes(page)
    expect(note.left).toBeGreaterThanOrEqual(16)
    expect(note.right).toBeLessThanOrEqual(320 - 16)
  })

  test('clear of the safe area and of a bar the app pins to the bottom', async ({
    page,
  }) => {
    await open(page)
    await post(page, 1)
    const [before] = await notes(page)
    await page.evaluate(() => {
      document.documentElement.style.setProperty('--tosi-safe-bottom', '34px')
      document.documentElement.style.setProperty(
        '--notification-bottom-inset',
        '56px'
      )
    })
    const [after] = await notes(page)
    expect(Math.round(before.bottom - after.bottom)).toBe(90)
  })

  test('over a bar that mounts after the first note', async ({ page }) => {
    await open(page)
    await post(page, 1)
    const [note] = await notes(page)
    const hit = await page.evaluate(
      ({ x, y }) => {
        const bar = document.createElement('div')
        bar.className = 'late-bar'
        Object.assign(bar.style, {
          position: 'fixed',
          inset: 'auto 0 0 0',
          height: '200px',
          // as high as the note was at posting, which a later sibling then wins
          zIndex: String(
            (window as any).xinjsui.findHighestZ(
              'body *:not(tosi-notification)'
            ) + 1
          ),
          background: 'red',
        })
        document.body.append(bar)
        return document.elementFromPoint(x, y)?.tagName
      },
      { x: note.left + 10, y: note.bottom - 10 }
    )
    expect(hit).toBe('TOSI-NOTIFICATION')
  })

  test('placement top: from under the status bar, the stack mirrored', async ({
    page,
  }) => {
    await open(page)
    await page.evaluate(() => {
      ;(window as any).xinjsui.TosiNotification.placement = 'top'
      document.documentElement.style.setProperty('--tosi-safe-top', '20px')
    })
    await post(page, 5)
    const shown = await notes(page)
    const named = (m: string) => shown.find((n) => n.message === m)!
    // the three newest in a column going down, the oldest of them nearest the edge
    const [front, middle, last] = ['note 2', 'note 3', 'note 4'].map(named)
    expect(front.top).toBeLessThan(middle.top)
    expect(middle.bottom).toBeLessThanOrEqual(last.top)
    // two older ones peek out ABOVE the front card, newest first
    const behind = ['note 1', 'note 0'].map(named)
    expect(behind.map((n) => n.stacked)).toEqual([true, true])
    expect(behind.map((n) => Math.round(front.top - n.top))).toEqual([16, 24])
    // all of it below the safe area, Dismiss all at the top over the peeking edges
    expect(behind[1].top).toBeGreaterThanOrEqual(20)
    const button = (await page
      .locator('tosi-notification .dismiss-all')
      .boundingBox())!
    expect(button.y + button.height).toBeLessThanOrEqual(front.top)
    expect(button.y).toBeGreaterThanOrEqual(20)
  })
})

/*
Theming, from the owner's screenshot of tosijs-native's catalog in dark Glass: the message was
#444 on a dark card (it read the doc site's --text-color, which an app does not set), and the
type's colour ringed the whole card in a royalblue that matched no theme.
*/
test.describe('theming', () => {
  /** The rendered colours of the open note of `type`. */
  const look = (page: Page, type: string) =>
    page.evaluate((type) => {
      const root = document.querySelector('tosi-notification')!.shadowRoot!
      const note = root.querySelector<HTMLElement>(`.note.${type}`)!
      const style = getComputedStyle(note)
      const rgb = (css: string) => {
        // Resolve any colour syntax to rgb through a canvas.
        const ctx = document.createElement('canvas').getContext('2d')!
        ctx.fillStyle = css
        ctx.fillRect(0, 0, 1, 1)
        return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)]
      }
      return {
        text: rgb(getComputedStyle(note.querySelector('.text')!).color),
        icon: rgb(getComputedStyle(note.querySelector(':scope > svg')!).color),
        close: rgb(getComputedStyle(note.querySelector('.close svg')!).color),
        borderTop: style.borderTopWidth,
        shadow: style.boxShadow,
      }
    }, type)

  test('the text is the theme’s, the border is not the type’s, the icon is', async ({
    page,
  }) => {
    await open(page)
    await page.evaluate(() => {
      const s = document.documentElement.style
      s.setProperty('--tosi-text', 'rgb(240, 240, 240)')
      s.setProperty('--tosi-surface', 'rgb(30, 30, 30)')
      ;(window as any).xinjsui.postNotification({
        message: 'boom',
        type: 'error',
      })
    })
    await page.waitForTimeout(400)
    const dark = await look(page, 'error')
    expect(dark.text).toEqual([240, 240, 240])
    expect(dark.close).toEqual([240, 240, 240])
    expect(dark.borderTop).toBe('0px')
    expect(dark.shadow).not.toContain('inset')
    // red, and light enough to read on the dark card
    const [r, g, b] = dark.icon
    expect(r).toBeGreaterThan(g + 40)
    expect(r).toBeGreaterThan(b + 40)
    // the same type on a light card is darker
    await page.evaluate(() => {
      const s = document.documentElement.style
      s.setProperty('--tosi-text', 'rgb(20, 20, 20)')
      s.setProperty('--tosi-surface', 'rgb(250, 250, 250)')
    })
    const light = await look(page, 'error')
    const sum = (c: number[]) => c[0] + c[1] + c[2]
    expect(sum(light.icon)).toBeLessThan(sum(dark.icon))
    expect(light.icon[0]).toBeGreaterThan(light.icon[1] + 40)
  })

  test('info takes the theme’s accent; a note’s own colour is used as given', async ({
    page,
  }) => {
    await open(page)
    await page.evaluate(() => {
      document.documentElement.style.setProperty(
        '--tosi-accent',
        'rgb(0, 160, 0)'
      )
      const { postNotification } = (window as any).xinjsui
      postNotification({ message: 'hi' })
      postNotification({
        message: 'custom',
        type: 'log',
        color: 'rgb(200, 0, 200)',
      })
    })
    await page.waitForTimeout(400)
    const [r, g, b] = (await look(page, 'info')).icon
    expect(g).toBeGreaterThan(r + 40)
    expect(g).toBeGreaterThan(b + 40)
    expect((await look(page, 'log')).icon).toEqual([200, 0, 200])
  })
})
