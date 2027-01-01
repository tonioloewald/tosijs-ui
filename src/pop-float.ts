/*#
# popFloat

There are so many cases in user-interfaces where it's useful to pop-up a floating
user interface element that a simple and reliable way of doing this seems like
a good idea.

The problem with many such approaches is that they assume a highly specific
use-case (e.g. popup menu or combo box) and while meeting the creator's intended
purpose admirably, turn out to have some annoying limitation that prevents them
handling the specific case at hand.

```js
import { popFloat, positionFloat } from 'tosijs-ui'
import { button } from 'tosijs'.elements
const grid = preview.querySelector('.grid')

grid.addEventListener('click', (event) => {
  const { target } = event
  if (!target.closest('button')) {
    return
  }
  const float = document.querySelector('.popped-float')
  if (float === null) {
    // create and position a float
    popFloat({
      class: 'popped-float',
      content: [
        'hello, I am a float',
        button('close me', {
          onClick(event){
            event.target.closest('tosi-float').remove()
          }
        })
      ],
      target,
      position: target.dataset.float,
      remainOnScroll: 'remove',
      remainOnResize: 'remove'
    })
  } else {
    // position an existing float
    positionFloat(float, target, target.dataset.float, 'remove', 'remove')
  }
})
```
```html
<h2>Pop Float Demo</h2>
<div class="grid">
  <button data-float="nw">nw</button>
  <button data-float="n">n</button>
  <button data-float="ne">ne</button>
  <button data-float="wn">wn</button>
  <span>&nbsp;</span>
  <button data-float="en">en</button>
  <button data-float="w">w</button>
  <button data-float="auto">auto</button>
  <button data-float="e">e</button>
  <button data-float="ws">ws</button>
  <button data-float="side">side</button>
  <button data-float="es">es</button>
  <button data-float="sw">sw</button>
  <button data-float="s">s</button>
  <button data-float="se">se</button>
</div>
```
```css
.preview .grid {
  display: grid;
  grid-template-columns: 80px 80px 80px;
}

.popped-float {
  display: flex;
  flex-direction: column;
  border-radius: 5px;
  padding: 10px 15px;
  background: var(--inset-bg);
  box-shadow:
    inset 0 0 0 1px var(--brand-color),
    2px 10px 5px #0004;
}
```

## popFloat

```
export interface PopFloatOptions {
  class?: string
  content: HTMLElement | ElementPart[]
  target: HTMLElement
  position?: FloatPosition
  remainOnResize?: 'hide' | 'remove' | 'remain' // default is 'remove',
  remainOnScroll?: 'hide' | 'remove' | 'remain' | 'follow' // default is 'remain',
  draggable?: boolean
}

export const popFloat = (options: PopFloatOptions): TosiFloat
```

Create a `<tosi-float>` with the content provided, positioned as specified (or automatically).

## positionFloat

```
export const positionFloat = (
  element: HTMLElement,
  target: HTMLElement,
  position?: FloatPosition,
  remainOnScroll: 'hide' | 'remove' | 'remain' | 'follow' = 'remain',
  remainOnResize: 'hide' | 'remove' | 'remain' = 'remove',
  draggable = false
): void
```

This allows you to, for example, provide a global menu that can be used on any element
instead of needing to have a whole instance of the menu wrapped around every instance
of the thing you want the menu to affect (a common anti-pattern of front-end frameworks).

### Handling Overflow

`positionFloat` automatically sets two css-variables `--max-height` and `--max-width` on
the floating element to help you deal with overflow (e.g. in menus): the room between the
float's anchored edge and the edge of what is **visible** (`window.visualViewport`). E.g. a
float positioned with `top: 125px` on a screen showing 700px gets `--max-height: 575px`.

An open float is re-fitted when the visible viewport changes (Mobile Safari's toolbars
appearing or disappearing, an on-screen keyboard, pinch-zoom), so its room stays true;
a draggable float is left where it is.

## FloatPosition

```
export type FloatPosition =
| 'n'
| 's'
| 'e'
| 'w'
| 'ne'
| 'nw'
| 'se'
| 'sw'
| 'en'
| 'wn'
| 'es'
| 'ws'
| 'side'
| 'auto'
```

`'side'` is beside the target, on whichever side is the wider. On a phone that can be too narrow, and
the float then goes under the target, as far across as it has to.

## Draggable

Sometimes it's nice to have popup palettes and modeless dialogs the user can drag away.
`popFloat()` makes this really easy to do.

```js
import { elements } from 'tosijs'
import { popFloat, icons } from 'tosijs-ui'

const { button, h4, p } = elements

preview.append(button(
  'Draggable Popup',
  {
    class: 'spawn-draggable',
    onClick(event) {
      popFloat({
        class: 'tearoff',
        content: [
          h4('Move me!'),
          p('I’m delicious!'),
          button(
            icons.x(),
            {
              class: 'no-drag close-tearoff',
              onClick(event) {
                event.target.closest('tosi-float').remove()
              }
            }
          )
        ],
        target: event.target,
        remainOnScroll: 'remain',
        remainOnResize: 'remain',
        draggable: true,
      })
    }
  },
))
```
```css
.tearoff {
  --tearoff-bg: #fff6;
  --tearoff-button-bg: #fff2;
  --tearoff-color: #222;
  --tearoff-hilite: #fff8;
  --tearoff-shadow: #0002;
  display: flex;
  flex-direction: column;
  border-radius: 20px;
  padding: 10px 15px;
  background: var(--tearoff-bg);
  backdrop-filter: blur(6px);
  box-shadow:
    inset 1px 1px 0 1px var(--tearoff-hilite),
    inset -1px -1px 0 1px var(--tearoff-shadow),
    2px 5px 10px var(--tearoff-shadow);
  width: 200px;
  color: var(--tearoff-color);
  --text-color: var(--tearoff-color);
}

.darkmode .tearoff {
  --tearoff-bg: #0004;
  --tearoff-button-bg: #0001;
  --tearoff-color: #fff;
}

.tearoff > :first-child {
  margin-top: 0;
}

.tearoff > :last-child {
  margin-bottom: 0;
}

.spawn-draggable {
  margin: 10px;
}

.close-tearoff {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 32px;
  height: 32px;
  text-align: center;
  padding: 0;
  line-height: 32px;
  background: var(--tearoff-button-bg);
  border-radius: 100px;
  box-shadow:
    inset 1px 1px 0 1px var(--tearoff-hilite),
    inset -1px -1px 0 1px var(--tearoff-shadow);
}
```


## Where it goes

A float is put at the end of `<body>`, so it is not inside what it was popped from, and CSS set there
doesn't reach it. Popped from inside a modal dialog, an open popover or a full-screen element, it goes
in that instead, and above it: a modal dialog covers the rest of the page and blocks it. This holds for
menus, `<tosi-select>`'s list, a search field's hints and tooltips too, and when the dialog closes they
go with it.

A dialog in a component's shadow root works when what you pop from is slotted into it. If the target is
in the shadow root too, the float goes on `<body>`, behind the dialog.
*/

