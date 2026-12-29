import { test, expect, type Page } from './fixtures'

/*
What a form control owes the form it is in (#4361), as the native ones do it: `value` is its
state, one `change` when somebody changes it, `disabled` its own or its fieldset's, `readonly` and
`disabled` left as their author set them, and nothing sent under a name it wasn't given.
*/

async function form(page: Page, html: string) {
  await page.goto('/')
  await page.waitForFunction(() => !!(window as any).xinjsui?.tosiSelect)
  await page.evaluate((html) => {
    const w = window as any
    document.body.innerHTML = `<form id="f"><fieldset>${html}</fieldset></form>`
    w.f = document.querySelector('#f')
    w.f.addEventListener('submit', (event: Event) => event.preventDefault())
    w.el = document.querySelector('fieldset')!.firstElementChild
    w.own = []
    w.seen = []
    w.el.addEventListener('change', () => w.own.push(w.el.value))
    w.f.addEventListener('change', (event: Event) =>
      w.seen.push((event.target as Element).localName)
    )
  }, html)
  await settle(page)
  await page.evaluate(() => {
    const w = window as any
    w.own.length = w.seen.length = 0
  })
}
/** A change goes out with the next render. */
const settle = (page: Page) =>
  page.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done))
      )
  )
const now = async (page: Page) => {
  await settle(page)
  return page.evaluate(() => {
    const w = window as any
    return {
      value: w.el.value,
      own: w.own,
      seen: w.seen,
      sent: [...new FormData(w.f)].map((entry) => entry.join('=')),
    }
  })
}
const setFieldset = async (page: Page, disabled: boolean) => {
  await page.evaluate((disabled) => {
    document.querySelector('fieldset')!.disabled = disabled
  }, disabled)
  await settle(page)
}

const CONTROLS: Record<string, string> = {
  'tosi-select': 'options="a,b" value="a"',
  'tosi-tag-list': 'editable value="a" available-tags="a,b"',
  'tosi-month': 'selectable value="2026-12-29"',
  'tosi-segmented': 'choices="a,b" value="a"',
  'tosi-rating': 'value="3"',
  'tosi-rich-text': '',
}

/** Every place in the control that the keyboard or a click could change it from. */
const live = (page: Page) =>
  page.evaluate(() => {
    const el = (window as any).el as HTMLElement
    const root = el.shadowRoot ?? el
    return [
      ...root.querySelectorAll<HTMLElement>(
        'button, input, select, [tabindex="0"], [contenteditable="true"]'
      ),
    ].filter(
      (part) =>
        part.getClientRects().length > 0 &&
        !part.closest('[inert]') &&
        !part.matches(':disabled') &&
        getComputedStyle(part).pointerEvents !== 'none' &&
        getComputedStyle(part).visibility !== 'hidden'
    ).length
  })

for (const [tag, attributes] of Object.entries(CONTROLS)) {
  test(`<${tag}> is disabled with its fieldset, and only as long`, async ({
    page,
  }) => {
    await form(page, `<${tag} name="n" ${attributes}></${tag}>`)
    const before = { sent: (await now(page)).sent, live: await live(page) }
    expect(before.sent).toHaveLength(1)
    expect(before.live).toBeGreaterThan(0)

    await setFieldset(page, true)
    expect((await now(page)).sent).toEqual([])
    expect(await live(page)).toBe(0)
    // The author's `disabled`, which nobody has set.
    const own = () =>
      page.evaluate(() => (window as any).el.hasAttribute('disabled'))
    expect(await own()).toBe(false)

    await setFieldset(page, false)
    expect((await now(page)).sent).toEqual(before.sent)
    expect(await live(page)).toBe(before.live)

    // And by itself, whatever its fieldset does.
    await page.evaluate(() => {
      ;(window as any).el.disabled = true
    })
    await settle(page)
    expect(await live(page)).toBe(0)
    await setFieldset(page, true)
    await setFieldset(page, false)
    expect(await own()).toBe(true)
    expect(await live(page)).toBe(0)
    await page.evaluate(() => {
      ;(window as any).el.disabled = false
    })
    await settle(page)
    expect(await live(page)).toBe(before.live)
    expect((await now(page)).seen).toEqual([])
  })
}

