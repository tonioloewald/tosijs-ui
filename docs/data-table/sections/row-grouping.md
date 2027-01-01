From https://ui.tosijs.net/data-table/#row-grouping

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
