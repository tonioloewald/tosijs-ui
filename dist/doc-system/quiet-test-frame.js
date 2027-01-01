/*
The background test runner loads each page of the docs in a hidden frame, on the page somebody is
reading. What the examples there do must not reach the reader, and three things did:

- **History.** A frame's entries are steps of the reader's Back button, so an example that pushes
  one (crud opening a record) gave them a step that moves nothing they can see.
- **Scrolling** (#5639). WebKit carries `scrollIntoView()` on into the page around a frame, hidden
  or not: 2000px, for a smooth one.
- **The keyboard** (#5639). On an iPhone a field focused by a script brings up the keyboard over
  half the page, with nobody having touched anything. `inputmode="none"` stops it, and has to be
  there before the focus: set during it, the page still moves by 40px.
*/
/** Keeps what runs in `win`, a hidden test frame, from reaching the page it is in. */
export function quietTestFrame(win) {
    const reader = win.parent;
    const { history } = win;
    // A doc test can't step back through its own pushes, then.
    history.pushState = (...entry) => history.replaceState(...entry);
    const { scrollIntoView } = win.Element.prototype;
    win.Element.prototype.scrollIntoView = function (how) {
        const { scrollX: left, scrollY: top } = reader;
        const options = typeof how === 'object' ? how : undefined;
        scrollIntoView.call(this, {
            ...(options ?? { block: how === false ? 'end' : 'start' }),
            // Not smooth: a scroll still under way can't be put back.
            behavior: 'instant',
        });
        if (reader.scrollX !== left || reader.scrollY !== top)
            reader.scrollTo({ left, top, behavior: 'instant' });
    };
    const { focus } = win.HTMLElement.prototype;
    win.HTMLElement.prototype.focus = function (options) {
        withoutKeyboard(fieldsIn(this), () => focus.call(this, options));
    };
    // A dialog focuses what is in it by itself.
    const { showModal } = win.HTMLDialogElement.prototype;
    win.HTMLDialogElement.prototype.showModal = function () {
        withoutKeyboard(typedIn(this), () => showModal.call(this));
    };
}
const TYPED_IN = 'input, textarea, [contenteditable]';
const typedIn = (root) => [
    ...root.querySelectorAll(TYPED_IN),
];
/** The fields that may have the focus once `el` has been given it. */
const fieldsIn = (el) => el.matches(TYPED_IN)
    ? [el]
    : el.shadowRoot?.delegatesFocus
        ? typedIn(el.shadowRoot)
        : [];
function withoutKeyboard(fields, act) {
    const quieted = fields
        .filter((field) => !field.matches(':focus'))
        .map((field) => {
        const own = field.getAttribute('inputmode');
        field.setAttribute('inputmode', 'none');
        const putBack = () => {
            if (own === null)
                field.removeAttribute('inputmode');
            else
                field.setAttribute('inputmode', own);
        };
        return { field, putBack };
    });
    act();
    for (const { field, putBack } of quieted) {
        if (field.matches(':focus'))
            field.addEventListener('blur', putBack, { once: true });
        else
            putBack();
    }
}
