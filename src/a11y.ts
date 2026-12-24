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
*/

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

const tidy = (text: string | null | undefined): string =>
  (text ?? '').replace(/\s+/g, ' ').trim()

/**
 * The name the page gives `host`: what its `aria-labelledby` points at, its `aria-label`, its
 * `title`, or its `<label>` (around it, or by `for`), in that order. '' when nothing names it.
 * `content` is the text the host shows as its own caption, if it does: it comes before a
 * `<label>`, which in a form is often the shorter key beside it.
 */
export function accessibleName(host: HTMLElement, content = ''): string {
  const root = host.getRootNode() as Document | ShadowRoot
  const byId = (host.getAttribute('aria-labelledby') ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => tidy(root.getElementById?.(id)?.textContent))
    .filter(Boolean)
    .join(' ')
  const own =
    byId ||
    tidy(host.getAttribute('aria-label')) ||
    tidy(host.title) ||
    tidy(content)
  if (own) return own
  const labels: Element[] = []
  const wrapping = host.closest('label')
  if (wrapping) labels.push(wrapping)
  if (host.id && root.querySelectorAll) {
    labels.push(
      ...Array.from(
        root.querySelectorAll(`label[for="${CSS.escape(host.id)}"]`)
      ).filter((label) => label !== wrapping)
    )
  }
  return labels
    .map((label) => tidy(ownText(label, host)))
    .filter(Boolean)
    .join(' ')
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
