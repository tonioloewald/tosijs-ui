# tosi-list and listRow()

`<tosi-list>` and its rows: lists in the platform's style, for tosijs list bindings, which
virtualize them (only the rows on screen exist, so 10,000 rows cost what 15 do). From
tosijs-native, whose apps ship it on iPhones and Android phones. The examples here import from
`tosijs-ui` because the doc site runs the whole bundle; in an app, import from
`tosijs-ui/app/list` and `tosijs-ui/app/nav-style`:

```js:static
import { tosiList, listRow, listRowHeight } from 'tosijs-ui/app/list'
import { setNavStyle } from 'tosijs-ui/app/nav-style'
```

```js
import { elements } from 'tosijs'
import { tosiList, listRow, setNavStyle, icons } from 'tosijs-ui'

const { div, button, input, h2 } = elements
const toggle = input({ type: 'checkbox', class: 'tosi-list-switch', checked: true })
const demo = div(
  { class: 'list-demo' },
  h2({ class: 'tosi-list-heading' }, 'Account'),
  tosiList(
    { inset: true },
    listRow({ icon: icons.user(), tile: '#0a84ff', title: 'Profile', opens: true }),
    listRow({ icon: icons.bell(), tile: '#ff3b30', title: 'Notifications', value: toggle }),
    listRow({ title: 'Storage', subtitle: '3.2 GB of 5 GB', value: '64%' }),
    listRow({
      title: 'Swipe me',
      subtitle: 'or press the … button',
      swipe: {
        leading: [{ label: 'Pin', color: '#ff9500', run() {} }],
        trailing: [{ label: 'Delete', color: '#ff3b30', run() {} }],
      },
    })
  )
)
preview.append(
  div(
    { class: 'looks' },
    ...['ios', 'material', 'plain'].map((look) =>
      button({ dataLook: look, onClick: () => setNavStyle(look, demo) }, look)
    )
  ),
  demo
)
setNavStyle('ios', demo)
```
```css
.preview .list-demo {
  max-width: 420px;
  padding: 8px 0 16px;
  background: var(--tosi-bg-inset, #f2f2f7);
}
.preview .looks {
  display: flex;
  gap: 8px;
  padding: 8px;
}
```
```test
test('rows in the look it is given', async () => {
  const list = preview.querySelector('tosi-list')
  const rows = list.querySelectorAll('.tosi-list-row')
  expect(rows.length).toBe(4)
  expect(list.getAttribute('nav-style')).toBe('ios')
  preview.querySelector('[data-look="material"]').click()
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(list.getAttribute('nav-style')).toBe('material')
})
```

Rows have a fixed height, which is what lets a binding virtualize: `listRowHeight()` gives it, for
the look and for rows with a subtitle or without, grown with the text size: the browser's, and
`--tosi-text-scale` where an app shell sets the system's. The text size can change while a list
is up, so bind it in tosijs's variable-height mode, which measures the rows it builds:
`virtual: { height: listRowHeight(), minHeight: listRowHeight(false, 1) }`.

- iOS: rows of 44px (60 with a subtitle), separators inset to the text, a chevron on rows that
  open a page, icons on coloured tiles. `inset` makes a rounded group on the backdrop, as
  Settings has.
- Material: rows of 56px (72 with a subtitle), no separators, a plain icon, no chevron; `inset`
  makes a rounded group, as Android 16's settings have.
- plain (the default): as Material, at 48px (64).

The look is the platform's, set by the app with [`setNavStyle`](/app-controls/), not the theme's.

`listRow()` makes one row: a button when it does something, otherwise a div. Its options: `title`,
`subtitle`, `icon` (with `tile`, its tile's colour on iOS), `value` (text or a control at its end:
a checkbox with class `tosi-list-switch` is a switch), `opens` (it opens a page: a chevron on
iOS), `onClick`, `bind` (a tosijs binding on the row), `swipe` and `localized` (its strings are
keys for [localize](/localize/)).

## Swipe actions

With `swipe`, the row slides aside under the finger to show actions under it, as in iOS's lists and
Android's. `leading` actions lie under the start edge (a swipe towards the end shows them: the kind
thing, as marking played), `trailing` under the end (a swipe towards the start: the drastic thing,
as deleting). A tap on an action runs it; a swipe past half the row runs that side's first action
at once, unless it says `full: false` (for what is hard to undo). A vertical drag still scrolls; a
tap elsewhere, or a scroll, closes an open row. An action is given the row's bound list item
(`getListItem`) and the row, and `swipe` may be a function of them, asked as a swipe starts (so its
labels can say the item's state).

A swipe is a touch gesture, which VoiceOver and TalkBack keep for themselves and a keyboard cannot
make, so a row with swipe actions also has an Actions button, which offers them as a menu. Screen
readers find it after the row; it shows when the keyboard reaches it. A button cannot hold another,
so such a row is a div holding the row's own button (`.tosi-list-row-main`) and the Actions button
(`.tosi-list-row-more`). The row is still the `.tosi-list-row`, which is styled, bound and pushed
from: find it from a click's target with `closest('.tosi-list-row')`, not `closest('button')`.

## Styling

`--tosi-list-row-tile` (an icon tile's colour), `--tosi-list-row-pressed` (a pressed row, the
theme's press by default), `--tosi-separator`, `--tosi-switch-on` and `--tosi-switch-off`. Colours
fall back to the theme (`--tosi-accent`, `--tosi-surface`, `--tosi-text`), and lines and tracks mix
the text colour, so a list reads in dark mode with any theme.
