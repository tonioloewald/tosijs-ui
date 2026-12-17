/*#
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
*/

/*{ "headTitle": "<tosi-list> and listRow(): platform lists — tosijs-ui", "parent": "App controls", "description": "<tosi-list> and listRow(): iOS and Material list rows for tosijs virtual lists, with inset groups, switches and swipe actions that also work by keyboard." }*/
import {
  ElementCreator,
  ElementPart,
  elements,
  getListItem,
  vars,
  varDefault,
  withAttributes,
} from 'tosijs'
import { chainSurface, chainSurfaceFilter, chainText } from '../theme-chain.js'
import { chevronRight as chevronRightIcon } from '../icons/chevronRight.js'
import { moreHorizontal as moreHorizontalIcon } from '../icons/moreHorizontal.js'
import { popMenu } from '../menu.js'
import { navStyle, NavStyle, drawNow, followNavStyle } from './nav-style.js'
import { tosiLocalized } from '../localize.js'

// An element's `bind` prop as tosijs types it: its props are the part with `onClick` (tosijs
// exports the parts, not its inline binding by name).
type RowBinding = Extract<
  ElementPart<HTMLElement>,
  { onClick?: unknown }
>['bind']

const HEIGHTS: Record<NavStyle, [number, number]> = {
  ios: [44, 60],
  material: [56, 72],
  plain: [48, 64],
}

// The text size in force (tosijs-native's --tosi-text-scale, on the root): 1 without one.
export const textScale = (): number => {
  const value = parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue(
      '--tosi-text-scale'
    )
  )
  return Number.isFinite(value) && value > 0 ? value : 1
}

/*
  A row's height in this look, with a subtitle or without, grown with larger text as the rows'
  styles grow it (never smaller than the look's, a finger's height); `scale` 1 for the look's
  own. The text size can change while a list is up, so bind one in tosijs's variable-height
  mode, which measures the rows it builds: `virtual: { height: listRowHeight(true), minHeight:
  listRowHeight(true, 1), scrollContainer: 'window' }`. `from` is where the look is read (the
  list, or the root).
*/
export const listRowHeight = (
  subtitle = false,
  scale = textScale(),
  from: Element = document.documentElement
): number => {
  const look = HEIGHTS[navStyle(from)][subtitle ? 1 : 0]
  // the rows' styles are in rem, so they follow the browser's text size as well as the scale
  const root =
    parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1
  return Math.max(look, look * root * Math.max(1, scale))
}

type Child = ElementPart

/*
Text the app gives a row (a title, a subtitle, an action's label): a reference string for
localize when the list is `localized`, as a <tosi-localized>, which follows the language and the
`lang` of the part of the page it's in. Otherwise shown as given.
*/
const labelOf = (localized: boolean, ref: unknown): any =>
  localized && typeof ref === 'string' && ref !== '' ? tosiLocalized(ref) : ref

export interface SwipeAction {
  label: string
  icon?: () => Element
  /** its colour (a CSS colour); the accent if none */
  color?: string
  /** false: a long swipe does not run it (it must be tapped) */
  full?: boolean
  /** given the row's bound list item (getListItem), when it has one, and the row */
  run: (item: any, row: HTMLElement) => unknown
}
export interface Swipe {
  /** each action's label is a reference string for tosijs-ui's localize (./localized.ts) */
  localized?: boolean
  leading?: SwipeAction[]
  trailing?: SwipeAction[]
}
/** a row's swipe, or a function of its bound list item and the row, asked as a swipe starts */
export type SwipeSource =
  Swipe | ((item: any, row: HTMLElement) => Swipe | null)

const itemOf = (row: HTMLElement): any => {
  try {
    return getListItem(row)
  } catch {
    // not a bound list's row: it has no list item
    return undefined
  }
}

// The width an action takes when a row is left open.
const ACTION_WIDTH = 76
type Side = 'leading' | 'trailing'
const sideOf = (offset: number): Side => (offset > 0 ? 'leading' : 'trailing')

let opened: { row: HTMLElement; offset: number; swipe: Swipe } | null = null
let drag: {
  row: HTMLElement
  x: number
  y: number
  id: number
  base: number
  offset: number
  source: SwipeSource
  swipe: Swipe | null
} | null = null
let tapped: { action: HTMLElement; id: number } | null = null
// A tap that closed an open row does nothing else.
let quietUntil = 0

