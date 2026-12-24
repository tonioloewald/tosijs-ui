/*#
# localize

`tosijs-ui` provides support for localization via the `localize` method and the `<tosi-locale-picker>`
and `<tosi-localized>` custom-elements.

> ## Important note
> This module deals with the **language** used in the user interface. "locale" is
> *not the same thing*. The (usually) two-letter codes used designate **language**
> and **not locale**.
>
> E.g. the US *locale* includes things like measurement systems
> and date format. Most European locales use commas where we use decimal points in the US.
>
> Similarly, `ja` is the code for the Japanese **language** while `jp` is the **locale**.

## `initLocalization(localizationData: string)`

Enables localization from TSV string data.

## TosiLocalePicker

A selector that lets the user pick from among supported languages.

```html
<h3>Locale Picker</h3>
<tosi-locale-picker></tosi-locale-picker>

<h3>Locale Picker with <code>hide-captions</code></h3>
<tosi-locale-picker hide-caption></tosi-locale-picker>
```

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

## `setLocale(language: string)`

```js
import { button, p } from 'tosijs'.elements
import { setLocale } from 'tosijs-ui'

preview.append(
  p(
    button(
      {
        onClick() {
          setLocale('en-US')
        }
      },
      'setLocale("en-US")'
    )
  ),
  p(
    button(
      {
        onClick() {
          setLocale('fr')
        }
      },
      'setLocale("fr")'
    )
  ),
  p(
    button(
      {
        onClick() {
          setLocale('qq')
        }
      },
      'setLocale("qq") (see console for error message)'
    )
  ),
)
```

If you want to directly set locale, just use `setLocale()`.

`setLocale` takes the best match in the table: the exact locale, else the first locale in
the same language, so `setLocale('de-AT')` picks `de` and `setLocale('en-GB')` picks `en-US`.
A language the table doesn't have logs an error and changes nothing. With no argument it
uses the device's language (`navigator.language`), which is what a "Same as device" setting
wants.

`bestLocale(language)` returns that match (or `undefined`) without switching to it.

## Two languages at once

An invoicing app shows its own screens in the seller's language and, at the same time, the bill
in the payer's. Put `lang` on the part of the page that is in another language, as HTML intends,
and everything localized inside it follows that language while the rest follows the app's:

```js
import { elements } from 'tosijs'
import { tosiLocalized, valueRenderer } from 'tosijs-ui'

const { div, button, p, strong } = elements
const price = valueRenderer('currency(EUR)')
const amount = strong()
const payer = div(
  { class: 'payer' },
  p(amount),
  p(button(tosiLocalized('Accept')), ' ', button(tosiLocalized('Reject')))
)
const show = (lang) => {
  payer.lang = lang
  // a formatted number is written once, so write it again in the new language
  price.toDOM(amount, 1234.5)
}
preview.append(
  p('The app, in its own language: ', button(tosiLocalized('Cancel'))),
  p(
    'The payer reads: ',
    ...['fi', 'de', 'ja', 'en-US'].map((lang) =>
      button({ dataLang: lang, onClick: () => show(lang) }, lang)
    )
  ),
  payer
)
show('fi')
```
```css
.preview .payer {
  padding: var(--tosi-spacing, 10px);
  border-radius: 8px;
  box-shadow: inset 0 0 0 1px currentColor;
}
```
```test
import { localize } from 'tosijs-ui'

test('the payer part follows its own lang', async () => {
  const payer = preview.querySelector('.payer')
  preview.querySelector('button[data-lang="de"]').click()
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(payer.lang).toBe('de')
  expect(payer.querySelector('tosi-localized').textContent).toBe(
    localize('Accept', null, { locale: 'de' })
  )
})
```

What follows a `lang`:

- `<tosi-localized>` and `data-tosi-localized` inside it.
- The library's own words: `<tosi-select>`, menus, tooltips, `<tosi-table>`'s column menu,
  `<tosi-crud>`, `<tosi-schema-form>` and dialogs.
- Numbers that `valueRenderer` (and so a `<tosi-table>` column `type`) writes into an element.
- Floats popped from inside it, such as menus, tooltips and a select's list. They sit on
  `<body>`, so they carry the `lang` of where they came from.

Changing `lang` re-localizes that part of the page and nothing else. The language is
best-matched against the table as `setLocale` does (`de-AT` reads `de`); one the table doesn't
have gets the reference language, while numbers are still formatted in it.

`<html lang>` doesn't count. Apps often leave it a static `"en"` while the reader picks a
language, so `i18n.locale` governs the page. `lang=""` (which HTML reads as "unknown") hands a
part of the page back to the app's language.

In code:

- `localize(ref, values, { locale })` translates into a named language without changing the
  current one: `localize('Total', null, { locale: payerLanguage })`. `localizeOptional` and
  `localizePhrase` take the same option.
- `localeOf(element)` is the language an element is in, for your own component's words and
  formatting.
- `TosiDialog.confirm(message, { lang })` shows a dialog in another language.

Not covered: `dir`, which you still set yourself for a right-to-left language; a `lang` set
inside a shadow root, which isn't watched (set it on the host); and words a component builds
once, like `<tosi-crud>`'s buttons, which keep the language they were built in when `lang`
changes, as they do when the app's language changes.

## `data-tosi-localized` directive

Set the `data-tosi-localized` attribute on any element with a JSON object mapping
attribute names to localization keys. The library applies `localize()` to each
key and writes the result to the corresponding attribute — immediately when the
element appears in the DOM, on every locale change, and whenever the
`data-tosi-localized` attribute itself is mutated. It won't write an event handler (`onclick`),
a `srcdoc`, or an unsafe URL.

The keys must be reference strings that exist in your localization data — try
switching languages with the locale picker above and watch the `title` and
`placeholder` below update (hover the button to see its tooltip).

```html
<button data-tosi-localized='{"title":"Delete","aria-label":"Delete"}'>
  <tosi-localized>Delete</tosi-localized>
</button>
<input data-tosi-localized='{"placeholder":"Filter…"}'>
```

You never need to set the underlying attributes (`title` / `aria-label` /
`placeholder`) yourself — the data attribute is the source of truth and stays
reactive across locale switches. JSON (not a comma-separated mini-format) is
deliberate: real translation keys contain commas and colons.

**Scope.** The library observes the light DOM with a `MutationObserver`. On
locale change, the walk also descends into **open** shadow roots, so existing
elements get re-applied. *Insertions* inside a shadow root between locale
changes are not picked up automatically — call `applyLocalized(el)` from the
component's `connectedCallback` (or after building the shadow tree) when you
add localized elements inside a shadow root. Closed shadow roots are
inaccessible by design.

If the JSON is malformed, the directive logs a warning and skips that element
— it never throws.

```html
<button
  id="tdl-demo"
  data-tosi-localized='{"title":"Cancel","aria-label":"Cancel"}'
>Hover me</button>
```
```test
test('data-tosi-localized: insert and runtime mutation both apply', async () => {
  const wait = () => new Promise((r) => setTimeout(r, 0))
  // Combine on-insert and runtime-mutation checks into one test — the
  // page-wide locale-change path is exercised by the unit tests and by
  // localization.pw.ts; changing the locale here would cascade through
  // every localized example on the page.
  await wait(); await wait()
  const btn = preview.querySelector('#tdl-demo')
  expect(btn.getAttribute('title')).toBeTruthy()
  expect(btn.getAttribute('title')).toBe(btn.getAttribute('aria-label'))
  const before = btn.getAttribute('title')
  btn.setAttribute('data-tosi-localized', JSON.stringify({ title: 'Yes' }))
  await wait(); await wait()
  expect(btn.getAttribute('title')).not.toBe(before)
})
```

## TosiLocalized

A span-replacement that automatically localizes its text content.
The case in the localized data is preserved, unless the reference text is all lowercase and
its row's key is not, in which case the localized text is also lowercased (as `localize`).

While viewing this documentation, all `<tosi-localized>` elements should display a **red
underline**.

```html
<h3>Localized Widgets</h3>
<button><tosi-localized>Yes</tosi-localized></button>
<button><tosi-localized>No</tosi-localized></button>
<button><tosi-localized>Open…</tosi-localized></button> <i>note the ellipsis</i>

<h3>Lowercase is preserved</h3>
<button><tosi-localized>yes</tosi-localized></button>
<button><tosi-localized>no</tosi-localized></button>
<button><tosi-localized>open…</tosi-localized></button>

<h3>Localized Attribute</h3>
<input>
```
```css
tosi-localized {
  border-bottom: 2px solid red;
}
```
```js
import { tosiLocalized, localize } from 'tosijs-ui'

preview.append(tosiLocalized({
  refString: 'localized placeholder',
  localeChanged() {
    this.previousElementSibling.setAttribute('placeholder', localize(this.refString))
  }
}))
```

`<tosi-localized>` has a `refString` attribute (which defaults to its initial `textContent`)
which is the text that it localizes. You can set it directly. Its `optional` attribute is for
text that may not be in the table: a miss isn't reported (see `localizeOptional`).

For a sentence with `{placeholders}`, set its `values` property. It fills them after
translating, and again on every language change and whenever `values` is set:

```js
import { button } from 'tosijs'.elements
import { tosiLocalized } from 'tosijs-ui'

const page = tosiLocalized({ refString: 'Page {n}', values: { n: 1 } })
preview.append(
  page,
  ' ',
  button({ onClick() { page.values = { n: page.values.n + 1 } } }, '+1'),
)
```
```test
test('values fill the placeholder, and setting them re-renders', async () => {
  const wait = () => new Promise((r) => setTimeout(r, 0))
  await wait()
  const page = preview.querySelector('tosi-localized')
  expect(page.textContent).toContain('1')
  expect(page.textContent).not.toContain('{n}')
  page.values = { n: 42 }
  expect(page.textContent).toContain('42')
})
```

It also has an `localeChanged` method which defaults to setting the content of the element
to the localized reference string, but which you can override, to (for example) set a property
or attribute of the parent element.

> `<tosi-localized>` *can* be used inside the shadowDOM of other custom-elements.

## `i18n`

All of the data can be bound in the `i18n` proxy (`xin.i18n`), including the currently selected
locale (which will default to `navigator.language`).

You can take a look at `xin.i18n` in the console. `i18n` can be used to access localization
data directly, and also to determine which locales are available `i18n.locales` and set the
locale programmatically (e.g. `i18n.locale = 'en'`).

```
if (i18n.locales.includes('fr')) {
  i18n.locale = 'fr'
}
```

## Without a DOM

`tosijs-ui/localize-core` has `localize`, `localizeOptional`, `localizePhrase` (each with
`{ locale }`), `initLocalization`, `setLocale`, `bestLocale`, `setLocalizationLayers`,
`setMissingLocalizationHandler` and `warnMissingLocalization` without the elements, so code that only translates can import it where
there is no DOM: a formatting module, a test without happy-dom, `tjs check`.

```js:static
import { initLocalization, setLocale, localize } from 'tosijs-ui/localize-core'
```

`tosijs-ui/localize` and `tosijs-ui` export the same functions, so all three entry points
share one table and one current language. When `tosijs-ui/localize` loads, that state moves into `i18n`, and
a table loaded before then carries over. `i18n` itself isn't in the core: it's a tosijs
observable, and tosijs needs a DOM to import.

## String Annotations (`#`)

Sometimes a single term in your reference language needs different translations
depending on context. For example, "OK" might translate to both "D'accord" and
"Bien" in French depending on usage.

Use `#` annotations to create context-specific variants:

- In your TSV data, add rows like `OK#confirm` or `OK#accept` alongside the base `OK` row.
- Use `"` (a double-quote) in any language column to mean "same as the base translation."
  This avoids duplicating translations for languages that don't need a variant.
- `localize('OK#confirm')` looks up the `OK#confirm` entry first. If no entry exists
  (or the cell is empty), it falls back to the base `OK` translation.
- The `#` annotation is always stripped from the output — the user never sees it.

### Literal `#`

An annotation is a **suffix identifier**, so only a `#` that looks like one is treated as
one: immediately preceded by a non-space, followed by letters/digits/`_`/`-`, running to
the end of the string. Everything else is literal:

| string | read as |
| --- | --- |
| `Okay#confirm` | annotation |
| `C# Tutorial` | literal — space after the `#` |
| `Issue #42` | literal — space before the `#` |
| `#hashtag` | literal — nothing before the `#` |
| `C#` | literal — no annotation after the `#` |

Escape with `\#` for a literal that genuinely looks like an annotation (`tag\#42` →
`tag#42`).

Translations are never scanned for annotations — an annotation belongs to the lookup key,
not to the translated text, so a translation may contain `#` freely.

Example TSV rows:
```
OK	D'accord	Ok	好的
OK#confirm	"	"	"
OK#accept	Bien	"	"
```

With the above data:
- `localize('OK')` → `D'accord` (French), `Ok` (Finnish), `好的` (Chinese)
- `localize('OK#confirm')` → `D'accord` (French — inherited via `"`)
- `localize('OK#accept')` → `Bien` (French — specific override), `Ok` (Finnish — inherited)

Ellipsis and case handling work normally with annotations:
- `localize('ok#confirm')` → `d'accord` (lowercase preserved)
- `localize('OK#confirm…')` → `D'accord…`

### A worked example, from our own table

This is not a hypothetical. `<tosi-table>`'s column-header menu used to ask for the bare
word `Right`, and the table shipped with this project had it translated in **the wrong
sense in four of nine languages**:

| language | was | means | should be |
| --- | --- | --- | --- |
| Swedish | `Rätt` | correct | `Höger` |
| Chinese | `正确的` | correct | `右` |
| Spanish | `Bien` | well, fine | `Derecha` |
| Italian | `Giusto` | just, correct | `Destra` |

It was not only `Right`. `Column` came back as `柱子` — a *pillar*. `Sort` became `种类`
and `종류`, both meaning *a kind of thing*. `Show` became `Espectáculo` and `Spettacolo`,
the kind with a stage.

Every one of these is a competent translation of the word it was given. That is the whole
point: **the translator was handed `Right` with no context, and half the time guessed
wrong.** No amount of care downstream fixes a key that does not say which "right" it means
— and nobody notices, because the menu still looks like a menu.

So the menu now asks for `Right#direction`, `Column#table`, `Sort#order`, `Show#reveal`,
and the table has rows to match. The annotation costs one word and is the only place the
disambiguation *can* live: it travels with the key, into the spreadsheet, in front of the
person doing the translating.

**Annotating a key is backward compatible.** `localize('Right#direction')` falls back to a
plain `Right` row when there is no annotated one, so adding an annotation to a library's
key cannot orphan a translation table that predates it. Annotate freely.

Name the annotation for the **sense**, not the call site. `Right#direction` tells a
translator what to do; `Right#1` and `Right#table-menu` tell them where it appears, which
is not the question they need answered.

## Creating Localized String Data

The data is a TSV table (the format is below): write the reference column, then fill in the
rest. Any spreadsheet that exports TSV will hold it.

My [localized](https://docs.google.com/spreadsheets/d/1L0_4g_dDhVCwVVxLzYbMj_H86xSp9lsRCKj7IS9psso/edit?usp=sharing)
Google Sheet is laid out this way, and you're welcome to copy it as a template. Its cells fill
themselves with `googletranslate` formulas. If you code with a language model, **that model is a
far better translator** than the formulas, for the reasons below.

**Translate the whole table at once with a language model, and tell it what each string is.**
Don't translate cell by cell. A per-cell translation formula in a spreadsheet was the simple
option until recently, and it gets the sense wrong all the time, because it sees one word and
cannot know that "Paste" is a button or that "Strong" describes a password. This site's table
was made that way, and in December 2026 about a quarter of its cells were wrong:

- "Chinese" and "Korean" were the words for the people (中国人, 한국인), not the languages
  (中文, 한국어). "Finnish" had the same error before it.
- "Paste" was *dough* in Korean and Italian.
- "Table" was furniture in German, Spanish, Italian and Chinese.
- "Save" was saving money, "Quit" was resigning from a job, and "Justify" was justifying
  oneself.
- Buttons used infinitives where Finnish and Swedish interfaces use imperatives.

Given the whole table, a model can tell which sense each string needs, and it corrected these.
Give it:

- the table, with the reference column filled in and the `#annotations` kept;
- what each string is: a command on a button or menu item, a label or heading, or a word
  describing something (and what it describes);
- which platform's conventions to follow where they differ, e.g. Japanese uses カット and
  ペースト on macOS but 切り取り and 貼り付け on Windows;
- the shape to keep: the same rows and columns, tab-separated, `"` where a cell inherits.

Then have someone who speaks each language read the rows you use before you ship them.

The format of the input data is a table in TSV format, that looks like this:

en-US | fr | fi | sv | zh
------|----|----|----|----
English (US) | French | Finnish | Swedish | Chinese (Mandarin)
English (US) | Français | suomi | svenska | 中文（普通话）
🇺🇸 | 🇫🇷 | 🇫🇮 | 🇸🇪 | 🇨🇳
Icon | Icône | Kuvake | Ikon | 图标
Ok | D'accord | OK | OK | 好的
Cancel | Annuler | Peruuta | Avbryt | 取消

- Column 1 is your reference language.
- Row 1 is [language code](https://en.wikipedia.org/wiki/List_of_ISO_639_language_codes).
- Row 2 is the name of the language in your reference language.
- Row 3 is the name of the language in itself (because it's silly to expect people
  to know the name of their language in a language they don't know)
- Row 4 is the flag emoji for that language (yes, that's problematic, but languages
  do not have flags, per se)
- Rows 5 and on are user interface strings you want to localize

Finally, create a `tsv` file and then turn that into a Typescript file by wrapping
the content thus:

```
export default `( content of tsv file )`
```

You use this data using `initLocalization()`.

## Leveraging TosiLocalized Automatic Updates

To redraw your own UI when the language changes, observe `i18n.locale`. `observe` returns
the function that stops it:

```
const stop = i18n.locale.observe(redraw)
// when that UI goes away
stop()
```

If you want to leverage TosiLocalized's automatic updates you simply need to
implement `localeChanged` and register yourself with `TosiLocalized.allInstances`
(which is a `Set<AbstractLocalized>`). `localeChanged` is what a locale change calls;
an instance without one throws, and stops every instance after it updating.

Typically, this would look like something like:

```
class MyLocalizedComponent extends Component {
  ...

  // register yourself as a localized component
  connectedCallback() {
    super.connectedCallback()

    TosiLocalized.allInstances.add(this)
  }

  // avoid leaking!
  disconnectedCallback() {
    super.disconnectedCallback()

    TosiLocalized.allInstances.delete(this)
  }

  // presumably your render method does the right things
  localeChanged = () => {
    this.queueRender()
  }
}
```
*/

