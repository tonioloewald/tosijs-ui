import { test, expect } from './fixtures'

/*
`<tosi-crud>` edits must survive a render.

The regression this guards against destroyed data with no user action at all: `showSelected()`
compared `form.value !== _selected`, and `setByPath` is immutable, so after the first keystroke
that comparison was permanently true and every render wrote the record as loaded back over the
edit. `save()` then posted the unedited record.

The doc test missed it because it awaited `save()` in the same synchronous stretch as the
edit — no frame ever elapsed. **A frame is the whole test**, which is why these live here,
where inserting real frames and real store latency is natural.
*/

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('tosijs-ui-tests-enabled', 'false')
  )
  await page.goto('/crud/')
  await page.waitForFunction(
    () => (document.querySelector('tosi-crud') as any)?.rows?.length
  )
})

test('an unsaved edit survives the frames after it', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const crud = document.querySelector('tosi-crud') as any
    await crud.whenIdle()
    crud.select(crud.rows[1])
    await crud.whenIdle()
    const name = crud.form.querySelector(
      '[data-path="name"]'
    ) as HTMLInputElement
    name.value = 'EDITED'
    name.dispatchEvent(new Event('input', { bubbles: true }))
    const immediately = crud.value.name
    for (let i = 0; i < 3; i++) {
      await new Promise((r) => requestAnimationFrame(r))
    }
    return {
      immediately,
      afterFrames: crud.value.name,
      inputShows: name.value,
    }
  })
  expect(result.immediately).toBe('EDITED')
  expect(result.afterFrames).toBe('EDITED')
  // …and the input the user is typing in was not rewritten underneath them.
  expect(result.inputShows).toBe('EDITED')
})

test('an edit survives an unrelated re-render, and save sends it', async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const crud = document.querySelector('tosi-crud') as any
    await crud.whenIdle()
    crud.select(crud.rows[1])
    await crud.whenIdle()
    const name = crud.form.querySelector(
      '[data-path="name"]'
    ) as HTMLInputElement
    name.value = 'Grace B. Hopper'
    name.dispatchEvent(new Event('input', { bubbles: true }))

    // Anything that renders the component: typing in the search box does, and so does a
    // bare render() — both used to revert the edit.
    crud.render()
    await new Promise((r) => requestAnimationFrame(r))
    const beforeSave = crud.value.name

    await crud.save()
    await crud.whenIdle()
    const stored = crud.rows.find((r: any) => r.id === 2)?.name
    return { beforeSave, stored }
  })
  expect(result.beforeSave).toBe('Grace B. Hopper')
  // The store received the EDITED record, not the one that was loaded.
  expect(result.stored).toBe('Grace B. Hopper')
})

test('selecting a different record does load it', async ({ page }) => {
  // The guard must not overcorrect: a real selection change still replaces the form.
  const result = await page.evaluate(async () => {
    const crud = document.querySelector('tosi-crud') as any
    await crud.whenIdle()
    crud.select(crud.rows[0])
    await crud.whenIdle()
    const first = crud.value.name
    crud.select(crud.rows[2])
    await crud.whenIdle()
    return { first, second: crud.value.name }
  })
  expect(result.first).toBe('Ada Lovelace')
  expect(result.second).toBe('Katherine Johnson')
})

/*
The destructive paths. These executed in NO lane before the 1.11.0 review, and that gap was
hiding two real defects: `createNew()` followed by `remove()` sent `store.delete({})` — for a
REST adapter, `DELETE /records/undefined` — and the Delete button's `void this.remove()`
raised an unhandled rejection on a rejecting store, on top of the error the component had
already reported properly.
*/

test('a record with no id is not deletable — by button OR by method', async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const crud = document.querySelector('tosi-crud') as any
    await crud.whenIdle()
    const deletes: unknown[] = []
    const inner = crud.store.delete.bind(crud.store)
    crud.store = {
      ...crud.store,
      delete: async (record: any) => {
        deletes.push(record)
        return inner(record)
      },
    }
    await crud.whenIdle()

    crud.createNew()
    await crud.whenIdle()
    const buttonDisabled = (
      crud.querySelector('.crud-delete') as HTMLButtonElement
    ).disabled
    // The API must enforce the same rule the button shows — a guard the UI enforces and the
    // method does not is not a guard.
    await crud.deleteRecord()
    return { buttonDisabled, deleteCalls: deletes.length }
  })
  expect(result.buttonDisabled).toBe(true)
  expect(result.deleteCalls).toBe(0)
})

test('deleting a real record removes it and clears the selection', async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const crud = document.querySelector('tosi-crud') as any
    await crud.whenIdle()
    const before = crud.rows.length
    crud.select(crud.rows[2])
    await crud.whenIdle()
    await crud.deleteRecord()
    await crud.whenIdle()
    return {
      before,
      after: crud.rows.length,
      selection: crud.value,
      hash: location.hash,
    }
  })
  expect(result.after).toBe(result.before - 1)
  expect(result.selection).toBe(null)
  // The id must leave the URL too, or a reload reopens a record that is gone.
  expect(result.hash).not.toContain('people.id=')
})

test('a failing delete is reported, and raises no unhandled rejection', async ({
  page,
}) => {
  const unhandled: string[] = []
  page.on('pageerror', (e) => unhandled.push(String(e)))
  const result = await page.evaluate(async () => {
    const crud = document.querySelector('tosi-crud') as any
    await crud.whenIdle()
    crud.store = {
      ...crud.store,
      delete: async () => {
        throw new Error('the server said no')
      },
    }
    await crud.whenIdle()
    crud.select(crud.rows[0])
    await crud.whenIdle()

    let sawEvent = false
    crud.addEventListener('error', () => (sawEvent = true), { once: true })
    // Through the BUTTON, which is the path that used to leak the rejection.
    ;(crud.querySelector('.crud-delete') as HTMLButtonElement).click()
    await new Promise((r) => setTimeout(r, 100))
    await crud.whenIdle()
    return {
      sawEvent,
      status: (crud.querySelector('.crud-status') as HTMLElement).textContent,
      stillThere: crud.rows.length,
    }
  })
  expect(result.sawEvent).toBe(true)
  expect(result.status).toBe('the server said no')
  // Nothing was removed on a failed delete.
  expect(result.stillThere).toBeGreaterThan(0)
  expect(unhandled).toEqual([])
})