const longEnough = (swipe: Swipe, offset: number, width: number) => {
  const first = swipe[sideOf(offset)]?.[0]
  return (
    first != null && first.full !== false && Math.abs(offset) > width * 0.55
  )
}

// The actions under a row, made as it is swiped (not in a bound list's template).
function panels(row: HTMLElement, swipe: Swipe) {
  const { span } = elements
  const localized = swipe.localized === true
  for (const side of ['leading', 'trailing'] as Side[]) {
    row.querySelector(`:scope > .tosi-list-row-actions.${side}`)?.remove()
    const actions = swipe[side] ?? []
    if (actions.length === 0) continue
    row.append(
      span(
        { class: `tosi-list-row-actions ${side}`, 'aria-hidden': 'true' },
        ...actions.map((action, index) =>
          span(
            {
              class: 'tosi-list-row-action',
              'data-side': side,
              'data-index': String(index),
              style: {
                background: action.color ?? vars.tosiAccent,
              },
            },
            ...(action.icon ? [action.icon()] : []),
            span(
              { class: 'tosi-list-row-action-label' },
              labelOf(localized, action.label)
            )
          )
        )
      )
    )
  }
}

function place(
  row: HTMLElement,
  offset: number,
  animate: boolean,
  long = false
) {
  row.classList.toggle('tosi-list-row-animate', animate)
  row.classList.toggle('tosi-list-row-long', long)
  row.style.setProperty('--tosi-list-row-swipe', `${offset}px`)
  row.style.setProperty(
    '--tosi-list-row-swipe-leading',
    `${Math.max(0, offset)}px`
  )
  row.style.setProperty(
    '--tosi-list-row-swipe-trailing',
    `${Math.max(0, -offset)}px`
  )
}

function close(row: HTMLElement, animate = true) {
  place(row, 0, animate)
  if (opened?.row === row) opened = null
}

function run(row: HTMLElement, action: SwipeAction) {
  /*
    No row takes a tap for a moment after an action: on an iPhone the click a touch makes is
    aimed at whatever is under the finger when it's made, and an action that removes its row
    (Unqueue) moves the next row there first, which then played (the owner, 2026-12-06). The
    row's own hush can't cover a different row.
  */
  quietUntil = Date.now() + 700
  Promise.resolve()
    .then(() => action.run(itemOf(row), row))
    .catch((e) => console.error(e))
}

// The click that ends a swipe, or a tap on an action, is not a tap on the row.
function hush(row: HTMLElement) {
  row.dataset.swiped = '1'
  setTimeout(() => delete row.dataset.swiped, 600)
}

const hushed = (event: Event): boolean => {
  const line = (event.target as Element | null)?.closest?.(
    '.tosi-list-row'
  ) as HTMLElement | null
  if (line?.dataset.swiped) {
    delete line.dataset.swiped
    return true
  }
  if (Date.now() < quietUntil) return true
  if (line != null && opened?.row === line) {
    close(line)
    return true
  }
  return false
}

// An open row closes when a finger goes down anywhere else, or the page scrolls (a bound
// list may reuse the row for another item): listened for once, on the document.
let watching = false
function watchElsewhere() {
  if (watching || typeof document === 'undefined') return
  watching = true
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (opened != null && !opened.row.contains(event.target as Node)) {
        close(opened.row)
        quietUntil = Date.now() + 500
      }
    },
    true
  )
  document.addEventListener(
    'scroll',
    () => {
      if (opened != null && drag == null) close(opened.row)
    },
    true
  )
  const release = (event: PointerEvent) => {
    if (tapped != null && event.pointerId === tapped.id) tapped = null
    if (drag != null && event.pointerId === drag.id && drag.swipe == null) {
      drag = null
    }
  }
  document.addEventListener('pointerup', release)
  document.addEventListener('pointercancel', release)
}

