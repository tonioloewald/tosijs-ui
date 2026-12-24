/**
 * The name the page gives `host`: what its `aria-labelledby` points at, its `aria-label`, its
 * `title`, or its `<label>` (around it, or by `for`), in that order. '' when nothing names it.
 * `content` is the text the host shows as its own caption, if it does: it comes before a
 * `<label>`, which in a form is often the shorter key beside it.
 */
export declare function accessibleName(host: HTMLElement, content?: string): string;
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