test('createNew starts a blank record that saves as a new one', async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const crud = document.querySelector('tosi-crud') as any
    await crud.whenIdle()
    const before = crud.rows.length
    crud.createNew()
    await crud.whenIdle()
    const name = crud.form.querySelector(
      '[data-path="name"]'
    ) as HTMLInputElement
    name.value = 'Barbara Liskov'
    name.dispatchEvent(new Event('input', { bubbles: true }))
    await crud.save()
    await crud.whenIdle()
    return {
      before,
      after: crud.rows.length,
      added: crud.rows.some((r: any) => r.name === 'Barbara Liskov'),
      gotAnId: crud.value?.id !== undefined,
    }
  })
  expect(result.after).toBe(result.before + 1)
  expect(result.added).toBe(true)
  // The store's answer wins: it assigned the id.
  expect(result.gotAnId).toBe(true)
})

test('the table highlights whatever the form is editing — including a deep link', async ({
  page,
}) => {
  // "A link you can send someone" produced a list that did not show where you were: the
  // record opened and nothing was highlighted.
  const result = await page.evaluate(async () => {
    const crud = document.querySelector('tosi-crud') as any
    await crud.whenIdle()
    crud.select(crud.rows[0])
    await crud.whenIdle()
    const first = crud.table.selectedRows.map((r: any) => r.name)
    crud.select(crud.rows[2])
    await crud.whenIdle()
    return { first, second: crud.table.selectedRows.map((r: any) => r.name) }
  })
  expect(result.first).toEqual(['Ada Lovelace'])
  // The previous row must not stay highlighted alongside it.
  expect(result.second).toEqual(['Katherine Johnson'])
})

test('Back leaves the record, and says so', async ({ page }) => {
  /*
  Wait for the element before touching it.

  This read `document.querySelector('tosi-crud')` and used the result immediately, which fails as
  `crud is null` when the page has not finished hydrating — about one full run in six under the
  parallel lane, 4/4 clean in isolation. The null then surfaces from inside `page.evaluate`, so
  the error names a property access rather than the missing wait, and reads like a component
  fault.
  */
  await page.waitForFunction(
    () => !!(document.querySelector('tosi-crud') as any)?.whenIdle,
    undefined,
    { timeout: 15_000 }
  )
  const result = await page.evaluate(async () => {
    const crud = document.querySelector('tosi-crud') as any
    await crud.whenIdle()
    crud.select(crud.rows[1])
    await crud.whenIdle()
    return { opened: crud.value?.name, hash: location.hash }
  })
  expect(result.opened).toBe('Grace Hopper')
  expect(result.hash).toContain('people.id=2')

  await page.goBack()
  // Wait for the URL to actually settle, then for the component to react. `goBack()` resolves
  // on navigation, not on the popstate listeners having run and a render having happened —
  // assuming otherwise passed in isolation and failed about one full run in six.
  await page.waitForFunction(() => !location.hash.includes('people.id='))
  // Same reason as above: popstate can land before the element is back.
  await page.waitForFunction(
    () => !!document.querySelector('tosi-crud')?.querySelector('.crud-detail'),
    undefined,
    { timeout: 15_000 }
  )
  const after = await page.evaluate(async () => {
    const crud = document.querySelector('tosi-crud') as any
    // Poll for the CONDITION being asserted, not a proxy for it. Waiting on `crud.value`
    // and then reading `detail.hidden` assumes the two settle in the same frame; they do not
    // always, and the assertion that mattered was the one not being waited for.
    const detail = crud.querySelector('.crud-detail') as HTMLElement
    for (let i = 0; i < 200 && !(crud.value === null && detail.hidden); i++) {
      await new Promise((r) => requestAnimationFrame(r))
    }
    return {
      value: crud.value,
      detailHidden: (crud.querySelector('.crud-detail') as HTMLElement).hidden,
      hash: location.hash,
    }
  })
  // The detail pane used to stay open with the record loaded while the hash was clean — so
  // reloading that same URL showed something different from what was on screen.
  expect(after.hash).not.toContain('people.id=')
  expect(after.value).toBe(null)
  expect(after.detailHidden).toBe(true)
})

test('typing in the form does not tear down the table', async ({ page }) => {
  /*
  `TosiTable.set array` always queues a render and `render()` starts with
  `textContent = ''`, so crud's unconditional `table.array = this._rows` rebuilt the entire
  table on every form keystroke — and crud queues a render on every form `change`, every
  hashState notification and every pending transition. The search debounce protects the
  network, not the DOM. Element identity is the cheapest way to see it.
  */
  const survived = await page.evaluate(async () => {
    const crud = document.querySelector('tosi-crud') as any
    await crud.whenIdle()
    crud.select(crud.rows[0])
    await crud.whenIdle()
    /*
    Wait for a cell to EXIST before capturing it.

    Rows are list-bound and stamp on their own schedule; on WebKit this captured `null` and
    then compared it to a real element, reporting a teardown that never happened. The
    component was measured at 0 table renders on both engines — the test was the thing that
    was wrong, and it only showed up on the slower engine.
    */
    for (let i = 0; i < 200 && !crud.table.querySelector('.td'); i++) {
      await new Promise((r) => requestAnimationFrame(r))
    }
    const cell = crud.table.querySelector('.td')
    if (!cell) throw new Error('no cells stamped')
    const name = crud.form.querySelector(
      '[data-path="name"]'
    ) as HTMLInputElement
    for (const ch of ['a', 'b', 'c', 'd']) {
      name.value += ch
      name.dispatchEvent(new Event('input', { bubbles: true }))
      await new Promise((r) => requestAnimationFrame(r))
    }
    return crud.table.querySelector('.td') === cell
  })
  expect(survived).toBe(true)
})

