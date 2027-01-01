import { test, expect } from './fixtures'

/*
#6384: a submenu opened beside its item wherever that was, and on a phone it ran off the edge with
the ends of its captions and the arrow of the next one.
*/
const openAll = async (page: any) => {
  await page.goto('/menu/')
  await page.waitForFunction(() => (window as any).xinjsui?.popMenu)
  await page.waitForTimeout(1000) // a page still settling scrolls, which dismisses a menu
  return await page.evaluate(async () => {
    const ui: any = (window as any).xinjsui
    const target = document.createElement('button')
    target.textContent = 'open'
    target.style.cssText = 'position: fixed; left: 31px; top: 30vh'
    document.body.append(target)
    const action = () => {}
    ui.popMenu({
      target,
      menuItems: [
        { caption: 'an item with words', action },
        {
          caption: 'the second menu',
          menuItems: [
            { caption: 'another item with words', action },
            {
              caption: 'the third menu',
              menuItems: [{ caption: 'the last item, in words', action }],
            },
          ],
        },
        { caption: 'an item after it', action },
      ],
    })
    const pause = () => new Promise((resolve) => setTimeout(resolve, 300))
    const item = (caption: string) =>
      [...document.querySelectorAll<HTMLElement>('.tosi-menu-item')].find(
        (el) => el.textContent!.includes(caption)
      )!
    const seen: any[] = []
    for (const caption of ['', 'the second menu', 'the third menu']) {
      await pause()
      if (caption) item(caption).click()
      await pause()
      const menu = [...document.querySelectorAll('tosi-float .tosi-menu')].at(
        -1
      )!
      const { left, right, top, bottom } = menu.getBoundingClientRect()
      const opener = (caption ? item(caption) : target).getBoundingClientRect()
      const at = document.elementFromPoint(
        opener.left + opener.width / 2,
        opener.top + opener.height / 2
      )
      seen.push({
        onScreen:
          left >= 0 && right <= innerWidth && top >= 0 && bottom <= innerHeight,
        openerInSight: (caption ? item(caption) : target).contains(at),
        beside: left >= opener.right - 1 || right <= opener.left + 1,
      })
    }
    return seen
  })
}

for (const width of [375, 393, 430]) {
  test(`at ${width}px, every level of a menu is on the screen`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 740 })
    for (const level of await openAll(page))
      expect(level).toMatchObject({ onScreen: true, openerInSight: true })
  })
}

test('with room beside its item, a submenu is there', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 740 })
  const [, second, third] = await openAll(page)
  expect([second, third]).toEqual(
    [1, 2].map(() => ({ onScreen: true, openerInSight: true, beside: true }))
  )
})
