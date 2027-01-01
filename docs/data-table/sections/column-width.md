From https://ui.tosijs.net/data-table/#column-width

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