test('a search the URL brings, by a link or Back, becomes the search (#5411)', async ({
  page,
}) => {
  const seen = await page.evaluate(async () => {
    const crud = document.querySelector('tosi-crud') as any
    await crud.whenIdle()
    const box = crud.querySelector('.crud-search') as HTMLInputElement
    const settle = async () => {
      await new Promise((r) => setTimeout(r, 150))
      await crud.whenIdle()
    }
    crud.search = 'zz-first'
    await settle()
    // a link to another search: a new history entry
    location.hash = `#?${crud.hashNamespace}.q=zz-second`
    await settle()
    const afterLink = [crud.search, box.value]
    history.back()
    await settle()
    return { afterLink, afterBack: [crud.search, box.value] }
  })
  expect(seen.afterLink).toEqual(['zz-second', 'zz-second'])
  expect(seen.afterBack).toEqual(['zz-first', 'zz-first'])
})

test('typing writes the URL once, not once per keystroke', async ({ page }) => {
  /*
  `history.replaceState` used to run as the FIRST statement of the input handler. WebKit
  throws `SecurityError` past ~100 calls in 10s — a held key clearing a long search term
  reaches that in seconds — and because the throw preceded the `setTimeout`, no query was
  scheduled either: search silently stopped working, with an uncaught error.
  */
  const calls = await page.evaluate(async () => {
    const crud = document.querySelector('tosi-crud') as any
    await crud.whenIdle()
    let n = 0
    const real = history.replaceState.bind(history)
    history.replaceState = (...args: any[]) => {
      n++
      return (real as any)(...args)
    }
    const box = crud.querySelector('.crud-search') as HTMLInputElement
    for (const ch of 'widget') {
      box.value += ch
      box.dispatchEvent(new Event('input', { bubbles: true }))
    }
    await new Promise((r) => setTimeout(r, 400))
    await crud.whenIdle()
    history.replaceState = real
    return { n, search: crud.search }
  })
  // Six keystrokes, one URL write.
  expect(calls.n).toBeLessThanOrEqual(2)
  expect(calls.search).toBe('widget')
})

/*
The examples as a reader meets them, in the doc page's preview (the maintainer, 2026-10-21:
"they don't render or work properly in the default preview rect… New doesn't work… no way to
close the detail views").
*/
const crudAt = (page: any, i: number) => page.locator('tosi-crud').nth(i)

test('in the preview an open record replaces the list, and Close brings the list back', async ({
  page,
}) => {
  const crud = crudAt(page, 0)
  await expect(crud).toHaveClass(/-narrow/)
  await crud.locator('tosi-table').getByText('Grace Hopper').click()
  await expect(crud.locator('.crud-detail')).toBeVisible()
  await expect(crud.locator('tosi-table')).toBeHidden()
  // The search and the count go with the list they belong to.
  await expect(crud.locator('.crud-search')).toBeHidden()
  await expect(crud.locator('.crud-status')).toBeHidden()
  await expect(crud.locator('.crud-new')).toBeVisible()
  // A long form scrolls above Save and Close rather than running under them.
  const overlap = await crud.evaluate(
    (el: Element) =>
      el.querySelector('tosi-schema-form')!.getBoundingClientRect().bottom -
      el.querySelector('.crud-actions')!.getBoundingClientRect().top
  )
  expect(overlap).toBeLessThanOrEqual(0)
  // the record fits the preview: nothing spills out of the component
  const preview = (await crud.evaluate((el: Element) =>
    el.parentElement!.getBoundingClientRect().toJSON()
  )) as DOMRect
  const box = (await crud.boundingBox())!
  expect(box.y + box.height).toBeLessThanOrEqual(preview.y + preview.height + 1)
  await crud.locator('.crud-close').click()
  await expect(crud.locator('.crud-detail')).toBeHidden()
  await expect(crud.locator('tosi-table')).toBeVisible()
  await expect(crud.locator('.crud-search')).toBeVisible()
  await expect(crud.locator('.crud-status')).toBeVisible()
})

test('a store that can only list shows no New, Save or Delete', async ({
  page,
}) => {
  const crud = crudAt(page, 1)
  await expect(crud.locator('.crud-new')).toBeHidden()
  await expect(crud.locator('.crud-save')).toBeHidden()
  await expect(crud.locator('.crud-delete')).toBeHidden()
})

test('New with a schema adds a record that can be saved', async ({ page }) => {
  const crud = crudAt(page, 2)
  await crud.locator('.crud-new').click()
  const sku = crud.locator('tosi-schema-form [data-path="sku"]')
  await sku.fill('N-1')
  await crud.locator('.crud-save').click()
  // The saved record stays open (in the preview it replaces the list); Close shows the list.
  await expect(crud.locator('.crud-status')).toHaveText('3 records')
  await crud.locator('.crud-close').click()
  await expect(crud.locator('tosi-table').getByText('N-1')).toBeVisible()
})

test('without a schema the list shows its columns, and New offers the rows’ fields', async ({
  page,
}) => {
  const crud = crudAt(page, 3)
  await expect(crud.locator('tosi-table').getByText('alphabet')).toBeVisible()
  await crud.locator('.crud-new').click()
  await expect(
    crud.locator('tosi-schema-form [data-path="name"]')
  ).toBeVisible()
  await expect(crud.locator('tosi-schema-form [data-path="id"]')).toHaveCount(0)
})

