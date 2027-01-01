From https://ui.tosijs.net/data-table/#how-many-rows-can-it-show-maxvisiblerows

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
