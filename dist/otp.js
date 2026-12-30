/*#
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
*/
/*{ "headTitle": "<tosi-otp> one-time code input — tosijs-ui", "parent": "Form Components", "description": "<tosi-otp> takes a verification code as boxes over one real input, so iOS and Android can fill it from a text or email, with paste that behaves." }*/
import { elements, varDefault, withAttributes, } from 'tosijs';
import { chainRadius, chainTransition } from './theme-chain.js';
import { DELEGATES_FOCUS, keepNamed } from './a11y.js';
const { div, input, span } = elements;
/**
 * The characters of `text` that a code of `charset` may hold: digits, or letters (upper-cased)
 * and digits. Full-width digits, which some keyboards type, count as digits.
 *
 * @example cleanCode('12-34 56') // '123456'
 * @example cleanCode('１２３') // '123'
 * @example cleanCode('ab-1c', 'alphanumeric') // 'AB1C'
 */
export function cleanCode(text, charset = 'numeric') {
    const normalized = text.normalize('NFKC');
    return charset === 'numeric'
        ? normalized.replace(/[^0-9]/g, '')
        : normalized.toUpperCase().replace(/[^A-Z0-9]/g, '');
}
/**
 * The code a piece of text holds, or `null`: the text itself with spaces, dashes and dots
 * between its characters dropped (`123 456`, `123-456`), or the one code of `length` in a
 * message (`Your code is 123456`). Two different codes in one text is no code.
 */
export function codeInText(text, length, charset = 'numeric') {
    const normalized = text.normalize('NFKC').trim();
    const whole = normalized.replace(/[\s.-]/g, '');
    const onlyCode = charset === 'numeric' ? /^[0-9]+$/ : /^[A-Za-z0-9]+$/;
    if (whole.length === length && onlyCode.test(whole)) {
        return cleanCode(whole, charset);
    }
    const runs = charset === 'numeric'
        ? (normalized.match(/[0-9](?:[ .-]?[0-9])*/g) ?? [])
        : normalized.split(/\s+/);
    let found = [
        ...new Set(runs
            .map((run) => cleanCode(run.replace(/[.-]/g, ''), charset))
            .filter((code) => code.length === length)),
    ];
    // A word of the same length is not a code: prefer what has a digit in it.
    if (found.length > 1)
        found = found.filter((code) => /[0-9]/.test(code));
    return found.length === 1 ? found[0] : null;
}
/**
 * What typing or pasting `text` over the selection `[start, end)` makes of `value`, and where
 * the caret goes. Over a collapsed caret it replaces as many characters as it brings, as
 * typing over a filled box does; the result is cut to `length`.
 */
