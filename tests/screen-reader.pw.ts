import { test, expect } from './fixtures'

type Page = import('@playwright/test').Page

/*
What a screen reader is given for each control (#5919, #5921, #1446).

`component-a11y.pw.ts` runs axe, which reports a broken use of ARIA and says nothing about a
control with none: it passed a <tosi-segmented> that was plain text, a month whose days were
plain text, and tables whose every column header was named "Column Options". So this reads
Chrome's OWN accessibility tree, the one VoiceOver and NVDA are handed, and says what each
control must be. Playwright's `ariaSnapshot` works the names out itself and got the column
headers right where Chrome got them wrong, so it can't stand in.

Chromium only: no other engine gives its tree to a test.
*/
test.skip(
  ({ browserName }) => browserName !== 'chromium',
  'reads Chrome’s tree'
)

interface AXNode {
  role: string
  name: string
  value?: string
  description?: string
  props: Record<string, unknown>
  children: AXNode[]
}

/** The accessibility tree under `selector`, ignored nodes left out. */
async function tree(page: Page, selector = '#sr'): Promise<AXNode> {
  const cdp = await page.context().newCDPSession(page)
  const { root } = await cdp.send('DOM.getDocument', { depth: 0 })
  const { nodeId } = await cdp.send('DOM.querySelector', {
    nodeId: root.nodeId,
    selector,
  })
  const { node } = await cdp.send('DOM.describeNode', { nodeId })
  const { nodes } = await cdp.send('Accessibility.getFullAXTree', {})
  await cdp.detach()
  const byId = new Map(nodes.map((n) => [n.nodeId, n]))
  const read = (n: (typeof nodes)[number]): AXNode[] => {
    const children = (n.childIds ?? []).flatMap((id) => {
      const child = byId.get(id)
      return child ? read(child) : []
    })
    if (n.ignored) return children
    return [
      {
        role: String(n.role?.value ?? ''),
        name: String(n.name?.value ?? ''),
        value: n.value?.value as string | undefined,
        description: n.description?.value as string | undefined,
        props: Object.fromEntries(
          (n.properties ?? []).map((p) => [p.name, p.value.value])
        ),
        children,
      },
    ]
  }
  const start = nodes.find((n) => n.backendDOMNodeId === node.backendNodeId)!
  return { role: 'root', name: '', props: {}, children: read(start) }
}

const all = (node: AXNode, role?: string): AXNode[] =>
  node.children.flatMap((child) => [
    ...(!role || child.role === role ? [child] : []),
    ...all(child, role),
  ])
const names = (node: AXNode, role: string) => all(node, role).map((n) => n.name)

/** Build a fixture from the iife's globals: `ui`, `elements` and `host` are in scope. */
async function build(page: Page, code: string) {
  await page.evaluate((source) => {
    document.getElementById('sr')?.remove()
    const host = document.createElement('div')
    host.id = 'sr'
    // Above the doc site's own floating chrome.
    host.style.cssText =
      'position:fixed;inset:0;z-index:5000;background:#fff;color:#000;overflow:auto;padding:20px'
    document.body.append(host)
    new Function('ui', 'elements', 'host', source)(
      (window as any).xinjsui,
      (window as any).xinjs.elements,
      host
    )
  }, code)
  await page.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done))
      )
  )
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('tosijs-ui-tests-enabled', 'false')
  )
  // A page with no examples of its own to get in the way.
  await page.goto('/migrating/')
  await page.waitForFunction(() => !!(window as any).xinjsui?.tosiSelect)
})

test('an icon is decoration unless it is named', async ({ page }) => {
  await build(
    page,
    `const { button, div } = elements
     host.append(
       div(ui.icons.check(), 'beside text'),
       button({ title: 'close' }, ui.icons.x()),
       ui.icons.check({ 'aria-label': 'done' }),
       ui.svgIcon({ icon: 'star', title: 'favourite' })
     )`
  )
  const sr = await tree(page)
  expect(names(sr, 'image')).toEqual(['done', 'favourite'])
  expect(names(sr, 'button')).toEqual(['close'])
})