/*{ "parent": "Helper Libraries", "description": "Localize an interface: localize() for strings, <tosi-localized> for markup, and <tosi-locale-picker> so readers can choose the language." }*/

import { tosi, tosiValue, elements, bindings, withAttributes } from 'tosijs'
import { isSafeNavigationUrl } from 'tosijs-kilpi'
import { makeSorter } from './make-sorter.js'
import { tosiSelect, TosiSelect } from './select.js'
import { isWithin, onLanguageChange, scopedLocale } from './locale-scope.js'
import {
  localize,
  localizeOptional,
  localizationSnapshot,
  setLocalizationStore,
  type LocalizationData,
  type TranslationMap,
} from './localize-core.js'

// The DOM-free half (#4904): `tosijs-ui/localize-core` has these without the elements.
export {
  bestLocale,
  initLocalization,
  localize,
  localizeOptional,
  localizePhrase,
  setLocale,
  setLocalizationLayers,
  setMissingLocalizationHandler,
  warnMissingLocalization,
  type LocalizationLayer,
  type LocalizeOptions,
  type MissingLocalization,
  type MissingLocalizationHandler,
} from './localize-core.js'

const { span } = elements

/**
 * The language an element's text is in: the nearest `lang` attribute on it or an ancestor
 * below `<html>` (through shadow roots), else `i18n.locale`. For your own component's words:
 * `localize('Total', null, { locale: localeOf(this) })`. `<tosi-localized>`,
 * `data-tosi-localized` and the library's components do this themselves.
 */
