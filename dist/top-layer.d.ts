/** @internal Put an overlay on the page, above whatever `target` is in. */
export declare function mountOverlay(element: HTMLElement, target: Element | null): void;
/** @internal The modal dialog on top, in a shadow root or not: all that can be used just now. */
export declare function topModal(): HTMLElement | null;
/**
 * @internal Put something of the page's own in `modal`, above it, or back on the page. Unlike an
 * overlay it isn't closed with the dialog: whoever put it there takes it out.
 */
export declare function mountInModal(element: HTMLElement, modal: HTMLElement | null): void;