test.describe('segmented', () => {
  test('is a named group of radio buttons that say which is on', async ({
    page,
  }) => {
    await build(
      page,
      `host.append(ui.tosiSegmented({ choices: 'a=Alpha,b=Beta,c=Gamma', value: 'b' }, 'Pick one'))`
    )
    const read = async () => {
      const [group] = all(await tree(page), 'radiogroup')
      return {
        name: group?.name,
        choices: all(group, 'radio').map((r) => [r.name, r.props.checked]),
      }
    }
    expect(await read()).toEqual({
      name: 'Pick one',
      choices: [
        ['Alpha', 'false'],
        ['Beta', 'true'],
        ['Gamma', 'false'],
      ],
    })
    // One Tab stop, and the arrows move the choice, as radio buttons do.
    const radio = (name: string) => page.getByRole('radio', { name })
    await radio('Beta').focus()
    await page.keyboard.press('ArrowRight')
    await expect(radio('Gamma')).toBeFocused()
    expect((await read()).choices[2]).toEqual(['Gamma', 'true'])
    await page.keyboard.press('ArrowRight')
    await expect(radio('Alpha')).toBeFocused()
    expect(
      await page.evaluate(
        () => (document.querySelector('#sr tosi-segmented') as any).value
      )
    ).toBe('a')
    await radio('Beta').click()
    await expect(radio('Beta')).toBeChecked()
    expect(
      await page.evaluate(
        () =>
          [
            ...document
              .querySelector('#sr tosi-segmented')!
              .shadowRoot!.querySelectorAll('[role="radio"]'),
          ].filter((r) => (r as HTMLElement).tabIndex === 0).length
      )
    ).toBe(1)
  })

  test('several choices are checkboxes', async ({ page }) => {
    await build(
      page,
      `host.append(ui.tosiSegmented({ multiple: true, title: 'Toppings', choices: 'a=Ham,b=Olives', value: 'b' }))`
    )
    const sr = await tree(page)
    expect(names(sr, 'group')).toContain('Toppings')
    expect(all(sr, 'checkbox').map((c) => [c.name, c.props.checked])).toEqual([
      ['Ham', 'false'],
      ['Olives', 'true'],
    ])
    await page.getByRole('checkbox', { name: 'Ham' }).press('Space')
    await expect(page.getByRole('checkbox', { name: 'Ham' })).toBeChecked()
  })

  test('a renamed choice shows its new name, and keeps focus', async ({
    page,
  }) => {
    await build(
      page,
      `const s = ui.tosiSegmented({ title: 'List', value: 'a' })
       s.choices = [{ value: 'a', caption: 'Price list 1' }, { value: 'b', caption: 'Tickets' }]
       host.append(s)`
    )
    await page.getByRole('radio', { name: 'Price list 1' }).focus()
    await page.evaluate(() => {
      ;(document.querySelector('#sr tosi-segmented') as any).choices = [
        { value: 'a', caption: 'Café' },
        { value: 'b', caption: 'Tickets' },
      ]
    })
    await expect(page.getByRole('radio', { name: 'Café' })).toBeFocused()
    expect(names(await tree(page), 'radio')).toEqual(['Café', 'Tickets'])
  })

  test('the arrow keys reach “other” and move the caret in its field', async ({
    page,
  }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await build(
      page,
      `host.append(ui.tosiSegmented({ title: 'Status', choices: 'a,b', value: 'b', other: 'Other…', placeholder: 'please say' }))`
    )
    await page.getByRole('radio', { name: 'b' }).focus()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('radio', { name: 'Other…' })).toBeFocused()
    await page.keyboard.press('Tab')
    const field = page.getByRole('textbox', { name: 'please say' })
    await expect(field).toBeFocused()
    await field.fill('ab')
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.type('x')
    await expect(field).toHaveValue('axb')
    expect(errors).toEqual([])
  })
})

test('an open select is a named list that says which option is chosen', async ({
  page,
}) => {
  await build(
    page,
    `host.append(ui.tosiSelect({ title: 'Period', options: '7=7 days,30=30 days,,90=90 days', value: '30' }))`
  )
  const combo = page.getByRole('combobox', { name: 'Period' })
  await expect(combo).not.toHaveAttribute('aria-controls')
  await combo.click()
  await page.waitForSelector('tosi-float [role=listbox]')
  const id = await combo.getAttribute('aria-controls')
  expect(id).toBeTruthy()
  const sr = await tree(page, `[id="${id}"]`)
  expect(all(sr)[0]).toMatchObject({ role: 'listbox', name: 'Period' })
  expect(
    all(sr, 'option').map((o) => [o.name.trim(), o.props.selected])
  ).toEqual([
    ['7 days', false],
    ['30 days', true],
    ['90 days', false],
  ])
  // "false" on the others, not absent: absent means it can't be chosen.
  expect(
    await page.evaluate(() =>
      [...document.querySelectorAll('tosi-float [role=option]')].map((o) =>
        o.getAttribute('aria-selected')
      )
    )
  ).toEqual(['false', 'true', 'false'])
  await page.keyboard.press('Escape')
  await expect(combo).not.toHaveAttribute('aria-controls')
})