export function localeOf(node: Node): string {
  return scopedLocale(node) ?? (i18n.locale.value as string)
}

const captionSort = makeSorter((locale: { caption: string }) => [
  locale.caption.toLocaleLowerCase(),
])

/*
`icon` stays `any`, as it was: typed as the span it is, `i18n`'s inferred type grows past what
the declaration emit will serialize (TS7056).
*/
interface LocaleOption {
  icon: any
  caption: string
  value: string
}

const localeOptionsFor = ({
  locales,
  languages,
  emoji,
}: Pick<LocalizationData, 'locales' | 'languages' | 'emoji'>): LocaleOption[] =>
  locales
    .map((locale, index) => ({
      icon: span({ title: locale }, emoji[index] ?? ''),
      caption: languages[index] ?? locale,
      value: locale,
    }))
    .sort(captionSort)

// Whatever the DOM-free core already holds (a table loaded before this module) carries over.
const initial = localizationSnapshot()

/**
 * The localization state, observable (`xin.i18n`): `locale` (defaults to the device's
 * language, best-matched when a table loads), `locales`, `languages`, `emoji`, `stringMap`
 * and `localeOptions` (what `<tosi-locale-picker>` lists). Setting `i18n.locale.value` switches
 * the language like `setLocale`, without the best match. To redraw your own UI on a language
 * change: `const stop = i18n.locale.observe(redraw)`.
 */
