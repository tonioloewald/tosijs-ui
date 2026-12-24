# tooltip

Automatic tooltips for any element with `data-tooltip` or `title` attributes.
Call `initTooltips()` once to activate. By default, a `title` is shown this way too, in place
of the browser's own tooltip.

A tooltip shows under the pointer, and for an element the keyboard has moved the focus to. A
screen reader gets its text as the element's description while it has the focus. A `title` stays
what it is in HTML, the element's name if it has no other and its description if it does: it is
only empty (`title=""`) while the pointer is on the element, so that the browser doesn't draw its
own. Escape, or any other key, hides a tooltip.

Calling `initTooltips()` again changes the options.

Tooltip text is parsed as **markdown** (if `marked` is available), so you
can use `*bold*`, `` `code` ``, links, etc.

```js
import { elements } from 'tosijs'
import { initTooltips } from 'tosijs-ui'

const { button, div } = elements

initTooltips()

preview.append(
  div(
    { style: { display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' } },
    button({ dataTooltip: 'Save your work' }, 'Save'),
    button({ dataTooltip: '**Bold** and `code` work' }, 'Markdown'),
    button({ title: 'This was a title attribute' }, 'Title → Tooltip'),
  )
)
```

## Options

```
initTooltips({
  convertTitles: true,  // show title attributes as tooltips too (default true)
  delay: 250,           // ms before showing (default 250)
  localize: false,      // pass tooltip text through localize() (default false)
})
```
