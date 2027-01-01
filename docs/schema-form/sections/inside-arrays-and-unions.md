From https://ui.tosijs.net/schema-form/#inside-arrays-and-unions

### Inside arrays and unions

What is inside an array or a union depends on the value, so a path cannot run through one.
Give the property's entry its own **`fields`** instead. Its paths are relative: for an array,
to **each item**; for a union, to **the branch the value currently matches**.

```typescript
form.fields = {
  thresholds: {
    caption: 'Thresholds',
    fields: {
      value: 'Threshold', // thresholds[i].value, for every item
      'when.company': { caption: 'Company', readOnly: true },
    },
  },
  rule: {
    picker: false, // hide the variant picker
    fields: { amount: 'Amount', rate: 'Rate' }, // each branch shows the ones it has
  },
}
```

- Items keep the properties you do not show, and Add, remove and reorder work as before.
- An error in an item property that is not shown is listed above the fields by its real
  path (`thresholds.0.note`).
- A union's `fields` covers every branch. A path the active branch lacks is left out; a path
  **no** branch has renders the placeholder and warns.
- `fields` on an object entry works the same way, and keeps the object's panel.
- `collapsed: true` on an object or array entry starts its panel closed.
