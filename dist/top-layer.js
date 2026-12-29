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
    // Without popovers (before Safari 17 and Firefox 125) it is in the dialog and works, but the
    // dialog may cut it off.
    if (typeof element.showPopover !== 'function')
        return;
    element.setAttribute('popover', 'manual');
    element.showPopover();
}