/*
#5686: iOS draws no ✕ in a search field (Firefox none anywhere), so the box has its own clear
button, shown while there is something to clear, and Escape clears too. Clearing searches at
once and takes the term out of the URL.
*/
test('the search has a clear button and Escape clears it', async ({ page }) => {
  const crud = crudAt(page, 0)
  const box = crud.locator('.crud-search')
  const clear = crud.getByRole('button', { name: 'Clear search' })
  const status = crud.locator('.crud-status')
  await expect(status).toHaveText(/records/)
  const all = await status.textContent()
  await expect(clear).toBeHidden()

  await box.click()
  await page.keyboard.type('grace')
  await expect(clear).toBeVisible()
  await expect(status).not.toHaveText(all!)
  // The button sits inside the field's box, at its end.
  const [field, button] = [
    (await box.boundingBox())!,
    (await clear.boundingBox())!,
  ]
  expect(button.x + button.width).toBeLessThanOrEqual(field.x + field.width + 1)
  expect(button.x).toBeGreaterThan(field.x + field.width / 2)

  await clear.click()
  await expect(box).toHaveValue('')
  await expect(box).toBeFocused()
  await expect(clear).toBeHidden()
  await expect(status).toHaveText(all!)
  await expect
    .poll(() => page.evaluate(() => location.hash))
    .not.toContain('q=grace')

  await page.keyboard.type('ada')
  await expect(status).not.toHaveText(all!)
  await page.keyboard.press('Escape')
  await expect(box).toHaveValue('')
  await expect(status).toHaveText(all!)
})

/*
#5602: an edited record offers Discard and Save, and leaving it any other way asks Cancel or Save
(the owner, on an app's Profile: "it's not clear you need to click save. If you tab away with
unsaved changes perhaps a save / discard is in order. And if you haven't provided the minimum
info maybe say that too."; of Close plus a Cancel / Discard / Save question: "two jobs with three
buttons"; then: "the options for leaving should be save and cancel. Cancel lets you finish
editing or discard or delete"). Save is enabled only once there is something to save. A wide crud
of its own, so the list and the record sit side by side and a row can be clicked with a record
open.
*/
async function unsavedCrud(page: any, attrs = '') {
  await page.evaluate((attrs: string) => {
    const { tosiCrud } = (window as any).xinjsui
    let records = [
      { id: 1, name: 'Ada', role: 'admin' },
      { id: 2, name: 'Grace', role: 'admin' },
      { id: 3, name: 'Katherine', role: 'editor' },
    ]
    ;(window as any).unsavedRecords = () => records
    const holder = document.createElement('div')
    holder.style.cssText =
      'position:fixed;inset:0;z-index:5000;background:white;padding:10px'
    const crud = tosiCrud({
      id: 'unsaved',
      hashNamespace: 'unsaved',
      schema: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          // `required` only asks that the key exist; an emptied field leaves ''.
          name: { type: 'string', minLength: 1 },
          role: { type: 'string' },
        },
        required: ['name'],
      },
      store: {
        async list() {
          return records
        },
        async save(record: any) {
          records = records.map((r) => (r.id === record.id ? record : r))
          return record
        },
      },
    })
    if (attrs) crud.setAttribute(attrs, '')
    holder.append(crud)
    document.body.append(holder)
  }, attrs)
  const crud = page.locator('#unsaved')
  await expect(crud.locator('tosi-table').getByText('Grace')).toBeVisible()
  return crud
}

const unsavedDialog = (page: any) => page.locator('tosi-dialog.crud-unsaved')
const stay = async (
  page: any,
  how: 'Cancel' | 'Escape' | 'outside' = 'Cancel'
) => {
  const buttons = unsavedDialog(page).getByRole('button')
  await expect(buttons).toHaveText(['Cancel', 'Save'])
  if (how === 'Cancel') await buttons.first().click()
  else if (how === 'Escape') await page.keyboard.press('Escape')
  else await page.mouse.click(5, 5)
  await expect(unsavedDialog(page)).toHaveCount(0)
}

test('an edited record offers Discard and Save; Discard drops the edits without asking', async ({
  page,
}) => {
  const crud = await unsavedCrud(page)
  const row = (name: string) => crud.locator('tosi-table').getByText(name)
  await row('Ada').click()
  const name = crud.locator('tosi-schema-form [data-path="name"]')
  const buttons = crud.locator('.crud-actions button:visible')
  const save = crud.locator('.crud-save')
  const stored = (i: number) =>
    page.evaluate((i) => (window as any).unsavedRecords()[i].name, i)
  await expect(name).toHaveValue('Ada')
  await expect(buttons).toHaveText(['Close', 'Save'])
  await expect(save).toBeDisabled()
  await name.fill('Ada L')
  await expect(buttons).toHaveText(['Discard', 'Save'])
  await expect(save).toBeEnabled()
  await expect(crud).toHaveClass(/-dirty/)
  // Typed back to what it was: nothing to save or to discard.
  await name.fill('Ada')
  await expect(buttons).toHaveText(['Close', 'Save'])
  await expect(save).toBeDisabled()

  // Saved, the record stays open and Close is Close again.
  await name.fill('Ada L')
  await save.click()
  await expect(buttons).toHaveText(['Close', 'Save'])
  expect(await stored(0)).toBe('Ada L')
  await crud.locator('.crud-close').click()
  await expect(crud.locator('.crud-detail')).toBeHidden()

  // Discard goes back to the list, and opening the record again shows it as it was.
  await row('Grace').click()
  await name.fill('Grace H')
  await crud.getByRole('button', { name: 'Discard' }).click()
  await expect(crud.locator('.crud-detail')).toBeHidden()
  await expect(unsavedDialog(page)).toHaveCount(0)
  expect(await stored(1)).toBe('Grace')
  await row('Grace').click()
  await expect(crud.locator('.crud-detail')).toBeVisible()
  await expect(name).toHaveValue('Grace')
  await expect(buttons).toHaveText(['Close', 'Save'])
})