function swipeMove(event: PointerEvent) {
  if (drag == null || event.pointerId !== drag.id) return
  if (event.pointerType === 'mouse' && (event.buttons & 1) === 0) {
    drag = null
    return
  }
  const dx = event.clientX - drag.x
  const dy = event.clientY - drag.y
  if (drag.swipe == null) {
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return
    // Mostly up or down: a scroll, not a swipe.
    const { source, row } = drag
    const swipe =
      Math.abs(dx) <= Math.abs(dy)
        ? null
        : typeof source === 'function'
          ? source(itemOf(row), row)
          : source
    if (swipe == null) {
      drag = null
      return
    }
    drag.swipe = swipe
    if (opened != null && opened.row !== row) close(opened.row)
    panels(row, swipe)
    row.classList.add('tosi-list-row-swiping')
    try {
      row.setPointerCapture(event.pointerId)
    } catch {
      // A pointer that has gone already.
    }
  }
  const width = drag.row.clientWidth
  let offset = Math.max(-width, Math.min(width, drag.base + dx))
  if (offset > 0 && !drag.swipe.leading?.length) offset = 0
  if (offset < 0 && !drag.swipe.trailing?.length) offset = 0
  drag.offset = offset
  place(drag.row, offset, false, longEnough(drag.swipe, offset, width))
}

function swipeEnd(event: PointerEvent) {
  if (tapped != null && event.pointerId === tapped.id) {
    const { action } = tapped
    tapped = null
    const row = action.closest('.tosi-list-row') as HTMLElement | null
    const swipe = row != null && opened?.row === row ? opened.swipe : null
    const chosen =
      swipe?.[action.dataset.side as Side]?.[Number(action.dataset.index)]
    /*
    Where the pointer is, not the event's target: Firefox lets a pressed button capture the
    mouse, so a press dragged off the row and released there still targets the action, and an
    abandoned Delete ran (#5402).
    */
    const under = document.elementFromPoint(event.clientX, event.clientY)
    const stillOnAction = under != null && action.contains(under)
    if (
      row != null &&
      chosen != null &&
      event.type === 'pointerup' &&
      stillOnAction
    ) {
      hush(row)
      close(row)
      run(row, chosen)
    }
    return
  }
  if (drag == null || event.pointerId !== drag.id) return
  const { row, swipe, offset } = drag
  drag = null
  if (swipe == null) return
  row.classList.remove('tosi-list-row-swiping')
  hush(row)
  const width = row.clientWidth
  const actions = swipe[sideOf(offset)] ?? []
  const sign = offset > 0 ? 1 : -1
  if (event.type === 'pointerup' && longEnough(swipe, offset, width)) {
    place(row, sign * width, true, true)
    run(row, actions[0])
    setTimeout(() => close(row, false), 300)
  } else if (
    actions.length > 0 &&
    Math.abs(offset) > (actions.length * ACTION_WIDTH) / 2
  ) {
    const open = sign * actions.length * ACTION_WIDTH
    place(row, open, true)
    opened = { row, offset: open, swipe }
  } else close(row)
}

// A swiping row's own handlers: tosijs delegates them, so a bound list's clones have them.
const swipeHandlers = (source: SwipeSource) => ({
  onPointerdown(event: PointerEvent) {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    tapped = null
    drag = null
    const target = event.target as Element
    if (target.closest?.('.tosi-list-row-more')) return
    const action = target.closest?.(
      '.tosi-list-row-action'
    ) as HTMLElement | null
    if (action != null) {
      tapped = { action, id: event.pointerId }
      return
    }
    const row = target.closest?.('.tosi-list-row') as HTMLElement | null
    if (row == null) return
    drag = {
      row,
      x: event.clientX,
      y: event.clientY,
      id: event.pointerId,
      base: opened?.row === row ? opened.offset : 0,
      offset: 0,
      source,
      swipe: null,
    }
  },
  onPointermove: swipeMove,
  onPointerup: swipeEnd,
  onPointercancel: swipeEnd,
})

