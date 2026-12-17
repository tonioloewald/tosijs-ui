/*
Which platform's conventions an app control follows: 'ios', 'material' or 'plain' (#4684).

The contract (tosijs-ui's, from tosijs-native's controls): the app says which platform it runs on
with `setNavStyle(style)`, which sets the CSS property `--tosi-nav-style` and the attribute
`data-tosi-nav-style` on the root (or on any element, for part of a page: a phone mock-up in a
doc). A control reads the property and reflects it as its own `nav-style` attribute for its
styles; styles for elements outside a control (a list's heading) read the attribute.

It is behaviour as well as style: iOS has large titles, back buttons that name the page they go
back to, a swipe from the left edge to go back, and pages that slide over each other; Material
has a small bar with the title at the start, a back arrow, and pages that pass each other with a
short slide and a fade. So the app sets it from the device, not from its theme: a theme preset
is a look, and a Glass site opened on an Android phone should still go back the Android way.
Unset, it is 'plain'.
*/

import { prefersReducedMotion } from '../reduced-motion.js'
export type NavStyle = 'ios' | 'material' | 'plain'

/** The platform conventions in force for an element (`--tosi-nav-style`), 'plain' if unset. */
export function navStyle(element: Element): NavStyle {
  const value = getComputedStyle(element)
    .getPropertyValue('--tosi-nav-style')
    .trim()
  return value === 'ios' || value === 'material' ? value : 'plain'
}

/*
Controls connected now, so a change of style reaches them at once rather than at their next
render. Each joins when connected and leaves when disconnected; nothing runs at import.
*/
const controls = new Set<{ queueRender(): void }>()

/** For an app control: re-read the style when `setNavStyle` changes it. */
export const followNavStyle = (control: { queueRender(): void }) => ({
  start: () => {
    controls.add(control)
  },
  stop: () => {
    controls.delete(control)
  },
})

/**
 * Say which platform's conventions the app controls follow, on the root or on part of the page;
 * `null` takes it off. Controls already showing re-read it.
 */
export function setNavStyle(
  style: NavStyle | null,
  root: HTMLElement = document.documentElement
): void {
  if (style) {
    root.style.setProperty('--tosi-nav-style', style)
    root.setAttribute('data-tosi-nav-style', style)
  } else {
    root.style.removeProperty('--tosi-nav-style')
    root.removeAttribute('data-tosi-nav-style')
  }
  for (const control of controls) control.queueRender()
}

/*
A control drawn in its look from its first frame (from tosijs-native, found at its podcast app's
launch): its render, which reads the look and sets the attributes its styles follow, runs now, as
it is connected, rather than at the next animation frame, which painted it once in the bare styles.
And `drawn` once it has been painted so, two frames on: a control holds its transitions until
then, or a change of look in that first render animates from the bare style. tosijs #5124 asks
for this in Component.
*/
export function drawNow(control: HTMLElement & { render(): void }) {
  control.render()
  if (control.hasAttribute('drawn')) return
  requestAnimationFrame(() =>
    requestAnimationFrame(() => control.setAttribute('drawn', ''))
  )
}

// The library's one query, which is safe without matchMedia (SSR, a test DOM).
export const reducedMotion = (): boolean => prefersReducedMotion()
