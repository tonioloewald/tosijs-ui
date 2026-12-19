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
    expect(gaps.iconOnly.toCaret).toBeCloseTo(2, 0)
    // A select with a caption keeps its spacing.
    expect(gaps.withCaption.lead).toBeCloseTo(8, 0)
  })
}