export const { i18n } = tosi({
  i18n: {
    locale: initial.locale,
    locales: initial.locales,
    languages: initial.languages,
    emoji: initial.emoji,
    stringMap: initial.stringMap,
    localeOptions: localeOptionsFor(initial),
  },
})

bindings.localeOptions = {
  toDOM(select, options) {
    if (select instanceof TosiSelect) {
      select.options = options
    }
  },
}

/**
 * Re-localize everything now: each `TosiLocalized.allInstances` member's `localeChanged()`,
 * and every `data-tosi-localized` element. A language change and `initLocalization` call it.
 */
export const updateLocalized = () => {
  const localizeds = Array.from(TosiLocalized.allInstances)
  for (const localized of localizeds) {
    localized.localeChanged()
  }
  applyLocalizedEverywhere()
}

// From here on the core reads and writes the observable `i18n`, so `i18n.locale = 'fr'`,
// bindings to `i18n.*`, and `setLocale` all move the same value.
setLocalizationStore({
  locale: () => i18n.locale.value as string,
  setLocale(locale) {
    i18n.locale.value = locale
  },
  locales: () => i18n.locales.value as string[],
  stringMap: () => tosiValue(i18n.stringMap) as unknown as TranslationMap,
  load(data) {
    i18n.locales.value = data.locales
    i18n.languages.value = data.languages
    i18n.emoji.value = data.emoji
    i18n.stringMap.value = data.stringMap
    i18n.localeOptions.value = localeOptionsFor(data)
  },
  changed: updateLocalized,
})