// The swipe's actions as a menu, for those who cannot swipe (a screen reader's user, the
// keyboard): leading then trailing, each run as a tap on it would. Focus goes to the first, and
// back to the button when the menu closes with nothing chosen.
const actionsButton = (source: SwipeSource) =>
  elements.button(
    {
      class: 'tosi-list-row-more',
      type: 'button',
      'aria-label': 'Actions',
      // localized once it is in the page, in the language of the part it's in, and again when
      // the language changes (the row is made before it has a place)
      'data-tosi-localized': '{"aria-label":"Actions"}',
      onClick(event: Event) {
        const more = (event.target as Element).closest(
          '.tosi-list-row-more'
        ) as HTMLElement | null
        const line = more?.closest('.tosi-list-row') as HTMLElement | null
        if (more == null || line == null) return
        const swipe =
          typeof source === 'function' ? source(itemOf(line), line) : source
        const actions = [...(swipe?.leading ?? []), ...(swipe?.trailing ?? [])]
        if (actions.length === 0) return
        popMenu({
          target: more,
          localized: swipe?.localized === true,
          menuItems: actions.map((action) => ({
            caption: action.label,
            ...(action.icon ? { icon: action.icon() } : {}),
            action: () => run(line, action),
          })),
          onClose: () => {
            if (more.isConnected && document.activeElement === document.body)
              more.focus()
          },
        })
        const menus = document.querySelectorAll('.tosi-menu')
        ;(
          menus[menus.length - 1]?.querySelector(
            '[role="menuitem"]'
          ) as HTMLElement | null
        )?.focus()
      },
    },
    moreHorizontalIcon()
  )

export function listRow({
  icon,
  tile,
  title,
  subtitle,
  value,
  opens = false,
  onClick,
  swipe,
  localized = false,
  bind,
}: {
  icon?: Child
  tile?: string
  title: Child
  subtitle?: Child
  value?: Child
  opens?: boolean
  onClick?: (event: Event) => void
  swipe?: SwipeSource
  /** A tosijs binding on the row itself (a list item's state as a class, say). */
  bind?: RowBinding
  /** a string title and subtitle are reference strings for tosijs-ui's localize */
  localized?: boolean
}): HTMLElement {
  const { button, div, span } = elements
  const acts = onClick != null || opens
  const parts = [
    ...(icon != null ? [span({ class: 'tosi-list-row-icon' }, icon)] : []),
    span(
      { class: 'tosi-list-row-text' },
      span({ class: 'tosi-list-row-title' }, labelOf(localized, title)),
      ...(subtitle != null
        ? [
            span(
              { class: 'tosi-list-row-subtitle' },
              labelOf(localized, subtitle)
            ),
          ]
        : [])
    ),
    ...(value != null ? [span({ class: 'tosi-list-row-value' }, value)] : []),
    ...(opens
      ? [span({ class: 'tosi-list-row-chevron' }, chevronRightIcon())]
      : []),
  ]
  const classes = ['tosi-list-row', ...(subtitle != null ? ['two'] : [])]
  const style = {
    ...(tile ? { style: { _tosiListRowTile: tile } } : {}),
    ...(bind ? { bind } : {}),
  }
  if (!swipe)
    return (acts ? button : div)(
      {
        class: classes.join(' '),
        ...(acts ? { type: 'button' } : {}),
        ...(onClick
          ? {
              onClick(event: Event) {
                if (!hushed(event)) onClick(event)
              },
            }
          : {}),
        ...style,
      },
      ...parts
    )
  watchElsewhere()
  // It ignores the click that ends a swipe, or closes it when it is open, and one on its
  // Actions button. The click is the row's, not its button's, so its edges take a tap too.
  // Attached even when onClick is absent so tapping an open row's body closes it (#5402).
  const click = (event: Event) => {
    if ((event.target as Element).closest?.('.tosi-list-row-more')) return
    if (!hushed(event)) onClick?.(event)
  }
  return div(
    {
      class: [
        ...classes,
        'tosi-list-row-swipe',
        ...(acts ? ['tosi-list-row-tap'] : []),
      ].join(' '),
      onClick: click,
      ...style,
      ...swipeHandlers(swipe),
    },
    ...(acts
      ? [button({ class: 'tosi-list-row-main', type: 'button' }, ...parts)]
      : parts),
    actionsButton(swipe)
  )
}

