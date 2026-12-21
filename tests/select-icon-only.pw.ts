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
    // With a caption too (#5685): every select leads at 16px, text or icon.
    expect(gaps.withCaption.lead).toBeCloseTo(16, 0)
  })
}

/*
Stacked, the selects disagreed (#5685, the owner's 👎 twice on 1.20.11's checklists). A select
that shows icons led with its icon at 8px where a select without icons leads with its text at
16px. A value with no icon got an empty slot that took no room but still took a gap, so picking
an option with an icon moved the text and widened the control; with no value the slot is now a
dimmed placeholder icon. And the editable one's caret took the field's text colour, where its
neighbours' took their button's.
*/
test('stacked selects line up, with or without an icon, and share a caret colour', async ({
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
    const textOnly = tosiSelect({ options: 'one,two', value: 'one' })
    const noPlaceholderIcon = tosiSelect({
      showIcon: true,
      options,
      placeholder: 'pick',
      placeholderIcon: '',
    })
    host.append(withIcon, placeholder, editable, textOnly, noPlaceholderIcon)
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
    // the first thing in each: the icon's room, or a select without icons' text
    const lead = (select: HTMLElement) => {
      const slot = (
        select.hasAttribute('editable')
          ? select.querySelector('[part="field"]')!
          : select.querySelector('button[part="button"]')!
      ).firstElementChild as Element
      return getComputedStyle(slot).display === 'none'
        ? textStart(select)
        : slot.getBoundingClientRect().left
    }
    const placeholderShown = (select: HTMLElement) =>
      [
        ...select.querySelectorAll(
          'button > :first-child, [part="field"] > :first-child'
        ),
      ].map((icon) => icon.classList.contains('-placeholder'))
    const before = {
      widths: [withIcon, placeholder, editable, noPlaceholderIcon].map(width),
      starts: [withIcon, placeholder, editable, noPlaceholderIcon].map(
        textStart
      ),
      leads: [withIcon, placeholder, editable, textOnly].map(lead),
      carets: [withIcon, editable].map(caret),
      // the placeholder icon, in a button and in an editable select's field
      icons: [placeholder, editable].map(
        (select) =>
          getComputedStyle(
            select.querySelector(
              select.hasAttribute('editable')
                ? '[part="field"] > :first-child'
                : 'button > :first-child'
            )!
          ).color
      ),
      placeholderIcons: [
        placeholder,
        editable,
        noPlaceholderIcon,
        withIcon,
      ].map(placeholderShown),
    }
    placeholder.value = 'image'
    editable.value = 'none'
    await paint()
    const after = {
      widths: [placeholder, editable].map(width),
      starts: [placeholder, editable].map(textStart),
      placeholderIcons: [placeholder, editable].map(placeholderShown),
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
  const [l0] = m.before.leads
  for (const l of m.before.leads) expect(l).toBeCloseTo(l0, 0)
  expect(m.before.carets[1]).toBe(m.before.carets[0])
  expect(m.before.icons[1]).toBe(m.before.icons[0])
  // a dimmed placeholder icon while there is no value, in the button and the field alike;
  // none with `placeholder-icon=""`, none once there is a value
  expect(m.before.placeholderIcons).toEqual([
    [true, true],
    [true, true],
    [false, false],
    [false, false],
  ])
  expect(m.after.placeholderIcons).toEqual([
    [false, false],
    [false, false],
  ])
})
