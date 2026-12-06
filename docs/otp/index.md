# one-time code

`<tosi-otp>` takes a verification code: the six digits a text message brings, the code an app
shows, a PIN. It looks like a row of boxes, one per character, but it is **one real input**
underneath, with `autocomplete="one-time-code"`. That is what lets a phone fill the code for
you: iOS offers a code from Messages (and, since iOS 17, from Mail) above the keyboard, and
Android's keyboard offers one from Messages. Accepting it puts the whole code in at once. The
usual widget, a row of one-character inputs, breaks that: the whole code lands in the first box
and is cut to one character, and a screen reader announces six unlabelled fields.

```js
import { tosiOtp } from 'tosijs-ui'
import { elements } from 'tosijs'
const { div, span } = elements

const code = tosiOtp({ name: 'code' })
const status = span({ class: 'status' }, 'Type, paste, or let your phone fill it')
code.addEventListener('input', () => {
  code.error = ''
  status.textContent = `${code.value.length} of ${code.length}`
})
code.addEventListener('complete', () => {
  if (code.value === '123456') {
    status.textContent = 'Signed in'
  } else {
    // An error shows under the boxes, is read out, and selects the code to retype.
    code.error = 'That code is not right (try 123456)'
    status.textContent = ''
  }
})

preview.append(
  div(code, status),
  div(tosiOtp({ length: 4, masked: true, label: 'PIN' }), span('a masked PIN')),
  div(
    tosiOtp({ charset: 'alphanumeric', groups: '3-3', label: 'Invite code' }),
    span('letters and digits, in two groups')
  )
)
```
```css
.preview {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 16px;
}
.preview > div {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}
.preview .status,
.preview span {
  font-size: 14px;
  opacity: 0.7;
}
```
```test
const [code, pin, invite] = preview.querySelectorAll('tosi-otp')
test('one real input, set up for a phone to fill', async () => {
  await code.whenHydrated
  const input = code.shadowRoot.querySelector('input')
  expect(code.shadowRoot.querySelectorAll('input').length).toBe(1)
  expect(input.getAttribute('autocomplete')).toBe('one-time-code')
  expect(input.inputMode).toBe('numeric')
  expect(input.getAttribute('aria-label')).toBe('Verification code, 6 digits')
  expect(code.shadowRoot.querySelectorAll('.box').length).toBe(6)
})
test('a value set from code is cleaned and drawn', async () => {
  await pin.whenHydrated
  pin.value = '1a2 3'
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(pin.value).toBe('123')
  const boxes = [...pin.shadowRoot.querySelectorAll('.box')]
  expect(boxes.map((box) => box.textContent).join('')).toBe('•••')
})
test('groups draw a gap; an alphanumeric code is upper-cased', async () => {
  await invite.whenHydrated
  expect(invite.shadowRoot.querySelectorAll('.separator').length).toBe(1)
  invite.value = 'ab1c'
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(invite.value).toBe('AB1C')
})
```

## Typing, pasting and filling

- **Paste** fills every box, from whichever box has the caret. Spaces, dashes and dots
  between characters are dropped (`123 456`, `123-456`), and a code is found in a message
  (`Your code is 123456`). A code filled twice over (a known autofill bug) does not overflow.
- **Backspace** deletes the character before the caret; **Delete** deletes the one after it.
  The arrows, Home and End move, and clicking or tapping a box puts the caret there.
- **Typing over a filled box** replaces that character and moves on. Select all and type
  to start again; focusing a full field selects it, so retyping after an error is one step.
- Anything a code cannot hold (a letter in a numeric code) is ignored.

## Events and forms

`value` is the code (tosijs's `bindValue` binds it), with `input` on every edit and `change`
as the value changes. **`complete`** fires once when the last character goes in (its
`detail.value` is the code), so a form can submit itself; editing a full code does not fire
it again, and neither does a phone filling the code twice. It is form-associated: it submits
under its `name` and reports `valueMissing` (with `required`) and `tooShort` (a code part
typed).

## Attributes

- `length` (6) the number of characters
- `charset` `numeric` (the default) or `alphanumeric` (letters are upper-cased, and the
  keyboard is a text one)
- `groups` e.g. `3-3` draws a gap after the third box
- `masked` shows dots, for a PIN
- `label` the accessible name (otherwise a `<label>`'s text, or "Verification code, 6 digits")
- `error` a message shown under the boxes and read out; it marks the code invalid, shakes the
  boxes (not when the reader prefers reduced motion) and selects the code for retyping
- `invalid` marks it invalid without a message
- `disabled`, `required`, `name`
- `web-otp` also asks Chrome on Android for the code (WebOTP), which fills it with no tap at
  all, but only when the text message ends with an `@your.host #123456` line

## Styling

The boxes wear the theme (`--tosi-input-bg`, `--tosi-input-border`, `--tosi-accent`), and
these set them directly: `--tosi-otp-box-width`, `--tosi-otp-box-height`,
`--tosi-otp-font-size`, `--tosi-otp-gap`, `--tosi-otp-group-gap`, `--tosi-otp-box-bg`,
`--tosi-otp-border-color`, `--tosi-otp-active-color` and `--tosi-otp-invalid-color`.
