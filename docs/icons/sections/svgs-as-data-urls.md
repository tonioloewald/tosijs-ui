From https://ui.tosijs.net/icons/#svgs-as-data-urls

## SVGs as data-urls

```js
import { elements } from 'tosijs'
import { icons, svg2DataUrl } from 'tosijs-ui'

preview.append(
  elements.span({
    style: {
      display: 'inline-block',
      width: '120px',
      height: '24px',
      content: '" "',
      background: svg2DataUrl(icons.search(), 'none', '#bbb', 3)
    }
  }),
  elements.span({
    style: {
      display: 'inline-block',
      width: '120px',
      height: '24px',
      content: '" "',
      background: svg2DataUrl(icons.star(), 'gold', 'orange', 4)
    }
  }),
  // Note that this is a color icon whose fill and stroke are "baked in"
  elements.span({
    style: {
      display: 'inline-block',
      width: '100px',
      height: '200px',
      content: '" "',
      background: svg2DataUrl(icons.tosi(), undefined, undefined, 2)
    }
  }),
)
```

`svg2DataUrl(svg: SVGElement, fill?: string, stroke?: string, strokeWidth?: number): string` makes a
`url(…)` for a CSS property from an icon, which it leaves as it was. (The `<tosi-3d>` component
draws its XR widget with it.)

The picture looks like the icon does in black on a page with no theme: the page's colors and
`--tosi-icon-*` variables don't reach an image. Pass a `fill`, `stroke` or `strokeWidth` for all of
its shapes, or style the icon you give it.
