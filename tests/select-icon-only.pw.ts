import { test, expect } from './fixtures'

/*
#5600: an icon-only select (`show-icon` + `hide-caption`, as `<tosi-locale-picker
hide-caption>` uses it) sat its icon close to the leading edge and floated the caret away
from it. The icon now takes the caption's leading inset, the caret sits close beside it, and
right to left mirrors both.
*/
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('tosijs-ui-tests-enabled', 'false')
  )
})

for (const dir of ['ltr', 'rtl']) {
  test(`an icon-only select leads with the caption's inset (${dir})`, async ({
    page,
  }) => {
    await page.goto('/select/')
    await page.waitForFunction(() => (window as any).xinjsui?.tosiSelect)
    const gaps = await page.evaluate(async (dir) => {
      const { tosiSelect } = (window as any).xinjsui
      const host = document.createElement('div')
      host.dir = dir
      host.style.cssText = 'position:fixed;top:0;left:0;z-index:9999'
      document.body.append(host)
      const measure = async (props: Record<string, unknown>) => {
        const select = tosiSelect({
          showIcon: true,
          options: 'fi=Suomi:flag,en=English:flag',
          value: 'fi',
          ...props,
        })
        host.append(select)
        await new Promise((r) => requestAnimationFrame(() => setTimeout(r)))
        const button = select.querySelector('button[part="button"]')
        const [icon, , caret] = [...button.children] as HTMLElement[]
        const b = button.getBoundingClientRect()
        const i = icon.getBoundingClientRect()
        const c = caret.getBoundingClientRect()
        // Distances from the leading edge, so one assertion covers both directions.
        return dir === 'ltr'
          ? { lead: i.left - b.left, toCaret: c.left - i.right }
          : { lead: b.right - i.right, toCaret: i.left - c.right }
      }
      return {
        iconOnly: await measure({ hideCaption: true }),
        withCaption: await measure({}),
      }
    }, dir)
    // The icon sits where a caption's text would: padding plus value padding.
    expect(gaps.iconOnly.lead).toBeCloseTo(16, 0)
    // 4px: an emoji flag fills its box, and at 2px it crowded the caret
    expect(gaps.iconOnly.toCaret).toBeCloseTo(4, 0)
    // A select with a caption keeps its spacing.
    expect(gaps.withCaption.lead).toBeCloseTo(8, 0)
  })
}

/*
Stacked, the selects disagreed (the owner's 👎 on 1.20.11's checklist). A select that shows icons
gave a value with no icon (its placeholder, say) an empty slot that took no room but still took a
gap, so an editable one sat 8px in from its neighbours, and picking an option with an icon moved
the text and widened the control. And the editable one's caret took the field's text colour,
where its neighbours' took their button's.
*/
test('selects that show icons line up, with or without an icon, and share a caret colour', async ({
  page,
}) => {
  await page.goto('/select/')
  await page.waitForFunction(() => (window as any).xinjsui?.tosiSelect)
  const m = await page.evaluate(async () => {
    const { tosiSelect } = (window as any).xinjsui
    const host = document.createElement('div')
    host.style.cssText =
      'position:fixed;top:0;left:0;z-index:9999;display:flex;flex-direction:column;align-items:flex-start'
    document.body.append(host)
    const options =
      'image=an image:image,text=a text file:fileText,none=no icon'
    const withIcon = tosiSelect({ showIcon: true, options, value: 'image' })
    const placeholder = tosiSelect({
      showIcon: true,
      options,
      placeholder: 'pick',
    })
    const editable = tosiSelect({
      showIcon: true,
      editable: true,
      options,
      placeholder: 'pick',
    })
    host.append(withIcon, placeholder, editable)
    const paint = () =>
      new Promise((r) => requestAnimationFrame(() => setTimeout(r, 50)))
    await paint()
    const textStart = (select: HTMLElement) => {
      const text = select.querySelector(
        select.hasAttribute('editable') ? '[part="value"]' : '[part="caption"]'
      ) as HTMLElement
      return (
        text.getBoundingClientRect().left +
        parseFloat(getComputedStyle(text).paddingLeft)
      )
    }
    const caret = (select: HTMLElement) =>
      getComputedStyle(
        select.querySelector(
          select.hasAttribute('editable')
            ? '[part="field"] > svg:last-child'
            : 'button > svg:last-child'
        )!
      ).color
    const width = (select: HTMLElement) => select.getBoundingClientRect().width
    const before = {
      widths: [withIcon, placeholder, editable].map(width),
      starts: [withIcon, placeholder, editable].map(textStart),
      carets: [withIcon, editable].map(caret),
    }
    placeholder.value = 'image'
    editable.value = 'none'
    await paint()
    const after = {
      widths: [placeholder, editable].map(width),
      starts: [placeholder, editable].map(textStart),
    }
    host.remove()
    return { before, after }
  })
  const [w0] = m.before.widths
  for (const w of [...m.before.widths, ...m.after.widths])
    expect(w).toBeCloseTo(w0, 0)
  const [s0] = m.before.starts
  for (const s of [...m.before.starts, ...m.after.starts])
    expect(s).toBeCloseTo(s0, 0)
  expect(m.before.carets[1]).toBe(m.before.carets[0])
})