export function insertCode(value, start, end, text, length) {
    const replaceTo = start === end ? Math.min(start + text.length, value.length) : end;
    const next = (value.slice(0, start) + text + value.slice(replaceTo)).slice(0, length);
    return { value: next, caret: Math.min(start + text.length, next.length) };
}
// What the field may hold, when a browser put something in it we did not see coming (autofill,
// an input method): a code it holds, else the characters it brought, the first `length` of
// them, so a code filled twice over keeps the first copy.
function settle(raw, previous, length, charset) {
    const code = codeInText(raw, length, charset);
    if (code)
        return code;
    const cleaned = cleanCode(raw, charset);
    if (cleaned.length <= length)
        return cleaned;
    let prefix = 0;
    while (prefix < previous.length &&
        prefix < cleaned.length &&
        previous[prefix] === cleaned[prefix])
        prefix++;
    let suffix = 0;
    while (suffix < previous.length - prefix &&
        previous[previous.length - 1 - suffix] ===
            cleaned[cleaned.length - 1 - suffix])
        suffix++;
    const brought = cleaned.slice(prefix, cleaned.length - suffix);
    return brought.length >= length
        ? brought.slice(0, length)
        : cleaned.slice(0, length);
}
const PASTED = new Set([
    'insertReplacementText',
    'insertFromPaste',
    'insertFromDrop',
    'insertFromYank',
]);
const BORDER = varDefault.tosiOtpBorderColor(varDefault.tosiInputBorder('color-mix(in srgb, currentColor 35%, transparent)'));
const ACTIVE = varDefault.tosiOtpActiveColor(varDefault.tosiInputBorderFocus(varDefault.tosiAccent('#d92270')));
const INVALID = varDefault.tosiOtpInvalidColor('#d93036');
export class TosiOtp extends withAttributes({
    length: 6,
    charset: 'numeric',
    groups: '',
    masked: false,
    label: '',
    error: '',
    invalid: false,
    disabled: false,
    required: false,
    name: '',
    webOtp: false,
}) {
    static preferredTagName = 'tosi-otp';
    static formAssociated = true;
    value = '';
    static shadowStyleSpec = {
        ':host': {
            display: 'inline-block',
            position: 'relative',
        },
        ':host [part="field"]': {
            position: 'relative',
            display: 'inline-block',
        },
        ':host [part="boxes"]': {
            display: 'flex',
            gap: varDefault.tosiOtpGap('8px'),
            pointerEvents: 'none',
        },
        ':host .box': {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxSizing: 'border-box',
            width: varDefault.tosiOtpBoxWidth('40px'),
            height: varDefault.tosiOtpBoxHeight(varDefault.tosiTouchSize('48px')),
            fontSize: varDefault.tosiOtpFontSize('24px'),
            fontVariantNumeric: 'tabular-nums',
            borderRadius: chainRadius(1.2),
            background: varDefault.tosiOtpBoxBg(varDefault.tosiInputBg('transparent')),
            boxShadow: `inset 0 0 0 1px ${BORDER}`,
            transition: chainTransition(['box-shadow'], 0.15),
        },
        ':host .box.active': {
            boxShadow: `inset 0 0 0 2px ${ACTIVE}`,
        },
        ':host .separator': {
            width: varDefault.tosiOtpGroupGap('8px'),
        },
        ':host .invalid .box': {
            boxShadow: `inset 0 0 0 1px ${INVALID}`,
        },
        ':host .invalid .box.active': {
            boxShadow: `inset 0 0 0 2px ${INVALID}`,
        },
        // The caret, in the empty box the next character goes into.
        ':host .box.caret::after': {
            content: '""',
            width: '2px',
            height: '1.1em',
            background: ACTIVE,
            animation: 'tosi-otp-blink 1s step-end infinite',
        },
        '@keyframes tosi-otp-blink': {
            '50%': { opacity: 0 },
        },
        ':host .shake': {
            animation: 'tosi-otp-shake 0.35s ease-in-out',
        },
        '@keyframes tosi-otp-shake': {
            '0%, 100%': { transform: 'translateX(0)' },
            '20%, 60%': { transform: 'translateX(-6px)' },
            '40%, 80%': { transform: 'translateX(6px)' },
        },
        '@media (prefers-reduced-motion: reduce)': {
            ':host .shake, :host .box.caret::after': { animation: 'none' },
        },
        /*
        The real input lies over the boxes and takes every tap: its text and caret are
        transparent, and the boxes draw them. Not opacity 0 or a tiny font: iOS zooms into a field
        set under 16px, and an invisible field is one some autofill skips.
        */
        ':host input': {
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            boxSizing: 'border-box',
            margin: 0,
            padding: 0,
            border: 'none',
            outline: 'none',
            boxShadow: 'none',
            background: 'transparent',
            color: 'transparent',
            caretColor: 'transparent',
            fontSize: '16px',
            cursor: 'text',
            appearance: 'none',
        },
        ':host input::selection': {
            background: 'transparent',
            color: 'transparent',
        },
        ':host input.masked': {
            '-webkit-text-security': 'disc',
        },
        ':host(:disabled) [part="field"]': {
            opacity: 0.5,
        },
        ':host [part="error"]': {
            marginTop: varDefault.tosiSpacingXs('4px'),
            fontSize: '0.875em',
            color: INVALID,
        },
        ':host [part="error"]:empty': {
            display: 'none',
        },
    };
    boxes = [];
    layout = '';
    completed = false;
    wasInvalid = false;
    focusedAtPointerDown = false;
    smsAbort;
    smsAsked = false;
    get size() {
        return Math.max(1, Math.min(12, Math.round(Number(this.length) || 6)));
    }
    // The field's text, and the boxes, drawn from it; `fireInput` for an edit we made ourselves,
    // which the browser does not announce.
    commit(next, caret, fireInput) {
        const { input } = this.parts;
        if (input.value !== next)
            input.value = next;
        // Only while focused: on an unfocused field, some Safari versions focus it to set it.
        if (this.shadowRoot?.activeElement === input) {
            input.setSelectionRange(caret, caret);
        }
        if (next !== this.value) {
            this.value = next;
            // Now, not on the next frame as tosijs would: a form that submits on `complete` sends it.
            this.internals?.setFormValue(next);
            this.validateValue();
            if (fireInput) {
                this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
            }
        }
        this.drawBoxes();
        const full = next.length === this.size;
        if (full && !this.completed) {
            this.completed = true;
            this.dispatchEvent(new CustomEvent('complete', {
                bubbles: true,
                composed: true,
                detail: { value: next },
            }));
        }
        else if (!full) {
            this.completed = false;
        }
    }
    insert(text, wholeCode) {
        const { input } = this.parts;
        const value = input.value;
        const start = input.selectionStart ?? value.length;
        const end = input.selectionEnd ?? start;
        const code = wholeCode ? codeInText(text, this.size, this.charset) : null;
        if (code) {
            this.commit(code, code.length, true);
            return;
        }
        const clean = cleanCode(text, this.charset);
        // Nothing a code can hold, such as a letter in a numeric code.
        if (!clean)
            return;
        const inserted = insertCode(value, start, end, clean, this.size);
        this.commit(inserted.value, inserted.caret, true);
    }
    handleBeforeInput = (event) => {
        const pasted = PASTED.has(event.inputType);
        if (event.inputType !== 'insertText' && !pasted)
            return;
        const text = event.data ?? event.dataTransfer?.getData('text/plain') ?? '';
        // Some browser that gives a paste no text: the input handler sorts out what it does.
        if (!text)
            return;
        event.preventDefault();
        this.insert(text, pasted || text.length > 1);
    };
    // What reaches here is what the browser did itself: a deletion, autofill, an input method.
    handleInput = () => {
        const { input } = this.parts;
        const raw = input.value;
        const next = settle(raw, String(this.value), this.size, this.charset);
        const caret = next === raw
            ? (input.selectionStart ?? next.length)
            : next.length === this.size
                ? next.length
                : Math.min(input.selectionStart ?? next.length, next.length);
        // The browser's own input event goes on out of the shadow root, after this.
        this.commit(next, caret, false);
    };
    selecting = 0;
    /*
    Select now, and again once the browser has had its say: WebKit places the caret of a field
    focused by a click on a timer of its own, after the click, which moved it to the end of the
    transparent text whatever box was tapped. Not if anything was typed in between.
    */
    select(start, end) {
        const { input } = this.parts;
        const token = ++this.selecting;
        const value = input.value;
        input.setSelectionRange(start, end);
        this.drawBoxes();
        setTimeout(() => {
            if (token !== this.selecting || input.value !== value)
                return;
            if (this.shadowRoot?.activeElement !== input)
                return;
            input.setSelectionRange(start, end);
            this.drawBoxes();
        });
    }
    handleFocus = () => {
        const { input } = this.parts;
        const length = input.value.length;
        document.addEventListener('selectionchange', this.drawBoxes);
        if (length === this.size)
            this.select(0, length);
        else
            this.select(length, length);
    };
    handleBlur = () => {
        document.removeEventListener('selectionchange', this.drawBoxes);
        this.drawBoxes();
    };
    handlePointerDown = () => {
        const { input } = this.parts;
        this.focusedAtPointerDown = this.shadowRoot?.activeElement === input;
    };
    // A tap puts the caret in the box tapped. The text is transparent, so where the browser put
    // it means nothing. The tap that focuses a full field leaves it selected, for retyping.
    handleClick = (event) => {
        const { input } = this.parts;
        const length = input.value.length;
        if (!this.focusedAtPointerDown && length === this.size) {
            this.select(0, length);
        }
        else {
            let index = this.boxes.length - 1;
            for (let i = 0; i < this.boxes.length; i++) {
                const { right } = this.boxes[i].getBoundingClientRect();
                if (event.clientX < right) {
                    index = i;
                    break;
                }
            }
            const caret = Math.min(index, length);
            this.select(caret, caret);
        }
    };
    drawBoxes = () => {
        if (!this.hydrated)
            return;
        const { input } = this.parts;
        const value = input.value;
        const focused = this.shadowRoot?.activeElement === input;
        const start = input.selectionStart ?? value.length;
        const end = input.selectionEnd ?? start;
        const collapsed = start === end;
        this.boxes.forEach((box, i) => {
            const char = value[i] ?? '';
            box.textContent = char && this.masked ? '•' : char;
            box.classList.toggle('filled', char !== '');
            box.classList.toggle('active', focused &&
                (collapsed
                    ? i === Math.min(start, this.size - 1)
                    : i >= start && i < end));
            box.classList.toggle('caret', focused && collapsed && i === start && char === '');
        });
    };
    content = () => [
        div({ part: 'field', dir: 'ltr' }, div({ part: 'boxes', ariaHidden: 'true' }), input({
            part: 'input',
            type: 'text',
            autocomplete: 'one-time-code',
            autocorrect: 'off',
            spellcheck: false,
            enterkeyhint: 'done',
            dir: 'ltr',
            onBeforeinput: this.handleBeforeInput,
            onInput: this.handleInput,
            onFocus: this.handleFocus,
            onBlur: this.handleBlur,
            onKeyup: this.drawBoxes,
            onSelect: this.drawBoxes,
            onPointerdown: this.handlePointerDown,
            onClick: this.handleClick,
        })),
        div({ part: 'error', id: 'error', ariaLive: 'polite' }),
    ];
    accessibleName() {
        const what = `${this.size} ${this.charset === 'numeric' ? 'digits' : 'characters'}`;
        const own = this.label || this.getAttribute('aria-label');
        if (own)
            return own;
        const labelled = Array.from(this.internals?.labels ?? [])
            .map((label) => label.textContent?.trim())
            .filter(Boolean)
            .join(' ');
        return labelled ? `${labelled}, ${what}` : `Verification code, ${what}`;
    }
    // tosijs's own check reads minlength and friends off the host; a code's rule is its length.
    validateValue() {
        if (!this.internals)
            return;
        const value = String(this.value ?? '');
        const anchor = this.hydrated ? this.parts.input : undefined;
        if (this.required && value === '') {
            this.internals.setValidity({ valueMissing: true }, 'Please enter the code.', anchor);
        }
        else if (value !== '' && value.length < this.size) {
            this.internals.setValidity({ tooShort: true }, `Please enter all ${this.size} characters of the code.`, anchor);
        }
        else {
            this.internals.setValidity({});
        }
    }
    // Chrome on Android fills the code itself when the text message ends with an
    // `@host #code` line. Asked once while on the page: a refusal, or the element leaving the
    // page, ends the wait, and the code is typed instead.
    listenForSms() {
        if (this.smsAsked || !('OTPCredential' in window))
            return;
        this.smsAsked = true;
        const abort = new AbortController();
        this.smsAbort = abort;
        navigator.credentials
            .get({
            otp: { transport: ['sms'] },
            signal: abort.signal,
        })
            .then((credential) => {
            const code = credential?.code;
            if (code && !abort.signal.aborted && this.hydrated) {
                this.insert(code, true);
            }
        })
            .catch(() => {
            // Aborted, refused or unsupported: the code is typed or pasted instead.
        })
            .finally(() => {
            if (this.smsAbort === abort)
                this.smsAbort = undefined;
        });
    }
    stopListeningForSms() {
        this.smsAbort?.abort();
        this.smsAbort = undefined;
    }
    attachShadow(init) {
        return super.attachShadow({ ...init, ...DELEGATES_FOCUS });
    }
    connectedCallback() {
        super.connectedCallback();
        keepNamed(this, this.#nameInput);
    }
    // Not put in `disabled`, which is its author's: enabling the fieldset would then change nothing
    // about it, and it would stay disabled for good.
    formDisabledCallback() {
        this.queueRender();
    }
    #nameInput = () => {
        this.parts.input.setAttribute('aria-label', this.accessibleName());
    };
    disconnectedCallback() {
        super.disconnectedCallback();
        this.stopListeningForSms();
        this.smsAsked = false;
        document.removeEventListener('selectionchange', this.drawBoxes);
    }
    render() {
        super.render();
        const { input, boxes, field, error } = this.parts;
        const size = this.size;
        const numeric = this.charset !== 'alphanumeric';
        const clean = cleanCode(String(this.value ?? ''), this.charset).slice(0, size);
        if (clean !== this.value) {
            this.value = clean;
            return;
        }
        /*
        No maxlength, though one-time-code fields usually carry one: WebKit cuts what a keystroke
        or a paste brings to the room maxlength leaves BEFORE the page sees it, so typing over a
        box of a full code arrived empty, and a pasted "Your code is 123456" arrived as "Your c".
        The length is held here instead.
        */
        input.inputMode = numeric ? 'numeric' : 'text';
        input.pattern = numeric ? '[0-9]*' : '[A-Za-z0-9]*';
        input.autocapitalize = numeric ? 'off' : 'characters';
        input.disabled = this.disabled || this.matches(':disabled');
        input.classList.toggle('masked', this.masked);
        this.#nameInput();
        const invalid = this.invalid || this.error !== '';
        if (invalid)
            input.setAttribute('aria-invalid', 'true');
        else
            input.removeAttribute('aria-invalid');
        error.textContent = this.error;
        if (this.error)
            input.setAttribute('aria-describedby', 'error');
        else
            input.removeAttribute('aria-describedby');
        field.classList.toggle('invalid', invalid);
        const layout = `${size}|${this.groups}`;
        if (layout !== this.layout) {
            this.layout = layout;
            const gaps = new Set();
            let at = 0;
            for (const group of this.groups.split(/[^0-9]+/).filter(Boolean)) {
                at += Number(group);
                if (at < size)
                    gaps.add(at);
            }
            this.boxes = [];
            const children = [];
            for (let i = 0; i < size; i++) {
                if (gaps.has(i))
                    children.push(span({ class: 'separator' }));
                const box = span({ class: 'box' });
                this.boxes.push(box);
                children.push(box);
            }
            boxes.replaceChildren(...children);
        }
        if (input.value !== clean)
            input.value = clean;
        this.completed = clean.length === size;
        // Turning invalid shakes the boxes and selects the code, ready to retype.
        if (invalid && !this.wasInvalid) {
            boxes.classList.remove('shake');
            void boxes.offsetWidth;
            boxes.classList.add('shake');
            boxes.addEventListener('animationend', () => boxes.classList.remove('shake'), { once: true });
            if (this.shadowRoot?.activeElement === input) {
                input.setSelectionRange(0, input.value.length);
            }
        }
        this.wasInvalid = invalid;
        this.drawBoxes();
        this.validateValue();
        if (this.webOtp)
            this.listenForSms();
        else
            this.stopListeningForSms();
    }
}
export const tosiOtp = TosiOtp.elementCreator();
