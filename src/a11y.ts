/*
What the components share to be usable with a keyboard and a screen reader: their names, and
where their focus goes.
*/

/*
What names a component to a screen reader.

A component's focus is on an element inside it, which none of the page's own ways of naming the
component reach: a <label> names the custom element, an `aria-label` on it stays on it, and ids
don't cross into a shadow root. So a component works its name out here and puts it on the
element that has the focus. This was <tosi-select>'s (#5789); every control needs it.

Two rules, for any name we write. An element of the page's that has a name keeps it: the browser
knows more ways to name one (`alt`, a legend, a label) than we do, and ours would beat them all.
And a name taken from the page's words is worked out again when they may have changed: a copy
made once went on saying "Mute" on a button that had become "Unmute".
*/

import { onLanguageChange } from './locale-scope.js'

const CONTROLS =
  'input, select, textarea, button, [hidden], [aria-hidden="true"]'

const isControl = (el: Element): boolean =>
  el.matches(CONTROLS) ||
  !!(el.constructor as { formAssociated?: boolean }).formAssociated

/** An element's own words: its text, without that of the controls (and of `skip`) inside it. */
function ownText(el: Element, skip?: Element): string {
  let text = ''
  for (const node of Array.from(el.childNodes)) {
    if (node.nodeType === 3) text += node.textContent
    else if (
      node.nodeType === 1 &&
      node !== skip &&
      !isControl(node as Element)
    )
      text += ownText(node as Element, skip)
  }
  return text
}

/*
A `title` the tooltips are holding back, while the pointer is on its element (tooltip.ts): the
attribute is empty then, and still says what it said.
*/
export const heldTitles = new WeakMap<Element, string>()

/** An element's `title`, held back or not. */
export const titleOf = (el: Element): string =>
  heldTitles.get(el) ?? el.getAttribute('title') ?? ''

const tidy = (text: string | null | undefined): string =>
  (text ?? '').replace(/\s+/g, ' ').trim()

/**
 * The name the page gives `host`: what its `aria-labelledby` points at, its `aria-label`, its
 * `title`, or its `<label>` (around it, or by `for`), in that order. '' when nothing names it.
 * `content` is the text the host shows as its own caption, if it does: it comes before a
 * `<label>`, which in a form is often the shorter key beside it.
 */
export function accessibleName(host: HTMLElement, content = ''): string {
  return (
    nameByReference(host) ||
    tidy(host.getAttribute('aria-label')) ||
    tidy(titleOf(host)) ||
    tidy(content) ||
    nameByLabel(host)
  )
}

/** What an element's `aria-labelledby` points at, in words. */
function nameByReference(el: Element): string {
  const root = el.getRootNode() as Document | ShadowRoot
  // Each id once: in text the page didn't write, one repeated for ever took seconds.
  const ids = new Set((el.getAttribute('aria-labelledby') ?? '').split(/\s+/))
  return [...ids]
    .filter(Boolean)
    .map((id) => tidy(root.getElementById?.(id)?.textContent))
    .filter(Boolean)
    .join(' ')
}

/** The words of an element's `<label>`s: the one around it, and those that name it by `for`. */
function nameByLabel(el: Element): string {
  const root = el.getRootNode() as Document | ShadowRoot
  const labels: Element[] = []
  const wrapping = el.closest('label')
  if (wrapping && wrapping !== el) labels.push(wrapping)
  if (el.id && root.querySelectorAll) {
    labels.push(
      ...Array.from(
        root.querySelectorAll(`label[for="${CSS.escape(el.id)}"]`)
      ).filter((label) => label !== wrapping)
    )
  }
  return labels
    .map((label) => tidy(ownText(label, el)))
    .filter(Boolean)
    .join(' ')
}

// Roles, and the elements that have them, that are named by what is inside them.
const NAMED_BY_CONTENT =
  'button, a, summary, label, td, th, li, option, h1, h2, h3, h4, h5, h6, ' +
  '[role=button], [role=link], [role^=menuitem], [role=option], [role=tab], ' +
  '[role=checkbox], [role=radio], [role=switch], [role=gridcell], [role=row]'

/** Whether there is anything in `el` to name it by: words, or a picture that has some. */
function saysSomething(el: Element | null): boolean {
  if (!el) return false
  const inside = [
    ...Array.from(el.childNodes),
    ...Array.from(el.shadowRoot?.childNodes ?? []),
  ]
  return inside.some((node) => {
    if (node.nodeType === 3) return tidy(node.textContent) !== ''
    if (!(node instanceof Element)) return false
    // A drawing's words are in its <title>, which is never displayed.
    if (node.localName === 'title') return tidy(node.textContent) !== ''
    if (
      node.matches('[hidden], [aria-hidden="true"], style, script') ||
      getComputedStyle(node).display === 'none'
    )
      return false
    return (
      tidy(node.getAttribute('aria-label')) !== '' ||
      tidy(node.getAttribute('alt')) !== '' ||
      saysSomething(node)
    )
  })
}