test('Discard waits for a save on its way, so the reply can’t reopen the record', async ({
  page,
}) => {
  const crud = await unsavedCrud(page)
  await crud.evaluate((el: any) => {
    const save = el.store.save
    el.store.save = async (record: any) => {
      await new Promise((r) => ((window as any).letSaveThrough = r))
      return save(record)
    }
  })
  await crud.locator('tosi-table').getByText('Ada').click()
  await crud.locator('tosi-schema-form [data-path="name"]').fill('Ada L')
  await crud.locator('.crud-save').click()
  await expect(crud.locator('.crud-close')).toBeDisabled()
  await page.evaluate(() => (window as any).letSaveThrough())
  await expect(crud.locator('.crud-close')).toBeEnabled()
  await expect(crud.locator('.crud-close')).toHaveText('Close')
})

test('what is typed while a record is saving is kept, and a late reply reopens nothing', async ({
  page,
}) => {
  const crud = await unsavedCrud(page)
  await crud.evaluate((el: any) => {
    const { save } = el.store
    el.store.save = async (record: any) => {
      await new Promise((r) => ((window as any).letSaveThrough = r))
      // As a server does: a field of its own in the reply.
      return save({ ...record, role: 'checked' })
    }
  })
  const row = (name: string) => crud.locator('tosi-table').getByText(name)
  const name = crud.locator('tosi-schema-form [data-path="name"]')
  const save = crud.locator('.crud-save')
  const reply = () => page.evaluate(() => (window as any).letSaveThrough())
  await row('Ada').click()
  await name.fill('Ada L')
  await save.click()
  await expect(save).toBeDisabled()
  await name.fill('Ada Lovelace')
  await reply()
  await expect(save).toBeEnabled()
  await expect(name).toHaveValue('Ada Lovelace')
  expect(await crud.evaluate((el: any) => el.value)).toEqual({
    id: 1,
    name: 'Ada Lovelace',
    role: 'checked',
  })

  // Left for another record while it saves: the reply doesn't bring it back.
  await save.click()
  await crud.evaluate((el: any) => el.select(el.rows[1]))
  await expect(name).toHaveValue('Grace')
  await reply()
  await expect(row('Ada Lovelace')).toBeVisible()
  await expect(name).toHaveValue('Grace')
  expect(await page.evaluate(() => location.hash)).toContain('unsaved.id=2')
})

test('a Close button the app captioned says Discard while there are edits, and gets its caption back', async ({
  page,
}) => {
  const crud = await unsavedCrud(page)
  const row = (name: string) => crud.locator('tosi-table').getByText(name)
  const name = crud.locator('tosi-schema-form [data-path="name"]')
  const close = crud.locator('.crud-close')
  await crud.evaluate((el: any) => {
    const mark = document.createElement('b')
    mark.textContent = '‹'
    el.parts.closeButton.replaceChildren(mark, ' Back to the list')
  })
  await row('Ada').click()
  await expect(name).toHaveValue('Ada')
  await expect(close).toHaveText('‹ Back to the list')
  // The question has no Discard, so without one here these edits could never be dropped.
  await name.fill('Ada L')
  await expect(close).toHaveText('Discard')
  await name.fill('Ada')
  await expect(close).toHaveText('‹ Back to the list')
  await expect(close.locator('b')).toHaveCount(1)
  await name.fill('Ada L')
  await close.click()
  await expect(crud.locator('.crud-detail')).toBeHidden()
  await expect(unsavedDialog(page)).toHaveCount(0)
  await row('Ada').click()
  await expect(name).toHaveValue('Ada')
  await expect(close).toHaveText('‹ Back to the list')

  // Captioned again while it says Discard: the new caption is the one that comes back.
  await name.fill('Ada L')
  await expect(close).toHaveText('Discard')
  await crud.evaluate((el: any) => {
    el.parts.closeButton.textContent = 'Zurück'
    el.queueRender()
  })
  await expect(close).toHaveText('Discard')
  await name.fill('Ada')
  await expect(close).toHaveText('Zurück')
})

test('another row, New or Back with edits asks; staying keeps the record, the row and the URL', async ({
  page,
}) => {
  const crud = await unsavedCrud(page)
  const table = crud.locator('tosi-table')
  const name = crud.locator('tosi-schema-form [data-path="name"]')
  const dialog = unsavedDialog(page)
  await table.getByText('Ada').click()
  await name.fill('Ada L')

  await table.getByText('Katherine').click()
  await expect(dialog).toHaveCount(1)
  await expect(dialog.getByText('Save your changes')).toBeVisible()
  await stay(page, 'outside')
  await expect(name).toHaveValue('Ada L')
  await expect(table.locator('.tr[aria-selected]')).toHaveCount(1)
  await expect(table.locator('.tr[aria-selected]')).toContainText('Ada')

  await crud.locator('.crud-new').click()
  await stay(page, 'Escape')
  await expect(name).toHaveValue('Ada L')

  // Back to the URL before the record was opened. A record opened and closed before this one is
  // in the history too: one Back is one step, before and after staying.
  await page.evaluate(() => history.back())
  await expect(dialog).toHaveCount(1)
  await stay(page)
  await expect(name).toHaveValue('Ada L')
  await expect
    .poll(() => page.evaluate(() => location.hash))
    .toContain('unsaved.id=1')

  // Save saves, then goes where you were going.
  await table.getByText('Katherine').click()
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(name).toHaveValue('Katherine')
  expect(
    await page.evaluate(() => (window as any).unsavedRecords()[0].name)
  ).toBe('Ada L')
})

