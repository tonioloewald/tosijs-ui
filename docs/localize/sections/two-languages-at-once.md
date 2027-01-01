From https://ui.tosijs.net/localize/#two-languages-at-once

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
