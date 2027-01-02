/*#
# table

A virtual data-table, configurable via a `columns` array (which will automatically be generated if not provided),
that displays gigantic tables with fixed headers (and live column-resizing) using a minimum of resources and cpu.

```js
import { tosiTable } from 'tosijs-ui'
import { input } from 'tosijs'.elements

const emojiRequest = await fetch('https://raw.githubusercontent.com/tonioloewald/emoji-metadata/master/emoji-metadata.json')
const emojiData = await emojiRequest.json()

const columns = [
  {
    name: "emoji",
    prop: "chars",
    align: "center",
    width: 80,
    sort: false,
    visible: true
  },
  {
    prop: "name",
    width: 300,
    // custom cell using bindings to make the field editable
    dataCell() {
      return input({
        class: 'td',
        bindValue: '^.name',
        title: 'name',
        onMouseup: (event) => { event.stopPropagation() },
        onTouchend: (event) => { event.stopPropagation() },
      })
    },
  },
  {
    prop: "category",
    sort: "ascending",
    width: 150
  },
  {
    prop: "subcategory",
    width: 150
  },
]

const table = tosiTable({
  multiple: true,
  array: emojiData,
  localized: true,
  columns,
  rowHeight: 40,
})

table.addEventListener('mouseover', (e) => {
  for (const el of table.querySelectorAll('.row-hover')) {
    el.classList.remove('row-hover')
  }
  const item = table.getItem(e.target)
  if (!item) return
  table.getCells(item)?.forEach(c => c.classList.add('row-hover'))
})

preview.append(table)
```
```css
.preview input.td {
  margin: 0;
  border-radius: 0;
  box-shadow: none !important;
}

.preview input.td:focus {
  background: #fff4;
}

.preview tosi-table {
  height: 100%;
}

.preview .row-hover {
  background: #08835810;
}
```
```test
const table = await waitFor('tosi-table')
await new Promise(resolve => {
  const check = () => {
    if (table.visibleRows.length > 0) return resolve()
    setTimeout(check, 100)
  }
  check()
})

test('table renders with data', () => {
  expect(table.multiple).toBe(true)
  expect(table.visibleRows.length).toBeGreaterThan(0)
  expect(table.array.length).toBeGreaterThan(0)
})

test('row selection: data model + aria-selected on row (incl. custom dataCell)', async () => {
  // Wait for listBinding to stamp DOM cells for the visible window
  const items = table.visibleRows
  await new Promise(resolve => {
    const check = () => {
      if (table.getCells(items[0]) && table.getCells(items[1])) return resolve()
      setTimeout(check, 100)
    }
    check()
  })

  table.deSelect()
  table.selectRow(items[0])
  table.selectRow(items[1])

  // Data model reflects selection immediately
  expect(items[0][table.selectedKey]).toBe(true)
  expect(items[1][table.selectedKey]).toBe(true)
  expect(table.selectedRows.length).toBe(2)

  // DOM: aria-selected lives on the row element. CSS targets
  // .tr[aria-selected] .td to highlight cells: it is "true" on a selected row
  // and absent on the others.
  const cells0 = table.getCells(items[0])
  const cells1 = table.getCells(items[1])
  expect(cells0.length).toBe(table.visibleColumns.length)
  expect(cells1.length).toBe(table.visibleColumns.length)
  const row0 = cells0[0].closest('.tr')
  const row1 = cells1[0].closest('.tr')
  expect(row0.hasAttribute('aria-selected')).toBe(true)
  expect(row1.hasAttribute('aria-selected')).toBe(true)
  // The `name` column (index 1) uses a dataCell input — confirm the custom
  // element is the actual cell living inside the same selected row.
  expect(cells0[1].tagName).toBe('INPUT')
  expect(cells0[1].closest('.tr')).toBe(row0)

  // Deselect and verify both data model and DOM clear
  table.deSelect()
  expect(table.selectedRows.length).toBe(0)
  expect(items[0][table.selectedKey]).not.toBe(true)
  expect(items[1][table.selectedKey]).not.toBe(true)
  expect(row0.hasAttribute('aria-selected')).toBe(false)
  expect(row1.hasAttribute('aria-selected')).toBe(false)
})

test('getCells and getItem', async () => {
  // Wait for list binding to stamp DOM elements
  const items = table.visibleRows
  let cells
  await new Promise(resolve => {
    const check = () => {
      cells = table.getCells(items[0])
      if (cells) return resolve()
      setTimeout(check, 100)
    }
    check()
  })

  expect(cells.length).toBe(table.visibleColumns.length)

  // getItem round-trips back to the same item
  const item = table.getItem(cells[0])
  expect(item).toBe(items[0])

  // getCells from a cell element
  const cellsFromCell = table.getCells(cells[1])
  expect(cellsFromCell).toBe(cells)
})
```

> In the preceding example, the `name` column is *editable* (and *bound*, try editing something and scrolling
> it out of view and back) and `multiple` select is enabled. In the console, you can try `$('tosi-table').visibleRows`
> and $('tosi-table').selectedRows`.

You can set the `<tosi-table>`'s `array`, `columns`, and `filter` properties directly, or set its `value` to:

```
{
  array: any[],
  columns: ColumnOptions[] | null,
  filter?: ArrayFilter
}
```

## `ColumnOptions`

You can configure the table's columns by providing it an array of `ColumnOptions`:

```
export interface ColumnOptions {
  name?: string
  prop: string
  width: number
  visible?: boolean
  align?: string
  type?: string // valueRenderer type: 'currency(USD)', 'fixed(2)', 'bytes', 'boolean(check,x)', …
  pinned?: 'left' | 'right'
  sort?: false | 'ascending' | 'descending'
  headerCell?: (options: ColumnOptions) => HTMLElement
  dataCell?: (options: ColumnOptions) => HTMLElement
}
```

## Column value types

Give a column a `type` and it's formatted (and aligned) automatically — no hand-rolled
`dataCell`. The `type` is a [`valueRenderer`](/value-renderer/) string:

```
[
  { prop: 'name',    width: 160 },
  { prop: 'price',   width: 100, type: 'currency(USD)' }, // localized $, right-aligned
  { prop: 'weight',  width: 100, type: 'fixed(3)' },      // 3 decimals, right-aligned
  { prop: 'size',    width: 100, type: 'bytes' },         // 1.5 MB, right-aligned
  { prop: 'active',  width: 60,  type: 'boolean' },       // checkSquare / square, centered
]
```

Numeric types (`number`, `currency`, `fixed`, `percent`, `sci`, `eng`, `bytes`) right-align
by default; `boolean` centers and renders icons. An explicit `align` — or a `dataCell` —
always wins. Formatting follows the app locale (`setLocale()`). Numeric cells also get a
`-negative` or `-zero` state class by value sign, so the red "Change" values above come from
one CSS rule (`.-negative { color: #d32f2f }`), no cell renderer.

```js
import { tosiTable } from 'tosijs-ui'

const rows = [
  { item: 'Alpha Widget', price: 12.5, qty: 1240, change: 3.25, rate: 0.075, mass: 1.23456, size: 1_536_000, active: true, flagged: false },
  { item: 'Beta Gadget', price: 4.99, qty: 42, change: -1.5, rate: 0.2, mass: 0.5, size: 512, active: false, flagged: true },
  { item: 'Gamma Sprocket', price: 199, qty: 8, change: 0, rate: 1.5, mass: 12.005, size: 2_500_000_000, active: true, flagged: true },
  { item: 'Delta Cog', price: 0.75, qty: 99999, change: -0.12, rate: 0.004, mass: 0.001, size: 48_200, active: false, flagged: false },
]

const table = tosiTable({ style: { display: 'block', height: '240px' } })
table.value = {
  array: rows,
  columns: [
    { prop: 'item', name: 'Item', width: 150 },
    { prop: 'price', name: 'Price', width: 110, type: 'currency(USD)' },
    { prop: 'change', name: 'Change', width: 100, type: 'currency(USD)' }, // red negatives via CSS
    { prop: 'qty', name: 'Qty', width: 90, type: 'number' },
    { prop: 'rate', name: 'Rate', width: 80, type: 'percent(1)' },
    { prop: 'mass', name: 'Mass', width: 90, type: 'fixed(2)' },
    { prop: 'size', name: 'Size', width: 100, type: 'bytes' },
    { prop: 'active', name: 'Active', width: 80, type: 'boolean' },
    { prop: 'flagged', name: 'Flag', width: 80, type: 'boolean(check, x)' },
  ],
}
preview.append(table)
```
```css
.preview .-negative { color: #d32f2f; }
.preview .-zero { opacity: 0.45; }
```

## Pinned Columns and Rows

Set `pinned: 'left'` or `pinned: 'right'` on individual columns to pin
them during horizontal scroll. Pinned columns are sorted to the edges
automatically. You can also pin/unpin columns via the header menu, or by
dragging a column into/out of a pinned zone.

Set `pinnedTop` and `pinnedBottom` to pin the first/last N data rows
(pinned top rows appear below the header row).

All pinning uses CSS `position: sticky` for frame-perfect rendering with
no jitter.

```js
import { elements } from 'tosijs'
import { tosiTable, icons } from 'tosijs-ui'

const { button, span } = elements

const count = 100
const cols = ['Q1', 'Q2', 'Q3', 'Q4']
const numKeys = []
const rows = Array.from({ length: count }, (_, i) => {
  const row = { id: i + 1, name: 'Item ' + (i + 1) }
  for (const year of [2024, 2025, 2026]) {
    for (const q of cols) {
      const key = q + ' ' + year
      row[key] = Math.round((Math.random() * 200 - 100) * 100) / 100
      if (i === 0) numKeys.push(key)
    }
  }
  return row
})

// totals row
const totals = { id: '', name: 'Total' }
for (const key of numKeys) {
  totals[key] = Math.round(rows.reduce((sum, r) => sum + r[key], 0) * 100) / 100
}
rows.push(totals)

// custom cell that colors negative numbers red
function numCell(options) {
  return span({
    class: 'td num-cell',
    bindText: '^.' + options.prop,
    bind: {
      value: '^.' + options.prop,
      binding: {
        toDOM(el, val) {
          el.style.color = val < 0 ? '#c00' : ''
        }
      }
    }
  })
}

const dataColumns = numKeys.map(key => ({
  prop: key, width: 100, align: 'right', dataCell: numCell,
}))

const table = tosiTable({
  array: rows,
  rowHeight: 32,
  pinnedBottom: 1,
  rowRendered(item, cells) {
    const total = numKeys.reduce((sum, key) => sum + (item[key] || 0), 0)
    const rowClass = total < 0 ? 'row-negative' : 'row-positive'
    for (const c of cells) {
      if (c.classList.contains('num-cell')) {
        c.classList.add(rowClass)
      }
    }
  },
  columns: [
    { prop: 'id', name: '#', width: 50, align: 'right', pinned: 'left' },
    { prop: 'name', width: 120, pinned: 'left' },
    ...dataColumns,
    {
      prop: '_actions',
      name: '',
      width: 48,
      sort: false,
      pinned: 'right',
      dataCell() {
        return button(
          {
            class: 'td actions-btn',
            title: 'Row actions',
            onClick(e) { e.stopPropagation() },
            onMouseup(e) { e.stopPropagation() },
          },
          icons.moreVertical(),
        )
      },
    },
  ],
})

preview.append(table)
```
```css
.preview tosi-table {
  height: 100%;
}
.preview .actions-btn {
  border: none;
  padding: 0;
  cursor: pointer;
  display: block;
  text-align: center;
  width: 100%;
}
.preview tosi-table .pinned-bottom {
  background: var(--tosi-table-bg, var(--tosi-bg, #fff));
  font-weight: bold;
}
.preview .row-pinned .td {
  background: var(--tosi-table-bg, var(--tosi-bg, #fff));
}
.preview .num-cell {
  font-variant-numeric: tabular-nums;
}
```
```test
// `waitFor` is scoped to THIS example's preview. The previous version took the last
// `tosi-table` in the whole document, which silently meant "whichever example most
// recently finished appending one" — so adding an example further down the page could
// hand this test somebody else's table, and the wait below would then never resolve.
const table = await waitFor('tosi-table')
// Wait until the pinned row has been stamped AND its bindings have settled
// (numeric cells show their text, the actions button is in place).
await new Promise(resolve => {
  const check = () => {
    const row = table.querySelector('.tbody-pinned-bottom .tr')
    if (
      row &&
      row.querySelector('button') &&
      Array.from(row.children).some(c => c.classList.contains('num-cell') && c.textContent.trim().length > 0)
    ) return resolve()
    setTimeout(check, 100)
  }
  check()
})

test('pinned row goes through the same listBinding as virtual rows', () => {
  const totals = table.array[table.array.length - 1]
  const pinnedRow = table.querySelector('.tbody-pinned-bottom .tr')
  const pinnedCells = Array.from(pinnedRow.children)

  // Sanity: same number of cells as visible columns
  expect(pinnedCells.length).toBe(table.visibleColumns.length)

  // dataCell honoured: numeric columns kept their `num-cell` class, and the
  // _actions column rendered its <button>
  const numCells = pinnedCells.filter(c => c.classList.contains('num-cell'))
  expect(numCells.length).toBeGreaterThan(0)
  expect(pinnedCells.some(c => c.tagName === 'BUTTON')).toBe(true)

  // numCell uses bindText: '^.<prop>' — confirm path-bindings resolved
  // (this requires the cell to live inside a list-bound row).
  const renderedTexts = numCells.map(c => c.textContent?.trim() ?? '')
  expect(renderedTexts.every(t => t.length > 0)).toBe(true)
  expect(renderedTexts.some(t => /^-?\d/.test(t))).toBe(true)

  // rowRendered fired: numeric cells of this row carry `row-negative` or
  // `row-positive` based on the totals row's sign. Either way the loop did
  // *something* — so the test verifies the work happened regardless of the
  // randomized data.
  const total = Object.keys(totals)
    .filter(k => typeof totals[k] === 'number')
    .reduce((s, k) => s + totals[k], 0)
  const expected = total < 0 ? 'row-negative' : 'row-positive'
  expect(numCells.every(c => c.classList.contains(expected))).toBe(true)

  // getCells / getItem round-trip works for pinned items
  const cellsForTotals = table.getCells(totals)
  expect(cellsForTotals?.length).toBe(table.visibleColumns.length)
  expect(table.getItem(cellsForTotals[0])).toBe(totals)

  // Selection on a pinned row sets aria-selected on the row element
  table.deSelect()
  table.selectRow(totals)
  expect(pinnedRow.hasAttribute('aria-selected')).toBe(true)

  table.deSelect()
  expect(pinnedRow.hasAttribute('aria-selected')).toBe(false)
})
```

## Selection

`<tosi-table>` supports `select` and `multiple` boolean properties allowing rows to be selectable. Selected rows will
be given `aria-selected="true"`, so style them as you wish.

`multiple` select supports shift-clicking and command/meta-clicking.

`<tosi-table>` provides an `selectionChanged(visibleSelectedRows: any[]): void` callback property allowing you to respond to changes
in the selection, and also `selectedRows` and `visibleSelectedRows` properties.

The following methods are also provided:

- `<tosi-table>.selectRow(row: any, select = true)` (de)selects specified row
- `<tosi-table>.selectRows(rows?: any[], select = true)` (de)selects specified rows
- `<tosi-table>.deSelect(rows?: any[])` deselects all or specified rows.

As of 1.15 these are a **supported programmatic surface**, not just internals:

- They **enforce the table's cardinality.** On a single-select table `selectRows([a, b, c], true)`
  no longer leaves three rows selected — a state no amount of clicking can produce. It keeps the
  last row and warns.
- They **fire `selectionChanged`**, unconditionally. Previously they did not, so a consumer
  keeping its own UI in step silently missed every programmatic selection — including
  "restore the selection after a data refresh", which is what these methods are documented for.

If your code both *drives* selection and *listens* for it, guard the feedback loop.
`<tosi-crud>` needed exactly this (`_applyingSelection`): the deselect half of a
replace-selection reported an empty selection, and the listener cleared the record mid-edit.

```typescript
this.applying = true
try {
  table.selectRows(rows, true)
} finally {
  this.applying = false
}
// …and in the handler:  if (this.applying) return
```

## Row Access

## How many rows can it show? (`maxVisibleRows`)

More than you are likely to have. The virtual `listBinding` renders only the visible window,
so **the UI cost is O(1) in row count** — 300,000 rows cost the same to scroll as 300. The
size of the array is simply not what binds.

What binds is *layout*: the spacer element that gives the scroll area its height, and the
maximum height a browser will lay out. So `maxVisibleRows` is derived at runtime from
`maxElementHeight / rowHeight` rather than being a number someone picked. At the default
30px rows that is on the order of **half a million to a million rows**, depending on the
engine — it is probed, because the ceiling is engine- and version-specific (two Chromium
measurements in this project sit a factor of two apart).

Set it yourself to override:

```typescript
table.maxVisibleRows = 50000
```

If a table ever does have more rows than the cap, it **says so in the console** with both
numbers, rather than truncating in silence — the older behaviour was a flat `10000` that
`slice`d the rest without a word, so counts, filters and sorts all ran on the truncated set
and agreed with each other while disagreeing with the data.

Past the layout ceiling the spacer stops growing, so the failure mode is "the far end cannot
be scrolled to", not an exception.

**`rowHeight: 0` is a different regime.** With no fixed row height there is no
virtualisation: every row becomes a real DOM node, the cost genuinely is O(n), and the cap
stays conservative on purpose.

Because the table uses a flat CSS grid (no `.tr` row elements), two methods
provide O(1) access between items and their cells:

- `<tosi-table>.getCells(itemOrCell)` — returns the `HTMLElement[]` of cells for a
  given data item or any cell in the row, or `undefined` if the row isn't
  currently rendered (virtual scroll)
- `<tosi-table>.getItem(cell)` — returns the data item bound to a cell element

These are useful for row-level hover effects, styling, and event handling:

```typescript
table.addEventListener('mouseover', (e) => {
  for (const el of table.querySelectorAll('.row-hover')) {
    el.classList.remove('row-hover')
  }
  const item = table.getItem(e.target)
  if (!item) return
  table.getCells(item)?.forEach(c => c.classList.add('row-hover'))
})
```

### `rowRendered` callback

For virtual tables, cells are created and destroyed as you scroll. The
`rowRendered` callback fires whenever a row's cells are rendered, letting
you apply styling that survives virtualisation:

```typescript
table.rowRendered = (item, cells) => {
  if (item.overdue) {
    cells.forEach(c => c.classList.add('overdue'))
  }
}
```

## Editing

Set `editable` and the cells become inputs. Give the table a `schema` and it knows what kind
of input each column wants and whether an edit is valid.

An input is still its column's cell: it has the class `td`, and `getCells()` returns it. A
wrapper around it that takes no part in the layout (`.control-cell`) is the cell for a screen
reader, which then hears the input as what it is. An element your own `dataCell` returns is the
cell itself, so if it is a bare `<input>` or `<button>`, a screen reader hears a cell and not a
control. Return a `<span>` around it, and give it an `aria-label`.

```js
import { tosiTable } from 'tosijs-ui'

const rows = [
  { sku: 'W-1', name: 'Widget', qty: 12, price: 9.99, active: true },
  { sku: 'G-9', name: 'Gasket', qty: 5, price: 1.5, active: false },
  { sku: 'B-3', name: 'Bracket', qty: 0, price: 24, active: true },
]

const log = document.createElement('pre')
const table = tosiTable({
  editable: true,
  style: { height: '160px' },
  schema: {
    type: 'object',
    properties: {
      sku: { type: 'string' },
      name: { type: 'string' },
      qty: { type: 'integer', minimum: 0 },
      price: { type: 'number' },
      active: { type: 'boolean' },
    },
  },
  columns: [
    { prop: 'sku', width: 80, editable: false },
    { prop: 'name', width: 140 },
    { prop: 'qty', width: 80 },
    { prop: 'price', width: 90 },
    { prop: 'active', width: 70 },
  ],
  array: rows,
})

table.addEventListener('change', (event) => {
  const { field, oldValue, newValue, error } = event.detail
  log.textContent =
    `${field}: ${JSON.stringify(oldValue)} → ${JSON.stringify(newValue)}` +
    (error ? `  ⚠️ ${error}` : '')
})

preview.append(table, log)
```
```test
const table = await waitFor('tosi-table')
// Rows are list-bound, so the cells arrive after the element does.
await waitFor('[data-edit-prop="qty"]')
const cell = (prop) => table.querySelector(`[data-edit-prop="${prop}"]`)

test('the schema decides the control, and editable is per column', () => {
  expect(cell('qty').type).toBe('number')
  expect(cell('active').type).toBe('checkbox')
  expect(cell('name').type).toBe('text')
  // A column marked `editable: false` in an editable table stays read-only.
  expect(cell('sku')).toBe(null)
})

test('editing a cell writes the row and reports what changed', () => {
  const qty = cell('qty')
  const item = table.getItem(qty)
  let detail = null
  table.addEventListener('change', (e) => (detail = e.detail), { once: true })

  qty.focus()
  qty.value = '20'
  qty.dispatchEvent(new Event('change', { bubbles: true }))

  expect(item.qty).toBe(20)
  expect(detail.field).toBe('qty')
  expect(detail.oldValue).toBe(12)
  expect(detail.newValue).toBe(20)
  expect(detail.error).toBe(null)
})

```

**Commits on `change`, not on `input`.** An event per keystroke would make `3` a legitimate
intermediate state of typing `35`, and every listener, validator and save hook would see
values the user never meant to enter.

**`dataCell` always wins.** A column with its own cell renderer is never made editable — it
builds and binds itself, and the table has no business reaching into it. `editable: false` on
a column opts one out of an editable table; `editable: true` opts one in to a read-only one.

**Validation needs a `schema` and a registered validator** — see
[`setSchemaValidator`](/schema-form/). It is the same model `<tosi-schema-form>` uses, so a
cell and a field agree about what a property is. `<tosi-table>` itself imports no schema
library: a table is the component people use *without* one, and it must never make anyone
install something to build.

Without a schema the cells are text inputs and nothing is reported wrong, because nothing
described what right would be. An invalid edit is **still written**: the model holds what the user
typed and the cell says it is wrong, rather than the table refusing input and leaving them
guessing.

The `change` event carries `{ item, field, oldValue, newValue, error }`. Persisting is yours
to wire — see [`<tosi-crud>`](/crud/) for the same edits behind a `save()` store adapter.

## Sorting

By default, the user can sort the table by any column which doesn't have a `sort === false`.

You can set the initial sort by setting the `sort` value of a specific column to `ascending`
or `descending`.

You can override this by setting the table's sort function (it's an `Array.sort()` callback)
to whatever you like, and you can replace the `headerCell` or set the `sort` of each column
to `false` if you have some specific sorting in mind.

You can disable sorting controls by adding the `nosort` attribute to the `<tosi-table>`.

## Row Grouping

Rows that belong together — the lines of one invoice, the episodes of one series — can be
**clustered**, striped as a unit, and stripped of the values they all repeat.

Set `rowGroupId`, a function from a row to its group's id:

```typescript
table.rowGroupId = (row) => `${row.invoice}/${row.buyer}`
```

With it set, three things change:

- **Rows are clustered.** Any other sort is applied first and survives *within* each group;
  clustering then brings each group together. Groups appear in **first-appearance order**,
  so a group goes wherever its best-sorted row went — sort by amount and the biggest invoice
  is still first. (Ordering the groups by their *id* would have thrown the sort away.)
- Each row gets **`table-cluster-even`** or **`table-cluster-odd`**, alternating per *group*,
  not per row. A five-line invoice is one stripe.
- The classes are applied from the data, so they survive virtual scrolling. There is no
  `:nth-child` equivalent — only a screenful of rows exists at a time.

The default styling tints odd groups via `--tosi-table-cluster-odd-bg`; override that
variable, or the classes, to taste.

### `visibleGroupedRowIds`

An array of group ids that are shown **regardless of the filter**:

```typescript
table.visibleGroupedRowIds = ['INV-1001/Acme']
```

A search that matches one line of an invoice can then open the whole invoice, without the
filter having to know anything about grouping. Forced rows are added to the filter's result
rather than replacing it, so a filter that ranks as well as selects keeps its ranking.

### `nonRepeatingGroupedRowCells`

An array of property names whose columns render **only in the first row of each group**:

```typescript
table.nonRepeatingGroupedRowCells = ['invoice', 'buyer']
```

Set this **without** `rowGroupId` and the grouping is inferred: rows group by exactly those
values. So the common case — "show the invoice and buyer once per invoice" — is a single
line of configuration.

Pinned rows (`pinnedTopRows` / `pinnedBottomRows`) are deliberately exempt from grouping
altogether — they sit outside the clustering, so they are never striped and never hidden.

**How it works, and how to change it.** These cells render normally and are hidden by one
CSS rule: the row that heads a group gets `table-cluster-first`, those cells get
`cluster-repeat`, and the rest follows.

```typescript
.tr:not(.table-cluster-first) .cluster-repeat {
  color: transparent;
  user-select: none;
}
.tr:not(.table-cluster-first) .cluster-repeat > * {
  display: none;
}
```

Because it is only a rule about classes, a column with a custom `dataCell` is covered too —
the table tags the cell whoever built it. It also means you can override the effect
wholesale: dim the repeats instead of hiding them, show them on hover, or scope the rule to
one column.

**Never `display: none` on the cell itself, and not `visibility: hidden` either.** Every cell
is an item of the row's grid, so removing one does not leave a gap — it pulls each later cell
one column to the left and the row renders under the wrong headers. `visibility: hidden`
keeps the track but stops the cell painting its **background**, and a pinned column's opaque
background is the only thing masking the columns scrolling underneath it: repeated cells
become windows onto the scrolled content behind them.

So hide the content and keep the box — transparent text, `display: none` on element children
(which transparency does not reach), and `user-select: none` so what you copy matches what
you see.

For the same decision in JavaScript — inside a `dataCell` binding or a `rowRendered`
callback — **`table.isFirstInGroup(row)`** answers it directly. It is always `true` when the
table is ungrouped.

### `rowGroupCounts` — how much of each group is showing

A cell that reports on its group ("showing 2 of 7") or offers a **show-all** toggle needs to
know how many rows the group has, not just how many are on screen. That comparison is the
one thing a cell renderer cannot make for itself: the filter has already run, so a consumer
sees the survivors and has nothing to measure them against.

**`table.rowGroupCounts`** is a `Map` from group id to `{ visible, total }` — rendered rows
against rows before filtering — recomputed each render and available while cells render.
**`table.groupIdFor(row)`** gives a row's group id, which matters when the grouping was
*inferred* from `nonRepeatingGroupedRowCells`: you never wrote that function, so its ids are
otherwise unreproducible.

```typescript
// inside a dataCell binding, or rowRendered
const id = table.groupIdFor(row)
const { visible, total } = table.rowGroupCounts.get(id) ?? { visible: 0, total: 0 }
cell.textContent = visible < total ? `showing ${visible} of ${total}` : `${total} lines`

// …and the toggle is just a set of ids handed back to the table
expanded.has(id) ? expanded.delete(id) : expanded.add(id)
table.visibleGroupedRowIds = [...expanded]
```

Groups the filter removed **entirely** are still in the map, with `visible: 0` — otherwise
"nothing in this group matched" would be indistinguishable from "no such group", and the
first is precisely when a show-all toggle is worth offering. The map is always a `Map`
(empty when ungrouped), so `.get()` needs no null check. Pinned rows sit outside grouping
and are not counted.

### Example

Grouping the emoji table by category and subcategory. It is grouped by *inference* — only
`nonRepeatingGroupedRowCells` is set — so each subcategory is named once and striped as a
block. Scroll it: the table is virtual, so these rows are created and destroyed as you go,
and the stripes stay attached to the right groups because they are computed from the data
rather than from the DOM.

```js
import { tosiTable } from 'tosijs-ui'

const emojiRequest = await fetch('https://raw.githubusercontent.com/tonioloewald/emoji-metadata/master/emoji-metadata.json')
const emojiData = await emojiRequest.json()

const table = tosiTable({
  array: emojiData,
  rowHeight: 32,
  columns: [
    { prop: 'category', width: 170, sort: 'ascending' },
    { prop: 'subcategory', width: 170 },
    { prop: 'chars', name: 'emoji', width: 70, align: 'center', sort: false },
    { prop: 'name', width: 260 },
  ],
})

// no rowGroupId needed — grouping is inferred from these two columns
table.nonRepeatingGroupedRowCells = ['category', 'subcategory']

preview.append(table)
```
```css
.preview tosi-table {
  height: 100%;
}
```
```test
const table = await waitFor('tosi-table')
await new Promise(resolve => {
  const check = () => {
    if (table.visibleRows.length && table.getCells(table.visibleRows[0])) return resolve()
    setTimeout(check, 100)
  }
  check()
})

const rows = table.visibleRows
const groupOf = (row) => `${row.category}/${row.subcategory}`

// What the table SHOULD have concluded, derived independently from the data.
const groupIndex = new Map()
const firstOfGroup = new Set()
for (const row of rows) {
  const g = groupOf(row)
  if (groupIndex.has(g)) continue
  groupIndex.set(g, groupIndex.size)
  firstOfGroup.add(row)
}

test('grouping is inferred from nonRepeatingGroupedRowCells alone', () => {
  expect(table.rowGroupId).toBe(null)
  expect(rows.length).toBeGreaterThan(100)
  expect(groupIndex.size).toBeGreaterThan(2)
})

test('every group is one contiguous run — no group restarts', () => {
  // The clustering invariant, asserted on real data rather than a fixture.
  const started = new Set()
  let previous = null
  for (const row of rows) {
    const g = groupOf(row)
    if (g === previous) continue
    expect(started.has(g)).toBe(false)
    started.add(g)
    previous = g
  }
})

test('stripes are per group and survive virtualisation', () => {
  // Only a screenful is stamped — that IS the point. Asserting fewer stamped rows than
  // data rows is what makes this a test of virtual rendering and not of a static list.
  const stamped = rows.filter(row => table.getCells(row))
  expect(stamped.length).toBeGreaterThan(0)
  expect(stamped.length).toBeLessThan(rows.length)
  for (const row of stamped) {
    const classes = table.getCells(row)[0].closest('.tr').classList
    const even = groupIndex.get(groupOf(row)) % 2 === 0
    expect(classes.contains(even ? 'table-cluster-even' : 'table-cluster-odd')).toBe(true)
    // …and exactly one of the two, so a recycled row never keeps a stale stripe.
    expect(classes.contains('table-cluster-even')).toBe(!classes.contains('table-cluster-odd'))
  }
})

test('rowGroupCounts is keyed by groupIdFor, and totals the whole dataset', () => {
  // The integration that matters: the grouping here is INFERRED, so `groupIdFor` is the
  // only way to produce a key, and a mismatch between the two would make the map useless
  // while both halves still looked fine on their own.
  const counts = table.rowGroupCounts
  expect(counts.size).toBe(groupIndex.size)
  for (const row of rows) {
    expect(counts.has(table.groupIdFor(row))).toBe(true)
  }
  // No filter is set on this example, so every group is fully visible…
  let summed = 0
  for (const { visible, total } of counts.values()) {
    expect(visible).toBe(total)
    expect(total).toBeGreaterThan(0)
    summed += total
  }
  // …and the totals account for every row, rather than just the stamped ones.
  expect(summed).toBe(rows.length)
})

test('category and subcategory are shown once per group, and nothing else is hidden', () => {
  // Transparent text, not `visibility: hidden` — a hidden cell stops painting its
  // BACKGROUND, and a pinned column's background is what masks the columns scrolling
  // underneath it. Asserting on `visibility` is what let that ship.
  const shown = (cell) => {
    const s = getComputedStyle(cell)
    return !/rgba\(\d+, \d+, \d+, 0\)/.test(s.color)
  }
  const paintsBackground = (cell) =>
    getComputedStyle(cell).visibility !== 'hidden'
  let first = 0
  let repeated = 0
  for (const row of rows) {
    const cells = table.getCells(row)
    if (!cells) continue
    const isFirst = firstOfGroup.has(row)
    expect(table.isFirstInGroup(row)).toBe(isFirst)
    expect(cells[0].closest('.tr').classList.contains('table-cluster-first')).toBe(isFirst)
    // The grouped columns are hidden, not emptied — the value stays in the DOM and the
    // cell keeps its grid track, so later columns cannot shift left into it.
    expect(cells[0].textContent).not.toBe('')
    expect(shown(cells[0])).toBe(isFirst)
    expect(shown(cells[1])).toBe(isFirst)
    // REGRESSION: every cell must keep painting, repeated or not. A repeated cell in a
    // PINNED column that stops painting becomes a window onto the horizontally-scrolled
    // columns behind it.
    expect(paintsBackground(cells[0])).toBe(true)
    expect(paintsBackground(cells[1])).toBe(true)
    isFirst ? first++ : repeated++
    // Columns that did NOT opt in stay legible everywhere — this catches a rule that hides
    // the whole row rather than the repeated cells.
    expect(shown(cells[2])).toBe(true)
    expect(shown(cells[3])).toBe(true)
  }
  expect(first).toBeGreaterThan(0)
  expect(repeated).toBeGreaterThan(0)
})
```

## Hiding (and Showing) Columns

By default, the user can show / hide columns by clicking via the column header menu.
You can remove this option by adding the `nohide` attribute to the `<tosi-table>`

## Reordering Columns

By default, the user can reorder columns by dragging them around. You can disable this
by adding the `noreorder` attribute to the `<tosi-table>`.

## Column Width

Columns are laid out at the widths you give them, so a table whose columns add up to less
than its container leaves a strip of blank space on the right. Add the `full-width-header`
attribute (`fullWidthHeader: true` from the creator) and the leftover space goes to the last
**unpinned** column instead. The same columns, without and with it:

```js
import { tosiTable } from 'tosijs-ui'

const array = [
  { id: 1, name: 'Ada', role: 'Analyst' },
  { id: 2, name: 'Grace', role: 'Admiral' },
  { id: 3, name: 'Margaret', role: 'Director' },
]
const columns = () => [
  { prop: 'id', name: 'ID', width: 60 },
  { prop: 'name', name: 'Name', width: 120 },
  { prop: 'role', name: 'Role', width: 120 },
]
const style = { display: 'block', height: '150px' }
preview.append(
  tosiTable({ array, columns: columns(), style }),
  tosiTable({ array, columns: columns(), style, fullWidthHeader: true })
)
```
```test
const roleWidth = (table) =>
  [...table.querySelectorAll('.thead .th')].at(-1).getBoundingClientRect().width
test('only the full-width table stretches its last column', async () => {
  const [plain, full] = preview.querySelectorAll('tosi-table')
  for (let i = 0; i < 100 && !full.querySelector('.thead .th'); i++) await waitMs(20)
  expect(full.hasAttribute('full-width-header')).toBe(true)
  expect(Math.round(roleWidth(plain))).toBe(120)
  expect(roleWidth(full)).toBeGreaterThan(120)
})
```

Right-pinned columns are skipped because they sit against the right edge by definition —
stretching one would push the leftover space back into the middle of the table.

When the columns are wider than the container nothing changes: the table overflows and
scrolls horizontally exactly as it does without the attribute, and every column keeps the
width it was given. Header and body stay in step either way; they share one
`grid-template-columns`.

### Elastic columns

To share the leftover space out instead of giving it all to one column, mark columns
**`elastic: true`**. Elastic columns grow in proportion to their `width` (a 200px column
gets twice the extra a 100px one does) and never shrink below it, so a narrow container
still scrolls. Put the **`elastic`** attribute on the table (`elastic: true` from the
creator) and every column is elastic unless it says `elastic: false`, which is the way to
get it for columns inferred from the data. Pinned columns are never elastic. Elastic
columns take precedence over `full-width-header`.

Dragging a column's edge resizes it to exactly where you drop it, narrower than its share
included. The drag fixes that column, and any elastic columns to its left, at the width
they were drawn at (it sets their `width` and `elastic: false`, as a resize always sets
`width`): elastic columns to its right take up or give back the difference, and with none
to its right, the space it gives up is left beside the columns.

### Filling the space beside the columns

When the columns don't fill the table, the space to their right shows the table's
background. Set **`--tosi-table-fill`** to paint it differently, to make it obvious where
the table ends:

```js
import { tosiTable } from 'tosijs-ui'

const array = [
  { id: 1, name: 'Ada', role: 'Analyst' },
  { id: 2, name: 'Grace', role: 'Admiral' },
  { id: 3, name: 'Margaret', role: 'Director' },
]
const style = { display: 'block', height: '150px' }
preview.append(
  tosiTable({
    array,
    style,
    columns: [
      { prop: 'id', name: 'ID', width: 60 },
      { prop: 'name', name: 'Name', width: 100, elastic: true },
      { prop: 'role', name: 'Role', width: 200, elastic: true },
    ],
  }),
  tosiTable({
    array,
    style: { ...style, '--tosi-table-fill': '#8882' },
    columns: [
      { prop: 'id', name: 'ID', width: 60 },
      { prop: 'name', name: 'Name', width: 100 },
      { prop: 'role', name: 'Role', width: 200 },
    ],
  })
)
```
```test
test('elastic columns share the leftover in proportion to their widths', async () => {
  const [elastic] = preview.querySelectorAll('tosi-table')
  for (let i = 0; i < 100 && !elastic.querySelector('.thead .th'); i++) await waitMs(20)
  const [id, name, role] = [...elastic.querySelectorAll('.thead .th')].map(
    (th) => th.getBoundingClientRect().width
  )
  // A preview narrower than the columns leaves nothing to share out.
  const spare = elastic.querySelector('.scroll-area').clientWidth - 360
  expect(Math.round(id)).toBe(60)
  expect(Math.round(name)).toBe(Math.round(100 + Math.max(0, spare) / 3))
  expect(Math.round(role / name)).toBe(2)
})
```

## Row Detail

Set **`rowDetail`** to a function that builds an element from a row, and each row can be
expanded to show that element underneath it, across the full width of the table. This is the
master/detail pattern: an invoice that opens to its line items, a log entry that opens to its
payload.

```typescript
table.rowDetail = (row) => invoiceLines({ invoice: row }) // any element; null = no detail
table.columns = [{ prop: 'detail', width: 40, expander: true }, ...columns]
```

- A column with **`expander: true`** renders the disclosure toggle (it needs `rowDetail`;
  without one the toggle is hidden). Or call **`table.toggleRowDetail(row, open?)`** from
  anything you like, such as a row double-click. **`table.isRowExpanded(row)`** reads the
  state.
- **`rowHasDetail = (row) => boolean`** hides the toggle on rows that have nothing to show.
- **`rowexpand`** and **`rowcollapse`** events carry `detail: { row, element }`.
- The element is built once per expansion and kept while the row stays expanded, so
  scrolling it out of view and back does not reset what the reader did inside it. It is
  dropped when the row collapses or the table's `array` is replaced.
- Expansion follows the row object, so it survives sorting, filtering, and a new `array`
  that still holds the row. Set
  **`rowId = (row) => string`** as well and it survives reloading the data, and
  **`expandedRowIds`** can be read and set. Assigning it fires no events: they report a
  toggle, not a restore.
- The detail stays in view while the columns scroll sideways. Clicks and keys inside it are
  left alone: they do not select the row or move the cell focus. `Tab` from a row's last
  cell goes into its detail.
- Pinned top and bottom rows are not expandable.

**The scrollbar becomes approximate.** While `rowDetail` is set, rows are no longer all the
same height, so the table places them by interpolation instead of exact arithmetic. With
nothing expanded you will not notice. Scrolling past a tall expanded row moves it out in one
step when its top edge leaves the view. If your details are tall, keep few of them open.

Style the detail area with `--tosi-table-detail-bg` and `--tosi-table-detail-padding`, or
target `.tr-detail`. Add `Details` to your localized strings.

```js
import { tosiTable } from 'tosijs-ui'
import { elements } from 'tosijs'

const { div, span, b } = elements

const invoices = Array.from({ length: 2000 }, (_, i) => ({
  id: `INV-${1000 + i}`,
  buyer: ['Acme', 'Globex', 'Initech', 'Umbrella'][i % 4],
  lines: Array.from({ length: 1 + (i % 4) }, (_, n) => {
    const qty = 1 + ((i + n) % 5)
    const price = 12.5 * (1 + ((i * 7 + n) % 9))
    return {
      item: ['Widget', 'Gasket', 'Sprocket', 'Flange'][(i + n) % 4],
      qty,
      price,
      amount: qty * price,
    }
  }),
}))
for (const invoice of invoices) {
  invoice.total = invoice.lines.reduce((sum, line) => sum + line.amount, 0)
}

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

// The detail is a component built from the row: here, a table of its line items.
const invoiceDetail = (invoice) =>
  div(
    { class: 'invoice-detail' },
    tosiTable({
      rowHeight: 0,
      nosort: true,
      nohide: true,
      noreorder: true,
      array: invoice.lines,
      columns: [
        { prop: 'item', name: 'Item', width: 160 },
        { prop: 'qty', name: 'Qty', width: 70, type: 'number' },
        { prop: 'price', name: 'Unit price', width: 110, type: 'currency(USD)' },
        { prop: 'amount', name: 'Amount', width: 110, type: 'currency(USD)' },
      ],
    }),
    div(
      { class: 'invoice-total' },
      span(`${invoice.lines.length} line${invoice.lines.length === 1 ? '' : 's'}, billed to ${invoice.buyer}`),
      b('Total ', usd.format(invoice.total))
    )
  )

const invoiceTable = tosiTable({
  style: { height: '360px' },
  rowHeight: 32,
  select: true,
  array: invoices,
  columns: [
    { prop: 'detail', width: 40, expander: true },
    { prop: 'id', name: 'Invoice', width: 120 },
    { prop: 'buyer', name: 'Buyer', width: 160 },
    { prop: 'total', name: 'Total', width: 120, type: 'currency(USD)' },
  ],
  rowId: (row) => row.id,
  rowDetail: invoiceDetail,
})
invoiceTable.expandedRowIds = ['INV-1001']

const log = div({ class: 'detail-log' }, 'Expand a row.')
invoiceTable.addEventListener('rowexpand', (event) => {
  log.replaceChildren('Expanded ', b(event.detail.row.id))
})
invoiceTable.addEventListener('rowcollapse', (event) => {
  log.replaceChildren('Collapsed ', b(event.detail.row.id))
})

preview.append(invoiceTable, log)
```
```css
.preview .invoice-detail {
  max-width: 480px;
}
.preview .invoice-total {
  display: flex;
  justify-content: space-between;
  padding: 8px 0 0;
}
.preview .detail-log {
  padding: 8px 0;
}
```
```test
const table = preview.querySelector('tosi-table')
await waitMs(300)

test('a row expands to its detail and collapses again', async () => {
  const row = table.array[3]
  // rows are stamped a frame or more after the table mounts, later on a busy machine
  for (let i = 0; i < 50 && !table.getCells(row); i += 1) await waitMs(100)
  const events = []
  const record = (event) => events.push(event.type + ':' + event.detail.row.id)
  table.addEventListener('rowexpand', record)
  table.addEventListener('rowcollapse', record)

  const before = table.querySelectorAll('.tr-detail').length
  table.toggleRowDetail(row)
  expect(table.isRowExpanded(row)).toBe(true)
  expect(table.querySelectorAll('.tr-detail').length).toBe(before + 1)
  expect(table.expandedRowIds).toContain('INV-1003')
  // the detail is not one of the row's cells
  expect(table.getCells(row).length).toBe(table.visibleColumns.length)
  const toggle = table.getCells(row)[0].querySelector('.row-expander')
  expect(toggle.getAttribute('aria-expanded')).toBe('true')
  const detail = document.getElementById(toggle.getAttribute('aria-controls'))
  expect(detail.textContent).toContain('billed to Umbrella')
  expect(detail.querySelector('tosi-table').array).toBe(row.lines)

  toggle.click()
  expect(table.isRowExpanded(row)).toBe(false)
  expect(table.querySelectorAll('.tr-detail').length).toBe(before)
  expect(events.join(' ')).toBe('rowexpand:INV-1003 rowcollapse:INV-1003')
})
```

## Row Height

If you set the `<tosi-table>`'s `rowHeight` to `0` it will render all its elements (i.e. not be virtual). This is
useful for smaller tables, or tables with variable row-heights.

**Do not do this with a large table.** `rowHeight: 0` switches virtualisation off, so every
row becomes a real DOM node and sorting, filtering and group toggles walk all of them on
every render. Past 1,000 rows the table **warns on every render** until you set a
`rowHeight`, because there is no good reason to be in that configuration: if a table is big
enough for the cost to matter, it is big enough to virtualise, and virtual tables are O(1)
in row count.

The fix is one line:

```typescript
table.rowHeight = 30 // any non-zero height virtualises
```

## Scroll Stability

Sorting, filtering, or toggling `visibleGroupedRowIds` re-renders the table — and the reader
stays where they were. The table anchors on the **topmost visible row**, not on `scrollTop`,
and puts that row back at the same offset afterwards.

The distinction matters as soon as the row count changes. Expand a group above the viewport
and the same `scrollTop` shows entirely different rows, because everything below the
insertion has moved down; the same *row* at the same offset is what "where I was" actually
means. Sorting is the clearest case — the intent is "reorder what I am looking at", and
jumping to row 0 is close to the opposite.

If the anchor row is gone after the re-render — filtered away, or a wholly new dataset — the
table starts at the top, because there is nothing left to be faithful to.

Set **`preserveScroll = false`** to always start at the top, which is the right answer when a
render means "here is a different dataset" rather than "here is the same data, re-viewed":

```typescript
table.preserveScroll = false
```

> Consumers previously had to do this from outside, and it is harder than it looks
> ([#67](https://github.com/tonioloewald/tosijs-ui/issues/67)). Writing `scrollTop` in a
> single `requestAnimationFrame` after the change **silently fails**: the virtualising list
> sizes the spacer that gives the scroll container its height a frame later, so the write is
> clamped against a container that is momentarily one viewport tall. Any correct version had
> to re-apply across frames until it took. That now lives in the component.

## Styling

The component uses a flat CSS grid layout where every cell (header, data, pinned)
is a direct child of the grid container. This means standard CSS works for styling,
and `position: sticky` handles all pinning.

**Breaking change in v1.5.0:** The table no longer uses `.thead`, `.tbody`, or `.tr`
wrapper elements. All cells are direct children of a single `.grid` container.
Update any custom CSS targeting those classes:

- `.thead` → `.th` (header cells)
- `.tbody` → the `.grid` container itself
- `.tr` → no equivalent; cells are flat grid children
- `[part="pinnedTopRows"]` → `.pinned-top`
- `[part="pinnedBottomRows"]` → `.pinned-bottom`
- `.td-pinned`, `.th-pinned` → `.col-pinned`
- `.pin-left`, `.pin-right` → no longer needed (CSS `sticky` handles positioning)

## Localization

`<tosi-table>` supports the `localized` attribute which simply causes its default `headerCell`
to render a `<tosi-localized>` element instead of a span for its caption, and localize its
popup menu.

You'll need to make sure your localized strings include:

- Sort
- Show
- Hide
- Column
- Ascending
- Descending
- Pin
- Unpin
- Left
- Right
- Column Options
- Details

As well as any column names you want localized — these are also used as the accessible name
(`aria-label`) of each editable cell, so an editable table wants them present even if you are
happy with the untranslated headers.
*/
/*{ "parent": "Components", "headTitle": "<tosi-table> virtual data table — tosijs-ui", "description": "A virtual data table for very large datasets: sortable, resizable, pinnable columns inferred from the data, keyboard navigation and row detail." }*/
import { elements, vars, varDefault, tosiValue, getListItem, getListBinding, tosi, withAttributes, } from 'tosijs';
import { trackDrag } from './track-drag.js';
import { chainTransition } from './theme-chain.js';
import { naturalSorter } from './natural-compare.js';
import { resolveRowGroupId, withForcedGroups, clusterByGroup, groupRenderMeta, groupCounts, } from './row-grouping.js';
import { chevronRight as chevronRightIcon } from './icons/chevronRight.js';
import { sortAscending as sortAscendingIcon } from './icons/sortAscending.js';
import { sortDescending as sortDescendingIcon } from './icons/sortDescending.js';
import { moreVertical as moreVerticalIcon } from './icons/moreVertical.js';
import { valueRenderer, } from './value-renderer.js';
import { fieldForProperty, collectErrors, coerceToSchema, fieldEditable, } from './schema-form/fields.js';
import { getSchemaValidator, warnNoValidator } from './schema-form/validator.js';
import { popMenu } from './menu.js';
import * as dragAndDrop from './drag-and-drop.js';
import { tosiLocalized, localizePhrase } from './localize.js';
import { localizeAt, scopedLocale } from './locale-scope.js';
import { accessibleName, setAttr } from './a11y.js';
function defaultWidth(array, prop, charWidth) {
    const example = array.find((item) => item[prop] !== undefined && item[prop] !== null);
    if (example !== undefined) {
        const value = example[prop];
        switch (typeof value) {
            case 'string':
                if (value.match(/^\d+(\.\d+)?$/)) {
                    return 6 * charWidth;
                }
                else if (value.includes(' ')) {
                    return 20 * charWidth;
                }
                else {
                    return 12 * charWidth;
                }
            case 'number':
                return 6 * charWidth;
            case 'boolean':
                return 5 * charWidth;
            case 'object':
                return false;
            default:
                return 8 * charWidth;
        }
    }
    return false;
}
const { div, span, button, input, select, option } = elements;
/*
The table's theme variables are read with a default, never declared on :host (#5667): a
declaration there beats the value a theme sets on :root or an ancestor. The row height is the
exception, because render() sets it on the element from `rowHeight`.
*/
const tableTouchSize = varDefault.tosiTableTouchSize('var(--tosi-touch-size, 44px)');
/**
 * How a table's columns divide its width: the grid tracks, and the width each column is
 * actually drawn at. Pure, so the grid (CSS) and the resize hit-test (JS) cannot disagree.
 *
 * When the columns add up to less than `available`, the leftover goes to the elastic
 * columns in proportion to their widths, or, if there are none, to `stretchAt` (the
 * `fullWidthHeader` column). Otherwise every column is drawn at its width.
 */
