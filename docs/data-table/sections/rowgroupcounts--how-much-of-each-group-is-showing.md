From https://ui.tosijs.net/data-table/#rowgroupcounts--how-much-of-each-group-is-showing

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
