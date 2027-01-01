From https://ui.tosijs.net/localize/#layers

## Layers

A customer's own strings, or a user's, go in a **layer** over the app's table: a table in the
same format, set with `setLocalizationLayers`. The app names the layers and passes them in
order, and one call sets the whole list (`[]` removes them all). The interface updates as it
does on a language change.

```js:static
import { initLocalization, setLocalizationLayers } from 'tosijs-ui'

initLocalization(appStrings)
// after sign-in
setLocalizationLayers([
  { name: 'user', strings: userStrings },
  { name: 'customer', strings: customerStrings },
])
```

- **The app's table has the final word.** A layer adds strings the app's table doesn't have,
  such as a customer's field names, and can't replace one it does, so a layer can't relabel the
  app's own buttons. That includes `Key#sense` when the app has `Key`, because the app's table
  answers it from the bare row. Rows that try are ignored, with a warning. Set `override: true` on a layer
  you trust to replace the app's strings; it does so cell by cell, wherever it has a
  translation.
- **Earlier layers win** over later ones, and an empty cell falls through to the next table.
- **A layer can't add a language.** Its first column must be the app's reference language, and
  columns for languages the app's table lacks are dropped, with a warning: otherwise whoever
  supplies a layer could show a whole interface in a language the app's translators never saw.

Layers set before the app's table loads apply when it does. `i18n.stringMap` holds the strings
in effect, layers included, and the missing-translation handler hears only what no table
answers.