/*{ "parent": "Components", "description": "popFloat() pops a floating element up beside a target, placing it to stay on screen, for popovers, pickers and other one-off overlays." }*/

import { ElementPart } from 'tosijs'
import {
  tosiFloat,
  TosiFloat,
  scrollMovesAnchor,
  type RemainOnScroll,
} from './float.js'
import { bringToFront } from './track-drag.js'
import { mountOverlay } from './top-layer.js'
import { scopedLocale } from './locale-scope.js'

export type FloatPosition =
  | 'n'
  | 's'
  | 'e'
  | 'w'
  | 'ne'
  | 'nw'
  | 'se'
  | 'sw'
  | 'en'
  | 'wn'
  | 'es'
  | 'ws'
  | 'side'
  | 'auto'

export interface PopFloatOptions {
  class?: string
  content: HTMLElement | ElementPart[]
  target: HTMLElement
  position?: FloatPosition
  remainOnScroll?: RemainOnScroll
  remainOnResize?: 'hide' | 'remove' | 'remain'
  draggable?: boolean
}

export const popFloat = (options: PopFloatOptions): TosiFloat => {
  const {
    content,
    target,
    position,
    remainOnScroll,
    remainOnResize,
    draggable,
  } = options
  const float = Array.isArray(content)
    ? tosiFloat(...content)
    : tosiFloat(content)

  positionFloat(
    float,
    target,
    position,
    remainOnScroll,
    remainOnResize,
    draggable
  )
  if (options.class) {
    float.setAttribute('class', options.class)
  }
  // On <body>, or in a dialog, a float has left the part of the page it came from: it keeps that part's
  // language (#5323), so a menu popped in a payer's view is in the payer's language.
  const lang = scopedLocale(target)
  if (lang !== undefined && !float.hasAttribute('lang')) float.lang = lang
  mountOverlay(float, target)
  if (position === 'side') keepBesideOnScreen(float, target)
  return float
}

