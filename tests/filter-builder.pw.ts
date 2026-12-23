import { test, expect } from './fixtures'

/*
#5674: the condition row fits its box. Its selects were 140px of text each (they set a variable
nothing read) and couldn't shrink, so the value field ran under the reset button, and at phone
width it and the delete button were outside the box.
*/
for (const width of [620, 480, 340]) {
  test(`the conditions fit a ${width}px filter, with no caption cut`, async ({
    page,
  }) => {
    await page.goto('/zz-filter-bare.html')
    await page.waitForFunction(() => !!(window as any).xinjsui?.filterBuilder)
    const rows = await page.evaluate(async (width) => {
      const { filterBuilder } = (window as any).xinjsui
      const holder = document.createElement('div')
      holder.style.width = `${width}px`
      const filter = filterBuilder({
        fields: [{ name: 'name', prop: 'name' }],
      })
      holder.append(filter)
      document.body.append(holder)
      const frame = () =>
        new Promise((r) => requestAnimationFrame(() => setTimeout(r, 50)))
      await frame()
      filter.state = [
        { haystack: '*', condition: 'contains', needle: 'a' },
        { haystack: 'name', condition: '~contains', needle: 'b' },
        { haystack: '*', condition: 'doesNotHaveTags', needle: 'c' },
        { haystack: '*', condition: 'truthy', needle: '' },
      ]
      await frame()
      const box = (e: Element) => e.getBoundingClientRect()
      const reset = box(filter.parts.reset)
      return [...filter.querySelectorAll('tosi-filter-part')].map(
        (row: any) => {
          const { haystack, condition, needle, remove } = row.parts
          const shown = [haystack, condition, needle, remove].filter(
            (e) => box(e).width > 0
          )
          return {
            parts: shown.length,
            // px past the reset button's edge, and over a neighbour on the same line
            past: Math.max(
              ...shown.map((e) => Math.round(box(e).right - reset.left))
            ),
            overlap: shown.some((a) =>
              shown.some(
                (b) =>
                  a !== b &&
                  box(a).left < box(b).right - 1 &&
                  box(b).left < box(a).right - 1 &&
                  box(a).top < box(b).bottom - 1 &&
                  box(b).top < box(a).bottom - 1
              )
            ),
            cut: [...row.querySelectorAll('[part="caption"]')].some(
              (c: any) => c.scrollWidth > c.clientWidth
            ),
            // delete stays on the value's line
            withDelete:
              needle.hidden ||
              Math.abs(
                box(needle).top +
                  box(needle).height / 2 -
                  (box(remove).top + box(remove).height / 2)
              ) < 2,
            value: needle.hidden ? null : Math.round(box(needle).left),
            wide: needle.hidden ? null : box(needle).width >= 75,
          }
        }
      )
    }, width)
    expect(rows).toHaveLength(4)
    for (const row of rows) {
      expect(row.past).toBeLessThanOrEqual(1)
      expect(row).toMatchObject({
        overlap: false,
        cut: false,
        withDelete: true,
      })
    }
    // The three with a value: the field is wide enough to use, and stacked rows line up where
    // both selects fit on a line.
    const values = rows.filter((r) => r.value !== null)
    expect(values.map((r) => r.parts)).toEqual([4, 4, 4])
    if (width > 400) expect(new Set(values.map((r) => r.value)).size).toBe(1)
    expect(values.every((r) => r.wide)).toBe(true)
  })
}

test.beforeEach(async ({ page }) => {
  await page.route('**/zz-filter-bare.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html><head></head><body><script src="/iife.js"></script></body></html>',
    })
  )
})

test('the month picker fits 320px, and rich text’s icons take a theme’s size', async ({
  page,
}) => {
  await page.goto('/zz-filter-bare.html')
  await page.waitForFunction(() => !!(window as any).xinjsui?.tosiMonth)
  const sizes = await page.evaluate(async () => {
    const { tosiMonth, richText } = (window as any).xinjsui
    const month = tosiMonth()
    const text = richText()
    const phone = document.createElement('div')
    phone.style.width = '320px'
    phone.append(month)
    document.body.append(phone, text)
    const frame = () =>
      new Promise((r) => requestAnimationFrame(() => setTimeout(r, 100)))
    await frame()
    const icon = () =>
      Math.round(
        text
          .querySelector('[part="toolbar"] > button svg')
          .getBoundingClientRect().height
      )
    const byDefault = icon()
    document.documentElement.style.setProperty('--tosi-icon-size', '24px')
    await frame()
    return {
      // The month's header spilt out of it: its two selects alone were 360px.
      spill: Math.max(
        ...[...month.querySelectorAll('[part="header"] > *')].map((e: any) =>
          Math.round(
            e.getBoundingClientRect().right -
              phone.getBoundingClientRect().right
          )
        )
      ),
      cut: [...month.querySelectorAll('[part="header"] [part="caption"]')].some(
        (c: any) => c.scrollWidth > c.clientWidth
      ),
      byDefault,
      themed: icon(),
    }
  })
  expect(sizes.byDefault).toBe(18)
  expect(sizes.themed).toBe(24)
  expect(sizes.spill).toBeLessThanOrEqual(0)
  expect(sizes.cut).toBe(false)
})