test('a menu says what is checked, what opens another, and whether it is open', async ({
  page,
}) => {
  await build(
    page,
    `host.append(ui.tosiMenu({ title: 'View', menuItems: [
       { caption: 'Rulers', checked: () => true, action() {} },
       { caption: 'Grid', checked: () => false, action() {} },
       null,
       { caption: 'Zoom', menuItems: [{ caption: 'In', action() {} }] },
     ] }, 'View'))`
  )
  const trigger = page.getByRole('button', { name: 'View' })
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  await trigger.click()
  await expect(trigger).toHaveAttribute('aria-expanded', 'true')
  const sr = await tree(page, 'tosi-float')
  expect(names(sr, 'menu')).toEqual(['View'])
  expect(
    all(sr, 'menuitemcheckbox').map((i) => [i.name.trim(), i.props.checked])
  ).toEqual([
    ['Rulers', 'true'],
    ['Grid', 'false'],
  ])
  expect(all(sr, 'menuitem').map((i) => i.props.hasPopup)).toEqual(['menu'])
  expect(all(sr, 'splitter').length + all(sr, 'separator').length).toBe(1)
  const zoom = page.getByRole('menuitem', { name: 'Zoom' })
  await zoom.focus()
  await page.keyboard.press('ArrowRight')
  await expect(zoom).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('menu', { name: 'Zoom' })).toBeVisible()
  await page.keyboard.press('ArrowLeft')
  await expect(zoom).toHaveAttribute('aria-expanded', 'false')
  await page.keyboard.press('Escape')
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
})

test('a rating is a named slider where the focus is', async ({ page }) => {
  await build(
    page,
    `const { label } = elements
     host.append(
       ui.tosiRating({ 'aria-label': 'Service', value: 3 }),
       label('Food', ui.tosiRating({ name: 'food' })),
       ui.tosiRating({ title: 'Average', value: 4.5, readonly: true })
     )`
  )
  const sr = await tree(page)
  expect(all(sr, 'slider').map((s) => [s.name, s.value])).toEqual([
    ['Service', 3],
    ['Food', 1],
  ])
  // Chrome's test protocol leaves `aria-valuetext` out, so this reads the attribute.
  await expect(page.getByRole('slider', { name: 'Food' })).toHaveAttribute(
    'aria-valuetext',
    'No rating'
  )
  expect(names(sr, 'image')).toEqual(['Average: 4.5 out of 5'])
  // The slider itself takes the focus; it was on an unnamed box inside it.
  const service = page.getByRole('slider', { name: 'Service' })
  await service.focus()
  await page.keyboard.press('ArrowRight')
  await expect(service).toHaveAttribute('aria-valuetext', '4 out of 5')
  await expect(service).toBeFocused()
  await page.keyboard.press('End')
  await expect(service).toHaveAttribute('aria-valuetext', '5 out of 5')
})

test('a month is a grid of dated days the arrow keys walk', async ({
  page,
}) => {
  await build(
    page,
    `host.append(ui.tosiMonth({ title: 'Arrival', month: 8, year: 2026, selectable: true, value: '2026-08-15' }))`
  )
  const sr = await tree(page)
  const [grid] = all(sr, 'grid')
  expect(grid.name).toBe('Arrival, August 2026')
  expect(names(grid, 'columnheader')).toEqual([
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ])
  expect(all(grid, 'row').length).toBe(7)
  const days = all(grid, 'gridcell')
  expect(days.length).toBe(42)
  expect(days.filter((d) => d.props.selected).map((d) => d.name)).toEqual([
    'Saturday, August 15, 2026',
  ])

  const day = (date: string) => page.locator(`#sr [title="${date}"]`)
  // One Tab stop: the chosen day.
  expect(
    await page
      .locator('#sr [role=gridcell][tabindex="0"]')
      .evaluateAll((cells) => cells.map((c) => (c as HTMLElement).title))
  ).toEqual(['2026-08-15'])
  await day('2026-08-15').focus()
  await page.keyboard.press('ArrowDown')
  await expect(day('2026-08-22')).toBeFocused()
  await page.keyboard.press('Home')
  await expect(day('2026-08-16')).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Enter')
  await expect(day('2026-08-15')).toHaveAttribute('aria-selected', 'false')
  // Walking off the month turns the page, says so, and keeps the focus on the day.
  await page.keyboard.press('PageDown')
  await expect(day('2026-09-15')).toBeFocused()
  await expect(page.locator('#sr tosi-month [aria-live]')).toHaveText(
    'September 2026'
  )
})

