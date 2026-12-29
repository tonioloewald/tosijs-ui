/*
What a keydown is about, for keyboard shortcuts: which key it was, and whether it is a shortcut at
all or somebody typing. Shared by the menu's shortcuts, <tosi-select>'s and <tosi-palette>'s (#4358).
*/

/** What of a `KeyboardEvent` is read here. */
interface Keydown {
  key?: string
  code?: string
  ctrlKey?: boolean
  metaKey?: boolean
  altKey?: boolean
  shiftKey?: boolean
}

/** @internal */
export const isMac = (): boolean =>
  typeof navigator !== 'undefined' &&
  /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent)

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
]

/** @internal Is this something people type in? */
export const isTextEntry = (el: unknown): boolean =>
  el instanceof HTMLTextAreaElement ||
  (el instanceof HTMLInputElement && !NOT_TYPED_INTO.includes(el.type)) ||
  (el instanceof HTMLElement && el.isContentEditable)

// A key that makes a character, `Dead` being half of one (Option+E, for é).
const makesCharacter = (key: string): boolean =>
  key === 'Dead' || [...key].length === 1

/*
Is this keydown a character on its way into a field? Then it is no shortcut: a menu item with the
shortcut `x` took every x typed on the page.

On a Mac, Option types characters too (Option+L is @ on a German keyboard). Elsewhere that is
AltGr's work, which some browsers report as Ctrl and Alt both held.
*/
/** @internal */
export function isTyping(event: Keydown, mac = isMac()): boolean {
  const { key, ctrlKey, metaKey, altKey } = event
  if (!key || !makesCharacter(key)) return false
  const { composedPath, target, getModifierState } =
    event as Partial<KeyboardEvent>
  if (!isTextEntry(composedPath?.call(event)[0] ?? target)) return false
  if (!ctrlKey && !metaKey) return mac || !altKey
  return (
    !/^[a-z0-9]$/i.test(key) &&
    getModifierState?.call(event, 'AltGraph') === true
  )
}

/*
A modifier can change the character so that it no longer says which key it was: Option+X is ≈ on a
Mac, and Shift+1 is !, so `⌥X` and `⌘⇧1` never matched. `code` says where the key is on a US
keyboard. That is right for the digits nearly everywhere, and for the letters of keyboards that
make other letters (Greek, Cyrillic), but not where the Latin letters are elsewhere. So a letter
goes by its place only when what it made isn't in ASCII: on a Dvorak keyboard ⌘, is on the W.
*/
function keyByPlace(event: Keydown): string | undefined {
  const { key = '', code = '', ctrlKey, metaKey, altKey, shiftKey } = event
  if (!makesCharacter(key)) return undefined
  const letter = /^Key([A-Z])$/.exec(code)?.[1]
  if (letter)
    return (ctrlKey || metaKey || altKey) && (key === 'Dead' || key > '\x7f')
      ? letter.toLowerCase()
      : undefined
  return altKey || shiftKey ? /^Digit(\d)$/.exec(code)?.[1] : undefined
}

/** @internal Is it this key, by the name a shortcut gives it, in lower case? */
export function isKey(event: Keydown, name: string): boolean {
  // Chrome's autofill sends a keydown with no key.
  const key = event.key?.toLowerCase()
  if (!key || !name) return false
  return (
    key === name ||
    (key === ' ' && name === 'space') ||
    (keyByPlace(event) === name && !isTyping(event))
  )
}

if (import.meta.inlineTest) {
  const { test, expect } = import.meta.inlineTest

  const from = (el: Element, init: KeyboardEventInit) => {
    let seen: Event | undefined
    el.addEventListener('keydown', (event) => (seen = event), { once: true })
    el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, ...init }))
    return seen as KeyboardEvent
  }

  test('a modifier that changes the character does not hide the key', () => {
    expect(isKey({ key: '≈', code: 'KeyX', altKey: true }, 'x')).toBe(true)
    expect(isKey({ key: 'Dead', code: 'KeyE', altKey: true }, 'e')).toBe(true)
    expect(
      isKey({ key: '!', code: 'Digit1', metaKey: true, shiftKey: true }, '1')
    ).toBe(true)
    // A Russian keyboard's С is where C is.
    expect(isKey({ key: 'с', code: 'KeyC', ctrlKey: true }, 'c')).toBe(true)
  })

  test('the character is what counts when it is one a shortcut could name', () => {
    // Dvorak: the comma is on the W.
    const comma = { key: ',', code: 'KeyW', metaKey: true }
    expect(isKey(comma, ',')).toBe(true)
    expect(isKey(comma, 'w')).toBe(false)
    // A French keyboard's minus is on the 6, and ⌘- is not ⌘6.
    expect(isKey({ key: '-', code: 'Digit6', metaKey: true }, '6')).toBe(false)
    // Nothing held: typing, in any alphabet.
    expect(isKey({ key: 'с', code: 'KeyC' }, 'c')).toBe(false)
  })

  test('a keydown with no key is no key, and an input method’s is not a letter', () => {
    expect(isKey({}, 'x')).toBe(false)
    expect(isKey({}, '')).toBe(false)
    expect(isKey({ key: 'Process', code: 'KeyX', ctrlKey: true }, 'x')).toBe(
      false
    )
  })

  test('a character on its way into a field is typing', () => {
    const field = document.createElement('input')
    const page = document.createElement('div')
    document.body.append(field, page)
    const x = { key: 'x', code: 'KeyX' }
    expect(isTyping(from(field, x))).toBe(true)
    expect(isTyping(from(field, { ...x, key: 'X', shiftKey: true }))).toBe(true)
    expect(isTyping(from(page, x))).toBe(false)
    expect(isTyping(from(field, { ...x, metaKey: true }))).toBe(false)
    expect(isTyping(from(field, { ...x, ctrlKey: true }))).toBe(false)
    for (const key of ['Escape', 'Enter', 'F2', 'Delete'])
      expect(isTyping(from(field, { key })), key).toBe(false)
    field.type = 'checkbox'
    expect(isTyping(from(field, x))).toBe(false)
    field.remove()
    page.remove()
  })

  test('Option types on a Mac, and Alt does not elsewhere', () => {
    const field = document.createElement('textarea')
    document.body.append(field)
    const at = from(field, { key: '@', code: 'KeyL', altKey: true })
    expect(isTyping(at, true)).toBe(true)
    const alt = from(field, { key: 'l', code: 'KeyL', altKey: true })
    expect(isTyping(alt, false)).toBe(false)
    field.remove()
  })
}