// Use BoxedScalar's observe method directly
i18n.locale.observe(updateLocalized)

// --- data-tosi-localized directive --------------------------------------

const LOCALIZED_ATTR = 'data-tosi-localized'

/*
Whether writing an attribute could run a script. The directive is for words, and it may be in
markup the page didn't write: a sanitizer that isn't ours keeps `data-` attributes.
*/
const runs = (attribute: string, value: string): boolean =>
  /^(on|srcdoc$)/i.test(attribute) ||
  (/^(href|src|action|formaction|data|xlink:href)$/i.test(attribute) &&
    !isSafeNavigationUrl(value))

/**
 * Apply the element's `data-tosi-localized` attribute: a JSON map of attribute names to
 * keys, e.g. `data-tosi-localized='{"title":"Delete","placeholder":"Filter…"}'`. Each
 * attribute is set to `localize(key)`.
 *
 * You rarely call this: the library applies the directive when an element enters the light
 * DOM, when the attribute changes, and on every language change (open shadow roots
 * included). Call it for an element inserted into a shadow root between language changes,
 * which the MutationObserver can't see.
 */
export function applyLocalized(el: Element): void {
  const spec = el.getAttribute(LOCALIZED_ATTR)
  if (!spec) return
  let map: Record<string, unknown>
  try {
    map = JSON.parse(spec)
  } catch (err) {
    console.warn(`[data-tosi-localized] invalid JSON: ${spec}`, err)
    return
  }
  if (!map || typeof map !== 'object') return
  const locale = scopedLocale(el)
  for (const [attr, key] of Object.entries(map)) {
    if (typeof key !== 'string') continue
    const value = localize(key, null, { locale })
    if (runs(attr, value)) {
      console.warn(`[data-tosi-localized] won't write ${attr}: it could run`)
      continue
    }
    el.setAttribute(attr, value)
  }
}

