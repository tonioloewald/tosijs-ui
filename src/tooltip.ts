/*#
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
*/

/*{ "headTitle": "Markdown tooltips — tosijs-ui", "parent": "Components", "description": "Replace native title tooltips with styled ones that render markdown: call initTooltips() once, then use data-tooltip or title." }*/

import { elements, StyleSheet, varDefault } from 'tosijs'
import { marked } from 'marked'
import { popFloat, FloatPosition } from './pop-float.js'
import { TosiFloat } from './float.js'
import { localizeAt } from './locale-scope.js'
import { chainRadius } from './theme-chain.js'
import { sanitizedFragment } from './sanitize-html.js'
import { heldTitles, namedWithoutTitle, titleOf } from './a11y.js'

const { span } = elements

export interface TooltipOptions {
  convertTitles?: boolean
  delay?: number
  localize?: boolean
}

let tooltipFloat: TosiFloat | null = null
let showTimeout: ReturnType<typeof setTimeout> | null = null
let currentTarget: HTMLElement | null = null
// Shown (or about to be) for the element with the focus, so the pointer moving about elsewhere leaves it.
let shownForFocus = false

// What it says, and what tells us that its element now says something else.
let shownText = ''
let textWatcher: MutationObserver | null = null

const TOOLTIP_CLASS = 'tosi-tooltip'

const tooltipStyleSpec = {
  [`.${TOOLTIP_CLASS}`]: {
    pointerEvents: 'none',
    padding: varDefault.tosiTooltipPadding('4px 10px'),
    borderRadius: varDefault.tosiTooltipRadius(chainRadius(1.2)),
    background: varDefault.tosiTooltipBg('#333'),
    color: varDefault.tosiTooltipColor('#fff'),
    fontSize: varDefault.tosiTooltipFontSize('13px'),
    lineHeight: '1.4',
    maxWidth: varDefault.tosiTooltipMaxWidth('280px'),
    whiteSpace: 'pre-line',
    boxShadow: varDefault.tosiTooltipShadow('0 2px 8px #0003'),
    position: 'relative',
  },
  [`.${TOOLTIP_CLASS} p`]: {
    margin: '0',
  },
  [`.${TOOLTIP_CLASS} code`]: {
    background: '#fff2',
    padding: '0 4px',
    borderRadius: chainRadius(0.6),
    fontSize: '0.9em',
  },
  [`.${TOOLTIP_CLASS} a`]: {
    color: 'inherit',
  },
  [`.${TOOLTIP_CLASS}::before`]: {
    content: '""',
    position: 'absolute',
    width: '8px',
    height: '8px',
    background: 'inherit',
    transform: 'rotate(45deg)',
  },
  [`.${TOOLTIP_CLASS}.tt-s::before`]: {
    top: '-4px',
    left: 'var(--tosi-tooltip-arrow)',
  },
  [`.${TOOLTIP_CLASS}.tt-n::before`]: {
    bottom: '-4px',
    left: 'var(--tosi-tooltip-arrow)',
  },
  [`.${TOOLTIP_CLASS}.tt-e::before`]: {
    left: '-4px',
    top: 'var(--tosi-tooltip-arrow)',
  },
  [`.${TOOLTIP_CLASS}.tt-w::before`]: {
    right: '-4px',
    top: 'var(--tosi-tooltip-arrow)',
  },
}

// Inject tooltip styles on first use (showTooltip / initTooltips) rather than at
// import, so importing this module has no side effect and it tree-shakes when
// unused. StyleSheet() dedupes by id; the flag avoids re-calling it.
let tooltipStylesInjected = false
function ensureTooltipStyles(): void {
  if (tooltipStylesInjected) return
  tooltipStylesInjected = true
  StyleSheet('tosi-tooltip', tooltipStyleSpec)
}

function hideTooltip(): void {
  if (showTimeout !== null) {
    clearTimeout(showTimeout)
    showTimeout = null
  }
  if (tooltipFloat !== null) {
    tooltipFloat.remove()
    tooltipFloat = null
  }
  currentTarget = null
  shownForFocus = false
  textWatcher?.disconnect()
}

function arrowClass(position: FloatPosition): string {
  if (position.startsWith('s')) return 'tt-s'
  if (position.startsWith('n')) return 'tt-n'
  if (position.startsWith('e')) return 'tt-e'
  if (position.startsWith('w')) return 'tt-w'
  return 'tt-s'
}