export class TosiList extends withAttributes({
  inset: false,
  // Reflected from the look, for the styles below.
  navStyle: '',
}) {
  static preferredTagName = 'tosi-list'

  content = null

  // re-reads --tosi-nav-style when setNavStyle changes it (./nav-style.ts)
  #navStyle = followNavStyle(this)

  connectedCallback(): void {
    super.connectedCallback()
    this.#navStyle.start()
    // Its rows' height is the look's (44 points on iOS): from the first frame (./nav-style.ts).
    drawNow(this)
  }

  disconnectedCallback(): void {
    this.#navStyle.stop()
    super.disconnectedCallback()
  }

  render(): void {
    super.render()
    const style = navStyle(this)
    if (this.navStyle !== style) this.navStyle = style
  }

  static lightStyleSpec = {
    ':host': {
      display: 'block',
      margin: '0',
      padding: '0',
      _tosiListRowHeight:
        'max(48px, calc(3rem * max(1, var(--tosi-text-scale, 1))))',
      _tosiListRowHeightTwo:
        'max(64px, calc(4rem * max(1, var(--tosi-text-scale, 1))))',
    },
    ':host([nav-style="ios"])': {
      _tosiListRowHeight:
        'max(44px, calc(2.75rem * max(1, var(--tosi-text-scale, 1))))',
      _tosiListRowHeightTwo:
        'max(60px, calc(3.75rem * max(1, var(--tosi-text-scale, 1))))',
    },
    ':host([nav-style="material"])': {
      _tosiListRowHeight:
        'max(56px, calc(3.5rem * max(1, var(--tosi-text-scale, 1))))',
      _tosiListRowHeightTwo:
        'max(72px, calc(4.5rem * max(1, var(--tosi-text-scale, 1))))',
    },
    ':host([inset])': {
      margin:
        '0 max(16px, var(--tosi-inset-right, max(env(safe-area-inset-right), var(--tosi-safe-right, 0px)))) 24px max(16px, var(--tosi-inset-left, max(env(safe-area-inset-left), var(--tosi-safe-left, 0px))))',
      borderRadius: '12px',
      overflow: 'hidden',
      background: chainSurface(varDefault.tosiBg('#fff')),
      backdropFilter: chainSurfaceFilter,
      WebkitBackdropFilter: chainSurfaceFilter,
    },
    ':host([nav-style="ios"][inset])': { borderRadius: '22px' },
    ':host([nav-style="material"][inset])': { borderRadius: '20px' },

    ':host .tosi-list-row': {
      position: 'relative',
      display: 'flex',
      alignItems: 'center',
      gap: '16px',
      width: '100%',
      boxSizing: 'border-box',
      height: vars.tosiListRowHeight,
      margin: '0',
      padding:
        '0 max(16px, var(--tosi-inset-right, max(env(safe-area-inset-right), var(--tosi-safe-right, 0px)))) 0 max(16px, var(--tosi-inset-left, max(env(safe-area-inset-left), var(--tosi-safe-left, 0px))))',
      border: '0',
      borderRadius: '0',
      boxShadow: 'none',
      background: 'transparent',
      font: 'inherit',
      fontWeight: '400',
      letterSpacing: 'normal',
      color: chainText('inherit'),
      textAlign: 'start',
      justifyContent: 'flex-start',
      transform: 'none',
      filter: 'none',
      // Pressed shows at once and fades on release (a quick tap showed nothing eased in).
      transition: 'background 0.3s',
      WebkitTapHighlightColor: 'transparent',
    },
    ':host[inset] .tosi-list-row': {
      paddingLeft: '16px',
      paddingRight: '16px',
    },
    ':host .tosi-list-row.two': { height: vars.tosiListRowHeightTwo },
    ':host button.tosi-list-row': { cursor: 'pointer' },
    ':host button.tosi-list-row:active, :host .tosi-list-row.tosi-list-row-tap:active':
      {
        transitionDuration: '0s',
        background: varDefault.tosiListRowPressed(
          varDefault.tosiPressBg(
            'color-mix(in srgb, currentColor 10%, transparent)'
          )
        ),
        transform: 'none',
        filter: 'none',
      },
    ':host[nav-style="ios"] .tosi-list-row': { gap: '12px' },

    // Swipe actions: the row's contents slide; its actions show in the space they leave.
    ':host .tosi-list-row.tosi-list-row-swipe': {
      touchAction: 'pan-y',
      overflow: 'hidden',
    },
    ':host .tosi-list-row.tosi-list-row-swipe > :not(.tosi-list-row-actions)': {
      transform: `translateX(${varDefault.tosiListRowSwipe('0px')})`,
    },
    ':host .tosi-list-row.tosi-list-row-animate > :not(.tosi-list-row-actions), :host .tosi-list-row.tosi-list-row-animate > .tosi-list-row-actions':
      { transition: 'transform 0.25s ease, width 0.25s ease' },
    ':host .tosi-list-row.tosi-list-row-swiping, :host button.tosi-list-row.tosi-list-row-swiping:active, :host .tosi-list-row.tosi-list-row-tap.tosi-list-row-swiping:active':
      { background: 'transparent' },
    // A swiping row's own button is its contents, laid out as a row's are, with nothing of a
    // button's look (the row shows it pressed). Not eased, or it would lag the finger.
    ':host .tosi-list-row > button.tosi-list-row-main': {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'flex-start',
      gap: 'inherit',
      flex: '1',
      minWidth: '0',
      alignSelf: 'stretch',
      minHeight: '0',
      margin: '0',
      padding: '0',
      border: '0',
      borderRadius: '0',
      boxShadow: 'none',
      background: 'transparent',
      font: 'inherit',
      fontSize: 'inherit',
      fontWeight: 'inherit',
      letterSpacing: 'inherit',
      color: 'inherit',
      textAlign: 'start',
      filter: 'none',
      opacity: '1',
      transition: 'none',
      cursor: 'pointer',
      WebkitTapHighlightColor: 'transparent',
    },
    ':host .tosi-list-row > button.tosi-list-row-main:active, :host .tosi-list-row > button.tosi-list-row-main:hover':
      {
        transform: `translateX(${varDefault.tosiListRowSwipe('0px')})`,
        filter: 'none',
        opacity: '1',
        boxShadow: 'none',
        background: 'transparent',
      },
    // The Actions button: out of sight (but not of a screen reader) until the keyboard reaches
    // it, at the row's end. Hidden as screen-reader-only text is everywhere (a 1px clip, as
    // Bootstrap's visually-hidden and Tailwind's sr-only), the way most tried with VoiceOver.
    // Transparent at 1px, the owner reached the actions on an iPhone through the show's page
    // instead (2026-12-05). VoiceOver presses the button itself, not what is under its centre,
    // so the clip does not send the press to the row.
    ':host .tosi-list-row > button.tosi-list-row-more': {
      position: 'absolute',
      top: '50%',
      insetInlineEnd: '8px',
      width: '1px',
      height: '1px',
      minHeight: '0',
      margin: '0',
      padding: '0',
      border: '0',
      overflow: 'hidden',
      whiteSpace: 'nowrap',
      clip: 'rect(0 0 0 0)',
      clipPath: 'inset(50%)',
      borderRadius: '50%',
      boxShadow: 'none',
      background: chainSurface(varDefault.tosiBg('#fff')),
      color: vars.tosiAccent,
      _tosiIconSize: '20px',
    },
    ':host .tosi-list-row > button.tosi-list-row-more:focus-visible': {
      width: '36px',
      height: '36px',
      marginTop: '-18px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      clip: 'auto',
      clipPath: 'none',
    },
    ':host .tosi-list-row-actions': {
      position: 'absolute',
      top: '0',
      bottom: '0',
      display: 'flex',
      overflow: 'hidden',
    },
    ':host .tosi-list-row-actions.leading': {
      left: '0',
      width: varDefault.tosiListRowSwipeLeading('0px'),
    },
    ':host .tosi-list-row-actions.trailing': {
      right: '0',
      width: varDefault.tosiListRowSwipeTrailing('0px'),
      flexDirection: 'row-reverse',
    },
    ':host .tosi-list-row-action': {
      flex: '1 1 0',
      minWidth: '0',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '2px',
      overflow: 'hidden',
      color: '#fff',
      fontSize: 'calc(0.8125rem * min(var(--tosi-text-scale, 1), 1.5))',
      fontWeight: '500',
      whiteSpace: 'nowrap',
      transition: 'flex-grow 0.2s',
      _tosiIconSize: '20px',
      _tosiIconStroke: 'currentColor',
    },
    // A long swipe: the first action takes the whole width, to say it will run.
    ':host .tosi-list-row-long .tosi-list-row-action:not(:first-child)': {
      flexGrow: '0',
    },

    ':host .tosi-list-row-icon': {
      display: 'inline-flex',
      flex: 'none',
      alignItems: 'center',
      justifyContent: 'center',
      color: varDefault.tosiTextMuted(
        'color-mix(in srgb, currentColor 60%, transparent)'
      ),
      _tosiIconSize: '24px',
      _tosiIconStroke: 'currentColor',
    },
    // iOS: a white glyph on a coloured tile.
    ':host[nav-style="ios"] .tosi-list-row-icon': {
      width: '29px',
      height: '29px',
      borderRadius: '7px',
      background: varDefault.tosiListRowTile(vars.tosiAccent),
      color: '#fff',
      _tosiIconSize: '18px',
    },
    ':host .tosi-list-row-text': {
      flex: '1',
      minWidth: '0',
      display: 'grid',
      gap: '1px',
    },
    ':host .tosi-list-row-title, :host .tosi-list-row-subtitle, :host .tosi-list-row-value':
      {
        overflow: 'hidden',
        whiteSpace: 'nowrap',
        textOverflow: 'ellipsis',
      },
    ':host .tosi-list-row-title': {
      fontSize: 'calc(1rem * var(--tosi-text-scale, 1))',
    },
    ':host .tosi-list-row-subtitle, :host .tosi-list-row-value': {
      fontSize: 'calc(0.875rem * var(--tosi-text-scale, 1))',
      color: varDefault.tosiTextMuted(
        'color-mix(in srgb, currentColor 60%, transparent)'
      ),
    },
    ':host[nav-style="ios"] .tosi-list-row-title': {
      fontSize: 'calc(1.0625rem * var(--tosi-text-scale, 1))',
    },
    ':host[nav-style="ios"] .tosi-list-row-subtitle': {
      fontSize: 'calc(0.9375rem * var(--tosi-text-scale, 1))',
    },
    ':host[nav-style="ios"] .tosi-list-row-value': {
      fontSize: 'calc(1.0625rem * var(--tosi-text-scale, 1))',
    },
    ':host .tosi-list-row-value': { flex: 'none', maxWidth: '40%' },
    ':host .tosi-list-row-chevron': { display: 'none' },
    ':host[nav-style="ios"] .tosi-list-row-chevron': {
      display: 'inline-flex',
      flex: 'none',
      marginRight: '-4px',
      color: varDefault.tosiTextMuted(
        'color-mix(in srgb, currentColor 30%, transparent)'
      ),
      opacity: '0.6',
      _tosiIconSize: '16px',
      _tosiIconStroke: 'currentColor',
    },

    // iOS separators: a hairline from the text to the trailing edge, none after the last.
    ':host[nav-style="ios"] .tosi-list-row::after': {
      content: '""',
      position: 'absolute',
      right: '0',
      bottom: '0',
      left: '16px',
      height: '1px',
      transform: 'scaleY(0.5)',
      transformOrigin: 'bottom',
      background: varDefault.tosiSeparator(
        'color-mix(in srgb, currentColor 18%, transparent)'
      ),
    },
    ':host[nav-style="ios"] .tosi-list-row:has(.tosi-list-row-icon)::after': {
      left: '57px',
    },
    ':host[nav-style="ios"] .tosi-list-row:last-child::after, :host[nav-style="ios"] .tosi-list-row:has(+ :not(.tosi-list-row))::after':
      { display: 'none' },

    /*
      A switch: a checkbox with class tosi-list-switch. Material's (and plain's) by default, iOS's
      under [data-tosi-nav-style="ios"] (setNavStyle). Tracks and outlines mix the text colour, so
      they read in dark mode; the iOS knob is white and its "on" green in both, as iOS draws them.
    */
    '.tosi-list-switch': {
      appearance: 'none',
      WebkitAppearance: 'none',
      position: 'relative',
      flex: 'none',
      width: '52px',
      height: '32px',
      margin: '0',
      borderRadius: '16px',
      background: varDefault.tosiSwitchOff(
        'color-mix(in srgb, currentColor 12%, transparent)'
      ),
      boxShadow: `inset 0 0 0 2px ${varDefault.tosiTextMuted('color-mix(in srgb, currentColor 60%, transparent)')}`,
      cursor: 'pointer',
      transition: 'background 0.2s',
    },
    '.tosi-list-switch::before': {
      content: '""',
      position: 'absolute',
      top: '8px',
      left: '8px',
      width: '16px',
      height: '16px',
      borderRadius: '50%',
      background: varDefault.tosiTextMuted(
        'color-mix(in srgb, currentColor 60%, transparent)'
      ),
      transition:
        'transform 0.2s, width 0.2s, height 0.2s, top 0.2s, left 0.2s',
    },
    '.tosi-list-switch:checked': {
      background: vars.tosiAccent,
      boxShadow: 'none',
    },
    '.tosi-list-switch:checked::before': {
      top: '4px',
      left: '4px',
      width: '24px',
      height: '24px',
      background: varDefault.tosiAccentText('#fff'),
      transform: 'translateX(20px)',
    },
    '[data-tosi-nav-style="ios"] .tosi-list-switch': {
      width: '51px',
      height: '31px',
      background: varDefault.tosiSwitchOff(
        'color-mix(in srgb, currentColor 16%, transparent)'
      ),
      boxShadow: 'none',
    },
    '[data-tosi-nav-style="ios"] .tosi-list-switch::before': {
      top: '2px',
      left: '2px',
      width: '27px',
      height: '27px',
      background: '#fff',
      boxShadow: '0 3px 8px #00000026, 0 1px 1px #00000029',
      transition: 'transform 0.2s',
    },
    '[data-tosi-nav-style="ios"] .tosi-list-switch:checked': {
      background: varDefault.tosiSwitchOn('#34c759'),
    },
    '[data-tosi-nav-style="ios"] .tosi-list-switch:checked::before': {
      top: '2px',
      left: '2px',
      width: '27px',
      height: '27px',
      background: '#fff',
      transform: 'translateX(20px)',
    },
    // A row's own field: a slider across it, or text at its end.
    ':host .tosi-list-row-value:has(input)': {
      flex: '1',
      maxWidth: '60%',
      display: 'flex',
      justifyContent: 'flex-end',
    },
    ':host .tosi-list-row-value:has(.tosi-list-switch)': { flex: 'none' },
    ':host .tosi-list-row input[type="range"]': { flex: '1', minWidth: '0' },
    ':host .tosi-list-row input.tosi-list-row-field': {
      flex: '1',
      minWidth: '0',
      padding: '0',
      border: '0',
      boxShadow: 'none',
      background: 'transparent',
      font: 'inherit',
      color: varDefault.tosiTextMuted(
        'color-mix(in srgb, currentColor 60%, transparent)'
      ),
      textAlign: 'end',
    },

    // What a group's description says, under its list.
    '.tosi-list-footer': {
      margin:
        '-16px max(32px, var(--tosi-inset-left, max(env(safe-area-inset-left), var(--tosi-safe-left, 0px)))) 24px',
      fontSize: 'calc(0.8125rem * var(--tosi-text-scale, 1))',
      color: varDefault.tosiTextMuted(
        'color-mix(in srgb, currentColor 60%, transparent)'
      ),
    },
    // A list's heading, above it.
    '.tosi-list-heading': {
      margin: '0',
      padding:
        '16px max(16px, var(--tosi-inset-left, max(env(safe-area-inset-left), var(--tosi-safe-left, 0px)))) 8px',
      fontSize: 'calc(0.875rem * var(--tosi-text-scale, 1))',
      fontWeight: '500',
      color: varDefault.tosiAccent('inherit'),
    },
    '[data-tosi-nav-style="ios"] .tosi-list-heading': {
      padding:
        '8px max(32px, var(--tosi-inset-left, max(env(safe-area-inset-left), var(--tosi-safe-left, 0px)))) 6px',
      fontSize: 'calc(0.8125rem * var(--tosi-text-scale, 1))',
      fontWeight: '400',
      textTransform: 'uppercase',
      color: varDefault.tosiTextMuted(
        'color-mix(in srgb, currentColor 60%, transparent)'
      ),
    },
  }
}

export const tosiList = TosiList.elementCreator() as ElementCreator<TosiList>
