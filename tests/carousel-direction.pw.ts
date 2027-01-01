import { test, expect, isolateThirdParty, type Page } from './fixtures'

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
      body: `<!doctype html><html dir="${dir}"><meta name="viewport" content="width=device-width"><body style="margin:0">
        <tosi-carousel arrows dots ${attributes} style="width:${width}px">${slides.join('')}</tosi-carousel>
        <script src="/iife.js"></script></body></html>`,
    })
  )
  await page.goto(`${baseURL}/carousel-test`)
  await expect(page.locator('tosi-carousel .dot')).toHaveCount(4)
  await expect.poll(async () => (await seen(page)).slide).toBe(0)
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

  for (const far of [250, 120]) {
    test(`${dir}: a swipe of ${far} of 390 settles on a slide`, async ({
      page,
      baseURL,
    }) => {
      await open(page, baseURL, dir)
      await page.evaluate(() => {
        const w = window as any
        w.carousel = document.querySelector('tosi-carousel')
        // The browser settles it. Nothing here may move it too.
        w.moves = 0
        const { animateScroll } = w.carousel
        w.carousel.animateScroll = function (...rest: any[]) {
          w.moves++
          return animateScroll.apply(this, rest)
        }
      })
      const box = (await page.locator('tosi-carousel').boundingBox())!
      await page.mouse.move(box.x + 100, box.y + 60)
      await page.mouse.wheel(dir === 'ltr' ? far : -far, 0)
      await page.waitForTimeout(1200)
      // Past half, the next. Before half, each browser has its own idea of what was meant.
      const { slide } = await seen(page)
      expect(far > 195 ? [1] : [0, 1]).toContain(slide)
      expect(await seen(page)).toEqual(at(slide))
      expect(
        await page.evaluate(() => {
          const w = window as any
          return { page: w.carousel.page, moves: w.moves }
        })
      ).toEqual({ page: slide, moves: 0 })
    })
  }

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

test('a finger that stops halfway holds the slide there, and it settles when let go', async ({
  page,
  baseURL,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'only Chromium takes real touches here')
  await open(page, baseURL, 'ltr')
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true })
  const { x, y } = (await page.locator('tosi-carousel').boundingBox())!
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: number) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: at === undefined ? [] : [{ x: x + at, y: y + 60 }],
    })
  const scrolled = () =>
    page.evaluate(
      () =>
        document
          .querySelector('tosi-carousel')!
          .shadowRoot!.querySelector('[part="scroller"]')!.scrollLeft
    )
  // Through 1.22.2, held past half the slide left by itself, and let go before half it stayed there.
  for (const [to, rests] of [
    [90, 1],
    [220, 1],
  ]) {
    await touch('touchStart', 340)
    for (let at = 340; at >= to; at -= 10) await touch('touchMove', at)
    await page.waitForTimeout(100)
    const held = await scrolled()
    expect(held % 390).toBeGreaterThan(50)
    await page.waitForTimeout(500)
    expect(await scrolled()).toBe(held)
    await touch('touchEnd')
    await expect.poll(() => seen(page)).toEqual(at(rests))
  }
})

for (const from of ['a dot', 'an arrow', 'the slide']) {
  test(`the arrow keys work after ${from} is clicked`, async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL, 'ltr')
    const carousel = page.locator('tosi-carousel')
    if (from === 'a dot') await carousel.locator('.dot').nth(1).click()
    if (from === 'an arrow') await carousel.locator('[part="forward"]').click()
    if (from === 'the slide')
      await carousel.click({ position: { x: 200, y: 90 } })
    const start = from === 'the slide' ? 0 : 1
    await expect.poll(() => seen(page)).toEqual(at(start))
    // Nobody waits for the slide to settle.
    for (let n = start; n < 3; n++) await page.keyboard.press('ArrowRight')
    await expect.poll(() => seen(page)).toEqual(at(3))
    await page.keyboard.press('ArrowLeft')
    await expect.poll(() => seen(page)).toEqual(at(2))
  })
}

test('the keys still work once Next has nowhere to go', async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL, 'ltr')
  const next = page.locator('tosi-carousel [part="forward"]')
  for (const index of [1, 2, 3]) {
    await next.click()
    await expect.poll(() => seen(page)).toEqual(at(index))
  }
  await expect(next).toBeDisabled()
  await page.keyboard.press('ArrowLeft')
  await expect.poll(() => seen(page)).toEqual(at(2))
})

test('a field in a slide keeps its arrow keys', async ({ page, baseURL }) => {
  await open(page, baseURL, 'ltr')
  await page.evaluate(() => {
    const field = document.createElement('input')
    field.value = 'abc'
    document.querySelector('tosi-carousel > div')!.append(field)
  })
  await page.locator('tosi-carousel input').click()
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(400)
  expect(await seen(page)).toEqual(FIRST)
})

