/*
A field that selects its contents when it gains focus, so a tap or a click lets you type over
the value (#5638). iOS draws no arrows on a number field, so retyping is how a phone changes a
length.

`select()` in the focus handler alone is undone by the click that gave the focus: its mouseup
places the caret. So a press that lands on a field without focus marks it, and that press's
mouseup is cancelled. A press on a field that already has focus is left alone, so a second
click still places the caret.
*/
export function selectOnFocus(root, selector = 'input[type="number"]') {
    let pressed = null;
    const field = (event) => {
        const target = event.target;
        return target instanceof HTMLInputElement && target.matches(selector)
            ? target
            : null;
    };
    root.addEventListener('pointerdown', (event) => {
        const target = field(event);
        const holder = target?.getRootNode();
        pressed = target && holder?.activeElement !== target ? target : null;
    });
    root.addEventListener('focusin', (event) => {
        field(event)?.select();
    });
    root.addEventListener('mouseup', (event) => {
        if (pressed && event.target === pressed)
            event.preventDefault();
        pressed = null;
    });
}
