From https://ui.tosijs.net/data-table/#visiblegroupedrowids

### `visibleGroupedRowIds`

An array of group ids that are shown **regardless of the filter**:

```typescript
table.visibleGroupedRowIds = ['INV-1001/Acme']
```

A search that matches one line of an invoice can then open the whole invoice, without the
filter having to know anything about grouping. Forced rows are added to the filter's result
rather than replacing it, so a filter that ranks as well as selects keeps its ranking.
