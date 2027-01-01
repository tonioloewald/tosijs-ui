From https://ui.tosijs.net/data-table/#row-detail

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
