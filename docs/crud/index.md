# crud

<!--{ "parent": "Components" }-->

Search, list, edit — [`<tosi-table>`](/data-table/) and
[`<tosi-schema-form>`](/schema-form/) over a store you supply.

```js
import { tosiCrud } from 'tosijs-ui'

// A store is three promise-returning methods. This one is an array in a closure; yours
// might be `fetch`, a DocStore, or IndexedDB — the component neither knows nor cares.
let records = [
  { id: 1, name: 'Ada Lovelace', role: 'admin', active: true },
  { id: 2, name: 'Grace Hopper', role: 'admin', active: true },
  { id: 3, name: 'Katherine Johnson', role: 'editor', active: false },
]

preview.append(
  tosiCrud({
    hashNamespace: 'people',
    schema: {
      type: 'object',
      properties: {
        id: { type: 'integer', title: 'ID' },
        // `required` asks only that the key exist; an emptied field leaves ''.
        name: { type: 'string', minLength: 1 },
        role: { type: 'string', enum: ['admin', 'editor', 'viewer'] },
        active: { type: 'boolean' },
      },
      required: ['name'],
    },
    store: {
      async list({ search }) {
        const term = (search ?? '').toLowerCase()
        return records.filter((r) => r.name.toLowerCase().includes(term))
      },
      async save(record) {
        const id = record.id ?? Math.max(0, ...records.map((r) => r.id)) + 1
        const saved = { ...record, id }
        records = records.some((r) => r.id === id)
          ? records.map((r) => (r.id === id ? saved : r))
          : [...records, saved]
        return saved
      },
      async delete(record) {
        records = records.filter((r) => r.id !== record.id)
      },
    },
  })
)
```
```test
const crud = await waitFor('tosi-crud')
await crud.whenIdle()

test('search, select, edit, save — and the URL remembers where you were', async () => {
  // One test: every step shares this component, and test() bodies run concurrently.
  // It runs on the example you are reading, and a reload brings back what the URL remembers,
  // so it starts from the whole list and puts everything back at the end.
  crud.close()
  crud.search = ''
  await crud.whenIdle()
  expect(crud.rows.length).toBe(3)

  // Selecting a row loads it into the form and records it in the hash.
  crud.select(crud.rows[1])
  await crud.whenIdle()
  expect(crud.value.name).toBe('Grace Hopper')
  expect(location.hash).toContain('people.id=2')

  // Editing writes the form's model; saving sends it to the store and re-lists.
  const name = crud.form.querySelector('[data-path="name"]')
  name.value = 'Grace B. Hopper'
  name.dispatchEvent(new Event('input', { bubbles: true }))
  await crud.save()
  expect(crud.rows.find((r) => r.id === 2).name).toBe('Grace B. Hopper')

  // Searching re-queries the store.
  crud.search = 'ada'
  await crud.whenIdle()
  expect(crud.rows.length).toBe(1)

  name.value = 'Grace Hopper'
  name.dispatchEvent(new Event('input', { bubbles: true }))
  await crud.save()
  crud.close()
  crud.search = ''
  await crud.whenIdle()
})
```

## The store is the only thing you have to write

```typescript
interface CrudStore {
  list(query: { search?: string }): Promise<any[]>
  save?(record: any): Promise<any>     // returns the saved record
  delete?(record: any): Promise<void>
}
```

There is **no transport in here** — no `fetch`, no URL convention, no envelope format. REST,
a DocStore, IndexedDB, an array in a closure and a mock in a test all satisfy the same three
methods. Omit `save` and the form is read-only; omit `delete` and its button is not shown.

`save` returns the saved record because the server usually knows things the client does not:
the id of a new record, a timestamp, a computed field. That returned record is what the form
then holds.

## The parts stay usable on their own

`<tosi-crud>` composes public components and exposes them — `.table` and `.form` are the real
elements, so anything you can do to a `<tosi-table>` you can do here:

```js
import { tosiCrud } from 'tosijs-ui'

const crud = tosiCrud({
  store: { async list() { return [{ id: 1, name: 'Ada', role: 'admin' }] } },
})
preview.append(crud)

// `.table` and `.form` are the real elements — once the component has hydrated.
await new Promise((r) => requestAnimationFrame(r))
crud.table.columns = [
  { prop: 'name', width: 200 },
  { prop: 'role', width: 100 },
]
crud.form.readOnly = true
```
```test
const crud = await waitFor('tosi-crud')
await crud.whenIdle()

test('the composed parts are reachable, and the wrapper does not undo you', async () => {
  expect(crud.table.columns.map((c) => c.prop)).toEqual(['name', 'role'])
  // `readOnly` used to be reassigned on every queued render, so this reverted a frame later
  // — the second line of a two-line example, silently undone.
  crud.form.readOnly = true
  await new Promise((r) => requestAnimationFrame(r))
  await new Promise((r) => requestAnimationFrame(r))
  expect(crud.form.readOnly).toBe(true)
})
```