export function columnLayout(widths, elastic, stretchAt, available) {
    const total = widths.reduce((sum, w) => sum + w, 0);
    const elasticTotal = widths.reduce((sum, w, i) => (elastic[i] ? sum + w : sum), 0);
    if (elasticTotal > 0) {
        const extra = Math.max(0, available - total);
        return {
            // `minmax(Wpx, Wfr)`: the fr shares the space in proportion to the width, and the px
            // floor keeps a cell's content from sizing the track. Every row is its own grid, so a
            // content-sized track would draw the header and body at different widths (#102).
            tracks: widths.map((w, i) => elastic[i] ? `minmax(${w}px, ${w}fr)` : `${w}px`),
            drawn: widths.map((w, i) => elastic[i] ? w + (extra * w) / elasticTotal : w),
            stretches: true,
        };
    }
    const extra = stretchAt === -1 ? 0 : Math.max(0, available - total);
    return {
        tracks: widths.map((w, i) => (i === stretchAt ? '1fr' : `${w}px`)),
        drawn: widths.map((w, i) => (i === stretchAt ? w + extra : w)),
        stretches: stretchAt !== -1,
    };
}
const passThru = (array) => array;
// One ValueRenderer per typed column, cached: `Intl.*Format` construction is the
// expensive part and a column's renderer is stable for its lifetime. Returns null
// when the column has no `type` or supplies its own `dataCell` (which always wins).
const columnRenderers = new WeakMap();
function columnRenderer(col) {
    if (!col.type || col.dataCell)
        return null;
    let renderer = columnRenderers.get(col);
    if (!renderer) {
        renderer = valueRenderer(col.type);
        columnRenderers.set(col, renderer);
    }
    return renderer;
}
/*
How tall an element this browser will actually lay out (tosijs-ui#82).

Probed rather than hardcoded, because the number is engine- AND VERSION-specific. Two
measurements from this project, both real:

  Chrome 151 (Electron), reported in #82   16777214px  (2^24 − 2)
  Playwright Chromium, measured here       33554428px  (2^25 − 4)

A factor of two apart, in the same engine family. Any constant we picked would be wrong for
somebody, and wrong in the direction that silently drops their rows — so ask the browser.

**Ask far above any plausible clamp.** An earlier version of this probe asked for exactly
2^25 and, in the engine above, got 33554428 back — four pixels under the request, which is
indistinguishable from ordinary sub-pixel rounding. It returned the true ceiling only by
luck; had the clamp been higher it would have reported the REQUEST as the ceiling and
under-capped every table. 1e9 is unambiguous: measured, every engine tried clamps it, and an
engine that does not simply gets no effective cap, which is harmless.

Cached per page: it cannot change, and a forced layout per table would be a silly price for
a constant. Returns 0 where there is no layout to probe (SSR, happy-dom), and callers fall
back rather than deriving a cap from a zero.
*/
let maxElementHeightCache = 0;
export function probeMaxElementHeight() {
    if (maxElementHeightCache)
        return maxElementHeightCache;
    if (typeof document === 'undefined' || !document.body)
        return 0;
    const probe = document.createElement('div');
    probe.style.cssText =
        'position:absolute;top:0;left:0;width:0;visibility:hidden;pointer-events:none';
    document.body.appendChild(probe);
    const heightAt = (px) => {
        probe.style.height = `${px}px`;
        return Math.floor(probe.getBoundingClientRect().height);
    };
    /*
    HALVE UNTIL IT LAYS OUT. Not a single ask, because engines disagree about what happens
    above the ceiling — and the disagreement is silent.
  
    The original probe asked for 1e9 once and took the answer, on the reasoning (recorded above)
    that "every engine tried clamps it". Firefox does not: it returns **0**, and 0 is
    indistinguishable here from "no layout to probe". So `derivedMaxVisibleRows` fell back to
    the flat 10000 that #82 exists to replace, and every Firefox user quietly got the old cap
    while the feature reported working everywhere else. Measured:
  
        1e9 → 0        1e8 → 0        1e7 → 10000000        1e6 → 1000000
  
    Halving converges on the real ceiling within a factor of two on any engine, clamping or
    not, in at most a dozen forced layouts — once per page, cached. A decade ladder would
    answer 1e7 for Firefox and leave most of the real ceiling unused.
    */
    let laidOut = 0;
    let ask = 1_000_000_000;
    // 1e9 halved 12 times is ~244k px — still ~8000 rows at 30px, well past any useful table,
    // so a floor here costs nothing and guarantees termination.
    for (let i = 0; i < 12 && ask >= 100_000; i += 1) {
        laidOut = heightAt(ask);
        if (laidOut > 0)
            break;
        ask = Math.floor(ask / 2);
    }
    probe.remove();
    maxElementHeightCache = laidOut > 0 ? laidOut : 0;
    return maxElementHeightCache;
}
/**
 * Rows that fit inside the browser's layout ceiling.
 *
 * `fallback` covers the two cases where the ceiling tells us nothing: no DOM to probe, and
 * `rowHeight: 0`. The second is not a measurement failure but a different regime — with no
 * fixed row height there is no virtualisation, so every row becomes a real DOM node and the
 * cost genuinely is O(n). A cap earns its keep there; in virtual mode it does not.
 */