/** The words of an element's labels, if it is an element that a `<label>` can name. */
function nameByOwnLabel(el: Element): string {
  // The browser's own list, which has only the first control in a <label>.
  const { labels } = el as HTMLInputElement
  if (labels !== undefined)
    return Array.from(labels ?? [])
      .map((label) => tidy(ownText(label, el)))
      .join(' ')
      .trim()
  return isControl(el) ? nameByLabel(el) : ''
}

/** Whether something other than its `title` names an element, as the browser reckons it. */
export function namedWithoutTitle(el: Element): boolean {
  const type = el instanceof HTMLInputElement ? el.type : ''
  return !!(
    tidy(el.getAttribute('aria-label')) ||
    nameByReference(el) ||
    tidy(el.getAttribute('alt')) ||
    // A submit button with no `value` is still "Submit".
    type === 'submit' ||
    type === 'reset' ||
    (type === 'button' && (el as HTMLInputElement).value) ||
    nameByOwnLabel(el) ||
    saysSomething(el.querySelector(':scope > legend, :scope > caption')) ||
    (el.matches(NAMED_BY_CONTENT) && saysSomething(el))
  )
}

/** The names we have given elements of the page's. */
const given = new WeakMap<Element, string>()

/**
 * Name an element of the page's, if it has no name: what its author calls it stays, whether that
 * was there first or came later.
 */
export function nameIfUnnamed(el: Element, name: string): void {
  const label = el.getAttribute('aria-label')
  if (label !== null && label !== given.get(el)) return
  if (
    el.hasAttribute('aria-labelledby') ||
    tidy(el.getAttribute('alt')) ||
    tidy(titleOf(el))
  ) {
    if (label !== null) el.removeAttribute('aria-label')
    return
  }
  given.set(el, name)
  setAttr(el, 'aria-label', name)
}

const keepsNamed = new WeakSet<Element>()

/**
 * Keep a component's name, and whatever else it says, right between renders. `nameIt` runs as the
 * focus comes in, because a `<label>`'s words can change (or only arrive) and nothing tells the
 * component; and on a change of language, or `respeak` does. Call it in `connectedCallback`.
 */
export function keepNamed(
  host: HTMLElement & { hydrated?: boolean },
  nameIt: () => void,
  respeak = nameIt
): void {
  if (keepsNamed.has(host)) return
  keepsNamed.add(host)
  const whenDrawn = (act: () => void) => () => {
    if (host.hydrated !== false) act()
  }
  host.addEventListener('focusin', whenDrawn(nameIt))
  onLanguageChange.set(host, whenDrawn(respeak))
}

/** Set an attribute, only if it changes, or take it away when there is no value. */
export function setAttr(
  el: Element,
  attribute: string,
  value: string | null | undefined
): void {
  if (!value) el.removeAttribute(attribute)
  else if (el.getAttribute(attribute) !== value)
    el.setAttribute(attribute, value)
}

/*
Where a form control's focus goes.

tosijs gives every form-associated element `tabindex="0"`, because the browser focuses it when
validation fails. The control inside has a Tab stop of its own, so there were two, and the first
was a place with no name where no key did anything.

With a shadow root, `delegatesFocus` is what the platform has for this: the host is never a stop,
and the focus it is given (by the browser, by `focus()`, by a click on its `<label>`) goes to the
first control inside. `tabindex="-1"` won't do there: it takes the whole shadow tree out of the
Tab order. Without a shadow root it is the other way round, and `passFocusIn` does by hand what
`delegatesFocus` would.
*/

/** For a component with a shadow root: what its `attachShadow` passes on. */
export const DELEGATES_FOCUS = { delegatesFocus: true }

const passesFocusIn = new WeakSet<Element>()

/**
 * For a component in the light DOM: pass the focus it gets to the control inside it. Call it
 * before `super.connectedCallback()`. A `tabindex` of the author's stays.
 */
export function passFocusIn(
  host: HTMLElement & { hydrated?: boolean },
  control: () => HTMLElement | null | undefined
): void {
  if (!host.hasAttribute('tabindex')) host.tabIndex = -1
  if (passesFocusIn.has(host)) return
  passesFocusIn.add(host)
  // `focus` doesn't bubble, so this is the host's own.
  host.addEventListener('focus', () => {
    if (host.hydrated !== false) control()?.focus({ preventScroll: true })
  })
}