const shadowOf = (el: Element): ShadowRoot | null =>
  (el as Element & { shadowRoot?: ShadowRoot | null }).shadowRoot ?? null

/** Re-localize everything under `root`, in open shadow roots too. */
function relocalizeUnder(root: ParentNode): void {
  // The attributes first: one may be the name of a component handled next.
  for (const el of Array.from(root.querySelectorAll(`[${LOCALIZED_ATTR}]`))) {
    applyLocalized(el)
  }
  for (const el of Array.from(root.querySelectorAll('*'))) {
    onLanguageChange.get(el)?.()
    const shadow = shadowOf(el)
    if (shadow) relocalizeUnder(shadow)
  }
}

/*
A `lang` changed on `root` (#5323): re-localize what is inside it, and nothing else. Everything
that re-localizes on a language change does, so a payer's view switches language without
redrawing the seller's UI around it.
*/
function relocalizeWithin(root: Element): void {
  for (const member of Array.from(TosiLocalized.allInstances)) {
    if (member instanceof Node && isWithin(member, root)) member.localeChanged()
  }
  if (root.hasAttribute(LOCALIZED_ATTR)) applyLocalized(root)
  onLanguageChange.get(root)?.()
  relocalizeUnder(root)
  const shadow = shadowOf(root)
  if (shadow) relocalizeUnder(shadow)
}