export function derivedMaxVisibleRows(maxElementHeightPx, rowHeight, fallback = 10000) {
    if (!(maxElementHeightPx > 0) || !(rowHeight > 0))
        return fallback;
    return Math.max(1, Math.floor(maxElementHeightPx / rowHeight));
}
/**
 * Rows past which `rowHeight: 0` is worth mentioning (#84).
 *
 * The docs recommend that mode for "smaller tables, or tables with variable row-heights",
 * so this sits well above any table anyone chose it for deliberately and well below the
 * point where the O(n) costs become the thing you notice.
 */
const NON_VIRTUAL_ROW_ADVICE = 1000;
/** A cell's 1-based column. A control's is on the wrapper around it (`controlCell`). */
const colIndexOf = (cell) => parseInt(cell.closest('[aria-colindex]')?.getAttribute('aria-colindex') || '', 10);
export class TosiTable extends withAttributes({
    rowHeight: 30,
    charWidth: 15,
    minColumnWidth: 30,
    select: false,
    multiple: false,
    pinnedTop: 0,
    pinnedBottom: 0,
    nosort: false,
    nohide: false,
    noreorder: false,
    localized: false,
    nopreservescroll: false,
    editable: false,
    fullWidthHeader: false,
    elastic: false,
}) {
    static preferredTagName = 'tosi-table';
    // Layout: a single .scroll-area inside :host is the only scroll container
    // (both axes). It also hosts the virtualised visible-rows listBinding, so
    // virtualisation reads from the same scroll context that sticky cells stick
    // against. The header, optional pinned-top tbody, and optional pinned-bottom
    // tbody are siblings inside .scroll-area; the pinned tbodies use
    // `display: contents` so their stamped .tr rows participate in
    // .scroll-area's layout directly. Each .tr is its own CSS grid keyed off
    // --tosi-table-grid-columns, so column resize updates one variable and every
    // row reflows.
    static lightStyleSpec = {
        ':host': {
            touchAction: 'manipulation',
            '--tosi-table-row-height': '32px',
            display: 'block',
            overflow: 'hidden',
            background: varDefault.tosiTableBg('var(--tosi-bg, #fff)'),
        },
        ':host .scroll-area': {
            width: '100%',
            height: '100%',
            overflow: 'auto',
            overscrollBehavior: 'none',
            /*
            The space to the right of the columns, when they add up to less than the table's width,
            is painted --tosi-table-fill (transparent by default, so the table's background shows).
            `local` attaches the gradient to the scrolled content, so the boundary stays at the
            columns' right edge.
            */
            backgroundImage: `linear-gradient(90deg, transparent ${vars.tosiTableGridRowWidth}, ${varDefault.tosiTableFill('transparent')} ${vars.tosiTableGridRowWidth})`,
            backgroundAttachment: 'local',
        },
        // The thead and pinned tbodies are layout pass-throughs so their .tr rows
        // are direct children of .scroll-area for sticky positioning. Without
        // display:contents, the .tr can only stick within its narrow parent and
        // scrolls out of view as soon as the parent does.
        ':host .thead, :host .tbody': {
            display: 'contents',
        },
        ':host .control-cell': {
            display: 'contents',
        },
        ':host .tr': {
            display: 'grid',
            gridTemplateColumns: vars.tosiTableGridColumns,
            width: vars.tosiTableGridRowWidth,
            height: vars.tosiTableRowHeight,
            background: varDefault.tosiTableBg('var(--tosi-bg, #fff)'),
        },
        ':host .thead .tr': {
            position: 'sticky',
            top: '0',
            zIndex: '2',
            background: varDefault.tosiTableHeaderBg(varDefault.tosiTableBg('var(--tosi-bg, #fff)')),
        },
        // Per-row sticky offsets are set inline in tagPinnedRows so multiple
        // pinned rows stack instead of overlapping at the same sticky position.
        ':host .tbody-pinned-top .tr, :host .tbody-pinned-bottom .tr': {
            position: 'sticky',
            zIndex: '1',
        },
        ':host .th, :host .td': {
            overflow: 'hidden',
            whiteSpace: 'nowrap',
            textOverflow: 'ellipsis',
            display: 'flex',
            alignItems: 'center',
            height: vars.tosiTableRowHeight,
            lineHeight: vars.tosiTableRowHeight,
        },
        ':host .col-pinned': {
            position: 'sticky',
            zIndex: '1',
            background: varDefault.tosiTableBg('var(--tosi-bg, #fff)'),
        },
        ':host .th.col-pinned': {
            zIndex: '3',
            background: varDefault.tosiTableHeaderBg(varDefault.tosiTableBg('var(--tosi-bg, #fff)')),
        },
        /*
        Alternating cluster backgrounds, applied by REDEFINING the table background variable on
        the row rather than by setting `background` on it.
    
        Two things fall out of that, and both are the reason for it. `.col-pinned` cells carry
        their own opaque background — they have to, they scroll over other cells — so a plain
        row background would leave a pinned column reading as a hole through every other group;
        inheriting the variable stripes them automatically. And it keeps the stripe out of the
        specificity contest with `.tr[aria-selected] .td`, which sets `background` directly and
        must keep winning — a selected row that renders as merely striped is unusable.
    
        Only odd groups are tinted, so the default is a stripe over the table's own background
        rather than two competing colours.
        */
        /*
        Cells of a `nonRepeatingGroupedRowCells` column, on every row but the first of its
        group. Never `display: none` on the cell: every cell is an item of the row's grid, so
        removing one pulls each later cell a column to the left and the row renders under the
        wrong headers. Hidden cells hold their track and drop out of the accessibility tree,
        which is what is wanted for a value the group already stated once.
        */
        /*
        Hide the CONTENT, keep the BOX.
    
        This was `visibility: hidden`, which also stops the cell painting its background — and a
        `.col-pinned` cell's opaque background is the only thing masking the columns sliding
        underneath it when the table is scrolled horizontally. So repeated cells in a pinned
        column became windows onto the scrolled content behind them (reported against 1.10.0's
        row grouping).
    
        `color: transparent` leaves the box painted, so the background still masks. Element
        children (an icon renderer, a custom `dataCell`'s input) need `display: none` — they are
        not text and transparency does not reach them. `user-select: none` keeps the invisible
        text out of a selection, so what you copy matches what you see.
    
        Note this is deliberately NOT hidden from assistive technology, unlike the old rule. A
        screen-reader user has no visual grouping cue, so hearing the invoice number on each row
        of its group is more useful than silence — the value really is that row's data, and only
        the visual repetition was worth removing.
        */
        ':host .tr:not(.table-cluster-first) .cluster-repeat': {
            color: 'transparent',
            userSelect: 'none',
        },
        ':host .tr:not(.table-cluster-first) .cluster-repeat > *': {
            display: 'none',
        },
        ':host .tr.table-cluster-odd': {
            _tosiTableBg: varDefault.tosiTableClusterOddBg('color-mix(in srgb, var(--tosi-text, #000) 6%, var(--tosi-bg, #fff))'),
        },
        ':host .tr[aria-selected] .td': {
            background: varDefault.tosiTableSelectedBg('var(--tosi-accent, #0064d222)'),
        },
        ':host .td:focus, :host .th:focus': {
            outline: '2px solid var(--tosi-accent, #0064d2)',
            outlineOffset: '-2px',
            zIndex: '1',
        },
        ':host .col-pinned:focus': {
            zIndex: '4',
        },
        ':host .col-edge-right': {
            boxShadow: '1px 0 0 var(--tosi-table-edge-color, #0002)',
        },
        ':host .col-edge-left': {
            boxShadow: '-1px 0 0 var(--tosi-table-edge-color, #0002)',
        },
        ':host .row-edge-bottom': {
            boxShadow: '0 1px 0 var(--tosi-table-edge-color, #0002)',
        },
        ':host .row-edge-top': {
            boxShadow: '0 -1px 0 var(--tosi-table-edge-color, #0002)',
        },
        /*
        A row's detail is a child of the row that spans every column, on an implicit second grid
        line. The cells keep their fixed height, so only the row grows.
    
        It is sticky to the left edge and exactly as wide as the scroll area (`100cqw`; the
        scroll area is the query container only while `rowDetail` is set), so it stays put while
        the cells scroll sideways under it.
        */
        ':host .scroll-area.has-row-detail': {
            containerType: 'inline-size',
        },
        ':host .tr.row-expanded': {
            height: 'auto',
        },
        ':host .tr-detail': {
            gridColumn: '1 / -1',
            position: 'sticky',
            left: '0',
            width: '100cqw',
            boxSizing: 'border-box',
            padding: varDefault.tosiTableDetailPadding('var(--tosi-spacing-sm, 8px) var(--tosi-spacing, 16px)'),
            background: varDefault.tosiTableDetailBg('color-mix(in srgb, var(--tosi-text, #000) 4%, var(--tosi-bg, #fff))'),
            boxShadow: 'inset 0 1px 0 var(--tosi-table-edge-color, #0002)',
        },
        ':host .td.expander-cell': {
            justifyContent: 'center',
            padding: 0,
        },
        ':host .row-expander': {
            color: 'currentColor',
            background: 'none',
            boxShadow: 'none',
            padding: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '100%',
            height: '100%',
        },
        ':host .row-expander[hidden]': {
            display: 'none',
        },
        ':host .row-expander > *': {
            transition: chainTransition(['transform'], 0.15),
        },
        ':host .row-expander[aria-expanded="true"] > *': {
            transform: 'rotate(90deg)',
        },
        ':host .th .menu-trigger': {
            color: 'currentColor',
            background: 'none',
            padding: 0,
            lineHeight: tableTouchSize,
            height: tableTouchSize,
            width: tableTouchSize,
        },
        ':host [draggable="true"]': {
            cursor: 'ew-resize',
        },
        ':host [draggable="true"]:active': {
            background: varDefault.tosiTableDraggedHeaderBg('#0004'),
            color: varDefault.tosiTableDraggedHeaderColor('#fff'),
        },
        ':host .drag-over': {
            background: varDefault.tosiTableDropHeaderBg('#fff4'),
        },
    };
    /**
     * Optional JSON Schema for the row shape. Drives editable cells and validates edits.
     *
     * The SAME model `<tosi-schema-form>` uses (`src/schema-form/fields.ts`), so a cell and a
     * field agree about what a property is — one description of the data, two surfaces. That
     * was the point of building the model DOM-free: #44 asked for an editable table, and the
     * alternative was a second, drifting answer to "what control does this property want".
     */
    _schema = null;
    get schema() {
        return this._schema;
    }
    set schema(schema) {
        this._schema = schema;
        this.queueRender();
    }
    selectionChanged = () => {
        /* do not care */
    };
    /*
    Row detail (master/detail, #220).
  
    The detail is a child of the row's own element, so the list stays one element per item and
    the row simply gets taller. That is what tosijs's variable-height virtual list is for: with
    `minHeight` set, rows render at their natural height and the scroll position is
    interpolated. The table switches to that mode only while `rowDetail` is set, because the
    price is an approximate scrollbar, and a table without details should keep its exact one.
    */
    _rowDetail = null;
    _rowId = null;
    /** Keys of the expanded rows: `rowId(row)` when there is a `rowId`, else the row itself. */
    _expanded = new Set();
    /** One detail container per expanded row, kept so its state survives scrolling. */
    _detailEls = new Map();
    /** The row each detail was built from: a detail is only as current as its row. */
    _detailRows = new WeakMap();
    _detailCount = 0;
    /**
     * Builds the element shown under an expanded row, from that row's data. Return `null`
     * for a row with no detail. Called once per expansion: the element is kept while the row
     * stays expanded (scrolling it out of view and back does not rebuild it) and dropped when
     * the row collapses or the table's `array` is replaced.
     */
    get rowDetail() {
        return this._rowDetail;
    }
    set rowDetail(fn) {
        if (this._rowDetail === fn)
            return;
        this._rowDetail = fn;
        this._detailEls.clear();
        if (!fn)
            this._expanded.clear();
        this.queueRender();
    }
    /**
     * Which rows have a detail, for the `expander` column: a row this returns `false` for
     * gets no toggle. Unset, every row gets one.
     */
    rowHasDetail = null;
    /**
     * A stable id for a row. Without it expansion follows the row OBJECT, which is enough
     * for sorting and filtering; with it expansion also survives replacing `array` with new
     * objects, and `expandedRowIds` can be read and set.
     */
    get rowId() {
        return this._rowId;
    }
    set rowId(fn) {
        if (this._rowId === fn)
            return;
        this._rowId = fn;
        // Ids assigned before there was a `rowId` (a creator sets props in key order) apply now.
        this._expanded = new Set(fn ? (this._pendingExpandedIds ?? []) : []);
        this._pendingExpandedIds = null;
        this._detailEls.clear();
        this.queueRender();
    }
    _pendingExpandedIds = null;
    _warnedPendingIds = false;
    /**
     * Ids of the expanded rows. Needs `rowId`; without one this reads empty. Assigning it
     * fires no `rowexpand` / `rowcollapse`: those report a toggle, not a restore.
     */
    get expandedRowIds() {
        return this._rowId ? [...this._expanded] : [];
    }
    set expandedRowIds(ids) {
        if (!this._rowId) {
            // Held until `rowId` is set; without one there is nothing to match an id against.
            this._pendingExpandedIds = ids ? [...tosiValue(ids)] : null;
            return;
        }
        this._expanded = new Set(ids ? tosiValue(ids) : []);
        for (const key of [...this._detailEls.keys()]) {
            if (!this._expanded.has(key))
                this._detailEls.delete(key);
        }
        this.syncStampedDetails();
    }
    /*
    The data was replaced. Without a `rowId` expansion follows the row OBJECT, so a row that
    is still in the new data stays expanded with its detail, and one that is gone is
    forgotten (it could never match again, and holding it would keep the old data alive).
    With a `rowId` the ids carry over, and `detailFor` rebuilds any detail whose row object
    changed.
    */
    forgetDetails(next) {
        if (this._rowId || this._expanded.size === 0)
            return;
        const present = new Set(next);
        for (const row of [...this._expanded]) {
            if (!present.has(row)) {
                this._expanded.delete(row);
                this._detailEls.delete(row);
            }
        }
    }
    detailKey(row) {
        const raw = tosiValue(row);
        return this._rowId ? this._rowId(raw) : raw;
    }
    isRowExpanded(row) {
        return row != null && this._expanded.has(this.detailKey(row));
    }
    /**
     * Expand or collapse a row's detail (`open` omitted toggles). Fires `rowexpand` or
     * `rowcollapse` with `detail: { row, element }`. The toggled row keeps its place on
     * screen.
     */
    toggleRowDetail(row, open) {
        if (row == null || !this._rowDetail)
            return;
        const raw = tosiValue(row);
        // Pinned rows are not expandable.
        if (this.effectivePinnedTopData.includes(raw) ||
            this.effectivePinnedBottomData.includes(raw)) {
            return;
        }
        const key = this.detailKey(raw);
        const was = this._expanded.has(key);
        const want = open ?? !was;
        if (want === was)
            return;
        // Collapsing is always allowed; opening is not, on a row `rowHasDetail` rules out.
        if (want && this.rowHasDetail && !this.rowHasDetail(raw))
            return;
        let element = this._detailEls.get(key) ?? null;
        if (want) {
            element = this.detailFor(raw, key);
            if (!element)
                return;
            this._expanded.add(key);
        }
        else {
            this._expanded.delete(key);
            this._detailEls.delete(key);
        }
        const rowEl = this.stampedRow(raw);
        if (rowEl)
            this.syncDetail(rowEl, raw);
        // The list anchors itself across a height change (tosijs 1.10.9), so the toggled row
        // keeps its place without a scrollTop correction here.
        this.remeasureRows();
        this.dispatchEvent(new CustomEvent(want ? 'rowexpand' : 'rowcollapse', {
            bubbles: true,
            detail: { row: raw, element: element?.firstElementChild ?? null },
        }));
    }
    /** The detail container for a row, built on first use. `null` when the row has none. */
    detailFor(raw, key) {
        /*
        Reused only for the row OBJECT it was built from. With a `rowId`, replacing the data
        gives the same key a new row, and a row of the old data can still be stamped once more
        before the table re-renders; a cache that trusted the key alone handed the new row a
        detail built from the old one.
        */
        const cached = this._detailEls.get(key);
        if (cached && this._detailRows.get(cached) === raw)
            return cached;
        const content = this._rowDetail?.(raw);
        if (!content)
            return null;
        this._detailCount += 1;
        const container = div({
            class: 'tr-detail',
            id: `${this.instanceId}-detail-${this._detailCount}`,
            // It lives inside its row, and a row holds cells: one spanning the whole row.
            role: 'gridcell',
            'aria-colspan': String(this.visibleColumns.length),
        }, content);
        this._detailEls.set(key, container);
        this._detailRows.set(container, raw);
        return container;
    }
    stampedRow(raw) {
        if (!this._scrollArea)
            return undefined;
        const group = getListBinding(this._scrollArea)?.itemToElement.get(raw);
        return group?.[0];
    }
    /** A row's cells: its children, less the detail that an expanded row also holds. */
    rowCells(rowEl) {
        return Array.from(rowEl.children)
            .filter((el) => !el.classList.contains('tr-detail'))
            .map((el) => 
        // The control is the cell to everyone but a screen reader (`controlCell`).
        el.classList.contains('control-cell')
            ? el.firstElementChild
            : el);
    }
    /*
    Make one stamped row agree with the expansion state. Runs when a row is stamped (rows are
    created and destroyed as the table scrolls) and when a row is toggled.
    */
    syncDetail(rowEl, row) {
        /*
        A row of a scroll area this table has already replaced. Its list binding updates on a
        throttle, so it can stamp once more after a re-render (reported upstream on the tosijs
        board, #3230), and a detail container is ONE
        element: appending it here would take it out of the live row and into a detached one.
        */
        if (rowEl.closest('.scroll-area.-stale'))
            return;
        const raw = tosiValue(row);
        const expanded = this._rowDetail != null && this.isRowExpanded(raw);
        const detail = expanded ? this.detailFor(raw, this.detailKey(raw)) : null;
        // `rowDetail` returned null for a row marked expanded (through `expandedRowIds`, say).
        if (expanded && !detail)
            this._expanded.delete(this.detailKey(raw));
        for (const child of Array.from(rowEl.children)) {
            if (child.classList.contains('tr-detail') && child !== detail) {
                child.remove();
            }
        }
        if (detail && detail.parentElement !== rowEl)
            rowEl.append(detail);
        rowEl.classList.toggle('row-expanded', detail != null);
        const toggle = rowEl.querySelector(':scope > .td > .row-expander');
        if (toggle) {
            toggle.setAttribute('aria-expanded', String(detail != null));
            if (detail)
                toggle.setAttribute('aria-controls', detail.id);
            else
                toggle.removeAttribute('aria-controls');
            toggle.hidden =
                this._rowDetail == null ||
                    (this.rowHasDetail != null && !this.rowHasDetail(raw));
        }
    }
    syncStampedDetails() {
        if (!this._scrollArea)
            return;
        for (const rowEl of this._scrollArea.querySelectorAll(':scope > .tr')) {
            const item = getListItem(rowEl);
            if (item != null)
                this.syncDetail(rowEl, item);
        }
        this.remeasureRows();
    }
    /** Have the virtual list re-measure its rows after one changed height. */
    remeasureRows() {
        if (!this._scrollArea)
            return;
        const binding = getListBinding(this._scrollArea);
        binding?.update(binding.array, true);
    }
    /** Is this event target inside one of THIS table's row details? */
    inDetail(target) {
        if (!(target instanceof Element))
            return false;
        const detail = target.closest('.tr-detail');
        return detail != null && this.contains(detail);
    }
    rowRendered = null;
    selectedKey = Symbol('selected');
    selectBinding = (elt, obj) => {
        if (obj == null)
            return;
        // "true", not empty: an empty aria-selected says nothing to a screen reader.
        setAttr(elt, 'aria-selected', obj[this.selectedKey] === true ? 'true' : null);
    };
    /**
     * Most rows the table will lay out. Set it to override; leave it alone and it is
     * DERIVED from what the browser can actually lay out (see `derivedMaxVisibleRows`).
     *
     * **This is a LAYOUT limit, not a rendering-cost limit** — which is where the old flat
     * `10000` went wrong. A virtual `listBinding` renders only the visible window, so the UI
     * side is O(1) in row count and the size of the array is irrelevant to render cost. The
     * one thing that grows is the spacer element's height, and the one hard failure is the
     * browser refusing to lay out an element that tall. So the cap belongs at
     * `maxElementHeight / rowHeight`, not at a number someone picked.
     *
     * The old value was ~42x more conservative than that, and it silently `slice`d
     * everything past it — a 25,000-row table showed 10,000, said nothing, and every count,
     * filter and sort ran on the truncated set (tosijs-ui#82). Consumers routinely load
     * 300k+ rows with no UI cost at all, so the number was wrong in the direction that loses
     * data, and it was documented nowhere.
     */
    get maxVisibleRows() {
        return (this._maxVisibleRows ??
            derivedMaxVisibleRows(probeMaxElementHeight(), this.rowHeight));
    }
    set maxVisibleRows(rows) {
        if (this._maxVisibleRows !== rows) {
            this._maxVisibleRows = rows;
            this.queueRender();
        }
    }
    _maxVisibleRows;
    /** So the truncation notice is printed once per table, not once per render. */
    _warnedTruncation = false;
    // Region elements rendered in render(). The visible-rows listBinding lives
    // on _scrollArea (the single scroll container); pinned tbodies are
    // display:contents wrappers each holding their own listBinding.
    _head = null;
    _scrollArea = null;
    _tbodyTop = null;
    _tbodyBottom = null;
    _pinnedRowEdgeObserver = null;
    _rowRoleObserver = null;
    // Cache the cells array per row to preserve array identity across getCells
    // calls — consumers compare by reference.
    _rowCellsCache = new WeakMap();
    // Resolve the row item from a cell or any element inside a row. Cells live
    // inside list-bound `.tr` rows, so getListItem walks up to find the item.
    itemFor(cell) {
        return getListItem(cell);
    }
    // Resolve the cells of a row by checking each region's listBinding.
    cellsFor(item) {
        const key = tosiValue(item);
        for (const region of [
            this._tbodyTop,
            this._scrollArea,
            this._tbodyBottom,
        ]) {
            if (!region)
                continue;
            const binding = getListBinding(region);
            if (!binding)
                continue;
            const rowEls = binding.itemToElement.get(key);
            if (rowEls && rowEls.length > 0) {
                const row = rowEls[0];
                let cached = this._rowCellsCache.get(row);
                if (!cached) {
                    cached = this.rowCells(row);
                    this._rowCellsCache.set(row, cached);
                }
                return cached;
            }
        }
        return undefined;
    }
    get value() {
        return {
            array: this.array,
            filter: this.filter,
            columns: this.columns,
        };
    }
    set value(data) {
        const { array, columns, filter } = tosiValue(data);
        if (this._array !== array ||
            this._columns !== columns ||
            this._filter !== filter) {
            this.queueRender();
        }
        if (this._array !== array)
            this.forgetDetails(array || []);
        this._array = array || [];
        // Our own placeholder handed back (`table.value = { ...table.value, array }`) means
        // "infer", not "no columns": storing it fixed the table at zero columns.
        this._columns = columns && columns !== this._noColumns ? columns : null;
        this._filter = filter || passThru;
    }
    rowData = {
        visible: [],
        pinnedTopData: [],
        pinnedBottomData: [],
    };
    _array = [];
    _columns = null;
    /*
    What `columns` reads while there is nothing to infer from: one list per table rather than a
    new [] on every read, and recognisably ours, so handing it back means "infer", not "none".
    */
    _noColumns = [];
    /*
    The columns the CURRENT DOM was built from — see `setColumnWidths`. Not `_columns`: that one
    changes the instant a caller assigns it, which is exactly the window this exists to cover.
    */
    _renderedCols = [];
    _filter = passThru;
    _sort = null;
    _rowGroupId = null;
    _visibleGroupedRowIds = null;
    /*
    Memo for the filter → force → sort → cluster pipeline (#147).
  
    Correcting the order moved the sort from "at most `maxVisibleRows` rows" to "every matching
    row", which is the price of sorting the actual table. Measured on 300k rows: a broad sort is
    **108ms**, against 2.9ms for the old (wrong) window-first order. Paying that once when the
    user clicks a column header is fine. Paying it on `pinColumns()`, a schema change or a
    column resize — all of which call `queueRender` and none of which change the row order — is
    not, and would read as the O(1)-in-rows claim quietly breaking.
  
    So the result is cached against the identities that actually determine it. Everything else
    that triggers a render reuses it. What identities can't show, rows changed in place, drops it:
    setting `array`, or sorting by a column. (1.20.10 keyed a column sort by its name, so both
    showed stale rows until 1.21.0.) With no sort set (the common case) the whole pipeline is
    0.9ms and this never earns its keep — it exists for the case where the fix would otherwise
    regress a real table.
    */
    _visibleMemo = null;
    computeVisibleRows(baseData, groupId, sort) {
        const sortCol = this._columns?.find((c) => c.sort === 'ascending' || c.sort === 'descending');
        const sortKey = this._sort ?? (sortCol ? `${sortCol.prop}:${sortCol.sort}` : null);
        const sortValue = this._sort ? undefined : sortCol?.sortValue;
        const groupKey = this._rowGroupId ??
            (this._nonRepeatingGroupedRowCells
                ? this._nonRepeatingGroupedRowCells.join('\0')
                : null);
        const limit = this.maxVisibleRows;
        const memo = this._visibleMemo;
        if (memo &&
            memo.array === this._array &&
            memo.filter === this._filter &&
            memo.sortKey === sortKey &&
            memo.sortValue === sortValue &&
            memo.groupKey === groupKey &&
            memo.forcedIds === this._visibleGroupedRowIds &&
            memo.pinnedTop === this.pinnedTop &&
            memo.pinnedBottom === this.pinnedBottom &&
            memo.pinnedTopRows === this._pinnedTopRows &&
            memo.pinnedBottomRows === this._pinnedBottomRows &&
            memo.maxVisibleRows === limit) {
            return memo.result;
        }
        let rows = this.filter(baseData);
        /*
        Forcing runs BEFORE the sort, so a row re-admitted by `visibleGroupedRowIds` is ordered
        like any other row rather than being tacked on the end. It re-admits from the full
        pre-filter set, which is what `baseData` now is.
        */
        if (groupId) {
            rows = withForcedGroups(rows, baseData, groupId, this._visibleGroupedRowIds);
        }
        /*
        `filter` defaults to `passThru`, which returns the SAME array — sorting it in place would
        reorder the caller's data. Copy only when we are about to mutate.
        */
        if (sort)
            rows = rows.slice().sort(sort);
        // Clustering LAST — the spec is "grouped, then sorted within the grouping", so any other
        // sort is applied first and survives inside each group.
        if (groupId)
            rows = clusterByGroup(rows, groupId);
        // The window, last: it is a layout ceiling on what gets DRAWN.
        if (rows.length > limit) {
            if (!this._warnedTruncation) {
                this._warnedTruncation = true;
                console.warn(`<tosi-table> is showing ${limit.toLocaleString()} of ${rows.length.toLocaleString()} matching rows.\n` +
                    `  maxVisibleRows is ${limit.toLocaleString()}${this._maxVisibleRows === undefined
                        ? ` — derived from this browser's maximum element height (${probeMaxElementHeight().toLocaleString() || 'unknown'}px) at rowHeight ${this.rowHeight}.`
                        : ' — set explicitly on this element.'}\n` +
                    `  Filtering and sorting run over the FULL set, so the rows shown are the right\n` +
                    `  ones — there are simply more of them than the browser can lay out. Raise it\n` +
                    `  with \`table.maxVisibleRows = n\`, or narrow the filter.`);
            }
            rows = rows.slice(0, limit);
        }
        this._visibleMemo = {
            array: this._array,
            filter: this._filter,
            sortKey,
            sortValue,
            groupKey,
            forcedIds: this._visibleGroupedRowIds,
            pinnedTop: this.pinnedTop,
            pinnedBottom: this.pinnedBottom,
            pinnedTopRows: this._pinnedTopRows,
            pinnedBottomRows: this._pinnedBottomRows,
            maxVisibleRows: limit,
            result: rows,
        };
        return rows;
    }
    _nonRepeatingGroupedRowCells = null;
    // Optional explicit arrays of pinned items. When set, they are managed
    // separately from `array` and override the `pinnedTop` / `pinnedBottom`
    // count-based slicing.
    _pinnedTopRows;
    _pinnedBottomRows;
    /*
    `null`, not `undefined`, when unset: tosijs's element creator assigns a prop as a PROPERTY only
    when the instance's current value isn't `undefined`, and otherwise as an attribute — so
    `tosiTable({ pinnedTopRows: [...] })` was silently ignored (tosijs board #2464).
    */
    get pinnedTopRows() {
        return this._pinnedTopRows ?? null;
    }
    set pinnedTopRows(rows) {
        this._pinnedTopRows = rows ? tosiValue(rows) : undefined;
        this.queueRender();
    }
    get pinnedBottomRows() {
        return this._pinnedBottomRows ?? null;
    }
    set pinnedBottomRows(rows) {
        this._pinnedBottomRows = rows ? tosiValue(rows) : undefined;
        this.queueRender();
    }
    // Resolve pinned-top items. If pinnedTopRows is set, it wins; otherwise
    // slice the first `pinnedTop` items from `_array`.
    get effectivePinnedTopData() {
        if (this._pinnedTopRows)
            return this._pinnedTopRows;
        return this.pinnedTop > 0 ? this._array.slice(0, this.pinnedTop) : [];
    }
    get effectivePinnedBottomData() {
        if (this._pinnedBottomRows)
            return this._pinnedBottomRows;
        return this.pinnedBottom > 0 ? this._array.slice(-this.pinnedBottom) : [];
    }
    // Visible (non-pinned) data. With explicit pinnedTopRows/pinnedBottomRows,
    // _array is rendered untouched; otherwise we slice off the count-pinned ends.
    get effectiveBaseData() {
        if (this._pinnedTopRows || this._pinnedBottomRows)
            return this._array;
        return this._array.slice(this.pinnedTop, this._array.length - this.pinnedBottom);
    }
    constructor() {
        super();
        this.rowData = tosi({
            [this.instanceId]: this.rowData,
        })[this.instanceId];
    }
    get array() {
        return this._array;
    }
    set array(newArray) {
        const next = tosiValue(newArray);
        if (next !== this._array)
            this.forgetDetails(next);
        this._array = next;
        // The same array again means it was changed in place: `rows.push(row); table.array = rows`.
        this._visibleMemo = null;
        this.queueRender();
    }
    get filter() {
        return this._filter;
    }
    set filter(filterFunc) {
        if (this._filter !== filterFunc) {
            this._filter = filterFunc;
            this.queueRender();
        }
    }
    get rowGroupId() {
        return this._rowGroupId;
    }
    set rowGroupId(fn) {
        if (this._rowGroupId !== fn) {
            this._rowGroupId = fn;
            this.queueRender();
        }
    }
    get visibleGroupedRowIds() {
        return this._visibleGroupedRowIds;
    }
    set visibleGroupedRowIds(ids) {
        this._visibleGroupedRowIds = ids ? tosiValue(ids) : null;
        this.queueRender();
    }
    get nonRepeatingGroupedRowCells() {
        return this._nonRepeatingGroupedRowCells;
    }
    set nonRepeatingGroupedRowCells(props) {
        this._nonRepeatingGroupedRowCells = props ? tosiValue(props) : null;
        this.queueRender();
    }
    /** The grouping function in force, or null when the table is ungrouped. */
    /*
    Per-RENDER memo of row -> group id.
  
    The id is computed several times for the same row in one pass — clustering, parity,
    first-of-group, the counts, then again per stamped row for its classes — and the inferred
    form does a `JSON.stringify` each time. On a few thousand grouped rows that adds up.
  
    Replaced on every render rather than kept, and that is the whole safety argument: a cached
    id must never outlive the values it was derived from. Mutate a row and the next render
    starts a fresh map, so a stale id cannot survive into a grouping that disagrees with the
    data. Keeping one across renders would buy a little more and risk exactly the bug this
    feature is about — rows silently clustered by what they used to say.
    */
    _groupIdMemo = new WeakMap();
    get groupIdFn() {
        const groupId = resolveRowGroupId(this._rowGroupId, this._nonRepeatingGroupedRowCells);
        if (!groupId)
            return null;
        const memo = this._groupIdMemo;
        return (row) => {
            // WeakMap keys must be objects; a primitive row is rare but must not throw.
            if (row === null || typeof row !== 'object')
                return groupId(row);
            const hit = memo.get(row);
            if (hit !== undefined)
                return hit;
            const id = groupId(row);
            memo.set(row, id);
            return id;
        };
    }
    /**
     * This row's group id, or null when the table is ungrouped.
     *
     * Public because the grouping may be INFERRED from `nonRepeatingGroupedRowCells`, in which
     * case the consumer never wrote the function and cannot reproduce its ids — which would
     * leave `rowGroupCounts` keyed by strings they have no way to construct.
     */
    groupIdFor(row) {
        const groupId = this.groupIdFn;
        return groupId ? groupId(row) : null;
    }
    /**
     * Per-group `{ visible, total }` counts — rendered rows against rows before filtering.
     *
     * For cells that report or control their own group: "showing 2 of 7", or a toggle that
     * adds the group to `visibleGroupedRowIds`. The table is the only thing that sees both
     * sides of the filter, so this is the piece a custom cell renderer cannot derive itself.
     *
     * Recomputed each render, and always a Map — empty when ungrouped — so callers can `.get()`
     * without a null check. Groups filtered away entirely are present with `visible: 0`;
     * pinned rows sit outside grouping and are not counted.
     */
    get rowGroupCounts() {
        return this._rowGroupCounts;
    }
    /*
    Grouping facts for the CURRENT visible rows, recomputed each render.
  
    The table is virtual-scrolled, so a stamped row cannot ask the DOM which group it is in or
    whether it is the first of one — it asks this instead. Null whenever the table is
    ungrouped, which is also what makes every grouping code path below a single null check.
    */
    _grouping = null;
    _rowGroupCounts = new Map();
    /**
     * Keep the reader in place across a re-render (default `true`).
     *
     * Set `false` when a render means "here is a different dataset" rather than "here is the
     * same data, re-viewed" — then starting at the top is the correct answer.
     *
     * Backed by the `nopreservescroll` ATTRIBUTE so it is settable from markup like every
     * other boolean here (`nosort`, `nohide`, `noreorder`). The inverted name is not
     * gratuitous: this defaults to `true`, and a presence-only attribute can only ever turn
     * something ON — so a `preservescroll` attribute could never express "off", which is the
     * only thing anyone needs to say. Getting this wrong is unfixable after release without a
     * rename, so it is settled here rather than later.
     */
    get preserveScroll() {
        return !this.nopreservescroll;
    }
    set preserveScroll(value) {
        this.nopreservescroll = !value;
    }
    /*
    The row the reader was looking at, captured before the DOM is thrown away.
  
    Anchored to a ROW rather than to `scrollTop`, because the pixel is not what anyone means by
    "where I was". Expand a group above the viewport and the same `scrollTop` shows entirely
    different rows; the same row at the same offset is what stays put.
    */
    /** Horizontal scroll offset to put back after a re-render. */
    _scrollLeft = 0;
    /** In-flight scroll restore, so a newer one supersedes it and gestures can cancel it. */
    _scrollRestore = null;
    _scrollAnchor = null;
    // null, not undefined, for none: that is what lets `tosiTable({ sort })` set it (#2857).
    get sort() {
        if (this._sort) {
            return this._sort;
        }
        const sortColumn = this._columns?.find((c) => c.sort === 'ascending' || c.sort === 'descending');
        if (!sortColumn) {
            return null;
        }
        /*
        Two defects lived in these three lines (tosijs-ui#62).
    
        It keyed on `prop`, so a column whose `dataCell` shows something else sorted by a value
        the reader cannot see. And `>` is a LEXICAL compare, so any column of numeric strings
        sorted by first digit — `'9' > '399'` is true, and real data is full of numeric strings
        from CSV, BigQuery and JSON. Worse, `a > b ? 1 : -1` never returns 0, so two equal
        values each claimed to be greater than the other; `Array.sort` is entitled to turn an
        inconsistent comparator into arbitrary output rather than merely wrong output.
        */
        const { prop, sortValue } = sortColumn;
        const key = sortValue ?? ((row) => row[prop]);
        return naturalSorter(key, sortColumn.sort === 'ascending');
    }
    set sort(sortFunc) {
        if (this._sort !== (sortFunc ?? null)) {
            this._sort = sortFunc ?? null;
            this.queueRender();
        }
    }
    get columns() {
        if (!Array.isArray(this._columns)) {
            const { _array } = this;
            /*
            Inferred from the first row, and NOT remembered while there is none.
      
            Caching the inference from an empty array fixed the table at zero columns: a table whose
            data arrives later (any async store, <tosi-crud> with no schema) listed "3 records" and
            showed nothing, because the empty list it was asked about first was the only one it
            ever inferred from.
            */
            if (!_array.length)
                return this._noColumns;
            this._inferred = Object.keys(_array[0] || {}).map((prop) => {
                const width = defaultWidth(_array, prop, this.charWidth);
                return {
                    name: prop.replace(/([a-z])([A-Z])/g, '$1 $2').toLocaleLowerCase(),
                    prop,
                    align: typeof _array[0][prop] === 'number' ||
                        (_array[0][prop] !== '' && !isNaN(_array[0][prop]))
                        ? 'right'
                        : 'left',
                    visible: width !== false,
                    width: width ? width : 0,
                };
            });
            this._columns = this._inferred;
        }
        return this._columns;
    }
    // The columns this table worked out itself, while they are the ones it has.
    _inferred = null;
    /** @internal Nobody chose the columns: they are what the first row has. */
    get columnsInferred() {
        return this._columns === null || this._columns === this._inferred;
    }
    set columns(newColumns) {
        this._columns = newColumns === this._noColumns ? null : newColumns;
        this.queueRender();
    }
    get visibleColumns() {
        const visible = this.columns.filter((c) => c.visible !== false);
        const left = visible.filter((c) => c.pinned === 'left');
        const middle = visible.filter((c) => !c.pinned);
        const right = visible.filter((c) => c.pinned === 'right');
        return [...left, ...middle, ...right];
    }
    /** @deprecated Set pinned: 'left' on individual columns instead */
    get pinnedLeft() {
        return this.visibleColumns.filter((c) => c.pinned === 'left').length;
    }
    /** @deprecated Set pinned: 'left' on individual columns instead */
    set pinnedLeft(n) {
        const visible = this.columns.filter((c) => c.visible !== false);
        for (const col of visible) {
            if (col.pinned === 'left')
                delete col.pinned;
        }
        for (let i = 0; i < n && i < visible.length; i++) {
            visible[i].pinned = 'left';
        }
        this.queueRender();
    }
    /** @deprecated Set pinned: 'right' on individual columns instead */
    get pinnedRight() {
        return this.visibleColumns.filter((c) => c.pinned === 'right').length;
    }
    /** @deprecated Set pinned: 'right' on individual columns instead */
    set pinnedRight(n) {
        const visible = this.columns.filter((c) => c.visible !== false);
        for (const col of visible) {
            if (col.pinned === 'right')
                delete col.pinned;
        }
        for (let i = visible.length - n; i < visible.length; i++) {
            if (i >= 0)
                visible[i].pinned = 'right';
        }
        this.queueRender();
    }
    content = null;
    computeStickyInfo(cols) {
        const info = cols.map(() => ({}));
        // Left-pinned columns
        let leftOffset = 0;
        let lastLeft = -1;
        for (let i = 0; i < cols.length; i++) {
            if (cols[i].pinned !== 'left')
                break;
            info[i].left = leftOffset + 'px';
            leftOffset += cols[i].width;
            lastLeft = i;
        }
        if (lastLeft >= 0) {
            info[lastLeft].edgeClass = 'col-edge-right';
        }
        // Right-pinned columns
        let rightOffset = 0;
        let firstRight = cols.length;
        for (let i = cols.length - 1; i >= 0; i--) {
            if (cols[i].pinned !== 'right')
                break;
            info[i].right = rightOffset + 'px';
            rightOffset += cols[i].width;
            firstRight = i;
        }
        if (firstRight < cols.length) {
            info[firstRight].edgeClass = 'col-edge-left';
        }
        return info;
    }
    cellClasses(base, si, repeats = false) {
        let cls = base;
        if (si.left != null || si.right != null)
            cls += ' col-pinned';
        if (si.edgeClass)
            cls += ' ' + si.edgeClass;
        if (repeats)
            cls += ' cluster-repeat';
        return cls;
    }
    rowClasses(region) {
        return region === 'visible' ? 'tr' : 'tr row-pinned';
    }
    // Tag the boundary rows of each pinned tbody so consumers can style them,
    // and assign per-row sticky offsets so stacked pinned rows don't overlap
    // at the same `top`/`bottom` value. listBinding inserts listTop/listBottom
    // padding divs around its stamped rows, so we walk `.tr` children rather
    // than relying on :first-child / :last-child.
    tagPinnedRows = () => {
        this.tagPinnedTbody(this._tbodyTop, 'top');
        this.tagPinnedTbody(this._tbodyBottom, 'bottom');
    };
    tagPinnedTbody(tbody, axis) {
        if (!tbody)
            return;
        const rows = Array.from(tbody.querySelectorAll('.tr'));
        if (rows.length === 0)
            return;
        // For top-pinned, header occupies row 0 so first pinned row sits at
        // 1*rowHeight; for bottom-pinned, last row sticks at 0 with earlier rows
        // stacked above it.
        const last = rows.length - 1;
        const edgeClass = axis === 'top' ? 'row-edge-bottom' : 'row-edge-top';
        rows.forEach((r, i) => {
            r.classList.remove(edgeClass);
            const steps = axis === 'top' ? i + 1 : last - i;
            r.style[axis] = `calc(var(--tosi-table-row-height) * ${steps})`;
        });
        const edgeRow = axis === 'top' ? rows[last] : rows[0];
        edgeRow.classList.add(edgeClass);
    }
    cellStyle(col, si, extra) {
        // position: sticky lives in `.col-pinned` (added by cellClasses), so only
        // the per-cell offsets need to be set inline here.
        const style = {
            // Explicit align wins; else the column type's default (numerics right,
            // booleans center); else left.
            justifyContent: col.align || columnRenderer(col)?.align || 'left',
            ...extra,
        };
        if (si.left != null)
            style.left = si.left;
        if (si.right != null)
            style.right = si.right;
        return style;
    }
    /*
    A cell that is a control, in the grid. The control was the gridcell itself, and that role
    replaced its own: a checkbox was a cell named after its column that didn't say whether it was
    checked. The gridcell is a wrapper with no box, so the control is still the item of the row's
    grid, still `.td`, and still what `getCells()` returns.
    */
    controlCell(control, colIndex) {
        return span({
            class: 'control-cell',
            role: 'gridcell',
            ariaColindex: String(colIndex + 1),
        }, control);
    }
    applyGridCellAttrs(cell, colIndex, si, style, repeats = false) {
        // A custom `dataCell` is the cell, so it is a gridcell like the table's own (#3570),
        // unless its author gave it a role.
        if (!cell.hasAttribute('role'))
            cell.setAttribute('role', 'gridcell');
        cell.setAttribute('aria-colindex', String(colIndex + 1));
        cell.tabIndex = -1;
        cell.classList.add(...this.cellClasses('td', si, repeats).split(' '));
        Object.assign(cell.style, style);
    }
    /** Is this column editable? Table-level default, per-column override, `dataCell` wins. */
    columnEditable(col) {
        if (col.dataCell !== undefined)
            return false;
        if (!(col.editable ?? this.editable))
            return false;
        /*
        A `const` column is not editable, whatever the table says.
    
        The form has always rendered `const` readonly; the table rendered it as a freely editable
        text box, so the same property was editable or not depending on which component you were
        looking at. `fieldEditable` is now the one answer to that question.
        */
        const field = this.fieldFor(col.prop);
        return field ? fieldEditable(field) : true;
    }
    /*
    Commit on `change`, not on `input`.
  
    `input` fires per keystroke, so an event per character would make "3" a legitimate
    intermediate state of typing "35" — every listener, every validator and every save hook
    would see values the user never meant to enter. `change` fires when they are done with the
    cell.
    */
    handleCellChange = (event) => {
        if (this.inDetail(event.target))
            return;
        const el = event.target.closest('[data-edit-prop]');
        if (!el)
            return;
        /*
        The input's own `change` stops here; the table re-emits its own.
    
        Native `change` bubbles, so without this a consumer listening on the table receives BOTH
        — theirs with a `detail`, the input's with none — indistinguishable except by checking
        for a property that should always be there. The doc example destructured `event.detail`
        and the hydration lane caught it as a page error, which is the honest version of "our own
        documentation could not use this API correctly".
    
        The cell's native event is an implementation detail of an editable cell. The table's
        `change` is the contract.
        */
        event.stopPropagation();
        const prop = el.dataset.editProp;
        const item = this.getItem(el);
        if (!item)
            return;
        const field = this.fieldFor(prop);
        const newValue = coerceToSchema(field, el.value, el.checked, el.type);
        /*
        The old value is READ FROM THE MODEL, not remembered from a focus event.
    
        This used to be a `WeakMap` keyed on the cell, filled by an `onFocus` handler, because
        two-way `bindValue` wrote the model as the user typed and the old value really was gone by
        the time `change` fired. The one-way binding above ended that: `handleCellChange` is now
        the sole model write, so `item[prop]` immediately before the assignment IS the value the
        cell had when editing started. The WeakMap outlived its reason.
    
        It was not merely redundant. A baseline that exists only if a `focus` event fired makes
        `oldValue` depend on something that is not the edit: the haltija lane reported
        `oldValue: undefined` for a cell whose value had plainly changed, because the browser
        window was not focused, and any consumer who sets `.value` and dispatches `change` — every
        adopter's test — hit the same hole. Reading the model has no such precondition, which is
        also why the roll-forward bookkeeping the old comment described (a checkbox clicked three
        times reporting `undefined` twice) simply cannot arise: there is no state to keep in step.
        */
        const oldValue = tosiValue(item[prop]);
        if (newValue === oldValue)
            return;
        item[prop] = newValue;
        const message = this.validateCell(item, prop, newValue);
        el.classList.toggle('cell-invalid', Boolean(message));
        if (message)
            el.title = message;
        else
            el.removeAttribute('title');
        this.dispatchEvent(new CustomEvent('change', {
            bubbles: true,
            detail: {
                item: tosiValue(item),
                field: prop,
                oldValue,
                newValue,
                error: message ?? null,
            },
        }));
    };
    /*
    The model's answer for one column — now actually cached, which the comment used to claim.
  
    It was a bare passthrough, and not a cheap one: every call allocates a one-property schema,
    runs `fieldsFor()` over it and calls the validator's `unenforcedKeywords` walker. It is
    called per editable cell per render, and again in `columnEditable` for every column, so a
    virtual-scrolled table paid it hundreds of times a frame for an answer that cannot change
    unless the schema does.
  
    Keyed on the schema OBJECT, so setting a new one invalidates by construction rather than by
    remembering to clear anything.
    */
    _fieldCache = new WeakMap();
    fieldFor(prop) {
        const schema = this.schema;
        if (!schema)
            return undefined;
        let byProp = this._fieldCache.get(schema);
        if (!byProp) {
            byProp = new Map();
            this._fieldCache.set(schema, byProp);
        }
        if (!byProp.has(prop))
            byProp.set(prop, fieldForProperty(schema, prop));
        return byProp.get(prop);
    }
    /*
    Coerce the DOM's string back to what the schema asked for.
  
    Same rule the form uses: an emptied numeric cell becomes `undefined`, not `0` and not
    `NaN`. "The user cleared it" and "the user typed zero" are different facts, and writing one
    for the other puts a number in the data that nobody entered.
    */
    /**
     * Validate one edited cell against the schema. `undefined` when it conforms — or when
     * there is no schema, because a table with no description of its data cannot be wrong
     * about it.
     */
    validateCell(item, prop, _value) {
        if (!this.schema)
            return undefined;
        const validator = getSchemaValidator();
        if (!validator) {
            warnNoValidator('an editable <tosi-table> with a schema');
            return undefined;
        }
        const errors = collectErrors((onError) => validator.validate(tosiValue(item), this.schema, {
            onError,
            // Not sampling mode: a table that says "valid" must have looked at every row.
            strict: true,
        }), [prop]);
        return errors.find((e) => e.path === prop)?.message;
    }
    /*
    An editable cell is an ordinary bound input.
  
    `bindValue` is the established idiom here — it is what the doc example has always used for
    a hand-rolled editable column — and it keeps the cell reactive to changes from elsewhere.
    The pointer handlers stop the row-selection listener seeing a click that was aimed at the
    input: without them, clicking into a cell to edit it also selects the row.
    */
    buildEditableCell(col, colIndex, si, style, repeats) {
        const field = this.fieldFor(col.prop);
        const stop = (event) => event.stopPropagation();
        /*
        ONE-WAY binding, and it must never write into the control being typed in.
    
        Two-way `bindValue` corrupted numbers silently. tosijs's delegated listener writes the
        model on every `input`, and for `<input type=number>` an intermediate `"19."` sanitizes to
        `""` under the HTML value-sanitization algorithm — so the binding wrote `""` straight back
        into the focused input and the digits already typed were gone. Typing `19.95` committed
        **95**; `-4` committed **4**; and every commit fired `change` with `error: null`, so
        nothing reported that a digit had been dropped.
    
        `<tosi-schema-form>.syncValues()` has always skipped `document.activeElement` for exactly
        this reason, which is why the form was immune and its sibling was not. `handleCellChange`
        is the sole model write, which also makes the documented "commits on `change`, not on
        `input`" true of the MODEL and not only of the event.
    
        There is deliberately NO `document.activeElement` guard here to go with it. One was added
        and then removed: the one-way binding is the whole fix, and no test could reach a state
        where the guard mattered — in this component any model change that would reach `toDOM`
        rebuilds the row anyway. An unpinned second mechanism for one bug is a spare that rots,
        not defence in depth. If someone finds the case, add it back WITH the test.
        */
        const displayBinding = {
            value: `^.${col.prop}`,
            binding: {
                toDOM(el, value) {
                    const control = el;
                    if (control.type === 'checkbox') {
                        control.checked = value === true;
                        return;
                    }
                    const next = value === undefined || value === null ? '' : String(value);
                    if (control.value !== next)
                        control.value = next;
                },
            },
        };
        const shared = {
            class: this.cellClasses('td', si, repeats) + ' cell-editable',
            tabindex: -1,
            ...this.labelAttrs(typeof col.name === 'string' ? col.name : col.prop || '', 'aria-label'),
            style,
            onMouseup: stop,
            onTouchend: stop,
            onChange: this.handleCellChange,
        };
        let cell;
        if (field?.kind === 'enum') {
            cell = select({ ...shared, bind: displayBinding }, ...(field.required ? [] : [option({ value: '' }, '—')]), ...(field.options ?? []).map((o) => option({ value: String(o.value) }, o.label)));
        }
        else {
            const isBool = field?.kind === 'boolean' || col.type?.startsWith('boolean') === true;
            const isNum = field?.kind === 'number' || field?.kind === 'integer';
            cell = input({
                ...shared,
                type: isBool
                    ? 'checkbox'
                    : isNum
                        ? 'number'
                        : (field?.inputType ?? 'text'),
                ...(field?.kind === 'integer' ? { step: 1 } : {}),
                bind: displayBinding,
            });
        }
        cell.dataset.editProp = col.prop;
        return this.controlCell(cell, colIndex);
    }
    // Build a single data cell for a column. Cells live inside list-bound `.tr`
    // rows, so path-based bindings inside col.dataCell() (e.g. bindText:'^.prop')
    // resolve against the row's list-instance automatically.
    buildCell(col, colIndex, si, item, grouped = true) {
        const style = this.cellStyle(col, si);
        /*
        A non-repeating cell renders completely normally and is HIDDEN BY CSS on rows that are
        not the first of their group — `.tr:not(.table-cluster-first) .cluster-repeat`.
    
        The alternative was to bind these cells to the row rather than to their own value, so a
        toDOM could decide whether to write anything. That worked, but it special-cased the
        binding, re-rendered the cell whenever any property of the row changed, and could not
        touch a `dataCell` column at all — a custom cell builds and binds itself. A class costs
        one string and covers every kind of cell identically, including custom ones.
    
        It must be `visibility`, never `display: none`: rows are CSS grids and every cell is a
        grid item, so removing one shifts every later cell a column left and the row renders
        under the wrong headers.
        */
        const repeats = grouped && this._nonRepeatingGroupedRowCells?.includes(col.prop) === true;
        if (col.dataCell !== undefined) {
            const cell = col.dataCell(col);
            this.applyGridCellAttrs(cell, colIndex, si, style, repeats);
            return cell;
        }
        if (col.expander) {
            // The row's own binding (`syncDetail`) keeps the button's state; nothing binds here.
            const cell = span({
                class: this.cellClasses('td', si) + ' expander-cell',
                role: 'gridcell',
                tabindex: -1,
                ariaColindex: String(colIndex + 1),
                style,
            });
            // A pinned row (`grouped` false) is not expandable, so its cell stays empty.
            if (!grouped)
                return cell;
            cell.append(button({
                class: 'row-expander',
                type: 'button',
                ariaExpanded: 'false',
                ...this.labelAttrs('Details', 'aria-label'),
                onClick: (event) => {
                    const clicked = getListItem(event.target);
                    if (clicked != null)
                        this.toggleRowDetail(clicked);
                },
            }, chevronRightIcon()));
            return cell;
        }
        if (this.columnEditable(col)) {
            return this.buildEditableCell(col, colIndex, si, style, repeats);
        }
        // A `type` column formats through its cached ValueRenderer. The binding's toDOM
        // runs per stamped row, so it stays locale-reactive and works for icon cells
        // (which replace children) as well as text.
        const renderer = columnRenderer(col);
        if (renderer) {
            return span({
                class: this.cellClasses('td', si, repeats),
                role: 'gridcell',
                tabindex: -1,
                ariaColindex: String(colIndex + 1),
                style,
                bind: {
                    value: item[col.prop],
                    binding: {
                        toDOM(el, val) {
                            renderer.toDOM(el, val);
                        },
                    },
                },
            });
        }
        return span({
            class: this.cellClasses('td', si, repeats),
            role: 'gridcell',
            tabindex: -1,
            ariaColindex: String(colIndex + 1),
            style,
            bindText: item[col.prop],
        });
    }
    /*
    Alternating cluster classes, resolved from the row's own group id.
  
    Parity is a fact about the GROUP, so a row only has to recompute its id to find it — no
    index, no DOM position, and therefore no dependence on which rows the virtual scroller
    happens to have stamped. Both classes are removed when ungrouped because listBinding
    RECYCLES row elements: a row that keeps a stale `table-cluster-odd` after grouping is
    turned off (or after a re-render moves it to the other parity) is the obvious bug here.
    */
    tagClusterParity(rowEl, value) {
        const grouping = this._grouping;
        const parity = grouping
            ? grouping.parity.get(this.groupIdFn(value))
            : undefined;
        rowEl.classList.toggle('table-cluster-even', parity === 'even');
        rowEl.classList.toggle('table-cluster-odd', parity === 'odd');
        /*
        `table-cluster-first` is how a custom `dataCell` opts into the same behaviour without
        any new API: it builds and binds its own element, so the table cannot blank it, but a
        `.tr:not(.table-cluster-first) .my-cell` rule can. Tagging the row costs nothing and
        covers the case in CSS rather than in a callback.
        */
        rowEl.classList.toggle('table-cluster-first', parity !== undefined && !this.isRepeatedGroupRow(value));
    }
    /**
     * Is this row the first of its group? Always true when the table is ungrouped.
     *
     * Exposed for custom `dataCell` columns, which render themselves and so have to decide
     * for themselves whether to show a value the rest of the group repeats.
     */
    isFirstInGroup(row) {
        return !this.isRepeatedGroupRow(row);
    }
    /*
    Is this row a repeat within its group — i.e. should its non-repeating cells be blank?
  
    `tosiValue` is the identity unwrap: a stamped row's item arrives as a proxy, while the
    set was built from the raw rows. This is the same key tosijs itself uses for
    `binding.itemToElement`, so matching it is what makes the lookup hit.
    */
    isRepeatedGroupRow(value) {
        const grouping = this._grouping;
        if (!grouping)
            return false;
        return !grouping.firstRows.has(tosiValue(value));
    }
    // Build a `.tr` row element with all cells for a single item. The row is
    // bound to the item so selection state and rowRendered fire correctly.
    // Rows are role=row in a role=grid scroll area (#3570). A virtual listBinding stamps
    // role=listitem over that; keepRowRole puts it back.
    buildRow(item, cols, stickyInfo, rowClass = 'tr', grouped = true) {
        const cells = cols.map((col, i) => this.buildCell(col, i, stickyInfo[i], item, grouped));
        const selectBindingFn = this.selectBinding;
        // `grouped` is false only for pinned rows, which are not expandable. A table with no
        // `rowDetail` and no expander column has nothing to sync, so its rows skip it entirely.
        const detailed = grouped && (this._rowDetail != null || cols.some((col) => col.expander));
        const props = { class: rowClass, role: 'row' };
        // `item` here is the placeholder proxy from template-build time. The
        // actual stamped row's item is delivered to toDOM as the second arg
        // (resolved via the rewritten path) — use that, not the closure-captured
        // placeholder.
        props.bind = {
            value: item,
            binding: {
                toDOM: (rowEl, value) => {
                    selectBindingFn(rowEl, value);
                    if (grouped)
                        this.tagClusterParity(rowEl, value);
                    if (detailed && value != null)
                        this.syncDetail(rowEl, value);
                    const fn = this.rowRendered;
                    if (fn) {
                        fn(value, this.rowCells(rowEl));
                    }
                },
            },
        };
        return div(props, ...cells);
    }
    // Build the header row (one `.tr` of header cells inside a `.thead`).
    buildHeaderCell(col, colIndex, si) {
        const { popColumnMenu } = this;
        let ariaSort = 'none';
        let sortIcon;
        switch (col.sort) {
            case 'ascending':
                sortIcon = sortAscendingIcon();
                ariaSort = 'ascending';
                break;
            case 'descending':
                ariaSort = 'descending';
                sortIcon = sortDescendingIcon();
                break;
        }
        /*
        A header is named by its caption, by id. Left to its content, Chrome named every one of
        them "Column Options", after the menu button: it leaves out the text of a draggable
        element, which the caption is. A header's name is what is read as you move from cell to
        cell, so no table said which column you were in. The button takes the caption too, or a
        list of buttons is "Column Options" over and over.
        */
        const captionId = `${this.instanceId}-th-${colIndex}`;
        const menuId = `${captionId}-menu`;
        // An expander column has nothing to sort by and should not be hidden by accident.
        const menuButton = !(this.nosort && this.nohide) && !col.expander
            ? button({
                class: 'menu-trigger',
                id: menuId,
                ariaHaspopup: 'menu',
                ...this.labelAttrs('Column Options'),
                // Only beside the table's own caption: a custom header has none to point at.
                ...(col.headerCell === undefined
                    ? { 'aria-labelledby': `${menuId} ${captionId}` }
                    : {}),
                onClick(event) {
                    popColumnMenu(event.target, col);
                    event.stopPropagation();
                },
            }, sortIcon || moreVerticalIcon())
            : {};
        const cell = col.headerCell !== undefined
            ? col.headerCell(col)
            : span({
                class: this.cellClasses('th', si),
                role: 'columnheader',
                tabindex: -1,
                ...(col.expander && typeof col.name !== 'string'
                    ? this.labelAttrs('Details', 'aria-label')
                    : { 'aria-labelledby': captionId }),
                ariaSort,
                ariaColindex: String(colIndex + 1),
                style: this.cellStyle(col, si),
            }, this.captionSpan({ id: captionId, style: { flex: '1' } }, typeof col.name === 'string'
                ? col.name
                : col.expander
                    ? ''
                    : col.prop), menuButton);
        if (col.headerCell !== undefined) {
            this.applyGridCellAttrs(cell, colIndex, si, this.cellStyle(col, si));
            cell.classList.remove('td');
            cell.classList.add('th');
            cell.setAttribute('role', 'columnheader');
        }
        if (!this.noreorder && cell.children[0]) {
            dragAndDrop.init();
            const dragId = this.instanceId + '-column-header';
            const caption = cell.children[0];
            caption.setAttribute('draggable', 'true');
            caption.style.pointerEvents = 'all';
            caption.dataset.drag = dragId;
            cell.dataset.drop = dragId;
            caption.addEventListener('dragstart', () => {
                this.draggedColumn = col;
            });
            cell.addEventListener('drop', this.dropColumn);
        }
        return cell;
    }
    buildHeader(cols, stickyInfo) {
        const headerCells = cols.map((col, i) => this.buildHeaderCell(col, i, stickyInfo[i]));
        return div({ class: 'thead', role: 'rowgroup' }, div({ class: 'tr', role: 'row' }, ...headerCells));
    }
    // Build a pinned tbody (top or bottom) — a `display: contents` wrapper with
    // its own non-virtualised listBinding so each pinned row goes through the
    // same dataCell / rowRendered / `^.prop` pipeline as the virtual rows. The
    // wrapper has no box of its own, so its stamped rows are layout children of
    // .scroll-area and share its single sticky context. Returns null when the
    // region is empty so render() can drop it from the DOM.
    buildPinnedBody(rowsProxy, cols, stickyInfo, region) {
        const data = tosiValue(rowsProxy);
        if (!data || data.length === 0)
            return null;
        const part = region === 'pinned-top' ? 'pinnedTopRows' : 'pinnedBottomRows';
        const rowClass = this.rowClasses(region);
        const binding = rowsProxy.listBinding(
        /*
        `grouped: false` — pinned rows sit outside the clustering entirely. They are not in
        the visible data, so they have no parity, and blanking their non-repeating cells
        would empty a pinned header/summary row purely because it is not in `firstRows`.
        */
        (_elements, item) => this.buildRow(item, cols, stickyInfo, rowClass, false), 
        // tosijs warns about long unvirtualised lists (1.10.7); the author can't reach this one
        {
            nonVirtualReason: 'pinned rows are always on screen, so every one is rendered (a handful by design)',
        });
        return div({
            class: `tbody tbody-${region}`,
            role: 'rowgroup',
            part,
        }, ...binding);
    }
    getColumn(event) {
        if (!this._scrollArea)
            return undefined;
        // A pointer inside a row's detail is not over a column edge, whatever its x.
        if (this.inDetail(event.target))
            return undefined;
        const pointerX = (event.touches !== undefined ? event.touches[0].clientX : event.clientX) -
            this._scrollArea.getBoundingClientRect().x;
        const epsilon = event.touches !== undefined ? 20 : 5;
        const { scrollLeft, clientWidth, scrollWidth } = this._scrollArea;
        const cols = this.visibleColumns;
        const rightScroll = scrollWidth - clientWidth - scrollLeft;
        // The edges are where the columns are DRAWN, which differs from their widths when the
        // leftover space is shared out.
        const { drawn } = this.layoutColumns(cols);
        let boundaryX = 0;
        return cols.find((options, i) => {
            if (options.visible === false)
                return false;
            boundaryX += drawn[i];
            let visualBoundary;
            if (options.pinned === 'left') {
                visualBoundary = boundaryX;
            }
            else if (options.pinned === 'right') {
                visualBoundary = boundaryX - scrollLeft - rightScroll;
            }
            else {
                visualBoundary = boundaryX - scrollLeft;
            }
            return Math.abs(pointerX - visualBoundary) < epsilon;
        });
    }
    setCursor = (event) => {
        const column = this.getColumn(event);
        this.style.cursor = column !== undefined ? 'col-resize' : '';
    };
    resizeColumn = (event) => {
        const grabbed = this.getColumn(event);
        if (grabbed !== undefined) {
            /*
            The drag follows the column BY PROP, not by holding the object it started on.
      
            A drag used to capture the `ColumnOptions` object and mutate it for its whole life. That
            object stops being the table's the moment a caller assigns a new `columns` array — which
            the reporting app does on a page-size change, and a page-size change is a very likely
            thing to happen while someone is dragging a column edge. From then on the drag wrote
            widths into an orphan: pointer moving, column not moving, nothing reported anywhere.
      
            Each step re-resolves from the current set instead. If the column is gone the drag ends
            (its premise went with it); if the object was replaced but the prop survives, the drag
            continues, rebased on the new width — `origWidth + dx` against a width the caller has
            since changed would make the column jump by the difference.
      
            (Firefox needed a separate fix before any of this was observable there — it turned the
            first drag on a fresh page into a text selection. See track-drag.ts, and #107.)
            */
            const prop = grabbed.prop;
            let anchor;
            let anchorWidth = 0;
            let anchorDx = 0;
            const isTouchEvent = event.touches !== undefined;
            const touchIdentifier = isTouchEvent
                ? event.touches[0].identifier
                : undefined;
            trackDrag(event, (dx, _dy, moveEvent) => {
                const touch = isTouchEvent
                    ? [...moveEvent.touches].find((t) => t.identifier === touchIdentifier)
                    : true;
                if (touch === undefined) {
                    return true;
                }
                const live = this.columns.find((c) => c.prop === prop);
                if (!live)
                    return true;
                // A click on the edge changes nothing: pin the columns on the first movement.
                if (anchor === undefined && dx === 0) {
                    return moveEvent.type === 'mouseup' || undefined;
                }
                if (live !== anchor) {
                    this.pinElasticThrough(live);
                    // The drag measures from where it started; a replaced column rebases on this step.
                    anchorDx = anchor === undefined ? 0 : dx;
                    anchor = live;
                    anchorWidth = Number(live.width);
                }
                const width = anchorWidth + (dx - anchorDx);
                live.width = width > this.minColumnWidth ? width : this.minColumnWidth;
                this.setColumnWidths();
                if (moveEvent.type === 'mouseup') {
                    return true;
                }
            }, 'col-resize');
        }
    };
    /*
    Stamp the selection key. NO mode enforcement, NO notification (tosijs-ui#157).
  
    The click path composes several of these per interaction — a shift-range walks a span, a
    plain click deselects everything then selects one — and fires `selectionChanged` once at the
    end. The public API below enforces the mode and notifies exactly once. Keeping the raw stamp
    private is what lets both be true.
    */
    /*
    Every row the table can select: its array, and the pinned rows given beside it
    (`pinnedTopRows` / `pinnedBottomRows`), which are not in the array. A single-select table
    cleared only the array, so selecting a row after a pinned one left both selected (#5410).
    */
    everyRow() {
        return [
            ...(this._pinnedTopRows ?? []),
            ...this._array,
            ...(this._pinnedBottomRows ?? []),
        ];
    }
    stampSelection(rows, select) {
        for (const row of rows) {
            if (select)
                row[this.selectedKey] = true;
            else
                delete row[this.selectedKey];
        }
    }
    /*
    The public selection API, which must agree with what clicking can do.
  
    It did not. `selectRow`/`selectRows` stamped the key with no reference to `select` or
    `multiple`, while the click path enforces the mode three separate ways. So
    `selectRows([a, b, c], true)` on a single-select table left three rows selected — a state no
    amount of clicking can produce — and with selection disabled outright it still selected.
    Neither fired `selectionChanged`, so a consumer keeping its own UI in step silently missed
    every programmatic selection, including the "restore selection after a data refresh" case
    these methods are documented for.
  
    Deselection is deliberately NOT gated on the mode. Gating selection preserves the invariant
    ("you cannot select more than the mode allows"); deselection can only ever reduce a
    selection, so refusing it would strand rows that were selected before the mode changed, with
    no way to clear them.
    */
    applySelection(rows, select) {
        /*
        Enforce CARDINALITY (`multiple`), not the interaction flag (`select`).
    
        The reported defect is that `selectRows([a, b, c], true)` on a single-select table left
        three rows selected — a state no amount of clicking can produce. That is a data-model
        invariant and it is enforced below.
    
        `select` is a different kind of switch: it governs what the USER may do, not what the
        program may do. Refusing programmatic selection when it is unset breaks legitimate
        headless use — restoring a selection after a refresh, driving a table from a controller,
        and this component's own pinned-row example, which selects a totals row on a table that
        never enables clicking. So it is deliberately NOT a gate here.
    
        This is a narrower rule than tosijs-ui#157 proposed, and the reason is in that example:
        the reporter's concern is reachability of impossible STATES, which `multiple` covers on
        its own.
        */
        if (select && !this.multiple && rows.length > 1) {
            /*
            Single-select given several rows: keep the last, and SAY SO. Silently dropping rows is
            how a caller comes to believe a table holds a selection it does not have — and the
            reporter's case is exactly this shape, restoring a saved selection into a single-select
            table after a refresh.
            */
            console.warn(`<tosi-table>.selectRows: ${rows.length} rows given but multiple=false — ` +
                `keeping the last. Set \`multiple\` to select more than one.`);
            rows = rows.slice(-1);
        }
        // Single-select REPLACES, exactly as a plain click does.
        if (select && !this.multiple)
            this.stampSelection(this.everyRow(), false);
        this.stampSelection(rows, select);
        this.updateSelectionVisuals();
        this.selectionChanged(this.visibleSelectedRows);
    }
    selectRow(row, select = true) {
        this.applySelection([row], select);
    }
    selectRows(rows, select = true) {
        this.applySelection(rows ?? this.array, select);
    }
    deSelect(rows) {
        this.selectRows(rows, false);
    }
    updateSelectionVisuals() {
        // Apply selection state to every body row of THIS table currently in the DOM.
        // Header rows live inside .thead and don't have a list-instance, so itemFor
        // returns null and they're skipped. Rows inside a detail belong to whatever
        // is in it (another table, say) and are left alone.
        const rows = this._scrollArea?.querySelectorAll('.tr') ?? [];
        for (const row of rows) {
            if (this.inDetail(row))
                continue;
            const item = this.itemFor(row);
            if (item != null) {
                this.selectBinding(row, item);
            }
        }
    }
    // tracking click / shift-click
    rangeStart;
    updateSelection = (event) => {
        if (!this.select && !this.multiple) {
            return;
        }
        const { target } = event;
        if (!(target instanceof HTMLElement)) {
            return;
        }
        // A click in a row's detail, or on its disclosure toggle, is not a click on the row.
        if (this.inDetail(target) || target.closest('.row-expander')) {
            return;
        }
        const pickedItem = this.itemFor(target);
        if (pickedItem == null) {
            return;
        }
        const mouseEvent = event;
        // prevent ugly selection artifacts
        const selection = window.getSelection();
        if (selection !== null) {
            selection.removeAllRanges();
        }
        const rows = this.visibleRows;
        if (this.multiple &&
            mouseEvent.shiftKey &&
            rows.length > 0 &&
            this.rangeStart !== pickedItem) {
            const mode = this.rangeStart === undefined ||
                this.rangeStart[this.selectedKey] === true;
            const [start, finish] = [
                this.rangeStart !== undefined ? rows.indexOf(this.rangeStart) : 0,
                rows.indexOf(pickedItem),
            ].sort((a, b) => a - b);
            // if start is -1 then one of the items is no longer visible
            if (start > -1) {
                for (let idx = start; idx <= finish; idx++) {
                    // Raw stamp: updateSelection notifies once, at the end.
                    this.stampSelection([rows[idx]], mode);
                }
            }
        }
        else if (this.multiple && mouseEvent.metaKey) {
            this.stampSelection([pickedItem], !pickedItem[this.selectedKey]);
            const pickedIndex = rows.indexOf(pickedItem);
            const nextItem = rows[pickedIndex + 1];
            const previousItem = pickedIndex > 0 ? rows[pickedIndex - 1] : undefined;
            if (nextItem !== undefined && nextItem[this.selectedKey] === true) {
                this.rangeStart = nextItem;
            }
            else if (previousItem !== undefined &&
                previousItem[this.selectedKey] === true) {
                this.rangeStart = previousItem;
            }
            else {
                this.rangeStart = undefined;
            }
        }
        else {
            this.rangeStart = pickedItem;
            this.stampSelection(this.everyRow(), false);
            this.stampSelection([pickedItem], true);
        }
        this.selectionChanged(this.visibleSelectedRows);
        this.updateSelectionVisuals();
    };
    // Resolve a (rowIndex, colIndex) coordinate to a DOM cell.
    // rowIndex semantics: -1 = header, 0..pinnedTop.length-1 = pinned-top rows,
    // then visible rows, then pinned-bottom rows.
    findCell(rowIndex, colIndex) {
        if (rowIndex === -1) {
            return this.querySelector(`.thead .th[aria-colindex="${colIndex + 1}"]`);
        }
        const top = this.effectivePinnedTopData;
        const visible = this.visibleRows;
        const bottom = this.effectivePinnedBottomData;
        let item;
        if (rowIndex < top.length) {
            item = top[rowIndex];
        }
        else if (rowIndex < top.length + visible.length) {
            item = visible[rowIndex - top.length];
        }
        else if (rowIndex < top.length + visible.length + bottom.length) {
            item = bottom[rowIndex - top.length - visible.length];
        }
        else {
            return null;
        }
        const cells = this.cellsFor(item);
        return cells?.[colIndex] ?? null;
    }
    _pendingFocus = null;
    /*
    Note the topmost row the reader can see, and how far down the container it sits.
  
    Runs before `render()` empties the table. The header is skipped because it is STICKY — it
    intersects the top of the viewport at every scroll position, so anchoring to it would
    answer "where am I" identically no matter where you are.
    */
    captureScrollAnchor() {
        this._scrollAnchor = null;
        this._scrollLeft = 0;
        const area = this._scrollArea;
        if (!this.preserveScroll || !area)
            return;
        /*
        Horizontal position is captured SEPARATELY, and before the vertical early-return.
    
        It needs no anchor row: columns keep their identity across a data re-render, so the
        pixel offset means the same thing afterwards — unlike `scrollTop`, where inserting rows
        above moves everything. Capturing it inside the row loop would also have missed the case
        that matters most: a table scrolled sideways but still at the TOP, which used to return
        early here and lose its columns.
    
        The wide tables are the ones that need this. A wide table with pinned columns is read
        scrolled sideways — the pinned columns are the identity, the interesting ones are off to
        the right — so snapping back to column 0 changes what the row appears to say while the
        pinned columns sit still. (#86)
        */
        this._scrollLeft = area.scrollLeft;
        if (area.scrollTop <= 0)
            return;
        const areaTop = area.getBoundingClientRect().top;
        const previous = tosiValue(this.rowData.visible) ?? [];
        for (const el of area.querySelectorAll('.tr')) {
            if (el.closest('.thead') || el.classList.contains('row-pinned'))
                continue;
            if (this.inDetail(el))
                continue;
            const rect = el.getBoundingClientRect();
            if (rect.height === 0 || rect.bottom <= areaTop)
                continue;
            const item = tosiValue(getListItem(el));
            const index = previous.indexOf(item);
            if (index < 0)
                continue;
            this._scrollAnchor = {
                item,
                offset: rect.top - areaTop,
                scrollTop: area.scrollTop,
                index,
            };
            return;
        }
    }
    /*
    Put the anchor row back where it was.
  
    Why this converges rather than simply assigning a number: the virtualising `listBinding`
    sizes the spacer that gives `.scroll-area` its height a frame AFTER render returns, so a
    scrollTop written immediately is silently CLAMPED against a container that is momentarily
    one viewport tall (measured in #67: scrollHeight 812 at frame 0, 137920 at frame 1). It is
    also why a consumer cannot fix this from outside without reimplementing this loop.
  
    Two strategies, and the second is what makes the first self-correcting:
    - the anchor's element is not stamped yet (virtual, far from the current position), so
      estimate arithmetically — with a fixed `rowHeight` the content shifts by exactly the
      change in the row's index — which scrolls close enough for it to be stamped;
    - the element IS present, so measure the real gap and close it exactly. This is also the
      whole answer when `rowHeight` is 0 and every row is already in the DOM.
  
    Bounded, because a target the container genuinely cannot reach (collapsing a group near the
    bottom really does shorten the content) must terminate rather than spin.
    */
    restoreScrollAnchor(newData) {
        const anchor = this._scrollAnchor;
        const left = this._scrollLeft;
        this._scrollAnchor = null;
        this._scrollLeft = 0;
        // The anchor row may be gone — filtered away, or a wholly new dataset — and there is
        // then nothing vertical to be faithful to. The COLUMNS are still there either way, so
        // the horizontal position is restored independently (#86).
        const newIndex = anchor ? newData.indexOf(anchor.item) : -1;
        const restoreRow = !!anchor && newIndex >= 0;
        if (!restoreRow && !left)
            return;
        /*
        The restore must yield to the user, and to itself.
    
        It writes `scrollTop` on every frame of its budget, and `preserveScroll` defaults true —
        so this runs after EVERY sort, filter and group toggle. Without these two guards a wheel
        or touch gesture during that window is dragged back to the anchor, and a second sort
        while the first restore is still converging leaves two chains fighting over the same
        container.
    
        An `AbortController` covers both: the listeners come off when the restore finishes, and
        a newer restore aborts the older one. Passive listeners, so watching for a gesture cannot
        itself delay scrolling.
        */
        this._scrollRestore?.abort();
        const restore = new AbortController();
        this._scrollRestore = restore;
        for (const kind of ['wheel', 'touchstart', 'pointerdown']) {
            this._scrollArea?.addEventListener(kind, () => restore.abort(), {
                once: true,
                passive: true,
                signal: restore.signal,
            });
        }
        let framesLeft = 8;
        const step = () => {
            // The user took over, or a newer render started its own restore.
            if (restore.signal.aborted)
                return;
            const area = this._scrollArea;
            if (!area)
                return;
            // Re-asserted each frame for the same reason the vertical value is: the grid's width
            // is not final when render returns, so an early write is clamped to a narrow content
            // box and silently lost.
            if (left && area.scrollLeft !== left)
                area.scrollLeft = left;
            if (!restoreRow) {
                if (--framesLeft > 0)
                    requestAnimationFrame(step);
                else
                    restore.abort();
                return;
            }
            const row = this.getCells(anchor.item)?.[0]?.closest('.tr');
            if (row) {
                const delta = row.getBoundingClientRect().top -
                    area.getBoundingClientRect().top -
                    anchor.offset;
                // Sub-pixel: scrollTop reads back fractionally on a scaled display, so an equality
                // test would never be satisfied and this would burn every frame it has.
                if (Math.abs(delta) < 1) {
                    restore.abort(); // settled — drop the gesture listeners
                    return;
                }
                area.scrollTop += delta;
            }
            else if (this.rowHeight > 0) {
                area.scrollTop =
                    anchor.scrollTop + (newIndex - anchor.index) * this.rowHeight;
            }
            if (--framesLeft > 0)
                requestAnimationFrame(step);
            else
                restore.abort(); // budget spent — drop the gesture listeners
        };
        /*
        ONE chain. `step` re-arms itself, so calling it here starts the loop; the extra
        `requestAnimationFrame(step)` that used to sit below started a SECOND chain against the
        same `framesLeft`, spending the 8-frame budget in about four real frames — on exactly the
        slow machine that needs them most.
        */
        step();
    }
    handleScrollEnd = () => {
        if (!this._pendingFocus)
            return;
        const { row, col } = this._pendingFocus;
        this._pendingFocus = null;
        const cell = this.findCell(row, col);
        if (cell)
            cell.focus();
    };
    focusCell(rowIndex, colIndex) {
        this._pendingFocus = { row: rowIndex, col: colIndex };
        const cell = this.findCell(rowIndex, colIndex);
        if (cell) {
            cell.focus();
            cell.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
        else if (this._scrollArea) {
            // Not in DOM — rough scroll to bring it into virtualisation range
            const top = this.effectivePinnedTopData;
            const dataRowIndex = rowIndex - top.length;
            if (dataRowIndex >= 0 && dataRowIndex < this.visibleRows.length) {
                this._scrollArea.scrollTop = dataRowIndex * this.rowHeight;
            }
        }
    }
    handleKeyNav = (event) => {
        const el = event.target;
        // Keys pressed inside a row's detail belong to whatever is in it.
        if (this.inDetail(el))
            return;
        /*
        Grid navigation must not steal keys from an editable cell.
    
        Arrows, Home and End belong to the CARET while you are typing. Swallowing them meant the
        caret could not be moved and focus jumped to another cell mid-edit — committing a partial
        edit through the blur — and on an enum `<select>` ArrowUp/Down meant the cell could not be
        changed by keyboard at all.
    
        Escape and Tab are deliberately still ours: Escape leaves the cell, Tab moves on, and both
        are what a keyboard user reaches for to GET OUT. Everything else is the input's.
        */
        if (el.closest('[data-edit-prop]') &&
            event.key !== 'Escape' &&
            event.key !== 'Tab') {
            return;
        }
        const target = el.closest('.td') || el.closest('.th');
        if (!target)
            return;
        const ariaCol = colIndexOf(target);
        if (isNaN(ariaCol))
            return;
        const colIndex = ariaCol - 1;
        const cols = this.visibleColumns.length;
        const top = this.effectivePinnedTopData;
        const visible = this.visibleRows;
        const bottom = this.effectivePinnedBottomData;
        const totalRows = top.length + visible.length + bottom.length;
        const meta = event.metaKey || event.ctrlKey;
        const isHeader = target.classList.contains('th');
        // Resolve the row's logical index in the unified row-space:
        //   -1 = header, 0..top-1 = pinned-top, then visible, then pinned-bottom.
        let rowIndex;
        if (isHeader) {
            rowIndex = -1;
        }
        else {
            const row = target.closest('.tr');
            if (!row)
                return;
            const item = getListItem(row);
            if (item == null)
                return;
            const idxTop = top.indexOf(item);
            const idxVisible = idxTop === -1 ? visible.indexOf(item) : -1;
            const idxBottom = idxTop === -1 && idxVisible === -1 ? bottom.indexOf(item) : -1;
            if (idxTop !== -1) {
                rowIndex = idxTop;
            }
            else if (idxVisible !== -1) {
                rowIndex = top.length + idxVisible;
            }
            else if (idxBottom !== -1) {
                rowIndex = top.length + visible.length + idxBottom;
            }
            else {
                return;
            }
        }
        let nextRow = rowIndex;
        let nextCol = colIndex;
        const toggle = isHeader ? null : target.querySelector('.row-expander');
        if (toggle &&
            !toggle.hidden &&
            el === target &&
            (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            toggle.click();
            return;
        }
        /*
        Tab out of the last cell of an expanded row goes INTO its detail, which follows the
        cells in the DOM; the detail would otherwise be unreachable by keyboard.
        */
        if (event.key === 'Tab' &&
            !event.shiftKey &&
            !isHeader &&
            colIndex === cols - 1 &&
            target
                .closest('.tr')
                ?.querySelector(':scope > .tr-detail :is(a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"]))')) {
            return;
        }
        switch (event.key) {
            case 'ArrowUp':
                nextRow = meta ? 0 : Math.max(-1, rowIndex - 1);
                break;
            case 'ArrowDown':
                nextRow = meta ? totalRows - 1 : Math.min(totalRows - 1, rowIndex + 1);
                break;
            case 'ArrowLeft':
                nextCol = meta ? 0 : Math.max(0, colIndex - 1);
                break;
            case 'ArrowRight':
                nextCol = meta ? cols - 1 : Math.min(cols - 1, colIndex + 1);
                break;
            case 'Tab':
                if (event.shiftKey) {
                    if (colIndex > 0) {
                        nextCol = colIndex - 1;
                    }
                    else if (rowIndex > 0) {
                        nextRow = rowIndex - 1;
                        nextCol = cols - 1;
                    }
                    else {
                        return; // let tab leave the table
                    }
                }
                else {
                    if (colIndex < cols - 1) {
                        nextCol = colIndex + 1;
                    }
                    else if (rowIndex < totalRows - 1) {
                        nextRow = rowIndex + 1;
                        nextCol = 0;
                    }
                    else {
                        return; // let tab leave the table
                    }
                }
                break;
            case 'Home':
                if (meta) {
                    nextRow = 0;
                    nextCol = 0;
                }
                else {
                    nextCol = 0;
                }
                break;
            case 'End':
                if (meta) {
                    nextRow = totalRows - 1;
                    nextCol = cols - 1;
                }
                else {
                    nextCol = cols - 1;
                }
                break;
            default:
                return;
        }
        if (nextRow !== rowIndex || nextCol !== colIndex) {
            event.preventDefault();
            this.focusCell(nextRow, nextCol);
        }
    };
    connectedCallback() {
        this._gone = false;
        super.connectedCallback();
        this.addEventListener('mousemove', this.setCursor);
        this.addEventListener('mousedown', this.resizeColumn);
        this.addEventListener('touchstart', this.resizeColumn, { passive: true });
        this.addEventListener('mouseup', this.updateSelection);
        this.addEventListener('touchend', this.updateSelection);
        this.addEventListener('keydown', this.handleKeyNav);
    }
    /*
    A table that leaves the page lets go of what outlives it (#5410). Its observers and a
    scroll restore in progress stop now. Its rows are in the global registry under its instance
    id, where nothing would ever drop them, so it empties those once it is clear the table is
    gone rather than moving: a move reconnects in the same task, before the microtask runs. The
    registry key itself stays, small and empty, because the row bindings read it by path, and a
    table that comes back draws its rows again (tosijs queues a render on every connect).
    */
    disconnectedCallback() {
        super.disconnectedCallback();
        this._pinnedRowEdgeObserver?.disconnect();
        this._pinnedRowEdgeObserver = null;
        this._rowRoleObserver?.disconnect();
        this._rowRoleObserver = null;
        this._scrollRestore?.abort();
        this._scrollRestore = null;
        queueMicrotask(() => {
            if (this.isConnected)
                return;
            this._gone = true;
            this.rowData.visible = [];
            this.rowData.pinnedTopData = [];
            this.rowData.pinnedBottomData = [];
        });
    }
    /*
    Set once a table that was on the page has left it, until it returns. A render queued before it
    left (by a move, a data change) still runs, and would put the rows straight back; render skips
    while this is set. A table that was never attached renders as before: headless use and tests
    build tables that are never connected.
    */
    _gone = false;
    /*
    Before a drag resizes `col`, fix it and every elastic column to its left at the width they are
    drawn at. An elastic column's drawn width is not its width: the table's leftover space is shared
    out over the elastic columns, so the last one's right edge is the table's right edge whatever
    its width says, and dragging it narrower moved nothing (its width shrank to the minimum while
    it stayed drawn wide). Once they are fixed, the dragged edge is the sum of fixed widths and
    follows the pointer exactly; elastic columns to its right still share the leftover, and with
    none, the leftover is the space beside the columns. Nothing moves when the drag starts: the
    columns to the right are drawn at the same widths as before.
    */
    pinElasticThrough(col) {
        const cols = this.visibleColumns;
        const index = cols.indexOf(col);
        if (index === -1)
            return;
        const { drawn } = this.layoutColumns(cols);
        for (let i = 0; i <= index; i++) {
            if (!this.isElastic(cols[i]))
                continue;
            cols[i].width = Math.round(drawn[i]);
            cols[i].elastic = false;
        }
    }
    isElastic(col) {
        return !col.pinned && (col.elastic ?? this.elastic);
    }
    /*
    Elastic columns win over `fullWidthHeader`: both answer "where does the leftover space go",
    and a column that asked for a share is the more specific answer.
    */
    layoutColumns(cols) {
        const stretchAt = this.fullWidthHeader
            ? cols.map((c) => !c.pinned).lastIndexOf(true)
            : -1;
        return columnLayout(cols.map((c) => c.width), cols.map((c) => this.isElastic(c)), stretchAt, this._scrollArea?.clientWidth ?? 0);
    }
    setColumnWidths() {
        /*
        The widths describe the columns the DOM ACTUALLY HAS, not the ones it is about to get.
    
        `set columns` updates `_columns` synchronously but defers the rebuild to `queueRender()`,
        so between the assignment and the frame, `visibleColumns` already answers for a column set
        no cell in the document belongs to. Anything that recomputes widths in that window — a
        resize drag, a scroll handler, a host reacting to a page-size change — used to write a
        template for the NEW columns over the OLD cells.
    
        That reads as the header disagreeing with the body (#102), and the reason it looks like
        disagreement rather than simple breakage is worth knowing: with fewer tracks than cells,
        CSS Grid auto-places the surplus into IMPLICIT tracks, which size to content. Header text
        and body text differ, so the two rows resolve those tracks to different widths and the
        columns visibly step apart.
    
        `_renderedCols` is the set the last render built the cells from; `render()` refreshes it
        immediately before calling here, so a legitimate column change still takes effect on the
        very frame that installs its cells. Column objects are shared by reference, so a resize
        drag that mutates `column.width` is still reflected — it is the SHAPE that is pinned to
        the DOM, not the widths.
        */
        const cols = this._renderedCols.length
            ? this._renderedCols
            : this.visibleColumns;
        const total = cols.reduce((w, c) => w + c.width, 0);
        /*
        `fullWidthHeader` lets ONE column absorb whatever width is left over, so a table narrower
        than its container does not sit next to a strip of blank space for no reason.
    
        The stretched column is the last UNPINNED one, not simply the last one. Right-pinned columns
        sit against the right edge by definition, so growing one would push the leftover space back
        into the middle of the table — the opposite of the point. With no unpinned columns there is
        nothing sensible to stretch and this does nothing.
    
        The row width carries the whole thing: `max(sum, 100%)`. Wider container, and the row
        reaches it so `1fr` has something to divide up; narrower, and the row stays exactly as wide
        as its columns, which leaves `1fr` resolving to precisely the width it was given. So the
        set width is a floor for free, and horizontal scrolling still works.
    
        That is ONE mechanism, deliberately. This started as `minmax(Wpx, 1fr)` — a second guarantee
        of the same floor — and mutation testing showed the test could not tell the two apart:
        replacing it with a bare `1fr` changed nothing anywhere. A redundant guard is a guard no
        test pins, so it was removed and the row width left to do the job it was already doing.
        */
        const { tracks, stretches } = this.layoutColumns(cols);
        const columns = tracks.join(' ');
        const rowWidth = stretches ? `max(${total}px, 100%)` : total + 'px';
        // The CSS variable is consumed by every `.tr` (display:grid) and by .thead
        // / .tbody for explicit width — one var, all rows reflow.
        this.style.setProperty('--tosi-table-grid-columns', columns);
        this.style.setProperty('--tosi-table-grid-row-width', rowWidth);
        // Legacy aliases
        this.style.setProperty('--grid-columns', columns);
        this.style.setProperty('--grid-row-width', rowWidth);
        // Update sticky positions for column-pinned cells across all regions
        const stickyInfo = this.computeStickyInfo(cols);
        for (const cell of this.querySelectorAll('.col-pinned')) {
            if (this.inDetail(cell))
                continue;
            const ci = colIndexOf(cell) - 1;
            if (!isNaN(ci) && stickyInfo[ci]) {
                const si = stickyInfo[ci];
                if (si.left != null)
                    cell.style.left = si.left;
                if (si.right != null)
                    cell.style.right = si.right;
            }
        }
    }
    sortByColumn = (columnOptions, direction = 'auto') => {
        // Asking for the sort a column already has sorts again: a cell may have been edited since.
        this._visibleMemo = null;
        for (const column of this.columns.filter((c) => tosiValue(c.sort) !== false)) {
            if (tosiValue(column) === columnOptions) {
                if (direction === 'auto') {
                    column.sort = column.sort === 'ascending' ? 'descending' : 'ascending';
                }
                else {
                    column.sort = direction;
                }
                this.queueRender();
            }
            else {
                delete column.sort;
            }
        }
    };
    /*
    Menu captions carry `#annotation` disambiguators — `Right#direction`, not `Right`.
  
    A lone word gives a translator no context, and our own shipped table proves what that
    costs: `Right` came back as the CORRECT sense rather than the direction in four of nine
    languages (sv `Rätt`, zh `正确的`, es `Bien`, it `Giusto`), `Column` as `柱子` (a pillar),
    and `Sort` as `种类` / `종류` (a kind of thing). The annotation is the disambiguator, and it
    is a `localize` feature, not a convention: see the localize docs.
  
    Annotating the key is backward compatible — `localize('Right#direction')` falls back to a
    bare `Right` row when there is no annotated one, so an existing translation table keeps
    working untouched.
    */
    /** The items of a column's header menu (sort, hide and show, pin). */
    columnMenuItems = (options) => {
        const { sortByColumn } = this;
        const hiddenColumns = this.columns.filter((column) => column.visible === false);
        const queueRender = this.queueRender.bind(this);
        const menu = [];
        // the column menu is in the language of the part of the page the table is in (#5323)
        const inLanguage = { locale: scopedLocale(this) };
        if (!this.nosort && options.sort !== false) {
            menu.push({
                caption: this.localized
                    ? localizePhrase('Sort Ascending', ['Sort#order', 'Ascending#sort-order'], inLanguage)
                    : 'Sort Ascending',
                icon: 'sortAscending',
                action() {
                    sortByColumn(options, 'ascending');
                },
            }, {
                caption: this.localized
                    ? localizePhrase('Sort Descending', ['Sort#order', 'Descending#sort-order'], inLanguage)
                    : 'Sort Descending',
                icon: 'sortDescending',
                action() {
                    sortByColumn(options, 'descending');
                },
            });
        }
        if (!this.nohide) {
            if (menu.length) {
                menu.push(null);
            }
            menu.push({
                caption: this.localized
                    ? localizePhrase('Hide Column', ['Hide#conceal', 'Column#table'], inLanguage)
                    : 'Hide Column',
                icon: 'eyeOff',
                /*
                Any column that is showing can be hidden: `visible` hides a column only when it is
                `false`. This read `!== true`, and inferred columns are created with `visible: true`,
                so Hide Column was disabled on every table built from rows alone (#4353). The last
                shown column stays: its header is the only place to show the others again.
                */
                enabled: () => options.visible !== false && this.visibleColumns.length > 1,
                action() {
                    options.visible = false;
                    queueRender();
                },
            }, {
                caption: this.localized
                    ? localizePhrase('Show Column', ['Show#reveal', 'Column#table'], inLanguage)
                    : 'Show Column',
                icon: 'eye',
                enabled: () => hiddenColumns.length > 0,
                menuItems: hiddenColumns.map((column) => {
                    // named as its header names it: through localize when the table is localized
                    const label = column.name || column.prop;
                    return {
                        caption: this.localized ? localizeAt(this, label) : label,
                        action() {
                            delete column.visible;
                            queueRender();
                        },
                    };
                }),
            });
        }
        if (menu.length) {
            menu.push(null);
        }
        const pinIcon = options.pinned === 'left'
            ? 'pin'
            : options.pinned === 'right'
                ? 'pin0f'
                : 'pin50o';
        menu.push({
            caption: this.localized ? localizeAt(this, 'Pin#fasten') : 'Pin',
            icon: pinIcon,
            menuItems: [
                {
                    caption: this.localized ? localizeAt(this, 'Left#direction') : 'Left',
                    icon: 'pin',
                    enabled: () => options.pinned !== 'left',
                    action() {
                        options.pinned = 'left';
                        queueRender();
                    },
                },
                {
                    caption: this.localized
                        ? localizeAt(this, 'Right#direction')
                        : 'Right',
                    icon: 'pin0f',
                    enabled: () => options.pinned !== 'right',
                    action() {
                        options.pinned = 'right';
                        queueRender();
                    },
                },
                {
                    caption: this.localized
                        ? localizeAt(this, 'Unpin#unfasten')
                        : 'Unpin',
                    icon: 'unPin',
                    enabled: () => !!options.pinned,
                    action() {
                        delete options.pinned;
                        queueRender();
                    },
                },
            ],
        });
        return menu;
    };
    popColumnMenu = (target, options) => {
        popMenu({
            target,
            /*
            columnMenuItems has already translated them, in the table's own language, so the menu
            must not translate them again: it did, and every caption it looked up a second time
            ('Épingler') warned that the table had no row for it (#5453). As <tosi-select> does.
            */
            localized: false,
            menuItems: this.columnMenuItems(options),
        });
    };
    get captionSpan() {
        return this.localized ? tosiLocalized : span;
    }
    /*
    An accessible NAME for a control whose visible content carries none: the column menu is an
    icon alone, and an editable cell is an empty input. A screen reader announced them as bare
    "button" and "edit text" — 49 of them on the data-table doc page.
  
    `title` for the menu button rather than `aria-label`, because title counts toward the
    accessible name AND shows a tooltip, so it serves sighted mouse users too. The cells get
    `aria-label` instead: a tooltip on every cell hover, repeating the column name the header
    already displays, is noise.
  
    The two halves of `title` reach different people. The accessible NAME works — it is part of
    the accessible name computation, so VoiceOver on iOS/iPadOS announces it, as do NVDA and
    JAWS. The VISIBLE tooltip is mouse-only, and a screen-reader user was never relying on it.
  
    No visible label, by design: the vertical-more glyph is the standard overflow affordance and
    is read as one, so labelling it on every column header would be clutter that restates what
    the icon already says. The defect being fixed is an empty accessibility tree, not an unclear
    UI.
  
    The `data-tosi-localized` directive, rather than a `<tosi-localized>` child, because it
    re-applies on locale change and needs no child element — an `<input>` cannot contain one.
    It is filtered to mutations of the data attribute itself, so writing the target attribute
    here does not re-enter the observer.
    */
    labelAttrs(key, attr = 'title') {
        if (!key)
            return {};
        return this.localized
            ? {
                [attr]: localizeAt(this, key),
                'data-tosi-localized': JSON.stringify({ [attr]: key }),
            }
            : { [attr]: key };
    }
    get visibleRows() {
        return tosiValue(this.rowData.visible);
    }
    get visibleSelectedRows() {
        return this.visibleRows.filter((obj) => obj[this.selectedKey]);
    }
    get selectedRows() {
        // With the array form, pinned items live outside _array — include them
        // in the search. With the count form, they're already inside _array.
        if (this._pinnedTopRows || this._pinnedBottomRows) {
            const all = [
                ...(this._pinnedTopRows ?? []),
                ...this._array,
                ...(this._pinnedBottomRows ?? []),
            ];
            return all.filter((obj) => obj[this.selectedKey]);
        }
        return this._array.filter((obj) => obj[this.selectedKey]);
    }
    getCells(itemOrCell) {
        const item = itemOrCell instanceof Element ? this.itemFor(itemOrCell) : itemOrCell;
        return item == null ? undefined : this.cellsFor(item);
    }
    getItem(cell) {
        return this.itemFor(cell);
    }
    draggedColumn;
    dropColumn = (event) => {
        /*
        Only a header of THIS table, dropped on one of its headers, moves a column (#5410). A drop
        with no header under it, a payload from outside, or a header dragged from another table
        threw on the assertions this used to make.
        */
        const target = event.target?.closest?.('.drag-over');
        const dragged = this.draggedColumn;
        this.draggedColumn = undefined;
        if (target == null || dragged == null)
            return;
        const colIndex = parseInt(target.getAttribute('aria-colindex') || '', 10) - 1;
        const dropped = this.visibleColumns[colIndex];
        const draggedIndex = this.columns.indexOf(dragged);
        if (dropped == null || draggedIndex === -1)
            return;
        // Inherit pinning from the drop target's zone
        dragged.pinned = dropped.pinned;
        this.columns.splice(draggedIndex, 1);
        this.columns.splice(this.columns.indexOf(dropped), 0, dragged);
        this.queueRender();
        event.preventDefault();
        event.stopPropagation();
    };
    render() {
        if (this._gone)
            return;
        super.render();
        // Before the DOM the reader was scrolling ceases to exist.
        this.captureScrollAnchor();
        // The old list can stamp a row once more after it is replaced; see `syncDetail`.
        this._scrollArea?.classList.add('-stale');
        this.textContent = '';
        // Resolve data sources
        const pinnedTopData = this.effectivePinnedTopData;
        const pinnedBottomData = this.effectivePinnedBottomData;
        const baseData = this.effectiveBaseData;
        /*
        The truncation warning moved into `computeVisibleRows`, where the window is now applied
        (#147). It has to be counted against the FILTERED set: "showing 10,000 of 300,000 rows"
        is alarming and wrong once the filter has already narrowed things to 40. Kept as a
        once-per-table notice — one on every render of every table is how a warning becomes
        something people filter (#82).
        */
        /*
        A big table with no `rowHeight` is a misconfiguration, not a use case (#84).
    
        `rowHeight: 0` turns virtualisation OFF — every row becomes a real DOM node — and the
        docs recommend it for "smaller tables, or tables with variable row-heights". Nobody
        chooses it for thousands of rows on purpose; they arrive there by not setting a
        rowHeight and not knowing that is what it means.
    
        The costs are all O(n) and all invisible until the table feels wrong: n row elements,
        and a `captureScrollAnchor` walk on every sort/filter/group-toggle that reads a
        bounding rect per row above the viewport. Optimising that walk was the obvious fix and
        is the wrong one — it makes a configuration you should not be in slightly less bad.
        Saying so costs one line and fixes it properly.
    
        WARNS ON EVERY RENDER, deliberately, unlike everything else in this file. The others
        warn once because they describe a state the developer may not be able to change; this
        one is a one-line fix that persists until made, and a single notice scrolls out of the
        console and is gone. Loud is the point: the table should be annoying until it is
        configured correctly.
        */
        if (this.rowHeight === 0 && baseData.length > NON_VIRTUAL_ROW_ADVICE) {
            console.warn(`🚨 <tosi-table>: ${baseData.length.toLocaleString()} rows with rowHeight 0 — NOT VIRTUAL.\n` +
                `  Every row is a real DOM node. Sorting, filtering and group toggles walk all of\n` +
                `  them, on every render, and the scroll anchor reads a bounding rect per row.\n` +
                `  FIX: set a rowHeight (e.g. \`table.rowHeight = 30\`). The UI cost then stops\n` +
                `  depending on row count at all — virtual tables are O(1) in rows.\n` +
                `  rowHeight 0 is for SMALL tables and for variable row heights.`);
        }
        // Fresh per render — see `_groupIdMemo`. Must happen before `groupIdFn` is read.
        this._groupIdMemo = new WeakMap();
        const groupId = this.groupIdFn;
        const { sort } = this;
        /*
        ORDER: filter → force → sort → cluster → WINDOW (#147).
    
        `maxVisibleRows` used to be applied FIRST, so both the filter and the sort saw only the
        first N rows. Two consequences a user would call bugs, and both were reported from
        production at 300k rows:
    
          - a matching row past the cap could never be found. Search for a company appended to
            the end of a 12,000-row list, with the cap at 10,000, and it does not exist.
          - sorting did not sort the table. You got the first N rows in DATA order, arranged
            nicely — not the top N by the sort.
    
        The comment on the truncation warning above already said this ("every count, filter and
        sort then ran on the truncated set, so the numbers were self-consistent and wrong"), and
        #82's answer was to warn. A warning does not help someone whose search returns nothing.
    
        The window is a LAYOUT ceiling — the browser's maximum element height — so it belongs at
        the end, against what will actually be shown, not at the start against the data.
        */
        const visibleData = this.computeVisibleRows(baseData, groupId, sort);
        if (groupId) {
            this._grouping = groupRenderMeta(visibleData, groupId);
            // Counted from the full PRE-FILTER set against the rendered set, and assigned BEFORE
            // the rows below are stamped, so a cell renderer can read it as it renders.
            this._rowGroupCounts = groupCounts(baseData, visibleData, groupId);
        }
        else {
            this._grouping = null;
            this._rowGroupCounts = new Map();
        }
        this.rowData.pinnedTopData = pinnedTopData;
        this.rowData.pinnedBottomData = pinnedBottomData;
        this.rowData.visible = visibleData;
        // Column layout
        const cols = this.visibleColumns;
        if (cols.length === 0)
            return;
        if (this._pendingExpandedIds?.length && !this._warnedPendingIds) {
            this._warnedPendingIds = true;
            console.warn('<tosi-table>: expandedRowIds is set but there is no rowId to match the ids against; they apply once rowId is set.');
        }
        const stickyInfo = this.computeStickyInfo(cols);
        // Before setColumnWidths, so the widths describe the cells this render is about to build.
        this._renderedCols = cols;
        this.style.setProperty('--tosi-table-row-height', this.rowHeight > 0 ? `${this.rowHeight}px` : 'auto');
        this.setColumnWidths();
        // Build the regions. Header + optional pinned tbodies are siblings
        // alongside the visible-rows listBinding, all inside a single .scroll-area
        // which is the only scroll container. Pinned tbodies use display: contents
        // so their stamped rows participate in .scroll-area's layout directly,
        // sharing one sticky context with the visible rows and the header.
        this._head = this.buildHeader(cols, stickyInfo);
        this._tbodyTop = this.buildPinnedBody(this.rowData.pinnedTopData, cols, stickyInfo, 'pinned-top');
        this._tbodyBottom = this.buildPinnedBody(this.rowData.pinnedBottomData, cols, stickyInfo, 'pinned-bottom');
        // The visible-rows listBinding is bound directly to .scroll-area so
        // virtualisation observes the same scroll container that sticky cells
        // stick against.
        const visibleBinding = this.rowData.visible.listBinding((_elements, item) => this.buildRow(item, cols, stickyInfo), this.rowHeight > 0
            ? {
                virtual: this._rowDetail
                    ? // Variable-height rows: an expanded row is taller than `rowHeight`.
                        { height: this.rowHeight, minHeight: this.rowHeight }
                    : { height: this.rowHeight },
            }
            : /*
              `rowHeight: 0` IS the author saying "render every row" (documented for small tables
              and variable row heights), so say so to tosijs rather than have it warn about a choice
              already made. A table big enough for that to hurt still gets <tosi-table>'s own
              warning past NON_VIRTUAL_ROW_ADVICE rows (#84).
              */
                {
                    nonVirtualReason: 'rowHeight: 0 — the author chose to render every row (<tosi-table> warns past 1,000)',
                });
        const gridName = accessibleName(this);
        this._scrollArea = div({
            class: this._rowDetail ? 'scroll-area has-row-detail' : 'scroll-area',
            part: 'visibleRows',
            // Rows of cells under column headers: a grid, which the keyboard navigation already is.
            role: 'grid',
            ...(gridName ? { 'aria-label': gridName } : {}),
        }, ...[
            this._head,
            this._tbodyTop,
            ...visibleBinding,
            this._tbodyBottom,
        ].filter(Boolean));
        this._scrollArea.addEventListener('scrollend', this.handleScrollEnd);
        this.append(this._scrollArea);
        this.observePinnedRowMutations();
        this.keepRowRole();
        this.tagPinnedRows();
        this.restoreScrollAnchor(visibleData);
    }
    /*
    A virtual listBinding sets role=listitem (and aria-rowindex) on every row it stamps,
    whatever role the container has, which puts list items in a grid (#3570). This puts each
    stamped row back to role=row, where aria-rowindex is valid. Remove it once tosijs gives a
    grid's items role=row itself (tosijs board #3638) and the peer floor includes that release.
    */
    keepRowRole() {
        this._rowRoleObserver?.disconnect();
        const area = this._scrollArea;
        if (!area)
            return;
        // This table's own rows only: a list inside a cell (a <tosi-tag-list>, a nested table's
        // rows) keeps its own roles.
        const fix = (el) => {
            if (el.getAttribute('role') === 'listitem' &&
                el.classList.contains('tr') &&
                !el.parentElement?.closest('.td, [role="gridcell"]'))
                el.setAttribute('role', 'row');
        };
        for (const child of Array.from(area.children))
            fix(child);
        this._rowRoleObserver = new MutationObserver((records) => {
            for (const record of records) {
                if (record.type === 'attributes')
                    fix(record.target);
                else
                    record.addedNodes.forEach((node) => node instanceof Element && fix(node));
            }
        });
        this._rowRoleObserver.observe(area, {
            childList: true,
            subtree: true,
            attributeFilter: ['role'],
        });
    }
    // Edge classes need to track listBinding mutations (pinned data may change
    // without a full re-render), so observe each pinned tbody and re-tag on
    // childList changes.
    observePinnedRowMutations() {
        this._pinnedRowEdgeObserver?.disconnect();
        this._pinnedRowEdgeObserver = new MutationObserver(this.tagPinnedRows);
        for (const tbody of [this._tbodyTop, this._tbodyBottom]) {
            if (tbody) {
                this._pinnedRowEdgeObserver.observe(tbody, { childList: true });
            }
        }
    }
}
/** @deprecated Use TosiTable instead */
export const DataTable = TosiTable;
export const tosiTable = TosiTable.elementCreator();
/** @deprecated Use tosiTable instead */
export const dataTable = tosiTable;