test('one Back is one step: staying leaves the history as it was, and the next edit asks again', async ({
  page,
}) => {
  const crud = await unsavedCrud(page)
  const table = crud.locator('tosi-table')
  const name = crud.locator('tosi-schema-form [data-path="name"]')
  const dialog = unsavedDialog(page)
  const back = () => page.evaluate(() => history.back())
  // Another record, opened and closed first: staying used to overwrite the list's entry, so the
  // next Back skipped the list and landed on that record ("I need to go back twice").
  await table.getByText('Grace').click()
  await expect(name).toHaveValue('Grace')
  await crud.locator('.crud-close').click()
  await expect(crud.locator('.crud-detail')).toBeHidden()

  for (const [stored, edit] of [
    ['Ada', 'Ada 1'],
    ['Ada 1', 'Ada 2'],
  ]) {
    await table.getByText('Ada').click()
    await expect(name).toHaveValue(stored)
    await name.fill(edit)
    const before = await page.evaluate(() => history.length)
    await back()
    await expect(dialog).toHaveCount(1)
    // A reader takes a while to answer, and crud renders meanwhile: each render used to add an
    // answer of its own, so staying put the entry back once per render.
    await crud.evaluate(async (el: any) => {
      for (let i = 0; i < 3; i++) {
        el.queueRender()
        await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 20)))
      }
    })
    await stay(page)
    await expect(name).toHaveValue(edit)
    expect(await page.evaluate(() => history.length)).toBe(before)
    await back()
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(crud.locator('.crud-detail')).toBeHidden()
    expect(await page.evaluate(() => location.hash)).not.toContain('unsaved.id')
  }
})

test('leaving an incomplete record says what is missing, with Save disabled', async ({
  page,
}) => {
  const crud = await unsavedCrud(page)
  await crud.locator('tosi-table').getByText('Ada').click()
  const name = crud.locator('tosi-schema-form [data-path="name"]')
  await expect(name).toHaveValue('Ada')
  await name.fill('')
  await crud.locator('tosi-table').getByText('Grace').click()
  const dialog = unsavedDialog(page)
  await expect(dialog.getByText('This record is incomplete')).toBeVisible()
  await expect(dialog.locator('li')).toHaveText(['name is missing'])
  // The same two buttons as any other time.
  await expect(dialog.getByRole('button')).toHaveText(['Cancel', 'Save'])
  await expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled()
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(dialog).toHaveCount(0)
  await expect(name).toHaveValue('')
  // Cancel leaves you with the record's own way to drop the edits.
  await crud.getByRole('button', { name: 'Discard' }).click()
  await expect(crud.locator('.crud-detail')).toBeHidden()
  expect(
    await page.evaluate(() => (window as any).unsavedRecords()[0].name)
  ).toBe('Ada')
})

/*
The owner's calls: "Save should refuse an invalid record and give a reason", then "disable and
show the reason". By the schema the app gave, and not by one the form inferred from another
record; and a new record isn't asked for the id its store will assign.
*/
test('Save is disabled while the record is invalid, with the reason above it', async ({
  page,
}) => {
  const crud = await unsavedCrud(page)
  const row = (name: string) => crud.locator('tosi-table').getByText(name)
  const name = crud.locator('tosi-schema-form [data-path="name"]')
  const save = crud.locator('.crud-save')
  const reason = crud.locator('.crud-reason')
  const missing = "Can't save yet: name is missing"
  const stored = () =>
    page.evaluate(() => (window as any).unsavedRecords()[0].name)
  // From the form to the buttons: one gap, and none for a reason that isn't there.
  const formToButtons = () =>
    crud.evaluate(
      (el: any) =>
        el.querySelector('.crud-actions').getBoundingClientRect().top -
        el.querySelector('tosi-schema-form').getBoundingClientRect().bottom
    )
  await crud.evaluate((el: any) => {
    ;(window as any).refusals = []
    el.addEventListener('error', (event: any) =>
      (window as any).refusals.push(event.detail.operation)
    )
  })
  await row('Ada').click()
  await expect(name).toHaveValue('Ada')
  await expect(reason).toHaveText('')
  expect(await formToButtons()).toBeCloseTo(8, 0)

  await name.fill('')
  await expect(reason).toHaveText(missing)
  await expect(reason).toBeVisible()
  await expect(save).toBeDisabled()
  expect(await formToButtons()).toBeGreaterThan(20)

  // `save()` from code says the same, and the store isn't called.
  const saveFromCode = () =>
    crud.evaluate((el: any) =>
      el.save().then(
        () => 'saved',
        (error: Error) => error.message
      )
    )
  expect(await saveFromCode()).toBe(missing)
  expect(await page.evaluate(() => (window as any).refusals)).toEqual(['save'])
  expect(await stored()).toBe('Ada')
  // Said once: the status line is for what the store says.
  await expect(crud.locator('.crud-status')).toHaveText('3 records')

  // Fixed, the reason goes and the record can be saved.
  await name.fill('Ada L')
  await expect(reason).toHaveText('')
  await expect(save).toBeEnabled()
  await save.click()
  await expect(crud.locator('.crud-close')).toHaveText('Close')
  expect(await stored()).toBe('Ada L')

  // The reason doesn't follow you to another record.
  await name.fill('')
  await expect(reason).toHaveText(missing)
  await crud.locator('.crud-close').click()
  await row('Grace').click()
  await expect(name).toHaveValue('Grace')
  await expect(reason).toHaveText('')

  // A record stored invalid: nothing to save, so nothing is said until something asks to.
  await crud.evaluate((el: any) => el.select({ id: 4, name: '' }))
  await expect(name).toHaveValue('')
  await expect(crud.locator('.crud-close')).toHaveText('Close')
  await expect(reason).toHaveText('')
  expect(await saveFromCode()).toBe(missing)
  await expect(reason).toHaveText(missing)
})

