From https://ui.tosijs.net/localize/#finding-missing-translations

## Finding missing translations

That fallback also hides a missing string: an English sentence edited after it was
translated quietly comes back in English in every language. So once a table is loaded,
`localize` **warns in the console about a string the table has no row for**, once per string.

It doesn't warn about a string with no letters, which reads the same in every language:
`1.0×`, `→`, `42%`, an emoji. (So a localized zoom menu should say `1.0×` with the
multiplication sign, not `1.0x`, which warns.) To say that a string with letters is
deliberately the same everywhere, such as a product name, give it a row with the other cells
empty.

For text that may or may not be in the table, such as titles that come from content, use
`localizeOptional(ref, values)` or `<tosi-localized optional>`. They translate when the table
has the string, and never report a miss. The doc browser's navigation shows page titles this
way, so a site can translate its titles without having to.

An empty cell doesn't warn, because it can be deliberate: a currency symbol that comes before
the number in one language is an empty prefix in a language that puts it after.

To handle misses yourself, pass a handler to `setMissingLocalizationHandler`. It replaces the
warning, and `null` turns reporting off. The warning is `warnMissingLocalization`, so you can
keep it from your own handler, or put it back:

```js:static
import {
  setMissingLocalizationHandler,
  warnMissingLocalization,
} from 'tosijs-ui'

// send them to whatever you already use, and still warn
setMissingLocalizationHandler((miss) => {
  errorTracker.note(`${miss.reason} for "${miss.ref}" in ${miss.locale}`)
  warnMissingLocalization(miss)
})

// or collect them, and print a table on demand
const missing = []
setMissingLocalizationHandler((miss) => missing.push(miss))
// later: console.table(missing)
```

A handler hears every miss, letters or not. `reason` is `no-row` when the table has no row
for the string (so it's missing in every language, and reported once) and `no-translation`
when the row is there but its cell for the current language is empty (reported once per
language). `ref` is the string as asked for, `#annotation` included and before `{values}` are
filled, so it's the key to add. When `localizePhrase` falls back to fragments, it reports the
sentence key.

Misses are reported again after the table is loaded again or the handler is replaced, and
never before a table is loaded. The handler runs inside `localize`, often during a render, so
keep it cheap.
