/*
What a keydown is about, for keyboard shortcuts: which key it was, and whether it is a shortcut at
all or somebody typing. Shared by the menu's shortcuts, <tosi-select>'s and <tosi-palette>'s (#4358).
*/
/** @internal */
export const isMac = () => typeof navigator !== 'undefined' &&
    /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);
const NOT_TYPED_INTO = [
    'button',
    'checkbox',
    'radio',
    'submit',
    'reset',
    'image',
    'file',
    'color',
    'range',
];
/** @internal Is this something people type in? */
export const isTextEntry = (el) => el instanceof HTMLTextAreaElement ||
    (el instanceof HTMLInputElement && !NOT_TYPED_INTO.includes(el.type)) ||
    (el instanceof HTMLElement && el.isContentEditable);
// A key that makes a character, `Dead` being half of one (Option+E, for é).
const makesCharacter = (key) => key === 'Dead' || [...key].length === 1;
/*
Is this keydown a character on its way into a field? Then it is no shortcut: a menu item with the
shortcut `x` took every x typed on the page.

On a Mac, Option types characters too (Option+L is @ on a German keyboard). Elsewhere that is
AltGr's work, which some browsers report as Ctrl and Alt both held.
*/
/** @internal */
export function isTyping(event, mac = isMac()) {
    const { key, ctrlKey, metaKey, altKey } = event;
    if (!key || !makesCharacter(key))
        return false;
    const { composedPath, target, getModifierState } = event;
    if (!isTextEntry(composedPath?.call(event)[0] ?? target))
        return false;
    if (!ctrlKey && !metaKey)
        return mac || !altKey;
    return (!/^[a-z0-9]$/i.test(key) &&
        getModifierState?.call(event, 'AltGraph') === true);
}
/*
A modifier can change the character so that it no longer says which key it was: Option+X is ≈ on a
Mac, and Shift+1 is !, so `⌥X` and `⌘⇧1` never matched. `code` says where the key is on a US
keyboard. That is right for the digits nearly everywhere, and for the letters of keyboards that
make other letters (Greek, Cyrillic), but not where the Latin letters are elsewhere. So a letter
goes by its place only when what it made isn't in ASCII: on a Dvorak keyboard ⌘, is on the W.
*/
function keyByPlace(event) {
    const { key = '', code = '', ctrlKey, metaKey, altKey, shiftKey } = event;
    if (!makesCharacter(key))
        return undefined;
    const letter = /^Key([A-Z])$/.exec(code)?.[1];
    if (letter)
        return (ctrlKey || metaKey || altKey) && (key === 'Dead' || key > '\x7f')
            ? letter.toLowerCase()
            : undefined;
    return altKey || shiftKey ? /^Digit(\d)$/.exec(code)?.[1] : undefined;
}
/** @internal Is it this key, by the name a shortcut gives it, in lower case? */
export function isKey(event, name) {
    // Chrome's autofill sends a keydown with no key.
    const key = event.key?.toLowerCase();
    if (!key || !name)
        return false;
    return (key === name ||
        (key === ' ' && name === 'space') ||
        (keyByPlace(event) === name && !isTyping(event)));
}

























