test('a month re-rendered while you are elsewhere leaves your focus alone', async ({
  page,
}) => {
  await build(
    page,
    `host.append(ui.tosiMonth({ month: 8, year: 2026, selectable: true }), elements.input({ id: 'after' }))`
  )
  await page.locator('#sr [title="2026-08-10"]').click()
  await expect(page.locator('#sr [title="2026-08-10"]')).toHaveAttribute(
    'aria-selected',
    'true'
  )
  await page.locator('#after').focus()
  await page.evaluate(() => {
    ;(document.querySelector('#sr tosi-month') as any).value = '2026-08-12'
  })
  await expect(page.locator('#sr [title="2026-08-12"]')).toHaveAttribute(
    'aria-selected',
    'true'
  )
  await expect(page.locator('#after')).toBeFocused()
})

test.describe('table', () => {
  test('is named, and its headers are named by their columns', async ({
    page,
  }) => {
    await build(
      page,
      `host.append(ui.tosiTable({
         title: 'People', style: { height: '200px' },
         array: [{ id: 1, name: 'Ada', ok: true }, { id: 2, name: 'Bob', ok: false }],
         columns: [{ prop: 'name', width: 160, sort: 'ascending' }, { prop: 'ok', name: 'Active', type: 'boolean', width: 120 }],
       }))`
    )
    await page.waitForSelector('#sr tosi-table .td')
    const sr = await tree(page)
    expect(names(sr, 'grid')).toEqual(['People'])
    expect(names(sr, 'columnheader')).toEqual(['name', 'Active'])
    // Each column's menu says which column it is for.
    expect(names(sr, 'button')).toEqual([
      'Column Options name',
      'Column Options Active',
    ])
    // Ticks and empty boxes, in words.
    expect(names(sr, 'gridcell')).toEqual(['Ada', 'Yes', 'Bob', 'No'])
  })

  test('an editable cell is a cell with a control in it', async ({ page }) => {
    await build(
      page,
      `host.append(ui.tosiTable({
         style: { height: '200px' }, editable: true,
         schema: { type: 'object', properties: { name: { type: 'string' }, ok: { type: 'boolean' }, role: { type: 'string', enum: ['admin', 'editor'] } } },
         array: [{ id: 1, name: 'Ada', ok: true, role: 'editor' }],
         columns: [{ prop: 'name', width: 160 }, { prop: 'ok', width: 120 }, { prop: 'role', width: 160 }],
       }))`
    )
    await page.waitForSelector('#sr .cell-editable')
    const sr = await tree(page)
    expect(all(sr, 'gridcell').length).toBe(3)
    expect(all(sr, 'textbox').map((t) => [t.name, t.value])).toEqual([
      ['name', 'Ada'],
    ])
    expect(all(sr, 'checkbox').map((c) => [c.name, c.props.checked])).toEqual([
      ['ok', 'true'],
    ])
    expect(all(sr, 'combobox').map((c) => [c.name, c.value])).toEqual([
      ['role', 'editor'],
    ])
    // Keyboard navigation still lands in the control, and an edit still commits.
    await page.getByRole('textbox', { name: 'name' }).focus()
    await page.keyboard.press('Tab')
    await expect(page.getByRole('checkbox', { name: 'ok' })).toBeFocused()
    await page.keyboard.press('Space')
    expect(
      await page.evaluate(
        () => (document.querySelector('#sr tosi-table') as any).array[0].ok
      )
    ).toBe(false)
  })
})