export const positionFloat = (
  // Any element can be positioned relative to a target — only the remain-on-* /
  // drag behaviors below are TosiFloat-specific (guarded), the geometry is not.
  // (A `<tosi-pocket-bar>` positions its plain bar element this way.)
  element: HTMLElement,
  target: HTMLElement,
  position?: FloatPosition,
  remainOnScroll?: RemainOnScroll,
  remainOnResize?: 'hide' | 'remove' | 'remain',
  draggable = false,
  // Not when it is only following its anchor: that is every scroll event, and raising reads the
  // style of every element on the page.
  raise = true
): void => {
  {
    /*
    `cssPosition`, never `position`: this block used to destructure `position` from the
    computed style, shadowing the FloatPosition parameter, and code added below it later read
    the wrong one — `anchorPosition` stored '' or 'fixed', and every re-fit blanked the float's
    coordinates (1.16.5 review B1).
    */
    const { position: cssPosition } = getComputedStyle(element)
    if (cssPosition !== 'fixed') {
      element.style.position = 'fixed'
    }
    if (element instanceof TosiFloat) {
      // whatever it is positioned against is what moves it (and what scrolling it closes it)
      element.anchor = target
      element.anchorPosition = position ?? null
      ensureRefitListener()
      if (remainOnResize) element.remainOnResize = remainOnResize
      if (remainOnScroll) element.remainOnScroll = remainOnScroll
      element.drag = draggable
    }
    if (raise) bringToFront(element)
  }
  const { left, top, width, height } = target.getBoundingClientRect()
  const cx = left + width * 0.5
  const cy = top + height * 0.5
  const w = window.innerWidth
  const h = window.innerHeight
  const beside = position === 'side'
  if (position === 'side') {
    position = ((cx < w * 0.5 ? 'e' : 'w') +
      (cy < h * 0.5 ? 's' : 'n')) as FloatPosition
  } else if (position === 'auto' || position === undefined) {
    position = ((cy < h * 0.5 ? 's' : 'n') +
      (cx < w * 0.5 ? 'e' : 'w')) as FloatPosition
  }
  element.style.top =
    element.style.left =
    element.style.right =
    element.style.bottom =
    element.style.transform =
      ''
  if (position.length === 2) {
    const [first, second] = position
    switch (first) {
      case 'n':
        element.style.bottom = (h - top).toFixed(2) + 'px'
        break
      case 'e':
        element.style.left = (left + width).toFixed(2) + 'px'
        break
      case 's':
        element.style.top = (top + height).toFixed(2) + 'px'
        break
      case 'w':
        element.style.right = (w - left).toFixed(2) + 'px'
        break
    }

    switch (second) {
      case 'n':
        element.style.bottom = (h - top - height).toFixed(2) + 'px'
        break
      case 'e':
        element.style.left = left.toFixed(2) + 'px'
        break
      case 's':
        element.style.top = top.toFixed(2) + 'px'
        break
      case 'w':
        element.style.right = (w - left - width).toFixed(2) + 'px'
        break
    }
    element.style.transform = ''
  } else if (position === 'n') {
    element.style.bottom = (h - top).toFixed(2) + 'px'
    element.style.left = cx.toFixed(2) + 'px'
    element.style.transform = 'translateX(-50%)'
  } else if (position === 's') {
    element.style.top = (top + height).toFixed(2) + 'px'
    element.style.left = cx.toFixed(2) + 'px'
    element.style.transform = 'translateX(-50%)'
  } else if (position === 'e') {
    element.style.left = (left + width).toFixed(2) + 'px'
    element.style.top = cy.toFixed(2) + 'px'
    element.style.transform = 'translateY(-50%)'
  } else if (position === 'w') {
    element.style.right = (w - left).toFixed(2) + 'px'
    element.style.top = cy.toFixed(2) + 'px'
    element.style.transform = 'translateY(-50%)'
  }
  /*
  The room left on screen, measured against the VISUAL viewport — what is actually visible. It
  used to be `calc(100vh - top)`, and on Mobile Safari `100vh` is the large viewport (as if the
  URL bar were hidden), so a menu could run below the visible area; reaching its last items
  meant scrolling the page, which dismissed it (#2460). Sized to the visible area, a long menu
  scrolls inside itself instead. Desktop browsers, where the two agree, see no change.
  */
  const { maxWidth, maxHeight } = roomOnScreen(element, w, h)
  element.style.setProperty('--max-height', `${maxHeight.toFixed(2)}px`)
  element.style.setProperty('--max-width', `${maxWidth.toFixed(2)}px`)
  if (beside && element instanceof TosiFloat && element.isConnected)
    keepBesideOnScreen(element, target)
}

const EDGE = 4

