/*#
# segmented select

This is a fairly general-purpose segmented select control.

```html
<div class="grid">
  <tosi-segmented value="yes" choices="yes, no, don't care">
    Should we?
  </tosi-segmented>

  <div>
    <b>Localized!</b><br>
    <tosi-segmented
      localized
      title="do you like?"
      choices="yes=Yes:thumbsUp, no=No:thumbsDown"
    ></tosi-segmented>
  </div>

  <tosi-segmented
    style="--segmented-direction: column; --segmented-align-items: stretch"
    choices="in a relationship, single"
    other="it's complicated..."
    placeholder="please elaborate"
    value="separated"
  >
    Relationship Status
  </tosi-segmented>

  <tosi-segmented
    multiple
    style="--segmented-direction: column; --segmented-align-items: start; --segmented-option-grid-columns: 24px 24px 100px; --segmented-input-visibility: visible;"
    choices="star=Star:star, game=Game:game, bug=Bug:bug, camera=Camera:camera"
    value="star,bug"
  >
    Pick all that apply
  </tosi-segmented>
</div>
```
```css
.preview .grid {
  --segmented-option-current-background: var(--brand-color);
  --segmented-option-current-color: var(--brand-text-color);
  padding: 16px;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}
```
```js
function logEvent(event) {
  const { target } = event
  if (target.matches('tosi-segmented')) {
    console.log((target.textContent || target.title).trim(), target.value)
  }
}
preview.addEventListener('change', logEvent, true)
```
```test
const segmented = preview.querySelectorAll('tosi-segmented')
test('segmented controls render', () => {
  expect(segmented.length).toBe(4)
})
test('first segmented has value "yes"', () => {
  expect(segmented[0].value).toBe('yes')
})
test('multiple segmented has array value', () => {
  expect(segmented[3].value).toBe('star,bug')
})
```

> Check the console to see the values being set.

## Form Integration

`<tosi-segmented>` is form-associated, meaning it works directly in native `<form>` elements:

```html
<form class="segmented-form">
  <tosi-segmented name="choice" choices="a,b,c" required></tosi-segmented>
  <button type="submit">Submit</button>
  <span class="output"></span>
</form>
```
```js
const form = preview.querySelector('.segmented-form')
form.addEventListener('submit', (e) => {
  e.preventDefault()
  const data = new FormData(form)
  form.querySelector('.output').textContent = 'Submitted: ' + data.get('choice')
})
```

## Keyboard and screen readers

It is a group of radio buttons, or of checkboxes with `multiple`, named by its `aria-label`, its
`title`, the text inside it, or its `<label>`. The radio buttons are one Tab stop and the arrow
keys choose between them, as native ones do. Checkboxes are a Tab stop each, and Space toggles.

## Properties

- `values` is an array of values (only really useful if `multiple` is set to true)

You can set `choices` programmatically to an array of `Choice` objects:

    interface Choice {
      icon?: string | IconElement
      value: string
      caption: string
    }

## Attributes

- `choices` is a string of comma-delimited options of the form `value=caption:icon`,
  where caption and icon are optional
- `multiple` allows multiple selection
- `name` the form field name (for formAssociated support)
- `other` (default '', meaning other is not allowed) is the caption for other options, allowing
  the user to input their choice. It will be reset to '' if `multiple` is set.
- `placeholder` is the placeholder displayed in the `<input>` field for **other** responses
- `localized` automatically localizes captions
- `required` marks the field as required for form validation

## Styling

Its colours follow the theme: `--tosi-input-bg` and `--tosi-text` for the options, and
`--tosi-accent` with `--tosi-accent-text` for the current one, so `createTheme` or a
[theme preset](/theme-presets/) restyles it. These CSS variables override them, and customize the
rest:

    --segmented-align-items
    --segmented-direction
    --segmented-option-color
    --segmented-option-current-background
    --segmented-option-current-color
    --segmented-option-font
    --segmented-option-gap
    --segmented-option-grid-columns
    --segmented-option-icon-color
    --segmented-option-padding
    --segmented-options-background
    --segmented-options-border-radius
    --segmented-placeholder-opacity
*/
/*{ "parent": "Form Components", "description": "<tosi-segmented> is a form-associated segmented control for choosing one value or several, with icons and labels." }*/
import { elements, varDefault, withAttributes } from 'tosijs';
import { icons } from './icon-core.js';
import { chainPressable, chainPressed, chainRadius, enablePressFeedback, chainText, } from './theme-chain.js';
import { tosiLocalized } from './localize.js';
import { splitCaptionIcon } from './caption-icon.js';
import { DELEGATES_FOCUS, accessibleName, keepNamed, setAttr } from './a11y.js';
import { isDisabled, markupValue } from './form-control.js';
const { div, slot, span, input } = elements;
/*
The colours fall back to the theme's (`--tosi-*`, which `createTheme` and the presets set), then
to the doc site's names, then to the old literals: a theme reaches the control without
`--segmented-*` variables of its own (#4683). The doc site defines `--tosi-accent` but not
`--tosi-accent-text`, hence the brand's text colour beneath it.
*/
const CURRENT_BG = varDefault.segmentedOptionCurrentBackground(varDefault.tosiAccent(varDefault.brandColor('#44a')));
const CURRENT_COLOR = varDefault.segmentedOptionCurrentColor(varDefault.tosiAccentText(varDefault.brandTextColor('#eee')));
// value=caption:icon (caption and icon are optional)
const parseChoices = (choices) => choices
    .split(',')
    .filter((c) => c.trim() !== '')
    .map((c) => {
    const [value, remains] = c.split('=').map((v) => v.trim());
    const [caption, iconName] = splitCaptionIcon(remains || value);
    return { value, icon: iconName ? icons[iconName]() : '', caption };
});
export class TosiSegmented extends withAttributes({
    direction: 'row',
    other: '',
    multiple: false,
    name: '',
    placeholder: 'Please specify…',
    localized: false,
    required: false,
    disabled: false,
}) {
    static preferredTagName = 'tosi-segmented';
    static formAssociated = true;
    _choices = [];
    #choicesString = null;
    get choices() {
        return this._choices;
    }
    set choices(v) {
        // The same string again is no change: parsing it makes new icons, which would be drawn anew.
        if (typeof v === 'string' && v === this.#choicesString)
            return;
        this.#choicesString = typeof v === 'string' ? v : null;
        this._choices = typeof v === 'string' ? parseChoices(v) : v;
        this.queueRender();
    }
    value = '';
    // Form-associated lifecycle callbacks
    formDisabledCallback() {
        this.queueRender();
    }
    formResetCallback() {
        this.value = markupValue(this);
    }
    get values() {
        return (this.value || '')
            .split(',')
            .map((v) => v.trim())
            .filter((v) => v !== '');
    }
    content = () => [
        slot(),
        div({ part: 'options' }, input({ part: 'custom', hidden: true })),
    ];
    static shadowStyleSpec = {
        // Safari doesn't carry it from the host into the shadow DOM.
        ':host, :host > *': { touchAction: 'manipulation' },
        ':host': {
            display: 'inline-flex',
            gap: varDefault.segmentedOptionGap('8px'),
            alignItems: varDefault.segmentedAlignItems('center'),
        },
        ':host, :host::part(options)': {
            flexDirection: varDefault.segmentedDirection('row'),
        },
        ':host(:disabled)': {
            pointerEvents: 'none',
            opacity: varDefault.disabledOpacity(0.6),
        },
        ':host .option': {
            display: 'inline-grid',
            alignItems: 'center',
            gap: varDefault.segmentedOptionGap('8px'),
            gridTemplateColumns: varDefault.segmentedOptionGridColumns('0px 24px 1fr'),
            padding: varDefault.segmentedOptionPadding('4px 12px'),
            font: varDefault.segmentedOptionFont('16px'),
            // The theme's press: at once, fading on release (#4739). Last: it sets background-image.
            ...chainPressable,
        },
        ':host .option:active': chainPressed,
        ':host .option:focus': {
            outline: 'none',
            boxShadow: varDefault.segmentedFocusShadow(`inset 0 0 0 2px ${CURRENT_BG}`),
            borderRadius: varDefault.segmentedOptionsBorderRadius(chainRadius(1.6)),
        },
        // Selection highlight is driven by an explicit `.current` class rather than
        // `:has(:checked)`. Firefox does not reliably re-evaluate `:has(:checked)`
        // when a descendant radio's checked state changes via interaction, leaving the
        // previously-selected segment highlighted (works in Chrome/Safari).
        ':host .option.current': {
            color: CURRENT_COLOR,
            // Not the `background` shorthand, which would clear the press layer.
            backgroundColor: CURRENT_BG,
        },
        ':host .option.current:focus': {
            boxShadow: varDefault.segmentedCurrentFocusShadow(`inset 0 0 0 2px ${CURRENT_COLOR}`),
        },
        ':host svg': {
            height: varDefault.segmentOptionIconSize('16px'),
            stroke: varDefault.segmentedOptionIconColor('currentColor'),
        },
        ':host .option.no-icon': {
            gap: 0,
            gridTemplateColumns: varDefault.segmentedOptionGridColumns('0px 1fr'),
        },
        ':host input[type="radio"], :host input[type="checkbox"]': {
            visibility: varDefault.segmentedInputVisibility('hidden'),
        },
        ':host::part(options)': {
            display: 'flex',
            borderRadius: varDefault.segmentedOptionsBorderRadius(chainRadius(1.6)),
            background: varDefault.segmentedOptionsBackground(varDefault.tosiInputBg(varDefault.inputBg('#fff'))),
            color: varDefault.segmentedOptionColor(chainText('#222')),
            overflow: 'hidden',
            alignItems: varDefault.segmentedOptionAlignItems('stretch'),
        },
        ':host::part(custom)': {
            padding: varDefault.segmentedOptionPadding('4px 12px'),
            color: CURRENT_COLOR,
            background: CURRENT_BG,
            font: varDefault.segmentedOptionFont('16px'),
            border: '0',
            outline: 'none',
        },
        ':host::part(custom)::placeholder': {
            color: CURRENT_COLOR,
            opacity: varDefault.segmentedPlaceholderOpacity(0.75),
        },
    };
    /*
    Each choice is a radio button (a checkbox, for `multiple`) to a screen reader, and says so on
    the element that takes the focus. The native inputs can't: they are hidden unless a look shows
    them, and hidden is out of the accessibility tree, so the control was read as plain text
    (#5921). They still hold the state and send the `change`.
    */
    #options() {
        return [
            ...this.parts.options.querySelectorAll('.option'),
        ];
    }
    // Reflects the selection onto each option as a `.current` class so the highlight
    // updates reliably (see note on the `.current` style rule). Derived from
    // `this.value` (the authoritative selection, matching render()'s `checked` logic),
    // NOT from re-reading each `input.checked`: on Firefox/WebKit that live read can
    // lag the native radio update at change time, leaving `.current` on the previous
    // segment while `input.checked` (and `value`) are already correct.
    syncCurrent() {
        const { values, isOtherValue, multiple } = this;
        const disabled = isDisabled(this);
        const all = this.#options();
        let tabStop;
        for (const option of all) {
            const val = option.querySelector('input')?.value ?? '';
            const current = values.includes(val) || (val === '' && isOtherValue);
            option.classList.toggle('current', current);
            option.setAttribute('aria-checked', String(current));
            if (current)
                tabStop ??= option;
        }
        // Radio buttons are one Tab stop, the chosen one, and the arrows go between them.
        // Checkboxes are a stop each.
        tabStop ??= all[0];
        for (const option of all) {
            // Disabled, none of them takes the focus: without a tabindex a <span> doesn't.
            setAttr(option, 'tabindex', disabled ? null : multiple || option === tabStop ? '0' : '-1');
        }
    }
    // Set while an arrow key makes the choice: "other" then shows its field without taking the
    // focus into it, or the arrows could never get past it. Tab goes there.
    #byArrow = false;
    handleChange = (event) => {
        const { options, custom } = this.parts;
        if (this.multiple) {
            const inputs = [
                ...options.querySelectorAll('.option input:checked'),
            ];
            this.value = inputs.map((input) => input.value).join(',');
        }
        else {
            const input = options.querySelector('.option input:checked');
            if (!input) {
                this.value = '';
            }
            else if (input.value) {
                custom.setAttribute('hidden', '');
                this.value = input.value;
            }
            else {
                custom.removeAttribute('hidden');
                // Leaving the field sends `change` too, and must not pull the focus back in.
                if (!this.#byArrow && event?.target !== custom) {
                    custom.focus();
                    custom.select();
                }
                this.value = custom.value;
            }
        }
        this.syncCurrent();
    };
    handleClick = (event) => {
        // The click made below, on its way up.
        if (event.target instanceof HTMLInputElement || isDisabled(this))
            return;
        const option = event.target.closest('.option');
        option?.querySelector('input')?.click();
    };
    handleKey = (event) => {
        // Not from the field for "other": its arrows move its caret.
        const option = event.target.closest('.option');
        if (!option || isDisabled(this))
            return;
        const all = this.#options();
        const at = all.indexOf(option);
        let to = at;
        switch (event.code) {
            case 'Space':
                option.querySelector('input')?.click();
                break;
            case 'ArrowLeft':
            case 'ArrowUp':
                to = at - 1;
                break;
            case 'ArrowRight':
            case 'ArrowDown':
                to = at + 1;
                break;
            default:
                return;
        }
        event.preventDefault();
        event.stopPropagation();
        if (to === at)
            return;
        // Radio buttons go round, and the arrow makes the choice; checkboxes stop at the ends.
        const next = this.multiple ? all[to] : all[(to + all.length) % all.length];
        if (!next)
            return;
        if (!this.multiple) {
            this.#byArrow = true;
            next.querySelector('input')?.click();
            this.#byArrow = false;
        }
        next.focus();
    };
    /*
    A click on the <label>, or beside the choices, is the platform's to answer, and it takes the
    focus to the first choice (`delegatesFocus`). The next arrow key then moved from there, and
    changed the answer. The <label>'s click arrives here as one on the element itself, after the
    focus has moved or, in WebKit, before: with the focus already inside, WebKit leaves it there.
    */
    focusChosen = (event) => {
        if (!event.isTrusted)
            return;
        const path = event.composedPath();
        if (path.some((node) => node instanceof Element && node.matches('.option, input')))
            return;
        /*
        In Firefox a click on a choice inside a <label> comes here as well, as the label's. The focus
        is right by then: on that choice, or in the field for "other".
        */
        const focused = this.shadowRoot?.activeElement;
        if (focused ? this.multiple || !focused.matches('.option') : path[0] !== this)
            return;
        this.focus();
    };
    // What a screen reader calls the group: how the page names it, else the text inside it.
    #nameGroup = () => {
        setAttr(this.parts.options, 'aria-label', accessibleName(this, this.textContent ?? ''));
    };
    attachShadow(init) {
        return super.attachShadow({ ...init, ...DELEGATES_FOCUS });
    }
    // The chosen one, where the platform would take the first.
    focus(options) {
        const chosen = this.hydrated
            ? this.#options().find((option) => option.tabIndex === 0)
            : undefined;
        if (chosen)
            chosen.focus(options);
        else
            super.focus(options);
    }
    connectedCallback() {
        super.connectedCallback();
        enablePressFeedback();
        // Parse choices from HTML attribute if present and not already set programmatically
        const choicesAttr = this.getAttribute('choices');
        if (choicesAttr && this._choices.length === 0) {
            this.#choicesString = choicesAttr;
            this._choices = parseChoices(choicesAttr);
        }
        const { options } = this.parts;
        options.addEventListener('change', this.handleChange);
        options.addEventListener('keydown', this.handleKey);
        options.addEventListener('click', this.handleClick);
        this.addEventListener('click', this.focusChosen);
        keepNamed(this, this.#nameGroup);
        if (this.other && this.multiple) {
            console.warn(this, 'is set to [other] and [multiple]; [other] will be ignored');
            this.other = '';
        }
    }
    get _choicesWithOther() {
        const options = [...this.choices];
        if (this.other && !this.multiple) {
            const [caption, icon] = splitCaptionIcon(this.other);
            options.push({
                value: '',
                caption,
                icon,
            });
        }
        return options;
    }
    get isOtherValue() {
        return Boolean(this.value === '' ||
            (this.value &&
                !this._choicesWithOther.find((choice) => choice.value === this.value)));
    }
    /** The `value` that "other" last showed. */
    #customShown = '';
    /** The choices the options now on show were built from. */
    #shown = null;
    render() {
        super.render();
        const { options, custom } = this.parts;
        const { values, isOtherValue, multiple, localized } = this;
        const type = multiple ? 'checkbox' : 'radio';
        const choices = this._choicesWithOther;
        const isChecked = (value) => values.includes(value) || (value === '' && isOtherValue);
        options.setAttribute('role', multiple ? 'group' : 'radiogroup');
        this.#nameGroup();
        setAttr(options, 'aria-disabled', isDisabled(this) ? 'true' : null);
        custom.disabled = isDisabled(this);
        setAttr(options, 'aria-required', !multiple && this.required ? 'true' : '');
        // Idempotent: rebuild the options ONLY when the choices changed; otherwise reconcile
        // `checked` in place. Re-creating them every render (previously avoided by a
        // `valueChanged` timing flag) dropped focus from the segment you just clicked and is
        // provably redundant when they already match the choices — so render is now safe to run
        // any number of times, any time.
        const shown = this.#shown;
        let focused;
        const unchanged = shown?.type === type &&
            shown.localized === localized &&
            shown.choices.length === choices.length &&
            shown.choices.every(({ value, caption, icon }, i) => value === choices[i].value &&
                caption === choices[i].caption &&
                icon === choices[i].icon);
        if (unchanged) {
            for (const option of this.#options()) {
                const input = option.querySelector('input');
                if (input.checked !== isChecked(input.value)) {
                    input.checked = isChecked(input.value);
                }
            }
        }
        else {
            this.#shown = { choices: choices.map((c) => ({ ...c })), type, localized };
            // A renamed choice is the same choice, and keeps the focus.
            focused = this.shadowRoot?.activeElement
                ?.closest('.option')
                ?.querySelector('input')?.value;
            this.#options().forEach((option) => option.remove());
            options.prepend(...choices.map((choice) => span({ class: 'option', role: type }, input({
                type,
                // Radio buttons are one choice by their name. Only the control's own is sent.
                name: this.name || this.instanceId,
                value: choice.value,
                checked: isChecked(choice.value),
                tabIndex: -1,
                // Where a look shows it, it is the option's picture, not a second control.
                inert: true,
            }), 
            // An icon's name; anything else ('🐟') is the picture itself.
            typeof choice.icon === 'string' && /^[a-z]/i.test(choice.icon)
                ? icons[choice.icon]()
                : choice.icon || { class: 'option no-icon' }, localized ? tosiLocalized(choice.caption) : span(choice.caption))));
        }
        if (this.other && !multiple) {
            custom.hidden = !isOtherValue;
            const customValue = isOtherValue ? this.value : '';
            // Not while it is being typed in: `value` follows on `change`, so a render before that
            // took back what had been typed. A `value` the app has changed since is another matter.
            if (custom.value !== customValue &&
                (this.shadowRoot?.activeElement !== custom ||
                    customValue !== this.#customShown))
                custom.value = customValue;
            this.#customShown = customValue;
            custom.placeholder = this.placeholder;
            custom.setAttribute('aria-label', this.placeholder);
        }
        else {
            custom.hidden = true;
        }
        this.syncCurrent();
        // After syncCurrent, which is what makes an option focusable.
        if (focused !== undefined) {
            this.#options()
                .find((option) => option.querySelector('input')?.value === focused)
                ?.focus();
        }
    }
}
export const tosiSegmented = TosiSegmented.elementCreator();