test('a rich text editor is a named text box with a toolbar that says what is on', async ({
  page,
}) => {
  await build(
    page,
    `host.append(ui.tosiRichText({ 'aria-label': 'Message', required: true, value: '<p><b>bold</b> plain</p>' }))`
  )
  const sr = await tree(page)
  const [box] = all(sr, 'textbox')
  expect(box).toMatchObject({
    name: 'Message',
    props: { multiline: true, required: true },
  })
  const [bar] = all(sr, 'toolbar')
  expect(bar.name).toBe('Formatting')
  const buttons = all(bar, 'button').map((b) => b.name)
  expect(new Set(buttons).size).toBe(buttons.length)
  expect(buttons).toContain('outdent')
  await page.evaluate(() => {
    const editor = document.querySelector('#sr tosi-rich-text')!
    getSelection()!.selectAllChildren(editor.querySelector('b')!)
  })
  await expect(page.getByRole('button', { name: 'bold' })).toHaveAttribute(
    'aria-pressed',
    'true'
  )
  await expect(page.getByRole('button', { name: 'italic' })).toHaveAttribute(
    'aria-pressed',
    'false'
  )
})

test('a dialog is named by its heading, and its message is read with it', async ({
  page,
}) => {
  await page.evaluate(() => {
    void (window as any).xinjsui.TosiDialog.confirm(
      'The request will be gone.',
      { title: 'Delete this request?' }
    )
  })
  await page.waitForSelector('tosi-dialog dialog[open]')
  const [dialog] = all(await tree(page, 'tosi-dialog dialog[open]'), 'dialog')
  expect(dialog).toMatchObject({
    name: 'Delete this request?',
    description: 'The request will be gone.',
  })
})

test.describe('tooltips', () => {
  test('converting a title keeps the control’s name or description', async ({
    page,
  }) => {
    await build(
      page,
      `const { button } = elements
       ui.initTooltips()
       host.append(
         button({ id: 'icon', title: 'Close' }, ui.icons.x()),
         button({ id: 'text', title: 'Saves your work' }, 'Save'),
         ui.tosiMenu({ id: 'menu', title: 'More actions', menuItems: [{ caption: 'a', action() {} }] }, ui.icons.moreVertical())
       )`
    )
    for (const id of ['icon', 'text', 'menu']) {
      await page.locator(`#${id}`).hover()
      await expect(page.locator(`#${id}`)).not.toHaveAttribute('title')
    }
    await page.evaluate(() =>
      (document.querySelector('#menu') as any).queueRender()
    )
    await page.waitForTimeout(100)
    const buttons = all(await tree(page), 'button')
    expect(buttons.map((b) => b.name)).toEqual([
      'Close',
      'Save',
      'More actions',
    ])
    expect(buttons[1].description).toBe('Saves your work')
  })

  test('a tooltip shows for keyboard focus, and is the description', async ({
    page,
  }) => {
    await build(
      page,
      `const { button, input } = elements
       ui.initTooltips()
       host.append(input({ id: 'first' }), button({ id: 'save', dataTooltip: '**Saves** your work' }, 'Save'))`
    )
    await page.locator('#first').focus()
    await page.keyboard.press('Tab')
    await expect(page.locator('#save')).toBeFocused()
    await expect(page.locator('.tosi-tooltip')).toHaveText('Saves your work')
    expect(all(await tree(page), 'button')[0].description).toBe(
      'Saves your work'
    )
    await page.keyboard.press('Escape')
    await expect(page.locator('.tosi-tooltip')).toHaveCount(0)
  })
})