/*
"Why is save disabled for no id then enabled but with an error if you have an id but no name": in
the page's own example, narrow as it is there and on a phone.
*/
test('a new record says at once why it can’t be saved, whatever is filled in first', async ({
  page,
}) => {
  const crud = crudAt(page, 0)
  const field = (path: string) =>
    crud.locator(`tosi-schema-form [data-path="${path}"]`)
  const save = crud.locator('.crud-save')
  const reason = crud.locator('.crud-reason')
  await expect(crud).toHaveClass(/-narrow/)
  await crud.locator('.crud-new').click()
  await expect(reason).toHaveText("Can't save yet: name is missing")
  await expect(reason).toBeInViewport()
  await expect(save).toBeDisabled()
  await field('id').fill('12')
  await expect(crud).toHaveClass(/-dirty/)
  await expect(save).toBeDisabled()
  await expect(reason).toHaveText("Can't save yet: name is missing")
  await field('name').fill('Barbara Liskov')
  await expect(reason).toHaveText('')
  await expect(save).toBeEnabled()
  await save.click()
  await expect(crud.locator('.crud-close')).toHaveText('Close')
  await crud.locator('.crud-close').click()
  await expect(
    crud.locator('tosi-table').getByText('Barbara Liskov')
  ).toBeVisible()
})

test('a new record is not asked for its id, and an inferred schema refuses nothing', async ({
  page,
}) => {
  const outcomes = await page.evaluate(async () => {
    const { tosiCrud } = (window as any).xinjsui
    const tick = () => new Promise((r) => setTimeout(r, 100))
    const make = async (rows: any[], props: any = {}) => {
      const crud = tosiCrud({
        hashNamespace: `refuse${document.querySelectorAll('tosi-crud').length}`,
        ...props,
        store: {
          list: async () => rows,
          save: async (record: any) => ({ id: 99, ...record }),
        },
      })
      document.body.append(crud)
      await crud.whenIdle()
      await tick()
      return crud
    }
    const saving = async (crud: any, value: any) => {
      crud.form.value = value
      return crud.save().then(
        () => 'saved',
        (error: Error) => error.message
      )
    }
    const schema = {
      type: 'object',
      properties: { id: { type: 'integer' }, name: { type: 'string' } },
      required: ['id', 'name'],
    }
    const withId = await make([{ id: 1, name: 'Ada' }], { schema })
    const fresh = async (value: any) => {
      withId.createNew()
      await tick()
      return saving(withId, value)
    }
    const nested = await make([], {
      idPath: 'meta.id',
      schema: {
        type: 'object',
        properties: { meta: { ...schema, required: ['id'] } },
      },
    })
    nested.createNew()
    await tick()
    // The form infers from the first record opened: n is an integer there, and not in the next.
    const inferred = await make([
      { id: 1, n: 1 },
      { id: 2, n: 2.5 },
    ])
    inferred.select(inferred.rows[0])
    await tick()
    inferred.select(inferred.rows[1])
    await tick()
    return {
      noId: await fresh({ name: 'Bob' }),
      idCleared: await fresh({ id: undefined, name: 'Bob' }),
      noName: await fresh({}),
      nested: await saving(nested, { meta: { name: 'Bob' } }),
      inferred: await saving(inferred, { id: 2, n: 3.5 }),
    }
  })
  expect(outcomes).toEqual({
    noId: 'saved',
    idCleared: 'saved',
    noName: "Can't save yet: name is missing",
    nested: 'saved',
    inferred: 'saved',
  })
})

test('no-unsaved-prompt leaves without asking; confirmLeave() answers at once when clean', async ({
  page,
}) => {
  const crud = await unsavedCrud(page, 'no-unsaved-prompt')
  const name = crud.locator('tosi-schema-form [data-path="name"]')
  await crud.locator('tosi-table').getByText('Ada').click()
  await name.fill('Ada L')
  await crud.locator('tosi-table').getByText('Grace').click()
  await expect(name).toHaveValue('Grace')
  await expect(unsavedDialog(page)).toHaveCount(0)
  expect(
    await page.evaluate(() =>
      (document.querySelector('#unsaved') as any).confirmLeave()
    )
  ).toBe(true)
})

/*
1.21.0 review. A store that answers when told to, so what happens during a save or a delete is
not left to timing.
*/
async function slowCrud(page: any) {
  await page.evaluate(() => {
    const { tosiCrud } = (window as any).xinjsui
    let records: any[] = [
      { id: 1, name: 'Ada' },
      { id: 2, name: 'Grace' },
    ]
    const calls: any[] = []
    const waiting: Array<() => void> = []
    const held = () => new Promise<void>((resolve) => waiting.push(resolve))
    Object.assign(window as any, {
      slowRecords: () => records,
      slowCalls: () => calls,
      answer: () => waiting.splice(0).forEach((go) => go()),
    })
    const holder = document.createElement('div')
    holder.style.cssText =
      'position:fixed;inset:0;z-index:5000;background:white;padding:10px'
    holder.append(
      tosiCrud({
        id: 'slow-crud',
        hashNamespace: 'slowly',
        schema: {
          type: 'object',
          properties: {
            id: { type: 'integer' },
            name: { type: 'string', minLength: 1 },
          },
          required: ['name'],
        },
        store: {
          list: async () => records,
          async save(record: any) {
            calls.push(record)
            await held()
            const saved = { ...record, id: record.id ?? 10 + calls.length }
            records = [...records.filter((r) => r.id !== saved.id), saved]
            return saved
          },
          async delete(record: any) {
            await held()
            records = records.filter((r) => r.id !== record.id)
          },
        },
      })
    )
    document.body.append(holder)
  })
  const crud = page.locator('#slow-crud')
  await expect(crud.locator('tosi-table').getByText('Grace')).toBeVisible()
  return crud
}