Before it hydrates, `.table` and `.form` are `null` rather than throwing — so a guard reads
as a guard:

It is a convenience, never the only way to reach them. Compose the three yourself when your
layout wants something else — that is a supported thing to do, not a fallback.

## Schema: give one, or let it infer

With a `schema`, the form renders it and the table takes its columns **from the schema** —
which is better than the table's own inference, because that reads `Object.keys(array[0])` and
so loses the column for any property the first row happens not to have.

Without one, the form infers a schema from the record it edits (see
[schema-form](/schema-form/)) and the table falls back to inferring its own columns. That
works **provided a validator is registered** — inference is its `inferSchema`, not a lazy
import (the seam replaced that). With no validator and no schema the table still lists rows
from its own inference while the form has nothing to render, which is the most confusing
combination there is, so give a schema when you have one.

```js
import { tosiCrud } from 'tosijs-ui'

let rows = [
  { sku: 'W-1', qty: 2, price: 9.99 },
  { sku: 'G-9', qty: 5, price: 1.5 },
]

preview.append(
  tosiCrud({
    hashNamespace: 'stock',
    idPath: 'sku',
    schema: {
      type: 'object',
      properties: {
        sku: { type: 'string', title: 'SKU' },
        qty: { type: 'integer', title: 'Quantity' },
        price: { type: 'number' },
      },
      required: ['sku'],
    },
    store: {
      async list() {
        return rows
      },
      async save(record) {
        rows = rows.some((r) => r.sku === record.sku)
          ? rows.map((r) => (r.sku === record.sku ? record : r))
          : [...rows, record]
        return record
      },
    },
  })
)
```
```test
const stock = await waitFor('tosi-crud')
await stock.whenIdle()

test('columns come from the schema, titles and all', () => {
  expect(stock.table.columns.map((c) => c.prop)).toEqual(['sku', 'qty', 'price'])
  expect(stock.table.columns[0].name).toBe('SKU')
  // No `delete` on the store, so no delete button is shown — a disabled or dead button
  // advertises an affordance that does not exist.
  expect(stock.querySelector('.crud-delete').hidden).toBe(true)
  expect(stock.querySelector('.crud-save').hidden).toBe(false)
})
```

## The URL remembers where you were

The search term and the selected record's id live in the page hash via
[`hashState`](/hash-state/), so a filtered list with a record open is a link you can send
someone. Set `hashNamespace` to keep two of them from colliding, or `hashMode="memory"` to
keep the URL out of it entirely.

Typing **replaces** the current history entry; selecting a record **pushes** one — so back
takes you out of the record you opened rather than un-typing your search one letter at a time.

## Failures are shown, never swallowed

If `list`, `save` or `delete` rejects, the message is displayed and an `error` event is
dispatched with `{ operation, error }`. Nothing is retried behind your back and nothing
reports success on a failure.

Out-of-order responses are dropped: every `list` carries a sequence number and a late reply
from a slower earlier query is discarded rather than overwriting newer results. That is the
classic search-as-you-type bug — you stop typing and the list flips back to the results for a
prefix.

```js
import { tosiCrud } from 'tosijs-ui'

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const all = ['alpha', 'alps', 'alphabet'].map((name, id) => ({ id, name }))

preview.append(
  tosiCrud({
    hashNamespace: 'slow',
    store: {
      async list({ search }) {
        // A short term is SLOWER, so a stale reply is guaranteed to land last — which is
        // exactly the race a real network produces by accident.
        await wait(search && search.length > 2 ? 0 : 150)
        return all.filter((r) => r.name.startsWith(search ?? ''))
      },
      async save() {
        throw new Error('the server said no')
      },
    },
  })
)
```
```test
const slow = await waitFor('tosi-crud')
await slow.whenIdle()

test('a stale reply is dropped, and a failed save is reported not swallowed', async () => {
  // Fire the slow query, then the fast one, without waiting in between.
  slow.search = 'al'
  slow.search = 'alph'
  await slow.whenIdle()
  // 'alph' matches alpha + alphabet; 'al' would have matched all three. The late reply from
  // the earlier query must not put the list back to a prefix the user has finished typing.
  expect(slow.rows.map((r) => r.name)).toEqual(['alpha', 'alphabet'])

  // A rejecting save reports the failure three ways and claims success none of them.
  slow.select(slow.rows[0])
  let event = null
  slow.addEventListener('error', (e) => (event = e.detail), { once: true })
  let threw = false
  try {
    await slow.save()
  } catch (e) {
    threw = true
  }
  await slow.whenIdle()
  expect(threw).toBe(true)
  expect(event.operation).toBe('save')
  expect(slow.querySelector('.crud-status').textContent).toBe('the server said no')

  // Leave the example as the reader found it.
  slow.close()
  slow.search = ''
  await slow.whenIdle()
})
```

