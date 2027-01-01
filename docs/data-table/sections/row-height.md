From https://ui.tosijs.net/data-table/#row-height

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