function positionArrow(
  tooltipEl: HTMLElement,
  target: HTMLElement,
  position: FloatPosition
): void {
  const targetRect = target.getBoundingClientRect()
  const tipRect = tooltipEl.getBoundingClientRect()
  const targetCx = targetRect.left + targetRect.width * 0.5
  const targetCy = targetRect.top + targetRect.height * 0.5

  let offset: number
  if (position.startsWith('s') || position.startsWith('n')) {
    offset =
      Math.max(8, Math.min(tipRect.width - 8, targetCx - tipRect.left)) - 4
  } else {
    offset =
      Math.max(8, Math.min(tipRect.height - 8, targetCy - tipRect.top)) - 4
  }
  tooltipEl.style.setProperty('--tosi-tooltip-arrow', offset + 'px')
}

if (import.meta.inlineTest) {
  const { browserTest, expect } = import.meta.inlineTest

  const box = (left: number, top: number, width: number, height: number) => {
    const el = document.createElement('div')
    el.style.cssText = `position: fixed; left: ${left}px; top: ${top}px; width: ${width}px; height: ${height}px`
    document.body.append(el)
    return el
  }
  // Where the arrow's middle is, from the tooltip's left or top edge: it is 8px across.
  const arrowAt = (tip: HTMLElement) =>
    parseFloat(tip.style.getPropertyValue('--tosi-tooltip-arrow')) + 4

  browserTest('the arrow points at the middle of its target', () => {
    const target = box(100, 100, 40, 20)
    const below = box(60, 130, 200, 30)
    positionArrow(below, target, 's')
    expect(arrowAt(below)).toBe(60)
    const beside = box(150, 90, 200, 60)
    positionArrow(beside, target, 'e')
    expect(arrowAt(beside)).toBe(20)
  })

  browserTest(
    'and stays on the tooltip when its target is past the end',
    () => {
      const tip = box(60, 130, 200, 30)
      positionArrow(tip, box(0, 100, 10, 20), 's')
      expect(arrowAt(tip)).toBe(8)
      positionArrow(tip, box(400, 100, 10, 20), 's')
      expect(arrowAt(tip)).toBe(192)
    }
  )
}

/*
A tooltip is usually a `title`, and a title often holds text the page did not write (a user or
file name). So the markdown it renders is sanitized (#4342), and text too long to be a tooltip
isn't read as markdown at all: 8,000 characters of `[a](` stopped the page for seven seconds.
*/
const LONGEST_MARKDOWN = 1000

function tooltipHtml(
  text: string,
  useLocalize: boolean,
  target: Element
): DocumentFragment {
  if (useLocalize) text = localizeAt(target, text)
  if (text.length <= LONGEST_MARKDOWN)
    return sanitizedFragment(marked.parseInline(text) as string)
  const plain = document.createDocumentFragment()
  plain.append(text)
  return plain
}

const words = (text: string | null | undefined): string =>
  (text ?? '').replace(/\s+/g, ' ').trim()

/** A tooltip in words. The fragment is inert, so a picture in it is not loaded to read them. */
const plainText = (text: string, target: Element): string =>
  words(tooltipHtml(text, settings!.localize, target).textContent)

function renderText(
  text: string,
  useLocalize: boolean,
  target: Element
): HTMLElement {
  const el = span({ class: TOOLTIP_CLASS, role: 'tooltip' })
  el.append(tooltipHtml(text, useLocalize, target))
  return el
}

function showTooltip(
  target: HTMLElement,
  text: string,
  useLocalize: boolean
): void {
  ensureTooltipStyles()
  hideTooltip()
  currentTarget = target
  shownText = text
  textWatcher ??= new MutationObserver(followText)
  textWatcher.observe(target, {
    attributes: true,
    attributeFilter: ['title', 'data-tooltip'],
  })

  const { top, left, width } = target.getBoundingClientRect()
  const cx = left + width * 0.5
  const h = window.innerHeight
  const w = window.innerWidth
  const position: FloatPosition = ((top > h * 0.5 ? 'n' : 's') +
    (cx > w * 0.5 ? 'w' : 'e')) as FloatPosition

  const content = renderText(text, useLocalize, target)
  content.classList.add(arrowClass(position))

  const float = popFloat({
    content,
    target,
    position,
    remainOnScroll: 'remove',
    remainOnResize: 'remove',
  })
  tooltipFloat = float
  // Taken away by a resize, it is forgotten, so that pointing at the same thing shows it again.
  float.whenRemoved = () => {
    if (tooltipFloat === float) hideTooltip()
  }

  requestAnimationFrame(() => {
    if (tooltipFloat && currentTarget) {
      positionArrow(content, target, position)
    }
  })
}