test('a tag list is named, and removing a tag keeps your place', async ({
  page,
}) => {
  await build(
    page,
    `const { label } = elements
     host.append(label('Interests', ui.tosiTagList({ editable: true, value: 'art,music,sport', availableTags: 'art,music,sport,food' })))`
  )
  const sr = await tree(page)
  expect(names(sr, 'list')).toEqual(['Interests'])
  expect(names(sr, 'button')).toContain('Interests: Select tags from list')
  await page.getByRole('button', { name: 'Remove music' }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Remove sport' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Remove art' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(
    page.getByRole('button', { name: 'Select tags from list' })
  ).toBeFocused()
  // Its menu is a menu of checkable tags, and the button says so.
  await page.keyboard.press('Enter')
  await expect(
    page.getByRole('menuitemcheckbox', { name: 'food' })
  ).toBeVisible()
})

test('a colour field’s three controls say what they are for', async ({
  page,
}) => {
  await build(
    page,
    `host.append(ui.colorInput({ 'aria-label': 'Accent', value: '#ff0000' }))`
  )
  const sr = await tree(page)
  expect(names(sr, 'slider')).toEqual(['Accent, opacity'])
  expect(names(sr, 'textbox')).toEqual(['Accent, css color spec'])
})

test('password strength is announced, and describes the field', async ({
  page,
}) => {
  await build(
    page,
    `host.append(ui.tosiPasswordStrength(elements.input({ type: 'password', 'aria-label': 'Password' })))`
  )
  const field = page.getByRole('textbox', { name: 'Password' })
  await field.fill('abcdefgh')
  await expect(page.locator('#sr [role=status]')).toHaveText('very weak')
  expect(all(await tree(page), 'textbox')[0].description).toBe('very weak')
})

test('tab panels are named by their tabs, and only one tab is a Tab stop', async ({
  page,
}) => {
  await build(
    page,
    `const { div } = elements
     host.append(ui.tosiTabs({ 'aria-label': 'Report' }, div({ name: 'Overview' }, 'one'), div({ name: 'Details' }, 'two')))`
  )
  const sr = await tree(page)
  expect(names(sr, 'tablist')).toEqual(['Report'])
  expect(names(sr, 'tabpanel')).toEqual(['Overview'])
  await page.getByRole('tab', { name: 'Overview' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('tab', { name: 'Details' })).toBeFocused()
  await expect(page.locator('#sr [name=Details]')).toBeVisible()
  expect(names(await tree(page), 'tabpanel')).toEqual(['Details'])
  expect(
    await page
      .getByRole('tab')
      .evaluateAll((tabs) => tabs.map((t) => (t as HTMLElement).tabIndex))
  ).toEqual([-1, 0])
})

test('a carousel’s slides are numbered, and its dots say which is showing', async ({
  page,
}) => {
  await build(
    page,
    `const { div } = elements
     host.append(ui.tosiCarousel({ 'aria-label': 'Photos', dots: true, arrows: true, style: { width: '300px' } }, div('one'), div('two'), div('three', { 'aria-label': 'The beach' })))`
  )
  const sr = await tree(page)
  expect(names(sr, 'group').filter(Boolean)).toEqual(
    expect.arrayContaining(['1 out of 3', '2 out of 3', 'The beach'])
  )
  await expect(page.getByRole('button', { name: 'item 1' })).toHaveAttribute(
    'aria-current',
    'true'
  )
  await expect(
    page.getByRole('button', { name: 'item 2' })
  ).not.toHaveAttribute('aria-current')
})

test('a schema form ties each error to its field', async ({ page }) => {
  await build(
    page,
    `host.append(ui.tosiSchemaForm({
       schema: { type: 'object', required: ['name'], properties: { name: { type: 'string', minLength: 3 } } },
       value: { name: 'x' },
     }))`
  )
  const field = page.getByRole('textbox', { name: 'name' })
  await expect(field).toHaveAttribute('aria-invalid', 'true')
  const before = all(await tree(page), 'textbox')[0]
  expect(before.description).toBeTruthy()
  await field.fill('Ada')
  await expect(field).not.toHaveAttribute('aria-invalid')
  expect(all(await tree(page), 'textbox')[0].description ?? '').toBe('')
})

test('a field with a control of its own has no second, unnamed one', async ({
  page,
}) => {
  await build(
    page,
    `const f = document.createElement('tosi-field')
     f.setAttribute('caption', 'Country')
     f.append(ui.tosiSelect({ slot: 'input', options: 'fi=Finland,au=Australia', value: 'fi' }))
     host.append(f)`
  )
  const sr = await tree(page)
  expect(names(sr, 'textbox')).toEqual([])
  expect(names(sr, 'combobox')).toEqual(['Country'])
})

/*
Bugs met on the way, in the same controls.
*/
test('tabbing past an unrated rating leaves it unrated', async ({ page }) => {
  await build(
    page,
    `host.append(elements.input({ id: 'before' }), ui.tosiRating({ id: 'r' }), elements.input({ id: 'after' }))`
  )
  await page.locator('#before').focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(page.locator('#after')).toBeFocused()
  expect(
    await page.evaluate(() => (document.querySelector('#r') as any).value)
  ).toBe('')
})

test('a select closed by a scroll knows it is closed', async ({ page }) => {
  await build(
    page,
    `host.append(ui.tosiSelect({ title: 'Period', options: 'a,b,c', value: 'b' }), elements.div({ style: { height: '3000px' } }))`
  )
  const combo = page.locator('#sr tosi-select [part=button]')
  await combo.click()
  await expect(combo).toHaveAttribute('aria-expanded', 'true')
  await page.evaluate(() => document.querySelector('#sr')!.scrollBy(0, 5))
  await expect(page.locator('tosi-float [role=listbox]')).toHaveCount(0)
  await expect(combo).toHaveAttribute('aria-expanded', 'false')
  await combo.focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('tosi-float [role=listbox]')).toHaveCount(1)
})

test('a month picks the day clicked when the page has tooltips', async ({
  page,
}) => {
  await build(
    page,
    `ui.initTooltips()
     host.append(ui.tosiMonth({ month: 8, year: 2026, selectable: true }))`
  )
  const day = page.locator('#sr .date.in-month', { hasText: /^12$/ })
  await day.hover()
  await expect(day).not.toHaveAttribute('title')
  await day.click()
  expect(
    await page.evaluate(
      () => (document.querySelector('#sr tosi-month') as any).value
    )
  ).toBe('2026-08-12')
})

test('initTooltips called again listens once', async ({ page }) => {
  const added = await page.evaluate(() => {
    const { initTooltips } = (window as any).xinjsui
    initTooltips()
    let count = 0
    const add = document.addEventListener
    document.addEventListener = function (...args: any[]) {
      count++
      return add.apply(this, args as any)
    }
    initTooltips({ delay: 10 })
    document.addEventListener = add
    return count
  })
  expect(added).toBe(0)
})

/*
tosijs gives a form-associated element `tabindex="0"`, and each has a control inside with a Tab
stop of its own, so every one of ours was two stops, the first with no name and no keys.
*/
test('a form control is one Tab stop, and its focus goes to the control inside', async ({
  page,
}) => {
  await build(
    page,
    `const { label, input } = elements
     host.append(
       input({ id: 'start' }),
       ui.tosiSelect({ id: 'select', title: 'select', options: 'a,b' }),
       ui.tosiSelect({ id: 'editable', title: 'editable', editable: true, options: 'a,b' }),
       ui.tosiRating({ id: 'rating', title: 'rating' }),
       ui.tosiSegmented({ id: 'segmented', title: 'segmented', choices: 'a,b', value: 'b' }),
       ui.tosiTagList({ id: 'tags', title: 'tags', editable: true, availableTags: 'a,b' }),
       ui.tosiRichText({ id: 'rich', title: 'rich', widgets: 'none' }),
       ui.tosiOtp({ id: 'otp', label: 'otp' }),
       ui.tosiMonth({ id: 'month', title: 'month', month: 8, year: 2026, disabled: false }),
     )`
  )
  const focused = () =>
    page.evaluate(() => {
      let el = document.activeElement
      while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement
      const host =
        el?.closest('[id]:not(input)')?.id ||
        ((el?.getRootNode() as ShadowRoot).host?.id ?? '')
      return `${host} ${el?.getAttribute('role') ?? el?.localName}`
    })
  await page.locator('#start').focus()
  const stops: string[] = []
  for (let i = 0; i < 7; i++) {
    await page.keyboard.press('Tab')
    stops.push(await focused())
  }
  expect(stops).toEqual([
    'select combobox',
    'editable combobox',
    'rating slider',
    'segmented radio',
    'tags button',
    'rich textbox',
    'otp input',
  ])
  // focus(), which is also what the browser calls on a field that fails validation.
  for (const [id, role] of [
    ['select', 'combobox'],
    ['editable', 'combobox'],
    ['rating', 'slider'],
    ['segmented', 'radio'],
    ['tags', 'button'],
    ['rich', 'textbox'],
    ['otp', 'input'],
    ['month', 'gridcell'],
  ]) {
    await page.evaluate((id) => {
      ;(document.activeElement as HTMLElement).blur()
      ;(document.getElementById(id) as HTMLElement).focus()
    }, id)
    expect(await focused()).toBe(`${id} ${role}`)
  }
})

test('a required control that is empty takes the focus when its form is submitted', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await build(
    page,
    `const { form, button } = elements
     host.append(form(
       ui.tosiSelect({ name: 'period', title: 'Period', options: 'a,b', required: true }),
       button({ type: 'submit' }, 'Send')
     ))`
  )
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByRole('combobox', { name: 'Period' })).toBeFocused()
  expect(errors).toEqual([])
})
