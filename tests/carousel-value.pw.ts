import { test, expect, type Page } from './fixtures'

/*
The carousel as an app's pager (#5851): `value` and `change`, `inert-others`, and its titles in the
reader's language.
*/
const open = async (
  page: Page,
  baseURL: string | undefined,
  script: string
) => {
  // A page of its own: markup put into a text file with setContent() is never upgraded.
  await page.route(`${baseURL}/carousel-test`, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="margin:0">
        <script src="/iife.js"></script><script>
        const { tosi, elements } = xinjs, ui = xinjsui
        const slides = (n) => Array.from({ length: n }, (_, i) => elements.div(
          { style: { width: '100%', height: '120px' } }, 'slide ' + i, elements.button('on ' + i), elements.input()))
        const log = window.log = []
        const show = (props, n = 4) => {
          const carousel = window.carousel = ui.tosiCarousel({ arrows: true, dots: true, style: { width: '390px' } }, props, ...slides(n))
          carousel.addEventListener('change', (e) => e.target === carousel && log.push(carousel.value))
          document.body.append(carousel)
        }
        ${script}</script></body></html>`,
    })
  )
  await page.goto(`${baseURL}/carousel-test`)
  await expect(page.locator('tosi-carousel .dot').first()).toBeAttached()
}
const log = (page: Page) => page.evaluate(() => (window as any).log)
const reachable = (page: Page) =>
  page.evaluate(() =>
    [...(window as any).carousel.children].flatMap((slide, i) =>
      slide.inert ? [] : [i]
    )
  )

test('change says each page once, whoever turns it, and a field in a slide is not it', async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL, 'show({ snapDuration: 0.05 })')
  await page.waitForTimeout(300)
  expect(await log(page)).toEqual([])
  await page.getByTitle('next slide').click()
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(300)
  await page.evaluate(() => ((window as any).carousel.value = 3))
  await page.waitForTimeout(300)
  await page.getByTitle('item 1').click()
  await page.waitForTimeout(300)
  expect(await log(page)).toEqual([1, 2, 3, 0])
  // Where it is already, and a field of the page's own.
  await page.evaluate(() => ((window as any).carousel.value = 0))
  const field = page.locator('tosi-carousel input').first()
  await field.fill('x')
  await field.blur()
  await page.waitForTimeout(300)
  expect(await log(page)).toEqual([1, 2, 3, 0])
})

test('a swipe is one change, when it has settled', async ({
  page,
  baseURL,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'only Chromium takes real touches here')
  await open(page, baseURL, 'show({})')
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true })
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: x === undefined ? [] : [{ x, y: 60 }],
    })
  await touch('touchStart', 300)
  for (let x = 300; x >= 60; x -= 10) await touch('touchMove', x)
  // Held past halfway: the dots have moved on, and it could still go back.
  await page.waitForTimeout(400)
  expect(await log(page)).toEqual([])
  for (let x = 60; x <= 290; x += 10) await touch('touchMove', x)
  await page.waitForTimeout(200)
  await touch('touchEnd')
  await page.waitForTimeout(500)
  expect(await log(page)).toEqual([])

  await touch('touchStart', 300)
  for (let x = 300; x >= 60; x -= 10) await touch('touchMove', x)
  await touch('touchEnd')
  await expect.poll(() => log(page)).toEqual([1])
})

test('bound, it starts where the state says, and a turned page is in the state', async ({
  page,
  baseURL,
}) => {
  await open(
    page,
    baseURL,
    `const { app } = window.state = tosi({ app: { page: 2 } }); show({ bindValue: app.page })`
  )
  const state = () => page.evaluate(() => (window as any).state.app.page.value)
  const inView = () =>
    page.evaluate(() =>
      [...(window as any).carousel.children].findIndex(
        (slide) => Math.abs(slide.getBoundingClientRect().left) < 1.5
      )
    )
  await expect.poll(inView).toBe(2)
  expect(await state()).toBe(2)
  expect(await log(page)).toEqual([])
  await page.getByTitle('next slide').click()
  await expect.poll(state).toBe(3)
  await page.evaluate(() => ((window as any).state.app.page = 1))
  await expect.poll(inView).toBe(1)
})

test('a value asked for before its slide is there is kept until it is', async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL, 'show({ value: 3 }, 2)')
  const value = () => page.evaluate(() => (window as any).carousel.value)
  await expect.poll(value).toBe(1)
  await page.evaluate('carousel.append(...slides(3)); carousel.queueRender()')
  await expect.poll(value).toBe(3)
  // Once the reader has turned the page, it is theirs.
  await page.getByTitle('previous slide').click()
  await page.evaluate(() => (window as any).carousel.queueRender())
  await page.waitForTimeout(500)
  expect(await value()).toBe(2)
  for (const [asked, is] of [
    ['"1"', 1],
    ['-4', 0],
    ['NaN', 0],
    ['99', 4],
  ])
    expect(
      await page.evaluate(`carousel.value = ${asked}; carousel.value`)
    ).toBe(is)
})

/*
The 1.22.9 review: a page the app had asked for came back at the next render, after the reader had
turned from it. In range or past the end, and bound.
*/
const at = (page: Page) =>
  page.evaluate(() => {
    const { carousel, log, state } = window as any
    const slide = [...carousel.children].findIndex(
      (child) => Math.abs(child.getBoundingClientRect().left) < 1.5
    )
    return { slide, value: carousel.value, log, state: state?.app.page.value }
  })
const bound =
  'const { app } = window.state = tosi({ app: { page: 0 } }); show({ bindValue: app.page, snapDuration: 0.05 })'

for (const [what, start, ask, turn, is] of [
  ['in range', 'show({ snapDuration: 0.05 })', 3, 'previous slide', 2],
  ['past the end', 'show({ snapDuration: 0.05 }, 3)', 5, 'item 1', 0],
] as const)
  test(`a page asked for, ${what}, does not come back once the reader has turned it`, async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL, start)
    await page.waitForTimeout(300)
    await page.evaluate((ask) => ((window as any).carousel.value = ask), ask)
    await page.waitForTimeout(300)
    await page.getByTitle(turn).click()
    await page.waitForTimeout(300)
    await page.evaluate(() => ((window as any).carousel.loop = true))
    await page.waitForTimeout(300)
    expect(await at(page)).toMatchObject({ slide: is, value: is })
  })

test('bound, the state follows when there are fewer pages', async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL, bound)
  await page.waitForTimeout(300)
  await page.evaluate(() => ((window as any).state.app.page = 3))
  await page.waitForTimeout(300)
  await page.evaluate(() => ((window as any).carousel.maxVisibleItems = 2))
  await expect.poll(async () => (await at(page)).state).toBe(1)
  expect(await at(page)).toMatchObject({ value: 1, log: [3, 1] })
})

for (const [what, start] of [
  ['bound', bound],
  ['not bound', 'show({ snapDuration: 0.05 })'],
])
  test(`moved and put back, it is on the page it was on (${what})`, async ({
    page,
    baseURL,
  }) => {
    await open(page, baseURL, start)
    await page.waitForTimeout(300)
    await page.getByTitle('item 3').click()
    await page.waitForTimeout(300)
    const before = await at(page)
    expect(before).toMatchObject({ slide: 2, value: 2, log: [2] })
    await page.evaluate(() => document.body.append((window as any).carousel))
    await page.waitForTimeout(400)
    expect(await at(page)).toEqual(before)
    await page.evaluate(() => {
      const { carousel } = window as any
      carousel.remove()
      setTimeout(() => document.body.append(carousel), 100)
    })
    await page.waitForTimeout(500)
    expect(await at(page)).toEqual(before)
  })

test('an app that turns to another page as it changes has the last word', async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL, 'show({ snapDuration: 0.05 })')
  await page.waitForTimeout(300)
  await page.evaluate(() => {
    const { carousel } = window as any
    carousel.addEventListener('change', () => {
      if (carousel.value === 3) carousel.value = 1
    })
    carousel.value = 99
  })
  await page.waitForTimeout(300)
  await page.evaluate(() => ((window as any).carousel.loop = true))
  await page.waitForTimeout(300)
  expect(await at(page)).toMatchObject({ slide: 1, value: 1 })
})

test('a title that the app gave a button is left alone', async ({
  page,
  baseURL,
}) => {
  await open(page, baseURL, 'show({})')
  await expect(page.getByTitle('next slide')).toBeVisible()
  await page.evaluate(() => {
    const { carousel } = window as any
    carousel.parts.forward.title = 'Weiter'
    carousel.queueRender()
  })
  await page.waitForTimeout(200)
  await expect(page.getByTitle('Weiter')).toBeVisible()
})

test('inert-others: only the page on show is in reach', async ({
  page,
  baseURL,
}) => {
  await open(
    page,
    baseURL,
    `show({ inertOthers: true, snapDuration: 0.05 }); carousel.children[2].inert = true`
  )
  await expect.poll(() => reachable(page)).toEqual([0])
  // Its own Next button: the focus must not be lost with the slide.
  await page.evaluate(() => {
    const { carousel } = window as any
    carousel
      .querySelector('button')
      .addEventListener('click', () => (carousel.value = 1))
  })
  await page.getByRole('button', { name: 'on 0' }).focus()
  await page.keyboard.press('Enter')
  await expect.poll(() => reachable(page)).toEqual([1])
  expect(
    await page.evaluate(
      () => (window as any).carousel.shadowRoot.activeElement?.part.value
    )
  ).toBe('scroller')
  // A slide its author made inert stays so, on show or not, and switched off.
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => reachable(page)).toEqual([])
  await page.evaluate(() => ((window as any).carousel.inertOthers = false))
  await expect.poll(() => reachable(page)).toEqual([0, 1, 3])
})

test('two to a page: both are in reach', async ({ page, baseURL }) => {
  await open(page, baseURL, 'show({ inertOthers: true, maxVisibleItems: 2 })')
  await expect.poll(() => reachable(page)).toEqual([0, 1])
  await page.getByTitle('next slide').click()
  await expect.poll(() => reachable(page)).toEqual([2, 3])
})

test('its titles are in the language of the app, and change with it', async ({
  page,
  baseURL,
}) => {
  await open(
    page,
    baseURL,
    `ui.initLocalization(['en\\tfr', 'English\\tFrench', 'English\\tFrançais', '🇬🇧\\t🇫🇷',
      'Next slide\\tDiapositive suivante', 'Item {n}\\tÉlément {n}', 'Slides\\tDiapositives'].join('\\n'))
    ui.setLocale('en'); show({})`
  )
  const titles = () =>
    page.evaluate(() =>
      ['[part="forward"]', '[part="scroller"]', '.dot'].map(
        (s) => (window as any).carousel.shadowRoot.querySelector(s).title
      )
    )
  await expect.poll(titles).toEqual(['next slide', 'slides', 'item 1'])
  await page.evaluate(() => (window as any).xinjsui.setLocale('fr'))
  await expect
    .poll(titles)
    .toEqual(['diapositive suivante', 'diapositives', 'élément 1'])
})

// A doc author has the page's own tests running, and one of them turned the tour's pages as it
// loaded (the owner's checklist, 2027-01-02).
test('the docs page’s tour does not move as it loads', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tosijs-ui-tests-enabled', 'true')
    const seen: number[] = ((window as any).seen = [])
    const look = () => {
      const tour = document.querySelector('.tour tosi-carousel')
      if (tour?.children[0]) {
        seen.push(
          tour.children[0].getBoundingClientRect().left -
            tour.getBoundingClientRect().left
        )
      }
      requestAnimationFrame(look)
    }
    look()
  })
  await page.goto('/carousel/')
  await page.locator('.tour .next').waitFor()
  await page.waitForTimeout(2500)
  const seen: number[] = await page.evaluate(() => (window as any).seen)
  expect(seen.length).toBeGreaterThan(20)
  // A few pixels are the page's font arriving.
  expect(Math.max(...seen) - Math.min(...seen)).toBeLessThan(10)
})

test('the docs page’s tour: Next, Next, Done, and it is gone', async ({
  page,
}) => {
  await page.goto('/carousel/')
  const next = page.locator('.tour .next')
  const inReach = () =>
    page
      .locator('.tour tosi-carousel')
      .evaluate((tour) =>
        [...tour.children].map((slide) => !(slide as HTMLElement).inert)
      )
  for (const [i, label] of ['Next', 'Next', 'Done'].entries()) {
    await expect(next).toHaveText(label)
    await expect.poll(inReach).toEqual([0, 1, 2].map((n) => n === i))
    await next.click()
  }
  await expect(page.locator('.tour')).toBeHidden()
})