/** A button that said "Mute" says "Unmute" now: so does the tooltip that is showing for it. */
function followText(): void {
  if (!currentTarget || !tooltipFloat) return
  const text = tooltipOf(currentTarget)
  if (text === shownText) return
  const target = currentTarget
  const forFocus = shownForFocus
  if (text) showTooltip(target, text, settings!.localize)
  else hideTooltip()
  shownForFocus = forFocus && currentTarget === target
}

// A title in text being edited is part of the text: held back, it was missing from a rich text
// editor's `value`. The browser shows those.
const isContent = (node: HTMLElement): boolean =>
  !!node.parentElement?.isContentEditable

/** An element's tooltip: its own, or its `title` if we are showing those. '' when it has none. */
const tooltipOf = (node: EventTarget): string =>
  node instanceof HTMLElement
    ? node.dataset.tooltip ||
      (settings!.convertTitles && !isContent(node) ? titleOf(node) : '')
    : ''

/*
The tooltip of the element that took the focus: its own, or its component's (the button inside a
`<tosi-select title="…">`). Not that of any ancestor, as for the pointer: a row's tooltip is not
about each button in it.
*/
function tooltipOfFocused(event: Event): HTMLElement | null {
  const [control, ...around] = event.composedPath()
  const component = around.find(
    (node) => node instanceof HTMLElement && node.localName.includes('-')
  )
  for (const node of [control, component])
    if (node && tooltipOf(node)) return node as HTMLElement
  return null
}

/*
The browser draws a tooltip of its own for a `title` under the pointer, so while the pointer is on
an element its title is held back: the attribute is emptied, and says what it said again when the
pointer leaves.

It used to be taken away for good, and `data-tooltip` put in its place. But a `title` is more than
a tooltip. It is an element's name when nothing else is, and its description otherwise, and the
browser is the one that knows which: it knows about labels, `alt`, legends and the rest. An icon
button had no name once the pointer had been over it (#4363), and a button that changed its title
from "Mute" to "Unmute" had both. So the title stays where it is but for that moment, and for
that moment something stands in for it.
*/
let held: { node: HTMLElement; title: string; standIn: string } | null = null

// Emptied by the app or by us, a title looks the same, so what the app does to it is watched.
let titleWatcher: MutationObserver | null = null

function holdTitle(node: HTMLElement, title: string): void {
  // A plain box takes no name.
  const plain =
    /^(DIV|SPAN|P)$/.test(node.tagName) && !node.hasAttribute('role')
  let standIn =
    plain || namedWithoutTitle(node) ? 'aria-description' : 'aria-label'
  if (
    standIn === 'aria-description' &&
    (node.hasAttribute('aria-description') ||
      node.hasAttribute('aria-describedby'))
  )
    standIn = ''
  held = { node, title, standIn }
  heldTitles.set(node, title)
  node.setAttribute('title', '')
  if (standIn) node.setAttribute(standIn, title)
  titleWatcher ??= new MutationObserver(titleChanged)
  titleWatcher.observe(node, {
    attributes: true,
    attributeFilter: ['title'],
  })
}

/** Give the title back, unless the app has done something else with it. */
function releaseTitle(changed = false): void {
  if (!held) return
  const { node, title, standIn } = held
  held = null
  changed ||= titleWatcher!.takeRecords().length > 0
  titleWatcher!.disconnect()
  heldTitles.delete(node)
  if (standIn && node.getAttribute(standIn) === title)
    node.removeAttribute(standIn)
  if (!changed) node.setAttribute('title', title)
}

/*
An app that puts its title back each time we empty it would have us both at it for ever, with the
page stopped. Ten times in a second is an argument, and it is the app's title: it stays, until the
pointer has left.
*/
let argued: HTMLElement | null = null
let changes = 0
let since = 0

// Changed while the pointer is on it, as by the click that turned "Mute" into "Unmute".
function titleChanged(): void {
  if (!held) return
  const { node } = held
  releaseTitle(true)
  const now = performance.now()
  if (now - since > 1000) {
    since = now
    changes = 0
  }
  const title = node.getAttribute('title')
  if (title && ++changes > 10) argued = node
  else if (title) holdTitle(node, title)
  // Until now the title held back was the old one, so that is what the tooltip went by.
  followText()
}

