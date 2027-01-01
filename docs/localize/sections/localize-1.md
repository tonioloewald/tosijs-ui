From https://ui.tosijs.net/localize/#localize-1

## `localize()`

If you just want to localize a string with code, use `localize(s: string): string`.

If the reference string is all lowercase and matches its row only when both are lowercased,
the output is lowercased too: if you have localized `Cancel` as `Annuler`, then
`localize("cancel")` outputs `annuler`. A reference that matches its row's key exactly keeps
the translation as written, so a row keyed `45 minutes` gives `45 Minuten` in German.

### ellipses

If you end a string with an ellipsis, `localize` will ignore the ellipsis,
localize the string, and then append the ellipsis.

A table row whose key ends in `…` works too: `initLocalization` takes the ellipsis off the key
and off each of its cells, so the row `Searching…` answers `localize('Searching…')`.

### keys that differ only in case

Rows are looked up without regard to case, so two keys that are equal once lowercased
(`on this device` and `On this device`) are one key, and the later row wins.
`initLocalization` warns about each such pair. Give one of them a `#annotation`
(`on this device#saved`) and both work.

### placeholders

`localize(pattern, values)` fills `{name}` placeholders **after** translating, so the
translation key is the whole sentence:

```js
import { localize } from 'tosijs-ui'

preview.textContent = localize('Add {item}', { item: 'line item' })
```

Do this rather than building the sentence by concatenation. `localize('Add ') + item` makes
the *pattern* untranslatable — a translator can only ever see a dangling fragment, and cannot
move the placeholder to where their language puts it. Neither can they fix
`localize('Sort') + ' ' + localize('Ascending')`, which assumes English word order and
silently imposes it on every language.

An unknown placeholder is left on screen as `{name}` rather than blanked, so a typo in a
translation is visible instead of a hole.

### whole sentences, with a fallback

When a caption is built from parts, `localizePhrase(key, fragments)` asks for the **sentence**
first and joins the fragments only if nobody has translated it:

```js
import { localizePhrase } from 'tosijs-ui'

preview.textContent = localizePhrase('Sort Ascending', [
  'Sort#order',
  'Ascending#sort-order',
])
```

The sentence key needs **no `#`** — an annotation answers *"which sense?"*, and a whole
sentence has already answered it.

This is not a style preference; it is the only form that can be right. Measured against this
project's own table, `localize('Sort') + ' ' + localize('Ascending')` was wrong in every
language checked, in three different ways:

| language | joined fragments | correct |
| --- | --- | --- |
| German | `Sortieren Aufsteigend` | `Aufsteigend sortieren` — verb goes last |
| Korean | `정렬 오름차순` | `오름차순 정렬` — modifier first |
| Japanese | `非表示 カラム` | `列を非表示` — particle, and no space |
| Chinese | `隐藏 列` | `隐藏列` — no space between words |
| French | `Cacher Colonne` | `Masquer la colonne` — article |

**The fallback is what makes adopting it safe.** A translation table that predates the
sentence key keeps exactly the behaviour it has, because `localize` returns its input when
nothing matches; add one row and it upgrades. No existing translation is orphaned, so moving
to sentence keys does not have to wait for a major version.
