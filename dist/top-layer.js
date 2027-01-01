/*
Where to put something that is drawn over the page: a menu, a tooltip, the sheet a drag is tracked
on. On <body>, except when what it is for is itself over the page, in a modal dialog say. The
browser draws those above everything in the page whatever its z-index, and a modal dialog also
makes everything outside itself dead to the pointer and the keyboard. So a select in a modal
<tosi-dialog> opened its list behind the dialog, where nothing could reach it (#4357).

An overlay for something in there goes in there too, and is then shown as a popover, which puts it
above the dialog and keeps the dialog's `overflow` from cutting it off.
*/
// One at a time: a browser that doesn't know one of these throws for a list that has it.
const ABOVE_THE_PAGE = ['dialog:modal', ':popover-open', ':fullscreen'];
const matches = (element, selector) => {
    try {
        return element.matches(selector);
    }
    catch {
        return false;
    }
};
const isAboveThePage = (element) => ABOVE_THE_PAGE.some((selector) => matches(element, selector));
// What is raised, and over what.
const raised = new Map();
function placeFor(target) {
    const page = { parent: document.body };
    // The last element of the page itself that is slotted into a component around `target`.
    let slotted = null;
    let node = target;
    while (node) {
        if (node instanceof Element) {
            // A submenu is popped from an overlay of ours, and goes beside it, not in it.
            if (!raised.has(node) && isAboveThePage(node)) {
                // The whole page, full screen, is still the page.
                if (node === document.documentElement)
                    return page;
                if (node.getRootNode() === document)
                    return { parent: node, over: node };
                if (slotted?.parentElement)
                    return {
                        parent: slotted.parentElement,
                        slot: slotted.slot,
                        over: node,
                    };
                // All of it in a shadow root, where the page's styles, and ours with them, don't reach.
                return page;
            }
            if (node.assignedSlot) {
                if (node.getRootNode() === document)
                    slotted = node;
                node = node.assignedSlot;
                continue;
            }
        }
        node = node.parentNode ?? node.host ?? null;
    }
    return page;
}
const watched = new WeakSet();
// Closed with something still open in it: that goes too, or it would be back when it is reopened.
function closeWith(over) {
    if (watched.has(over))
        return;
    watched.add(over);
    const closed = () => {
        if (isAboveThePage(over))
            return;
        for (const [element, host] of [...raised]) {
            if (host !== over)
                continue;
            raised.delete(element);
            element.remove();
        }
    };
    over.addEventListener('close', closed);
    over.addEventListener('toggle', closed);
}
/** @internal Put an overlay on the page, above whatever `target` is in. */
export function mountOverlay(element, target) {
    for (const other of [...raised.keys()])
        if (!other.isConnected)
            raised.delete(other);
    raised.delete(element);
    const { parent, slot, over } = placeFor(target);
    element.removeAttribute('popover');
    if (slot)
        element.slot = slot;
    else
        element.removeAttribute('slot');
    parent.append(element);
    if (!over)
        return;
    raised.set(element, over);
    closeWith(over);
    raise(element);
}
// Without popovers (before Safari 17 and Firefox 125) it is in the dialog and works, but the
// dialog may cut it off.
function raise(element) {
    if (typeof element.showPopover !== 'function')
        return;
    element.setAttribute('popover', 'manual');
    element.showPopover();
}
/**
 * @internal What the page is behind just now, in a shadow root or not: the modal dialog on top, or
 * the element that is full screen. Nothing outside it can be pressed.
 */
export function inFront() {
    // Nothing says which came last, but only that one can be hit, and it or its backdrop covers the
    // window: whatever is in the middle is in it.
    // (Of the document's own window: a test's DOM may have no such globals.)
    const { innerWidth = 0, innerHeight = 0 } = document.defaultView ?? {};
    let hit = null;
    let root = document;
    while (typeof root?.elementFromPoint === 'function') {
        const deeper = root.elementFromPoint(innerWidth / 2, innerHeight / 2);
        if (deeper?.getRootNode() !== root)
            break;
        hit = deeper;
        root = deeper.shadowRoot;
    }
    let node = hit;
    while (node) {
        // The whole page, full screen, is still the page.
        if (node === document.documentElement)
            break;
        if (node instanceof Element &&
            (matches(node, 'dialog:modal') || matches(node, ':fullscreen')))
            return node;
        node =
            (node instanceof Element && node.assignedSlot) ||
                (node.parentNode ?? node.host ?? null);
    }
    // One that lets the pointer through.
    const modals = [...document.querySelectorAll('dialog')].filter((dialog) => matches(dialog, 'dialog:modal'));
    if (modals.length)
        return modals.at(-1);
    const full = document.fullscreenElement;
    return full && full !== document.documentElement ? full : null;
}
/**
 * @internal Put something of the page's own in `front` (see `inFront`), above it, or back on the
 * page. Unlike an overlay it isn't closed with a dialog: whoever put it there takes it out.
 */
export function mountInFront(element, front) {
    element.removeAttribute('popover');
    (front ?? document.body).append(element);
    if (!front)
        return;
    raise(element);
    if (element.getClientRects().length)
        return;
    // A video full screen shows nothing that is put in it, nor does a canvas in Safari. Above it from
    // the page, this can be read but not pressed (#6240).
    document.body.append(element);
    raise(element);
}
