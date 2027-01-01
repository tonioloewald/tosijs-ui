/** @internal Put an overlay on the page, above whatever `target` is in. */
export declare function mountOverlay(element: HTMLElement, target: Element | null): void;
/**
 * @internal What the page is behind just now, in a shadow root or not: the modal dialog on top, or
 * the element that is full screen. Nothing outside it can be pressed.
 */
export declare function inFront(): Element | null;
/**
 * @internal Put something of the page's own in `front` (see `inFront`), above it, or back on the
 * page. Unlike an overlay it isn't closed with a dialog: whoever put it there takes it out.
 */
export declare function mountInFront(element: HTMLElement, front: Element | null): void;