test('a rating keeps the `readonly` it was given through a disabled spell', async ({
  page,
}) => {
  await form(page, '<tosi-rating name="n" readonly value="3"></tosi-rating>')
  await setFieldset(page, true)
  await setFieldset(page, false)
  expect(await page.evaluate(() => (window as any).el.readonly)).toBe(true)
})

test('a disabled segmented control can’t be changed', async ({ page }) => {
  await form(
    page,
    '<tosi-segmented name="n" choices="a,b" value="a"></tosi-segmented>'
  )
  await setFieldset(page, true)
  await page.locator('.option').nth(1).click({ force: true })
  expect(await now(page)).toMatchObject({ value: 'a', own: [] })
})

test('a segmented control with no name sends nothing, and still is one choice', async ({
  page,
}) => {
  await form(page, '<tosi-segmented choices="a,b"></tosi-segmented>')
  await page.locator('.option').nth(0).click()
  await page.locator('.option').nth(1).click()
  expect(await now(page)).toMatchObject({ value: 'b', sent: [] })
  expect(await page.locator('.option input:checked').count()).toBe(1)
})

test('one change for one edit, on the control as on the form', async ({
  page,
}) => {
  await form(
    page,
    '<tosi-select name="n" editable options="a,b"></tosi-select>'
  )
  await page.locator('tosi-select input').click()
  await page.keyboard.type('zed')
  await page.keyboard.press('Tab')
  expect(await now(page)).toMatchObject({ own: ['zed'], seen: ['tosi-select'] })

  await form(
    page,
    '<tosi-password-strength><input type="password"></tosi-password-strength>'
  )
  await page.locator('input[type=password]').click()
  await page.keyboard.insertText('Abcdefgh')
  const { own } = await now(page)
  expect(own).toHaveLength(1)
})

test('rich text says when it was changed, once, and nothing about its toolbar', async ({
  page,
}) => {
  await form(
    page,
    '<tosi-rich-text name="n"></tosi-rich-text><input id="next">'
  )
  const logged: string[] = []
  page.on('console', (message) => logged.push(message.text()))
  const doc = page.locator('[part=doc]')
  await doc.click()
  await page.keyboard.type('one')
  // Not at every letter: `input` does that.
  expect((await now(page)).seen).toEqual([])
  await page.locator('#next').click()
  expect((await now(page)).seen).toEqual(['tosi-rich-text'])
  // There and back without an edit is no change, nor is a value the app sets.
  await doc.click()
  await page.locator('#next').click()
  await page.evaluate(() => {
    ;(window as any).el.value = '<p>two</p><h2>three</h2>'
  })
  await doc.click()
  await page.locator('#next').click()
  expect((await now(page)).seen).toEqual(['tosi-rich-text'])

  // The menu of block styles follows the caret, and that alone changes nothing.
  await page.locator('[part=doc] h2').click()
  await settle(page)
  await page.locator('[part=doc] p').click()
  await page.locator('#next').click()
  expect(await now(page)).toMatchObject({
    value: '<p>two</p><h2>three</h2>',
    seen: ['tosi-rich-text'],
  })

  // A button of the toolbar's does.
  await page.locator('[part=doc] p').click({ clickCount: 3 })
  await page.locator('[data-command=bold]').click()
  await page.locator('#next').click()
  const bold = await now(page)
  expect(bold.value).toMatch(/<(b|strong)>two/)
  expect(bold.seen).toEqual(['tosi-rich-text', 'tosi-rich-text'])
  expect(logged.filter((text) => text.includes('execCommand'))).toEqual([])
})

