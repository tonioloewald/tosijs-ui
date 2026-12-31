import { test, expect } from './fixtures'

/*
#5842: at a phone's accessibility text sizes a menu cut its captions off: "Save spot (12:34)" read
"Save spot …", and the time was the point of it. A search field's suggestions ran out of their list.
Both were rows of a fixed height that never wrapped. They wrap now, and grow; a row that fits on one
line is as high as it ever was.
*/
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('tosijs-ui-tests-enabled', 'false')
  )
})

type Look = {
  /** The text's size, in px. */
  text: number
  /** `--menu-item-height`, if it is set. */
  height?: string
  captions?: string[]
  icons?: boolean
  css?: string
}

/** Rows as they are drawn: a menu's items, or a search field's suggestions. */
async function rows(page: any, kind: 'menu' | 'hints', look: Look) {
  return page.evaluate(
    async ([kind, look]: ['menu' | 'hints', Look]) => {
      const ui = (window as any).xinjsui
      const style = document.createElement('style')
      style.textContent = `
        :root { ${look.height ? `--menu-item-height: ${look.height};` : ''} }
        tosi-float, tosi-float button { font-size: ${look.text}px; }
        ${look.css ?? ''}
      `
      document.head.append(style)
      const captions = look.captions ?? ['Save spot', 'Share', 'Remove']
      const frame = () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done))
        )
      let selector = '.mine .tosi-menu-item'
      if (kind === 'menu') {
        const target = document.createElement('button')
        target.textContent = 'open'
        target.style.cssText = 'position: fixed; left: 8px; top: 8px'
        document.body.append(target)
        ui.popMenu({
          target,
          menuClass: 'mine',
          menuItems: captions.map((caption) => ({
            caption,
            icon: look.icons ? 'share' : undefined,
            action() {},
          })),
        })
      } else {
        selector = '.tosi-search-hints [role="option"]'
        const field = ui.tosiSearchField({
          hints: captions.map((caption) => () => ({
            caption,
            tag: { caption },
          })),
        })
        field.style.cssText =
          'position: fixed; left: 8px; top: 8px; width: 150px'
        document.body.append(field)
        await frame()
        const input = field.querySelector('input')
        input.focus()
        input.value = 'x'
        input.dispatchEvent(new Event('input', { bubbles: true }))
      }
      await frame()
      await new Promise((done) => setTimeout(done, 200))
      return [...document.querySelectorAll<HTMLElement>(selector)].map(
        (row, i) => {
          // Its words alone, line by line.
          const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT)
          let words = walker.nextNode()
          while (words && words.textContent !== captions[i])
            words = walker.nextNode()
          const range = document.createRange()
          range.selectNodeContents(words!)
          const lines = [
            ...new Set(
              [...range.getClientRects()].map((r) => Math.round(r.top))
            ),
          ]
          const drawn = range.getBoundingClientRect()
          const box = row.getBoundingClientRect()
          const holder = words!.parentElement!
          return {
            text: parseFloat(getComputedStyle(holder).fontSize),
            height: box.height,
            top: box.top,
            bottom: box.bottom,
            lines,
            // How far the words are from the middle of their row.
            offCentre:
              (drawn.top + drawn.bottom) / 2 - (box.top + box.bottom) / 2,
            cutOff:
              holder.scrollWidth > holder.clientWidth + 1 ||
              drawn.right > Math.min(box.right, innerWidth) + 1 ||
              drawn.top < box.top - 1 ||
              drawn.bottom > box.bottom + 1,
          }
        }
      )
    },
    [kind, look]
  )
}

const open = async (page: any) => {
  await page.goto('/menu/')
  await page.waitForFunction(() => (window as any).xinjsui?.popMenu)
}

for (const kind of ['menu', 'hints'] as const) {
  test.describe(kind, () => {
    for (const [text, height] of [
      [16, undefined],
      [20, undefined],
      [16, '30px'],
      [16, '24px'],
      [14, '22px'],
      [16, '2.5em'],
    ] as const)
      test(`one line, ${text}px text, ${height ?? 'the default height'}: as high as it says`, async ({
        page,
      }) => {
        await open(page)
        const high = !height
          ? 48
          : height.endsWith('em')
            ? parseFloat(height) * text
            : parseFloat(height)
        const drawn = await rows(page, kind, { text, height })
        expect(drawn).toHaveLength(3)
        for (const row of drawn) {
          expect(row.text).toBe(text)
          expect(row.height).toBeCloseTo(high, 1)
          expect(row.lines).toHaveLength(1)
          expect(Math.abs(row.offCentre)).toBeLessThan(1.5)
        }
      })

    for (const text of [26, 36, 50])
      test(`${text}px text on a phone: every word is there`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: 320, height: 800 })
        await open(page)
        const drawn = await rows(page, kind, {
          text,
          icons: true,
          captions: [
            'Save spot (12:34)',
            'Share this with everybody',
            'Donaudampfschifffahrtsgesellschaft',
          ],
        })
        expect(drawn).toHaveLength(3)
        for (const row of drawn) {
          expect(row.text).toBe(text)
          expect(row.cutOff).toBe(false)
        }
        // Lines of one row are closer than those of two, or a list of them is one long text.
        const [, share, long] = drawn
        expect(share.lines.length).toBeGreaterThan(1)
        const pitch = share.lines[1] - share.lines[0]
        expect(Math.abs(pitch - text * 1.25)).toBeLessThan(1.5)
        expect(long.lines[0] - share.lines.at(-1)!).toBeGreaterThan(
          pitch * 1.25
        )
      })
  })
}

test('a site’s own rules still decide', async ({ page }) => {
  await open(page)
  // The height as it was overridden before: with the line height that went with it.
  const drawn = await rows(page, 'menu', {
    text: 16,
    css: `
      .mine .tosi-menu-item { height: 32px; line-height: 32px; }
      button { height: 90px; white-space: nowrap; }
    `,
  })
  for (const row of drawn) {
    expect(row.height).toBeCloseTo(32, 1)
    expect(Math.abs(row.offCentre)).toBeLessThan(1.5)
  }
})

test('nor does a page’s style for buttons reach a menu', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await open(page)
  const [one, two] = await rows(page, 'menu', {
    text: 16,
    captions: ['Share', 'Share this with everybody who has asked for it'],
    css: 'button { height: 90px; white-space: nowrap; }',
  })
  expect(one.height).toBeCloseTo(48, 1)
  expect(two.cutOff).toBe(false)
})
