From https://ui.tosijs.net/icons/#adding-and-redefining-icons

## Adding and redefining icons

Simply pass a map of icon names to svg source strings…

```
defineIcons({
  someIcon: '<svg ....',
  otherIcon: '<svg ...',
})
```

### Icon Classes

Icons will be generated with the class `tosi-icon`.

You can also assign the classes `filled`, `stroked`, and `color` to icons to set default
icon styling.

An icon that is both **`stroked filled`** is an outline in the ink colour over a
**knockout**: its filled parts take the colour behind the icon (`--tosi-icon-knockout`,
default `--tosi-bg`), so a figure drawn over another shape hides what is behind it. A path
with its own `fill="none"` stays open. `tosijs-make-icons` gives an icon both classes when
it sits in a `stroked/filled/` folder.

```js
import { icons, defineIcons } from 'tosijs-ui'

defineIcons({
  knockoutDemo:
    '<svg class="stroked filled" viewBox="0 0 24 24">' +
    '<path d="M3 21 L21 3"/>' +
    '<circle cx="12" cy="12" r="6"/>' +
    '<path fill="none" d="M4 20 A 11 11 0 0 1 20 20"/></svg>',
})
const icon = icons.knockoutDemo()
icon.style.height = '64px'
preview.append(icon)
```
```test
test('a stroked filled icon has strokes and a knockout fill', () => {
  const svg = preview.querySelector('svg.stroked.filled')
  expect(svg.style.stroke).toContain('currentColor')
  expect(svg.style.fill).toContain('--tosi-icon-knockout')
})
```