/*
A phone has no room beside a menu's item, on either side, and a submenu there ran off the edge with
the ends of its captions (#6384). It slides back until it fits, and goes under the item, not over it,
so what it belongs to stays in sight. It needs its size, so it comes once the float is in the page.
*/
function keepBesideOnScreen(float: TosiFloat, target: HTMLElement): void {
  const { left, right, width } = float.getBoundingClientRect()
  // The page's width and not the visible one: a float doesn't move as a zoomed page is panned.
  const pageWidth = document.documentElement.clientWidth
  if (!width || (left >= 0 && right <= pageWidth)) return
  const from = target.getBoundingClientRect()
  const { style } = float
  const h = window.innerHeight
  style.right = ''
  style.left = `${Math.max(EDGE, Math.min(left, pageWidth - EDGE - width)).toFixed(2)}px`
  if (style.top) style.top = `${from.bottom.toFixed(2)}px`
  else style.bottom = `${(h - from.top).toFixed(2)}px`
  const { maxWidth, maxHeight } = roomOnScreen(float, window.innerWidth, h)
  style.setProperty('--max-height', `${maxHeight.toFixed(2)}px`)
  style.setProperty('--max-width', `${maxWidth.toFixed(2)}px`)
}

/*
Keep open floats fitted to what is visible (#2460, its other shoe). A float's room is measured
when it is positioned, but Mobile Safari shows and hides its toolbars — and the keyboard comes
and goes — as you touch the page, changing the visible area WITHOUT a window resize. A menu
measured a moment earlier then ran under the toolbar. So when the visual viewport resizes or
scrolls, re-position every open float against its anchor, which recomputes its room.
*/
let refitListening = false
function ensureRefitListener(): void {
  if (refitListening || typeof window === 'undefined') return
  refitListening = true
  // A `follow` float moves with its anchor rather than closing (#5701).
  document.addEventListener('scroll', followScroll, {
    passive: true,
    capture: true,
  })
  const viewport = window.visualViewport
  if (!viewport || typeof viewport.addEventListener !== 'function') return
  viewport.addEventListener('resize', refitFloats, { passive: true })
  viewport.addEventListener('scroll', refitFloats, { passive: true })
}

function followScroll(event: Event): void {
  for (const float of Array.from(TosiFloat.floats)) {
    if (float.remainOnScroll !== 'follow') continue
    if (scrollMovesAnchor(event.target, float.anchor)) refit(float)
  }
}

/**
 * @internal Re-position every open float against its anchor (what the visual-viewport
 * listener calls; exported for tests).
 */
export function refitFloats(): void {
  for (const float of Array.from(TosiFloat.floats)) refit(float)
}

function refit(float: TosiFloat): void {
  const anchor = float.anchor as HTMLElement | null
  if (!float.isConnected || !anchor || !anchor.isConnected) return
  if (float.drag) return // a palette someone may have moved stays where they put it
  positionFloat(
    float,
    anchor,
    float.anchorPosition ?? undefined,
    undefined, // keep its remain-on-* settings
    undefined,
    float.drag,
    false
  )
}

/** The visible region, in the layout-viewport coordinates `position: fixed` uses. */
function visibleArea(w: number, h: number) {
  const vv = typeof window !== 'undefined' ? window.visualViewport : null
  return vv
    ? {
        top: vv.offsetTop,
        left: vv.offsetLeft,
        bottom: vv.offsetTop + vv.height,
        right: vv.offsetLeft + vv.width,
      }
    : { top: 0, left: 0, bottom: h, right: w }
}

/**
 * @internal Exported for tests; not supported API.
 *
 * How far a positioned float can extend before it leaves the visible area: the same geometry
 * as before 1.16.3 (`100vh - top`, `100vw - left`, …), with the VISIBLE area in place of
 * `100vh`/`100vw`. Deliberately not "fit a centred float on both sides": that would narrow
 * every centred tooltip near a screen edge, which is not what #2460 was about. Exported for
 * tests.
 */
export function roomOnScreen(
  element: HTMLElement,
  w: number,
  h: number
): { maxWidth: number; maxHeight: number } {
  const vis = visibleArea(w, h)
  const layout = { top: 0, left: 0, bottom: h, right: w }
  const { top, bottom, left, right } = element.style
  const px = (value: string) => parseFloat(value)
  const room = (area: typeof vis) => ({
    height: top
      ? area.bottom - px(top)
      : bottom
        ? h - px(bottom) - area.top
        : area.bottom - area.top,
    width: left
      ? area.right - px(left)
      : right
        ? w - px(right) - area.left
        : area.right - area.left,
  })
  /*
  The visible room, unless there is none: zoomed in on a desktop (or with the anchor scrolled
  out of view), the anchor can sit outside the visible area, and a float sized to "no room"
  would collapse to nothing. Then fall back to the layout viewport, which is what this always
  used before 1.16.3 (review gap 5).
  */
  const visible = room(vis)
  const fallback = room(layout)
  const maxHeight = visible.height > 0 ? visible.height : fallback.height
  const maxWidth = visible.width > 0 ? visible.width : fallback.width
  return { maxWidth: Math.max(0, maxWidth), maxHeight: Math.max(0, maxHeight) }
}