/** The control with the focus and the description its tooltip gave it, which leaves with it. */
let described: { control: Element; text: string } | null = null

function describe(control: Element, text: string): void {
  if (
    control.hasAttribute('aria-description') ||
    control.hasAttribute('aria-describedby')
  )
    return
  const name = words(control.getAttribute('aria-label') || control.textContent)
  if (!text || text === name) return
  described = { control, text }
  control.setAttribute('aria-description', text)
}

function undescribe(): void {
  if (!described) return
  const { control, text } = described
  described = null
  if (control.getAttribute('aria-description') === text)
    control.removeAttribute('aria-description')
}

let settings: Required<TooltipOptions> | null = null

/**
 * Show tooltips on this page. Call it once; calling it again changes the options.
 */
export function initTooltips({
  convertTitles = true,
  delay = 250,
  localize = false,
}: TooltipOptions = {}): void {
  ensureTooltipStyles()
  // It used to add another six listeners at each call, never to be removed (#4363).
  const listening = settings !== null
  settings = { convertTitles, delay, localize }
  if (listening) return

  let waiting: HTMLElement | null = null
  const showSoon = (target: HTMLElement, forFocus: boolean): void => {
    shownForFocus = forFocus
    waiting = target
    showTimeout = setTimeout(
      () => {
        showTimeout = null
        // Asked now: it may have changed since.
        const text = tooltipOf(target)
        if (text) showTooltip(target, text, settings!.localize)
        shownForFocus = forFocus
      },
      // Time for the scroll that brings it into view to begin, and to go on, frame by frame.
      Math.max(settings!.delay, forFocus ? 100 : 0)
    )
  }

  document.addEventListener('pointermove', (event: PointerEvent) => {
    const path = event.composedPath()
    if (argued && !path.includes(argued)) argued = null

    /*
    The nearest title is the one the browser would show. Not for a finger, which gets no tooltip
    from the browser, and no pointermove as it leaves.
    */
    const titled =
      settings!.convertTitles && event.pointerType !== 'touch'
        ? path.find(
            (node) =>
              node instanceof HTMLElement &&
              node !== argued &&
              !node.dataset.tooltip &&
              tooltipOf(node) !== ''
          )
        : undefined
    if (titled !== held?.node) {
      releaseTitle()
      if (titled) holdTitle(titled as HTMLElement, titleOf(titled as Element))
    }

    const target = (path.find(tooltipOf) as HTMLElement | undefined) ?? null

    if (target === currentTarget || (!target && shownForFocus)) return

    hideTooltip()

    if (target) showSoon(target, false)
  })

  /*
  For the keyboard as for the pointer: a tooltip that only a mouse could show left out everyone
  who doesn't use one. Only when the keyboard moved the focus, so a click shows nothing new.
  */
  let byKeyboard = false
  document.addEventListener('focusin', (event: FocusEvent) => {
    undescribe()
    const target = tooltipOfFocused(event)
    if (!target) return
    const [control] = event.composedPath()
    // An element's own `title` describes it already.
    if (
      control instanceof Element &&
      (target !== control || target.dataset.tooltip)
    )
      describe(control, plainText(tooltipOf(target), target))
    if (!byKeyboard) return
    hideTooltip()
    showSoon(target, true)
  })
  document.addEventListener('focusout', () => {
    undescribe()
    if (shownForFocus) hideTooltip()
  })

  document.addEventListener('pointerleave', hideTooltip)
  // To no element at all: out of the window.
  document.addEventListener('pointerout', (event: PointerEvent) => {
    if (!event.relatedTarget) releaseTitle()
  })

  document.addEventListener('pointerdown', () => {
    byKeyboard = false
    hideTooltip()
  })
  // Captured, so a key a component keeps to itself still counts.
  document.addEventListener(
    'keydown',
    () => {
      byKeyboard = true
      hideTooltip()
    },
    true
  )
  window.addEventListener(
    'scroll',
    () => {
      // The browser scrolls to what the keyboard reached, so that tooltip waits for the page to be still.
      const next = shownForFocus && showTimeout !== null ? waiting : null
      hideTooltip()
      if (next) showSoon(next, true)
    },
    true
  )
}
