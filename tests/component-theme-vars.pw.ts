import { test, expect } from './fixtures'

/*
#5667: `<tosi-select>`, `<tosi-tabs>` and `<tosi-table>` declared their own `--tosi-*`
variables on the element, so a value a theme set on :root or an ancestor never reached them,
and a look's `tosi-select { … }` rule lost to ours on stylesheet order. They now read each
variable with a default. The defaults must not move.
*/
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('tosijs-ui-tests-enabled', 'false')
  )
})

test('a theme on :root reaches the select, the tabs and the table, and the defaults hold', async ({
  page,
}) => {
  await page.goto('/select/')
  await page.waitForFunction(() => (window as any).xinjsui?.tosiTable)
  const { defaults, themed, look } = await page.evaluate(async () => {
    const { tosiSelect, tosiTabs, tosiTable } = (window as any).xinjsui
    const { div } = (window as any).xinjs.elements
    // The theme animates padding, height and colour, so wait out the transitions a change starts.
    const paint = async () => {
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 50)))
      await Promise.all(
        document
          .getAnimations()
          .filter((a) => a instanceof CSSTransition)
          .map((a) => a.finished.catch(() => undefined))
      )
    }
    const host = div({ style: 'position:fixed;top:0;left:0;z-index:9999' })
    document.body.append(host)
    const select = tosiSelect({ options: 'a,b,c', value: 'a' })
    const tabs = tosiTabs(
      div({ name: 'One' }, 'one'),
      div({ name: 'Two' }, 'two')
    )
    const table = tosiTable({ array: [{ a: 1 }, { a: 2 }] })
    host.append(select, tabs, table)
    await paint()
    const measure = () => {
      const button = select.querySelector('button[part="button"]')
      const caption = select.querySelector('[part="caption"]')
      const bar = tabs.shadowRoot.querySelector('.border')
      const selected = tabs.shadowRoot.querySelector('.border > .selected')
      const trigger = table.querySelector('.th .menu-trigger')
      return {
        selectPadding: getComputedStyle(button).paddingLeft,
        selectFieldWidth: getComputedStyle(caption).width,
        tabsBarHeight: getComputedStyle(selected).height,
        tabsBarColor: getComputedStyle(bar).backgroundColor,
        tableTouchSize: getComputedStyle(trigger).height,
      }
    }
    const defaults = measure()

    const theme = document.createElement('style')
    theme.textContent = `:root {
      --tosi-select-padding: 0 20px;
      --tosi-select-field-width: 200px;
      --tosi-tabs-bar-height: 7px;
      --tosi-tabs-bar-color: rgb(255, 0, 0);
      --tosi-table-touch-size: 30px;
    }`
    document.head.append(theme)
    await paint()
    const themed = measure()
    theme.remove()

    // tosijs-native's case: a look's element rule, which goes in BEFORE ours.
    const lookSheet = document.createElement('style')
    lookSheet.textContent = 'tosi-select { --tosi-select-padding: 0 12px; }'
    document.head.prepend(lookSheet)
    await paint()
    const look = measure().selectPadding
    lookSheet.remove()
    host.remove()
    return { defaults, themed, look }
  })

  expect(defaults.selectPadding).toBe('8px')
  expect(defaults.tabsBarHeight).toBe('2px')
  expect(defaults.tabsBarColor).toBe('rgb(204, 204, 204)')
  expect(themed).toEqual({
    selectPadding: '20px',
    selectFieldWidth: '200px',
    tabsBarHeight: '7px',
    tabsBarColor: 'rgb(255, 0, 0)',
    tableTouchSize: '30px',
  })
  expect(look).toBe('12px')
})

/*
#5673: `<tosi-icon>` declared `--tosi-icon-size`, `-stroke-width`, `-stroke-linecap`,
`-stroke-linejoin` and `-fill` on itself, so a size set on a toolbar or :root grew every bare
icon and left every `<tosi-icon>` at 16px. The pre-1.6 names (`--xin-icon-*`, `--icon-*`)
worked only inside `<tosi-icon>`, and still do; the defaults hold.
*/
test('a theme on an ancestor reaches <tosi-icon> as it reaches a bare icon', async ({
  page,
}) => {
  await page.goto('/icons/')
  await page.waitForFunction(() => !!(window as any).xinjsui?.svgIcon)
  const measured = await page.evaluate(async () => {
    const { icons, svgIcon } = (window as any).xinjsui
    const { div } = (window as any).xinjs.elements
    const paint = () =>
      new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)))
    const measure = async (css: string, name: string) => {
      const out: Record<string, string> = {}
      for (const where of ['bare', 'element']) {
        const host = div({ style: css })
        document.body.append(host)
        const icon = where === 'bare' ? icons[name]() : svgIcon({ icon: name })
        host.append(icon)
        await paint()
        const svg =
          icon instanceof SVGSVGElement ? icon : icon.querySelector('svg')
        const s = getComputedStyle(svg)
        out[where] = [
          s.height,
          s.fill,
          s.strokeWidth,
          s.strokeLinecap,
          s.strokeLinejoin,
        ].join(' ')
        host.remove()
      }
      return out
    }
    const theme =
      '--tosi-icon-size: 40px; --tosi-icon-stroke-width: 3px; --tosi-icon-fill: rgb(0, 128, 0); --tosi-icon-stroke-linecap: square; --tosi-icon-stroke-linejoin: bevel'
    const legacy =
      '--xin-icon-size: 30px; --xin-icon-stroke-width: 4px; --xin-icon-fill: rgb(0, 0, 255); --icon-stroke-linecap: butt; --icon-stroke-linejoin: miter'
    return {
      defaults: await measure('', 'star'),
      // An icon with neither class fills with the ink, but not inside <tosi-icon>.
      plain: await measure('', 'tosiFavicon'),
      themed: await measure(theme, 'star'),
      legacy: await measure(legacy, 'star'),
    }
  })
  expect(measured.defaults).toEqual({
    bare: '16px none 2px round round',
    element: '16px none 2px round round',
  })
  expect(measured.plain.element).toBe('16px none 2px round round')
  expect(measured.plain.bare).toMatch(/^16px rgb\(/)
  expect(measured.themed).toEqual({
    bare: '40px rgb(0, 128, 0) 3px square bevel',
    element: '40px rgb(0, 128, 0) 3px square bevel',
  })
  expect(measured.legacy).toEqual({
    bare: '16px none 2px round round',
    element: '30px rgb(0, 0, 255) 4px butt miter',
  })
})

// The tag list was a fourth: it declared --tag-list-bg on itself (#6241).
test('--tag-list-bg reaches a tag list from :root and from what is around it', async ({
  page,
}) => {
  await page.goto('/tag-list/')
  await page.waitForFunction(() => (window as any).xinjsui?.tosiTagList)
  const seen = await page.evaluate(() => {
    const { tosiTagList } = (window as any).xinjsui
    const { div } = (window as any).xinjs.elements
    const list = tosiTagList({ value: ['a'] })
    const host = div(list)
    document.body.append(host)
    const background = () => getComputedStyle(list).backgroundColor
    const root = document.documentElement
    root.style.setProperty('--tag-list-bg', 'rgb(1, 2, 3)')
    const fromRoot = background()
    host.style.setProperty('--tag-list-bg', 'rgb(4, 5, 6)')
    const fromAround = background()
    root.style.removeProperty('--tag-list-bg')
    host.remove()
    return { fromRoot, fromAround }
  })
  expect(seen).toEqual({
    fromRoot: 'rgb(1, 2, 3)',
    fromAround: 'rgb(4, 5, 6)',
  })
})
