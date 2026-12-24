/*
A language for part of the page (#5323, #5299): a `lang` attribute on an element puts what is
localized inside it in that language, while the app around it stays in `i18n.locale`. A payment
app shows the payer's screen in the payer's language inside a seller's UI; a page quotes a
passage in the language it was written in.

`lang` rather than an attribute of our own, the owner's call: it is standard HTML for exactly
this (the language of an element's contents, inherited by its descendants), so one attribute
also gives screen readers, hyphenation and font fallback the right language.

`<html lang>` is ignored. Apps often leave it a static "en" while the reader picks a language,
so it says nothing about what the app is showing; `i18n.locale` governs the page. `lang=""`
means "unknown" in HTML, and here it hands a subtree back to the app's language.

DOM only, and it imports only the DOM-free core, so a component can scope its words without
pulling in the locale picker that `localize.ts` carries.
*/

import { localize } from './localize-core.js'

const hostOf = (el: Element): Element | null =>
  (el.getRootNode() as { host?: Element }).host ?? null

/**
 * The language set by `lang` on a node or its nearest ancestor below `<html>`, looking through
 * shadow roots to their hosts. `undefined` when nothing sets one (or the nearest is `lang=""`),
 * meaning the app's locale applies.
 */
export function scopedLocale(
  node: Node | null | undefined
): string | undefined {
  let el: Element | null =
    node && node.nodeType === 1
      ? (node as Element)
      : (node?.parentElement ?? null)
  while (el) {
    if (el === el.ownerDocument.documentElement) return undefined
    const lang = el.getAttribute('lang')
    if (lang !== null) return lang || undefined
    el = el.parentElement ?? hostOf(el)
  }
  return undefined
}

/** `localize`, in the language of the part of the page `node` is in. */
export const localizeAt = (
  node: Node,
  ref: string,
  values?: Record<string, unknown> | null
): string => localize(ref, values, { locale: scopedLocale(node) })

/*
What an element does when its language changes, whether the app's or that of its part of the page:
`localize.ts` finds the elements in the document and calls these. A map keyed by the element,
not a list of them: an element that has gone needs no taking off it.
*/
export const onLanguageChange = new WeakMap<Element, () => void>()

/** Whether `node` is `root` or inside it, looking through shadow roots to their hosts. */
export function isWithin(node: Node, root: Node): boolean {
  let at: Node | null = node
  while (at) {
    if (at === root) return true
    at = at.parentNode ?? (at as { host?: Node }).host ?? null
  }
  return false
}