function applyLocalizedEverywhere(): void {
  if (typeof document === 'undefined') return
  relocalizeUnder(document)
}

// Module-level reference keeps the observer (and its callback) alive. happy-dom
// holds mutation listeners via WeakRef, so a locally-scoped instance can get GC'd
// between test runs and silently stop firing.
let localizedObserver: MutationObserver | null = null

if (
  typeof document !== 'undefined' &&
  typeof MutationObserver !== 'undefined'
) {
  const startObserver = (): void => {
    if (!document.body) {
      /*
      Loaded from <head>, where <body> doesn't exist yet. This re-queued itself as a microtask,
      which never yields to the parser, so <body> never came and the page hung (hidden behind
      an earlier error at import until that was fixed).
      */
      document.addEventListener('DOMContentLoaded', startObserver, {
        once: true,
      })
      return
    }
    localizedObserver = new MutationObserver((records) => {
      for (const rec of records) {
        if (rec.type === 'attributes' && rec.target instanceof Element) {
          if (rec.attributeName === 'lang') relocalizeWithin(rec.target)
          else applyLocalized(rec.target)
          continue
        }
        for (const node of Array.from(rec.addedNodes)) {
          if (!(node instanceof Element)) continue
          if (node.hasAttribute(LOCALIZED_ATTR)) applyLocalized(node)
          for (const el of Array.from(
            node.querySelectorAll(`[${LOCALIZED_ATTR}]`)
          )) {
            applyLocalized(el)
          }
        }
      }
    })
    localizedObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      // `lang` scopes a language to a subtree (#5323). A `lang` set inside a shadow root
      // isn't seen here; set it on the host, or call `updateLocalized()`.
      attributeFilter: [LOCALIZED_ATTR, 'lang'],
    })
    // Pick up any elements that were already in the DOM before this module ran.
    applyLocalizedEverywhere()
  }
  startObserver()
}

