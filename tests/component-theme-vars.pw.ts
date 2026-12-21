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