## Closing a record, and narrow layouts

An open record shows Delete and Save (when its store can delete and save) and **Close** under
its form. Close (or `close()` from code)
puts the record away and goes back to the list: it clears the selection (and the `id` in the
URL). Once the record has been edited the same button says **Discard**, and drops the edits.

When the element is narrower than `TosiCrud.NARROW_WIDTH` (720px) it gets the class `-narrow`
and stacks into one column, and an open record **replaces** the list rather than squeezing in
beside it, taking the search box and the record count with it (an error still shows); Close is
the way back. The width is the element's own, measured with a
`ResizeObserver`, not the window's, so a crud in a sidebar goes narrow on a wide screen.
`NARROW_WIDTH` is a static property, so setting `TosiCrud.NARROW_WIDTH` moves the breakpoint
for every instance; each one re-checks it the next time it is resized.

## Unsaved edits

Save is enabled once the open record has been edited, and the element has the class `-dirty`
while it has edits that aren't saved (`dirty` says the same). So an edited record has two ways
on, **Discard** and **Save**, side by side.

New, clicking another row, and Back or a link that changes the record in the URL would also
leave the edits behind, so they ask first: **Cancel** or **Save**. Cancel (or Escape, or a click
outside the question) stays on the record, to finish it, discard the edits or delete it. If the
record can't be saved as it is, the question says what is missing and its Save is disabled. If
the store refuses the save, the record stays open with its edits and the store's message.

## An invalid record isn't saved

While a new or edited record doesn't conform to its schema, Save is disabled and the reason is
above it: *Can't save yet: name is missing*. It goes as the record is fixed. `save()` from code
refuses too: it rejects with that message and fires `error`, as when the store refuses, and the
store isn't called.

This needs a `schema` and a validator (see `<tosi-schema-form>`). A schema the form worked out
from a record is only a description of that record, so nothing is refused by one. A new record
isn't asked for its id (`idPath`), which is the store's to assign, but any other key your schema
requires must be there: leave out of `required` what the store fills in.

## Leaving from code

`close()`, `select()` and `createNew()` from code don't ask. To ask first, await
`confirmLeave()`: it resolves `true` when it's fine to move on (nothing was edited, or the edits
were saved) and `false` when the user chose to stay.

```typescript
if (await crud.confirmLeave()) showOtherScreen()
```

The `no-unsaved-prompt` attribute turns the question off, so leaving drops the edits, as
before 1.21.0. Set it if your app hides the Close button (`crud.parts.closeButton`): the question
relies on that button to discard. If your app gives that button a caption of its own, it still
says Discard while there are edits, and gets its caption back after.

## Properties, methods, events

- `store` — the adapter. Setting it re-lists.
- `schema` — optional JSON Schema for the form and the table's columns.
- `idPath` — which property identifies a record (default `'id'`).
- `search` — the current search term.
- `rows` — the records currently listed.
- `value` — the selected record (the form's live model).
- `dirty` — the open record has edits that aren't saved.
- `table` / `form` — the composed elements.
- `refresh()` / `select(record)` / `save()` / `deleteRecord()` / `createNew()`
- `remove()` is the DOM's: it takes the element out of the page. Until 1.20.0 it deleted the
  selected record, which is now `deleteRecord()`.
- `close()` — put the open record away; unsaved edits are dropped.
- `confirmLeave()` — ask about unsaved edits; resolves whether it's fine to move on.
- `no-unsaved-prompt` — leave a record with unsaved edits without asking.
- `TosiCrud.NARROW_WIDTH` — below this width (720) the layout is one column; see above.
- `whenIdle()` — resolves when no store operation is in flight; for tests, mostly.
- `change` — the selection or the saved record changed.
- `error` — a store operation failed, or a save was refused because the record is invalid.
