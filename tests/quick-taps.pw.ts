import { test, expect } from './fixtures'

/*
Two quick taps on a control are two taps (#6291). On a phone whose page has been zoomed (a pinch,
or Safari's own zoom to a small field) they were a double-tap: the page zoomed, and the second tap
never arrived. `touch-action: manipulation` is what says so, on the control or on an ancestor.

Measured with real pairs of taps in Safari on a simulated iPhone; no engine here sends those, so
this holds the cause.
*/
test('controls made to be tapped again and again do not zoom the page', async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem('tosijs-ui-tests-enabled', 'false')
  )
  await page.goto('/')
  const zooms = await page.evaluate(async () => {
    const { elements } = (window as any).xinjs
    const ui = (window as any).xinjsui
    const schema = {
      type: 'object',
      properties: {
        list: { type: 'array', items: { type: 'string' } },
        on: { type: 'boolean' },
      },
    }
    const array = [{ n: 1 }, { n: 2 }]
    const made: [HTMLElement, string][] = [
      [elements.button('a page’s own, on a doc site'), ''],
      [
        ui.tosiCarousel({ arrows: true }, elements.p(1), elements.p(2)),
        'button',
      ],
      [ui.tosiMonth({ selectable: true }), '[part=next]'],
      [ui.tosiMonth({ selectable: true }), '.date'],
      [ui.tosiRating({ value: 2 }), 'svg'],
      [ui.tosiTag({ caption: 'a tag', removeable: true }), '[part=remove]'],
      [ui.tosiSegmented({ choices: 'a, b, c' }), '.option'],
      [
        ui.tosiTabs(
          elements.div({ name: 'one' }),
          elements.div({ name: 'two' })
        ),
        '[role=tab]',
      ],
      [ui.tosiTable({ array, columns: [{ prop: 'n', width: 90 }] }), '.th'],
      [ui.tosiTable({ array, columns: [{ prop: 'n', width: 90 }] }), '.td'],
      [ui.tosiSelect({ options: 'a,b' }), 'button'],
      [
        ui.tosiSchemaForm({ schema, value: { list: ['a'], on: true } }),
        'button',
      ],
      [
        ui.tosiSchemaForm({ schema, value: { list: ['a'], on: true } }),
        '[type=checkbox]',
      ],
      [ui.tosiRichText({ widgets: 'default' }), '[part=toolbar] *'],
      [ui.tosiMenu({ menuItems: [] }, 'menu'), 'button'],
    ]
    const find = (root: ParentNode, selector: string): Element | null => {
      const hit = root.querySelector(selector)
      if (hit) return hit
      for (const el of root.querySelectorAll('*')) {
        const inner = el.shadowRoot && find(el.shadowRoot, selector)
        if (inner) return inner
      }
      return null
    }
    const wrong: string[] = []
    for (const [el, selector] of made) {
      const at = document.createElement('div')
      at.style.cssText = 'height: 300px; width: 380px'
      at.append(el)
      document.body.append(at)
      const name = `${el.localName} ${selector}`
      const target = () => (selector ? find(at, selector) : el)
      for (let tries = 0; !target() && tries < 40; tries++)
        await new Promise((resolve) => setTimeout(resolve, 50))
      if (!target()) wrong.push(`${name}: not there`)
      // Not through a shadow root: Safari's count ends there.
      let held = false
      for (let node = target(); node; node = node.parentElement)
        held ||= getComputedStyle(node).touchAction !== 'auto'
      if (!held) wrong.push(name)
      at.remove()
    }
    return wrong
  })
  expect(zooms).toEqual([])
})
