From https://ui.tosijs.net/icons/#tosi-icon

## `<tosi-icon>`

`<tosi-icon>` is a simple component that lets you embed icons as HTML. Check the CSS tab to see
how it's styled.

`<tosi-icon>` supports five attributes:

- `icon` is the name of the icon
- `size` (defaults to 0) if non-zero sets the height of the icon in pixels
- `fill` is the fill colour
- `stroke` is the stroke colour
- `stroke-width` (defaults to 0, the theme's `--tosi-icon-stroke-width`) is the width of the
  stroke in the icon's own units (most icons are drawn 24 units tall)

### Icons and screen readers

An icon is decoration, beside a caption or in a button with a name, so a screen reader passes
over it (`aria-hidden="true"`). Where it says something nothing else does, name it when you make
it, and it is a picture with that name:

```js:static
icons.check({ 'aria-label': 'paid' })
```
```html:static
<tosi-icon icon="check" title="paid"></tosi-icon>
```

### A style you give an icon wins

The icon's own styles (`fill`, `stroke`, `stroke-width`, round caps and joins, `height`) are
defaults: a property you set yourself is kept. So `icons.star({ style: { fill: 'currentColor' } })`
is a solid star. Before 1.20.3 the defaults were set after your style and replaced it without a
word, and `<tosi-icon>`'s `fill`, `stroke` and `stroke-width` did nothing. The variables
(`--tosi-icon-fill` and the rest) and the `F`/`S`/`W` suffixes worked then and still do.

```js
import { icons } from 'tosijs-ui'

preview.append(
  icons.star({ style: { height: '48px' } }),
  icons.star({ style: { height: '48px', fill: 'currentColor' } }),
  icons.star({ style: { height: '48px', fill: 'gold', stroke: 'darkgoldenrod' } })
)
```
```test
test('a fill, stroke or height given in the style is kept', () => {
  const [outline, solid, gold] = preview.querySelectorAll('svg')
  expect(outline.style.fill).toContain('--tosi-icon-fill')
  expect(solid.style.fill.toLowerCase()).toBe('currentcolor')
  expect(gold.style.stroke).toBe('darkgoldenrod')
  expect(gold.style.height).toBe('48px')
  // what the caller did not set is still the icon's own
  expect(gold.style.strokeWidth).toContain('--tosi-icon-stroke-width')
})
```