test('the current dot can be told from the others, and from the page, in the dark', async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL, 'ltr')
  const looks = await page.evaluate(async () => {
    const carousel = document.querySelector('tosi-carousel')!
    const ink = () =>
      [...carousel.shadowRoot!.querySelectorAll('.dot')]
        .slice(0, 2)
        .map((dot) => {
          const canvas = document.createElement('canvas')
          const context = canvas.getContext('2d')!
          context.fillStyle = getComputedStyle(document.body).backgroundColor
          context.fillRect(0, 0, 1, 1)
          context.fillStyle = getComputedStyle(dot, '::before').backgroundColor
          context.fillRect(0, 0, 1, 1)
          return context.getImageData(0, 0, 1, 1).data[0]
        })
    const settled = () => new Promise((r) => setTimeout(r, 300))
    document.body.style.cssText += ';background: #fff; color: #000'
    await settled()
    const light = ink()
    document.body.style.cssText += ';background: #000; color: #fff'
    await settled()
    return { light, dark: ink() }
  })
  // As it was on white; the same distances from black.
  expect(looks.light[0]).toBeCloseTo(0.47 * 255, -1)
  expect(looks.light[1]).toBeCloseTo(0.73 * 255, -1)
  expect(looks.dark[0]).toBeCloseTo(0.53 * 255, -1)
  expect(looks.dark[1]).toBeCloseTo(0.27 * 255, -1)
})

test('auto waits while a finger is on it', async ({ page, baseURL }) => {
  await open(page, baseURL, 'ltr', 'auto="0.3" loop')
  const touch = (type: string) =>
    page.evaluate((type) => {
      document
        .querySelector('tosi-carousel > div')!
        .dispatchEvent(new Event(type, { bubbles: true, composed: true }))
      return (document.querySelector('tosi-carousel') as any).page
    }, type)
  const start = await touch('touchstart')
  await page.waitForTimeout(900)
  expect(await touch('touchend')).toBe(start)
  await expect
    .poll(() =>
      page.evaluate(() => (document.querySelector('tosi-carousel') as any).page)
    )
    .not.toBe(start)
})

test('two slides to a page: a swipe and a button each move a page', async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL, 'ltr', 'max-visible-items="2"')
  const two = async (index: number) =>
    expect
      .poll(() => seen(page))
      .toEqual({ slide: index, dots: [index, index + 1] })
  await two(0)
  const box = (await page.locator('tosi-carousel').boundingBox())!
  await page.mouse.move(box.x + 100, box.y + 60)
  await page.mouse.wheel(250, 0)
  await two(2)
  await page.locator('tosi-carousel [part="back"]').click()
  await two(0)
})

test('hidden and shown again, it is on the slide it was on', async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL, 'ltr')
  await page.locator('tosi-carousel .dot').nth(2).click()
  await expect.poll(() => seen(page)).toEqual(at(2))
  const display = (value: string) =>
    page.evaluate(async (value) => {
      const carousel = document.querySelector('tosi-carousel') as any
      carousel.style.display = value
      // Something about it changes while it can't be seen.
      for (let n = 0; n < 3; n++) {
        await new Promise((r) => setTimeout(r, 100))
        carousel.queueRender()
      }
      await new Promise((r) => setTimeout(r, 100))
      return carousel.page
    }, value)
  expect(await display('none')).toBe(2)
  expect(await display('')).toBe(2)
  await expect.poll(() => seen(page)).toEqual(at(2))
})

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

/*
A tap leaves the control under `:hover` until the next one, and two quick taps zoom the page: on a
phone a tapped dot stayed swollen after the carousel had moved on, and Next stopped answering.
*/
test('a tap is not a hover, and two quick ones are not a zoom', async ({
  browser,
  baseURL,
  browserName,
}) => {
  test.skip(browserName === 'firefox', 'Firefox does not emulate isMobile')
  const context = await browser.newContext({
    ignoreHTTPSErrors: true,
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 660 },
  })
  const page = await context.newPage()
  await isolateThirdParty(page)
  await open(page, baseURL, 'ltr')
  const size = (index: number) =>
    page
      .locator('tosi-carousel .dot')
      .nth(index)
      .evaluate((dot) => getComputedStyle(dot, '::before').width)
  const arrow = page.locator('tosi-carousel [part="forward"]')
  const colour = () => arrow.evaluate((b) => getComputedStyle(b).color)
  const resting = [await size(0), await colour()]

  await page.locator('tosi-carousel .dot').nth(1).tap()
  await expect.poll(() => seen(page)).toEqual(at(1))
  await page.evaluate(() => {
    document.querySelector<any>('tosi-carousel')!.page = 3
  })
  await expect.poll(() => seen(page)).toEqual(at(3))
  await page.waitForTimeout(400) // the dot's own transition
  expect(await size(1)).toBe(resting[0])
  await page.locator('tosi-carousel [part="back"]').tap()
  await expect.poll(() => seen(page)).toEqual(at(2))
  await arrow.tap()
  await expect.poll(() => seen(page)).toEqual(at(3))
  await page.evaluate(() => {
    document.querySelector<any>('tosi-carousel')!.page = 0
  })
  await expect.poll(() => seen(page)).toEqual(at(0))
  expect(await colour()).toBe(resting[1])

  for (const control of ['[part="forward"]', '[part="back"]', '.dot'])
    await expect(page.locator(`tosi-carousel ${control}`).first()).toHaveCSS(
      'touch-action',
      'manipulation'
    )
  await context.close()
})
