From https://ui.tosijs.net/data-table/#nonrepeatinggroupedrowcells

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