test('a rating draws the icon and the number of them it is asked for', async ({
  page,
}) => {
  await form(page, '<tosi-rating name="n" value="3"></tosi-rating>')
  const icons = () =>
    page.evaluate(() => {
      const { shadowRoot } = (window as any).el
      return ['empty', 'filled'].map(
        (part) => shadowRoot.querySelector(`[part=${part}]`).children.length
      )
    })
  expect(await icons()).toEqual([5, 5])
  await page.evaluate(() => {
    ;(window as any).el.icon = 'heart'
  })
  await settle(page)
  expect(await icons()).toEqual([5, 5])
  await page.evaluate(() => {
    ;(window as any).el.max = 8
  })
  await settle(page)
  expect(await icons()).toEqual([8, 8])
})

test('a reset goes back to the value in the markup', async ({ page }) => {
  for (const [tag, attributes] of Object.entries(CONTROLS)) {
    if (tag === 'tosi-rich-text') continue
    await form(page, `<${tag} name="n" ${attributes}></${tag}>`)
    const { value } = await now(page)
    await page.evaluate(() => {
      ;(window as any).el.value = ''
    })
    await settle(page)
    await page.evaluate(() => (window as any).f.reset())
    expect((await now(page)).value, tag).toEqual(value)
  }
})

test('a map is a value like the others: where it shows, when it moves, and where it is sent to', async ({
  page,
}) => {
  await form(page, '<i></i>')
  await page.evaluate(async () => {
    const w = window as any
    const { tosiMap, mapBox, MapBox } = w.xinjsui
    // Mapbox itself is somebody else's server, and needs a token.
    class Fake {
      at: any
      on: Record<string, () => void> & any
      constructor(options: any) {
        this.at = { center: options.center, zoom: options.zoom }
        const listeners: Record<string, () => void> = {}
        this.on = (name: string, listener: () => void) => {
          listeners[name] = listener
        }
        w.moveMap = (center: number[], zoom: number) =>
          this.jumpTo({ center, zoom })
        this.jumpTo = (to: any) => {
          this.at = to
          listeners.moveend?.()
        }
      }
      jumpTo!: (to: any) => void
      setStyle() {}
      resize() {}
      getCenter() {
        return { lng: this.at.center[0], lat: this.at.center[1] }
      }
      getZoom() {
        return this.at.zoom
      }
    }
    MapBox.mapboxCSSAvailable = Promise.resolve()
    MapBox.mapboxAvailable = Promise.resolve({ mapboxgl: { Map: Fake } })
    w.el = (tosiMap ?? mapBox)({ name: 'n', token: 'pk.x', coords: '1,2,3' })
    w.own = []
    w.el.addEventListener('change', () => w.own.push(w.el.value))
    document.querySelector('fieldset')!.append(w.el)
  })
  await settle(page)
  expect(await now(page)).toMatchObject({
    value: '1,2,3',
    own: [],
    sent: ['n=1,2,3'],
  })
  await page.evaluate(() => (window as any).moveMap([20, 10], 4))
  expect(await now(page)).toMatchObject({
    value: '10.000000,20.000000,4.0',
    own: ['10.000000,20.000000,4.0'],
    sent: ['n=10.000000,20.000000,4.0'],
  })
  await page.evaluate(() => {
    ;(window as any).el.value = '5.000000,6.000000,7.0'
  })
  await settle(page)
  expect(await page.evaluate(() => (window as any).el.map.at)).toEqual({
    center: [6, 5],
    zoom: 7,
  })
  await page.evaluate(() => (window as any).f.reset())
  expect((await now(page)).value).toBe('1,2,3')

  await setFieldset(page, true)
  expect(await now(page)).toMatchObject({ sent: [] })
  expect(
    await page.evaluate(
      () => (window as any).el.shadowRoot.querySelector('div').inert
    )
  ).toBe(true)
})
