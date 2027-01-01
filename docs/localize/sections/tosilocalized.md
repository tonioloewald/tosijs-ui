From https://ui.tosijs.net/localize/#tosilocalized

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
