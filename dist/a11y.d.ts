export declare const heldTitles: WeakMap<Element, string>;
/** An element's `title`, held back or not. */
export declare const titleOf: (el: Element) => string;
/**
 * The name the page gives `host`: what its `aria-labelledby` points at, its `aria-label`, its
 * `title`, or its `<label>` (around it, or by `for`), in that order. '' when nothing names it.
 * `content` is the text the host shows as its own caption, if it does: it comes before a
 * `<label>`, which in a form is often the shorter key beside it.
 */
export declare function accessibleName(host: HTMLElement, content?: string): string;
/** Whether something other than its `title` names an element, as the browser reckons it. */
export declare function namedWithoutTitle(el: Element): boolean;
/**
 * Name an element of the page's, if it has no name: what its author calls it stays, whether that
 * was there first or came later.
 */
export declare function nameIfUnnamed(el: Element, name: string): void;
/**
 * Keep a component's name, and whatever else it says, right between renders. `nameIt` runs as the
 * focus comes in, because a `<label>`'s words can change (or only arrive) and nothing tells the
 * component; and on a change of language, or `respeak` does. Call it in `connectedCallback`.
 */
export declare function keepNamed(host: HTMLElement & {
    hydrated?: boolean;
}, nameIt: () => void, respeak?: () => void): void;
/** Set an attribute, only if it changes, or take it away when there is no value. */
export declare function setAttr(el: Element, attribute: string, value: string | null | undefined): void;
/** For a component with a shadow root: what its `attachShadow` passes on. */
export declare const DELEGATES_FOCUS: {
    delegatesFocus: boolean;
};
/**
 * For a component in the light DOM: pass the focus it gets to the control inside it. Call it
 * before `super.connectedCallback()`. A `tabindex` of the author's stays.
 */
export declare function passFocusIn(host: HTMLElement & {
    hydrated?: boolean;
}, control: () => HTMLElement | null | undefined): void;