/**
 * `<tosi-locale-picker>`: a `<tosi-select>` of the table's languages, bound to `i18n.locale`.
 * `hide-caption` shows only the flags.
 */
export class TosiLocalePicker extends withAttributes({
  hideCaption: false,
}) {
  static preferredTagName = 'tosi-locale-picker'

  content = () => {
    return tosiSelect({
      part: 'select',
      showIcon: true,
      title: localize('Language'),
      bindValue: i18n.locale,
      bindLocaleOptions: i18n.localeOptions,
    })
  }

  render(): void {
    super.render()

    this.parts.select.toggleAttribute('hide-caption', this.hideCaption)
  }
}

/** @deprecated Use TosiLocalePicker instead */
export type LocalePicker = TosiLocalePicker
/** @deprecated Use TosiLocalePicker instead */
export const LocalePicker: typeof TosiLocalePicker = TosiLocalePicker

/** Creates a `<tosi-locale-picker>`. */
export const tosiLocalePicker = TosiLocalePicker.elementCreator()

/** @deprecated Use tosiLocalePicker instead */
export const localePicker = tosiLocalePicker

interface AbstractLocalized {
  localeChanged: () => void
  connectedCallback: () => void
  disconnectedCallback: () => void
}

/**
 * `<tosi-localized>`: text that follows the language. `refString` is the key (it defaults to
 * the element's initial text), `values` fills its `{placeholders}`, and `localeChanged()` is
 * what a language change calls: by default it sets the text to
 * `localize(refString, values)`, and you can override it to localize something else, such as
 * an attribute of the parent. See https://ui.tosijs.net/localize/
 */
export class TosiLocalized extends withAttributes({
  refString: '',
  // Text that may or may not be in the table (a title from content): a miss isn't reported.
  optional: false,
}) {
  static preferredTagName = 'tosi-localized'
  static lightStyleSpec = {
    ':host': {
      pointerEvents: 'none',
    },
  }

  /**
   * Everything a language change re-localizes. `<tosi-localized>` adds itself while connected.
   * Your own component can join: add itself in `connectedCallback`, delete itself in
   * `disconnectedCallback`, and implement `localeChanged()` (a member without one throws, and
   * stops every member after it updating). Observing `i18n.locale` is the simpler way to
   * redraw on a language change.
   */
  static allInstances = new Set<AbstractLocalized>()

  contents = () => elements.tosiSlot()

  /*
  A property, not an attribute, and `null` rather than `undefined` by default, because tosijs's
  element creator only assigns a prop as a PROPERTY when the instance's current value is not
  `undefined` (otherwise it stringifies it into an attribute). #4902.
  */
  private _values: Record<string, unknown> | null = null

  /**
   * Values for `{name}` placeholders in `refString`, filled after translating:
   * `tosiLocalized({ refString: '{n} episodes', values: { n } })`. Setting it re-renders.
   */
  get values(): Record<string, unknown> | null {
    return this._values
  }

  set values(values: Record<string, unknown> | null) {
    this._values = values
    if (this.isConnected) this.localeChanged()
  }

  connectedCallback() {
    super.connectedCallback()

    TosiLocalized.allInstances.add(this as unknown as AbstractLocalized)
  }

  disconnectedCallback(): void {
    super.disconnectedCallback()

    TosiLocalized.allInstances.delete(this as unknown as AbstractLocalized)
  }

  localeChanged() {
    if (!this.refString) {
      this.refString = this.textContent || ''
    }
    const translate = this.optional ? localizeOptional : localize
    this.textContent = this.refString
      ? translate(this.refString, this._values, {
          locale: scopedLocale(this),
        })
      : ''
  }

  render() {
    super.render()

    this.localeChanged()
  }
}

/** Creates a `<tosi-localized>`, e.g. `tosiLocalized('Cancel')` or `tosiLocalized({ refString, values })`. */
export const tosiLocalized = TosiLocalized.elementCreator()