test('New while a new record is saving waits for the save, and stores it once', async ({
  page,
}) => {
  const crud = await slowCrud(page)
  const name = crud.locator('tosi-schema-form [data-path="name"]')
  await crud.locator('.crud-new').click()
  await name.fill('Katherine')
  await crud.locator('.crud-save').click()
  await expect
    .poll(() => page.evaluate(() => (window as any).slowCalls().length))
    .toBe(1)
  await crud.locator('.crud-new').click()
  await page.waitForTimeout(150)
  await expect(unsavedDialog(page)).toHaveCount(0)
  await page.evaluate(() => (window as any).answer())
  // The save landed, so there is nothing to ask: the next blank record opens.
  await expect(crud.locator('.crud-reason')).toHaveText(
    "Can't save yet: name is missing"
  )
  await expect(name).toHaveValue('')
  await expect(unsavedDialog(page)).toHaveCount(0)
  expect(await page.evaluate(() => (window as any).slowCalls())).toEqual([
    { name: 'Katherine' },
  ])
})

test('New while a save is on its way still asks about what was typed after it', async ({
  page,
}) => {
  const crud = await slowCrud(page)
  const name = crud.locator('tosi-schema-form [data-path="name"]')
  await crud.locator('tosi-table').getByText('Ada').click()
  await name.fill('Ada L')
  await crud.locator('.crud-save').click()
  await name.fill('Ada Lovelace')
  await crud.locator('.crud-new').click()
  await page.evaluate(() => (window as any).answer())
  await stay(page)
  await expect(name).toHaveValue('Ada Lovelace')
})

test('a slow delete leaves a record opened meanwhile, and its edits, alone', async ({
  page,
}) => {
  const crud = await slowCrud(page)
  const name = crud.locator('tosi-schema-form [data-path="name"]')
  await crud.locator('tosi-table').getByText('Ada').click()
  await crud.locator('.crud-delete').click()
  await crud.locator('tosi-table').getByText('Grace').click()
  await name.fill('Grace Hopper')
  await page.evaluate(() => (window as any).answer())
  await expect(crud.locator('tosi-table').getByText('Ada')).toHaveCount(0)
  await expect(name).toHaveValue('Grace Hopper')
  await expect(crud).toHaveClass(/-dirty/)
})

test('the leave question settles when it is swept away, and goes with its crud', async ({
  page,
}) => {
  const crud = await unsavedCrud(page)
  const name = crud.locator('tosi-schema-form [data-path="name"]')
  await crud.locator('tosi-table').getByText('Ada').click()
  await name.fill('Ada L')
  await crud.locator('.crud-new').click()
  await unsavedDialog(page).locator('dialog').waitFor()
  await unsavedDialog(page).evaluate((dialog: HTMLElement) => dialog.remove())
  // It counts as Cancel, and New asks again rather than waiting on the one that has gone.
  await expect(name).toHaveValue('Ada L')
  await crud.locator('.crud-new').click()
  await unsavedDialog(page).locator('dialog').waitFor()
  await crud.evaluate((el: HTMLElement) => el.remove())
  await expect(unsavedDialog(page)).toHaveCount(0)
  await page.waitForTimeout(100)
  await expect(unsavedDialog(page)).toHaveCount(0)
  expect(
    await page.evaluate(() => (window as any).unsavedRecords()[0].name)
  ).toBe('Ada')
})

test('in a hash route, Back with unsaved edits asks, from a record or a search', async ({
  page,
}) => {
  await page.goto('about:blank')
  await page.goto('/crud/#/people')
  await page.waitForFunction(() => (window as any).xinjsui?.tosiCrud)
  await page.evaluate(() => {
    const { tosiCrud, defineRoutes, tosiRouteView } = (window as any).xinjsui
    const records = [
      { id: 1, name: 'Ada' },
      { id: 2, name: 'Grace' },
    ]
    const holder = document.createElement('div')
    holder.style.cssText =
      'position:fixed;inset:0;z-index:5000;background:white;padding:10px'
    holder.append(tosiRouteView())
    document.body.append(holder)
    ;(window as any).built = 0
    const component = () => {
      ;(window as any).built += 1
      return tosiCrud({
        id: 'routed',
        hashNamespace: 'routed',
        searchDelay: 0,
        schema: {
          type: 'object',
          properties: { id: { type: 'integer' }, name: { type: 'string' } },
        },
        store: {
          list: async ({ search = '' }: any) =>
            records.filter((r) => r.name.toLowerCase().includes(search)),
          save: async (record: any) => record,
        },
      })
    }
    defineRoutes([{ pattern: 'people', targets: [{ component }] }], {
      hashRouting: true,
    })
  })
  const crud = page.locator('#routed')
  const name = crud.locator('tosi-schema-form [data-path="name"]')
  const row = (text: string) => crud.locator('tosi-table').getByText(text)
  await row('Ada').click()
  await expect(page).toHaveURL(/routed\.id=1/)
  await row('Grace').click()
  await expect(page).toHaveURL(/routed\.id=2/)
  await name.fill('Grace H')
  await page.goBack()
  await stay(page)
  await expect(name).toHaveValue('Grace H')

  // With a search in the URL, Back to the list is a change of query too.
  await crud.locator('.crud-close').click()
  await crud.locator('input[type="search"]').fill('ada')
  await expect(page).toHaveURL(/routed\.q=ada/)
  await expect(row('Grace')).toHaveCount(0)
  await row('Ada').click()
  await name.fill('Ada L')
  await page.goBack()
  await stay(page)
  await expect(name).toHaveValue('Ada L')
  expect(await page.evaluate(() => (window as any).built)).toBe(1)
})
