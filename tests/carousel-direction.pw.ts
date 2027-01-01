import { test, expect, type Page } from './fixtures'

/*
The carousel works the same way in both directions (#5849), and the arrow keys stop where its
buttons do (#5850). Right to left, a scroller's `scrollLeft` runs from 0 DOWN.
*/
const open = async (
  page: Page,
  baseURL: string | undefined,
  dir: 'ltr' | 'rtl',
  attributes = '',
  width = 390
) => {
  const slides = [1, 2, 3, 4].map(
    (n) =>
      `<div style="width:100%;height:120px">${n} <a href="#${n}">Link ${n}</a></div>`
  )
  // A page of its own: markup put into a text file with setContent() is never upgraded.
  await page.route(`${baseURL}/carousel-test`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html dir="${dir}"><body style="margin:0">
        <tosi-carousel arrows dots ${attributes} style="width:${width}px">${slides.join('')}</tosi-carousel>
        <script src="/iife.js"></script></body></html>`,
    })
  )
  await page.goto(`${baseURL}/carousel-test`)
  await expect(page.locator('tosi-carousel .dot')).toHaveCount(4)
  await expect.poll(() => seen(page)).toEqual(FIRST)
}

/** The slide that is exactly in view, if one is, and the dots that say so. */
const seen = (page: Page) =>
  page.evaluate(() => {
    const carousel = document.querySelector('tosi-carousel')!
    const { left } = carousel.getBoundingClientRect()
    const slides = [...carousel.children]
    const dots = [...carousel.shadowRoot!.querySelectorAll('.dot')]
    return {
      slide: slides.findIndex(
        (s) => Math.abs(s.getBoundingClientRect().left - left) < 1.5
      ),
      dots: dots.flatMap((d, i) =>
        d.getAttribute('aria-current') === 'true' ? [i] : []
      ),
    }
  })
const at = (index: number) => ({ slide: index, dots: [index] })
const FIRST = at(0)

for (const dir of ['ltr', 'rtl'] as const) {
  const [onward, back] =
    dir === 'ltr' ? ['ArrowRight', 'ArrowLeft'] : ['ArrowLeft', 'ArrowRight']

  test(`${dir}: the buttons, the dots and the keys`, async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL, dir)
    const next = page.locator('tosi-carousel [part="forward"]')
    const previous = page.locator('tosi-carousel [part="back"]')
    await next.click()
    await expect.poll(() => seen(page)).toEqual(at(1))
    await next.click()
    await expect.poll(() => seen(page)).toEqual(at(2))
    await previous.click()
    await expect.poll(() => seen(page)).toEqual(at(1))
    await page.locator('tosi-carousel .dot').nth(3).click()
    await expect.poll(() => seen(page)).toEqual(at(3))

    await page.locator('tosi-carousel [part="scroller"]').focus()
    await page.keyboard.press(back)
    await expect.poll(() => seen(page)).toEqual(at(2))
    await page.keyboard.press(onward)
    await expect.poll(() => seen(page)).toEqual(at(3))
  })

  test(`${dir}: Next is at the end of the line, and points there`, async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL, dir, 'loop')
    const places = await page.evaluate(() => {
      const carousel = document.querySelector('tosi-carousel')!
      const root = carousel.shadowRoot!
      const middle = (box: DOMRect) => box.left + box.width / 2
      const look = (part: string) => {
        const button = root.querySelector(`[part="${part}"]`)!
        const icon = button.querySelector('svg')!.getBoundingClientRect()
        // Halfway down a chevron there is only its point.
        const inkAt = (share: number) =>
          root
            .elementFromPoint(
              icon.left + icon.width * share,
              icon.top + icon.height / 2
            )
            ?.matches('path, polyline')
        return {
          side:
            middle(button.getBoundingClientRect()) <
            middle(carousel.getBoundingClientRect())
              ? 'left'
              : 'right',
          points: [inkAt(9 / 24) && 'left', inkAt(15 / 24) && 'right']
            .filter(Boolean)
            .join(),
        }
      }
      return { back: look('back'), forward: look('forward') }
    })
    const [start, end] = dir === 'ltr' ? ['left', 'right'] : ['right', 'left']
    expect(places).toEqual({
      back: { side: start, points: start },
      forward: { side: end, points: end },
    })
  })

  test(`${dir}: a swipe that stops between two slides settles on the nearer`, async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL, dir)
    await page.evaluate(
      (sign) => {
        const root = document.querySelector('tosi-carousel')!.shadowRoot!
        root.querySelector('[part="scroller"]')!.scrollLeft = 250 * sign
      },
      dir === 'ltr' ? 1 : -1
    )
    await expect.poll(() => seen(page)).toEqual(at(1))
  })

  test(`${dir}: a resize keeps the slide`, async ({ page, baseURL }) => {
    await open(page, baseURL, dir)
    await page.locator('tosi-carousel .dot').nth(2).click()
    await expect.poll(() => seen(page)).toEqual(at(2))
    await page.evaluate(() => {
      const carousel = document.querySelector('tosi-carousel') as any
      carousel.style.width = '300px'
      // The timer that settles a movement can end here, before anything knows of the resize.
      carousel.snapPosition()
    })
    await expect.poll(() => seen(page)).toEqual(at(2))
  })

  for (const loop of [false, true]) {
    test(`${dir}: at either end with loop ${loop ? 'on' : 'off'}, a key does what the button does`, async ({
      page,
      baseURL,
    }) => {
      await open(page, baseURL, dir, loop ? 'loop' : '')
      const disabled = (part: string) =>
        page.locator(`tosi-carousel [part="${part}"]`).isDisabled()
      const scroller = page.locator('tosi-carousel [part="scroller"]')
      expect(await disabled('back')).toBe(!loop)
      await scroller.focus()
      await page.keyboard.press(back)
      await page.waitForTimeout(500)
      expect(await seen(page)).toEqual(at(loop ? 3 : 0))

      await page.locator('tosi-carousel .dot').nth(3).click()
      await expect.poll(() => seen(page)).toEqual(at(3))
      expect(await disabled('forward')).toBe(!loop)
      await scroller.focus()
      await page.keyboard.press(onward)
      await page.waitForTimeout(500)
      expect(await seen(page)).toEqual(at(loop ? 0 : 3))
    })
  }
}

test('one dot is current when the width is not a whole number', async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL, 'ltr', '', 390.4)
  for (const index of [1, 2, 3]) {
    await page.locator('tosi-carousel .dot').nth(index).click()
    await expect.poll(() => seen(page)).toEqual(at(index))
  }
})

test('no timer runs unless auto is on and the page is showing', async ({
  page,
  baseURL,
}) => {
  await page.addInitScript(() => {
    const w = window as any
    const running = (w.running = new Set())
    const start = window.setInterval.bind(window)
    const stop = window.clearInterval.bind(window)
    w.setInterval = (f: any, ms: number) => {
      const id = start(f, ms)
      if (ms === 100) running.add(id)
      return id
    }
    w.clearInterval = (id: any) => {
      running.delete(id)
      stop(id)
    }
  })
  await open(page, baseURL, 'ltr')
  const timers = () => page.evaluate(() => (window as any).running.size)
  const show = (hidden: boolean) =>
    page.evaluate((hidden) => {
      Object.defineProperty(document, 'hidden', {
        configurable: true,
        get: () => hidden,
      })
      document.dispatchEvent(new Event('visibilitychange'))
    }, hidden)
  expect(await timers()).toBe(0)
  await page.evaluate(() => {
    ;(document.querySelector('tosi-carousel') as any).auto = 5
  })
  await expect.poll(timers).toBe(1)
  await show(true)
  expect(await timers()).toBe(0)
  await show(false)
  expect(await timers()).toBe(1)
  await page.evaluate(() => document.querySelector('tosi-carousel')!.remove())
  expect(await timers()).toBe(0)
  // Gone from the page, it must not start again when the page is shown.
  await show(false)
  expect(await timers()).toBe(0)
})
