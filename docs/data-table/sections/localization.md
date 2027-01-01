From https://ui.tosijs.net/data-table/#localization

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
