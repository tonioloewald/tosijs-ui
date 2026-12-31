/*#
# forms

`<tosi-form>` and `<tosi-field>` can be used to quickly create forms complete with
[client-side validation](https://developer.mozilla.org/en-US/docs/Learn/Forms/Form_validation#built-in_form_validation_examples).

```js
const form = preview.querySelector('tosi-form')
preview.querySelector('.submit').addEventListener('click', form.submit)
```
```html
<tosi-form value='{"formInitializer": "initial value from form"}'>
  <h3 slot="header">Example Form Header</h3>
  <tosi-field caption="Required field" key="required"></tosi-field>
  <tosi-field optional key="optional"><i>Optional</i> Field</tosi-field>
  <tosi-field key="text" type="text" placeholder="type it in here">Tell us a long story</tosi-field>
  <tosi-field caption="Zip Code" placeholder="12345 or 12345-6789" key="zipcode" pattern="\d{5}(-\d{4})?"></tosi-field>
  <tosi-field caption="Date" key="date" type="date"></tosi-field>
  <tosi-field caption="Number" key="number" type="number"></tosi-field>
  <tosi-field caption="Range" key="range" type="range" min="0" max="10"></tosi-field>
  <tosi-field key="boolean" type="checkbox">😃 <b>Agreed?!</b></tosi-field>
  <tosi-field key="color" type="color" value="pink">
    favorite color
  </tosi-field>
  <tosi-field key="select">
    Custom Field
    <select slot="input">
      <option>This</option>
      <option>That</option>
      <option>The Other</option>
    </select>
  </tosi-field>
  <tosi-field key="tags">
    Tag List
    <tosi-tag-list editable slot="input" available-tags="pick me,no pick me"></tosi-tag-list>
  </tosi-field>
  <tosi-field key="rating">
    Rate this form!
    <tosi-rating slot="input"></tosi-rating>
  </tosi-field>
  <tosi-field key="like">
    Do you like it?
    <tosi-segmented
      choices="yes=Yes:thumbsUp,no=No:thumbsDown"
      slot="input"
    ></tosi-segmented>
  </tosi-field>
  <tosi-field key="relationship">
    Relationship Status
    <tosi-segmented
      style="--segmented-direction: column; --segmented-align-items: stretch"
      choices="couple=In a relationship,single=Single"
      other="It's complicated…"
      slot="input"
    ></tosi-segmented>
  </tosi-field>
  <tosi-field key="amount" fixed-precision="2" type="number" prefix="$" suffix="(USD)">
    What's it worth?
  </tosi-field>
  <tosi-field key="valueInitializer" value="initial value from field">
    Initialized by field
  </tosi-field>
  <tosi-field key="formInitializer">
    Initialized by form
  </tosi-field>
  <button slot="footer" class="submit">Submit</button>
</tosi-form>
```
```css
.preview tosi-form {
  height: 100%;
}

.preview ::part(header), .preview ::part(footer) {
  background: var(--inset-bg);
  justify-content: center;
  padding: calc(var(--spacing) * 0.5) var(--spacing);
}

.preview h3, .preview h4 {
  margin: 0;
  padding: 0;
}

.preview ::part(content) {
  padding: var(--spacing);
  gap: var(--spacing);
  background: var(--background);
}

.preview tosi-field label {
  display: grid;
  grid-template-columns: 180px auto 100px;
  gap: var(--spacing);
}

.preview tosi-field label [part="caption"] {
  text-align: right;
}

.preview tosi-field label:has(:invalid:required)::after {
  content: '* required'
}

@media (max-width: 500px) {
  .preview tosi-field label [part="caption"] {
    text-align: left;
  }

  .preview tosi-field label {
    display: flex;
    flex-direction: column;
    position: relative;
    align-items: stretch;
    gap: calc(var(--spacing) * 0.5);
  }

  .preview tosi-field label:has(:invalid:required)::after {
    position: absolute;
    top: 0;
    right: 0;
    content: '*'
  }

  .preview tosi-field[type="checkbox"] label {
    flex-direction: row;
  }
}

.preview tosi-field :invalid {
  box-shadow: inset 0 0 0 2px #F008;
}
```

## `<tosi-form>`

`<tosi-form>` prevents the default form behavior when a `submit` event is triggered and instead validates the
form contents (generating feedback if desired) and calls its `submitCallback(value: {[key: string]: any}, isValid: boolean): void`
method.

`<tosi-form>` offers a `fields` proxy that allows values stored in the form to be updated. Any changes will trigger a `change`
event on the `<tosi-form>` (in addition to any events fired by form fields).

`<tosi-form>` instances have `value` and `isValid` properties you can access any time. Note that `isValid` is computed
and triggers form validation.

`<tosi-form>` has `header` and `footer` `<slot>`s in addition to default `<slot>`, which is tucked inside a `<form>` element.

## `<tosi-field>`

`<tosi-field>` is a simple web-component with no shadowDOM that combines an `<input>` field wrapped with a `<label>`. The
content of the custom-element becomes the caption, or you can simply set the `caption` attribute.

You can replace the default `<input>` field by adding an element to the slot `input` (it's a `tosiSlot`) whereupon
the `value` of that element will be used instead of the built-in `<input>`. (The `<input>` is retained and
is used to drive form-validation.) A form control needs no `slot="input"`, and nor does anything else in a field that
has a `caption` attribute.

`<tosi-field>` supports the following attributes:

- `caption` labels the field
- `key` determines the form property the field will populate
- `type` determines the data-type: '' | 'checkbox' | 'number' | 'range' | 'date' | 'text' | 'color'
- `optional` turns off the `required` attribute (fields are required by default)
- `pattern` is an (optional) regex pattern
- `placeholder` is an (optional) placeholder

The `text` type populates the `input` slot with a `<textarea>` element.

The `color` type populates the `input` slot with a `<tosi-color>` element (and thus supports colors with alpha values).

<tosi-css-var-editor element-selector="tosi-field" target-selector=".preview"></tosi-css-var-editor>

## Native Form Integration

The following components support native form integration via `formAssociated`:

- `<tosi-rating>` - star ratings
- `<tosi-select>` - custom select dropdowns
- `<tosi-segmented>` - segmented button groups
- `<tosi-tag-list>` - tag selection lists

These components can be used directly in a standard `<form>` element with full support for:
- Form submission (values included in FormData)
- Form reset
- Required field validation
- The `:invalid` and `:valid` CSS pseudo-classes

```html
<form id="native-form" class="native-form">
  <label>
    <span>Rate our service (required):</span>
    <tosi-rating name="rating" required min="1"></tosi-rating>
  </label>

  <label>
    <span>Select your country:</span>
    <tosi-select name="country" required placeholder="-- Select --"
      options="us=United States:flag,uk=United Kingdom:flag,ca=Canada:flag,au=Australia:flag"
    ></tosi-select>
  </label>

  <label>
    <span>Subscription tier:</span>
    <tosi-segmented
      name="tier"
      required
      choices="free=Free,pro=Pro:star,enterprise=Enterprise:tosi"
    ></tosi-segmented>
  </label>

  <label>
    <span>Interests (select at least one):</span>
    <tosi-tag-list
      name="interests"
      required
      editable
      available-tags="Technology,Sports,Music,Art,Travel,Food"
    ></tosi-tag-list>
  </label>

  <div class="buttons">
    <button type="submit">Submit</button>
    <button type="reset">Reset</button>
  </div>
</form>
```
```css
.preview .native-form {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 16px;
  overflow: auto;
  height: 100%;
}

.preview .native-form label {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.preview .native-form .buttons {
  display: flex;
  gap: 8px;
}

.preview .native-form :is(tosi-rating, tosi-select, tosi-segmented, tosi-tag-list):invalid {
  outline: 2px solid #f008;
  outline-offset: 2px;
}

.preview .native-form :is(tosi-rating, tosi-select, tosi-segmented, tosi-tag-list):valid {
  outline: 2px solid #0a08;
  outline-offset: 2px;
}
```
```js
import { TosiDialog } from 'tosijs-ui'
const form = preview.querySelector('#native-form')

form.addEventListener('submit', (e) => {
  e.preventDefault()
  const formData = new FormData(form)
  const data = Object.fromEntries(formData.entries())
  TosiDialog.alert(JSON.stringify(data, null, 2), 'Form Submitted')
})

form.addEventListener('reset', () => {
  TosiDialog.alert('Form has been reset', 'Reset')
})
```

### Disabled while it is sent

Put the controls in a `<fieldset>`, and disabling that disables all of them, as it does the browser's
own. Enabling it brings each back as it was. A reset goes back to the values in the markup.

```html
<form class="booking">
  <fieldset>
    <legend>Book a table</legend>
    <label>Where <tosi-select name="where" options="Inside,Terrace" value="Inside"></tosi-select></label>
    <label>Guests <tosi-segmented name="people" choices="2,4,6" value="2"></tosi-segmented></label>
    <label>Occasion <tosi-tag-list name="tags" editable available-tags="birthday,quiet,dog" value="quiet"></tosi-tag-list></label>
    <label>Last visit <tosi-rating name="rating" value="4"></tosi-rating></label>
    <div class="send">
      <button>Book</button>
      <button type="reset">Reset</button>
      <output>Not sent yet</output>
    </div>
  </fieldset>
</form>
```
```js
const form = preview.querySelector('form')
const fieldset = form.querySelector('fieldset')
const sent = form.querySelector('output')

form.addEventListener('submit', async (event) => {
  event.preventDefault()
  const values = [...new FormData(form)]
  fieldset.disabled = true
  sent.textContent = 'Sending…'
  await new Promise((resolve) => setTimeout(resolve, 2000))
  sent.textContent = `Sent ${values.map(([, value]) => value).join(', ')}`
  fieldset.disabled = false
})
```
```css
.booking fieldset {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  margin: 0;
  padding: 8px 12px 12px;
  border: 1px solid #8888;
  border-radius: 8px;
}
.booking label {
  display: grid;
  grid-template-columns: 5em 1fr;
  align-items: center;
  justify-items: start;
  gap: 12px;
}
.booking .send {
  display: flex;
  align-items: center;
  gap: 12px;
}
```

## Using formAssociated Components with tosi-form

While the formAssociated components work with native `<form>` elements, using them with `<tosi-form>`
provides additional benefits:

- **No submit prevention boilerplate** - `tosi-form` automatically prevents the default form submission
- **JSON state management** - Initialize and access form state as a JavaScript object via `value` and `fields`
- **Validation feedback** - Built-in `isValid` property and `submitCallback` with validation status
- **Change events** - Unified change events on the form element

Since these components now support `formAssociated`, they participate directly in form submission
and validation without needing the hidden input workaround that `tosi-field` uses.

```html
<tosi-form id="tosi-form" value='{"rating": 3, "tier": "pro"}'>
  <h4 slot="header">tosi-form with formAssociated Components</h4>

  <label class="form-row">
    <span>Service Rating:</span>
    <tosi-rating name="rating" required min="1"></tosi-rating>
  </label>

  <label class="form-row">
    <span>Country:</span>
    <tosi-select name="country" required placeholder="-- Select --"
      options="us=United States:flag,uk=United Kingdom:flag,ca=Canada:flag"
    ></tosi-select>
  </label>

  <label class="form-row">
    <span>Subscription:</span>
    <tosi-segmented
      name="tier"
      required
      choices="free=Free,pro=Pro:star,enterprise=Enterprise:tosi"
    ></tosi-segmented>
  </label>

  <label class="form-row">
    <span>Interests:</span>
    <tosi-tag-list
      name="interests"
      required
      editable
      available-tags="Tech,Sports,Music,Art"
    ></tosi-tag-list>
  </label>

  <div slot="footer" style="display: flex; gap: 8px;">
    <button class="submit-btn">Submit</button>
    <button class="reset-btn">Reset</button>
    <button class="set-values-btn">Set Values</button>
  </div>
</tosi-form>
```
```css
.preview #tosi-form {
  height: auto;
}

.preview #tosi-form .form-row {
  display: grid;
  grid-template-columns: 120px 1fr;
  gap: 8px;
  align-items: center;
}

.preview #tosi-form .form-row > span {
  text-align: right;
}

.preview #tosi-form ::part(content) {
  padding: 16px;
  gap: 12px;
}

.preview #tosi-form ::part(header) {
  padding: 8px 16px;
}

.preview #tosi-form ::part(footer) {
  padding: 8px 16px;
}

.preview #tosi-form :is(tosi-rating, tosi-select, tosi-segmented, tosi-tag-list):invalid {
  outline: 2px solid #f008;
  outline-offset: 2px;
}

.preview #tosi-form :is(tosi-rating, tosi-select, tosi-segmented, tosi-tag-list):valid {
  outline: 2px solid #0a08;
  outline-offset: 2px;
}
```
```js
import { TosiDialog } from 'tosijs-ui'
const tosiForm = preview.querySelector('#tosi-form')

// Set up submit callback
tosiForm.submitCallback = (value, isValid) => {
  const title = isValid ? 'Form Submitted (Valid)' : 'Form Submitted (Invalid)'
  TosiDialog.alert(JSON.stringify(value, null, 2), title)
}

preview.querySelector('.submit-btn').addEventListener('click', () => {
  tosiForm.submit()
})

preview.querySelector('.reset-btn').addEventListener('click', () => {
  tosiForm.value = {}
  tosiForm.querySelectorAll('tosi-rating, tosi-select, tosi-segmented, tosi-tag-list').forEach(el => {
    el.value = el.tagName === 'TOSI-TAG-LIST' ? [] : null
  })
  TosiDialog.alert('Form has been reset', 'Reset')
})

preview.querySelector('.set-values-btn').addEventListener('click', () => {
  // Demonstrate programmatic value setting
  const rating = tosiForm.querySelector('tosi-rating')
  const select = tosiForm.querySelector('tosi-select')
  const segmented = tosiForm.querySelector('tosi-segmented')
  const tagList = tosiForm.querySelector('tosi-tag-list')

  rating.value = 5
  select.value = 'uk'
  segmented.value = 'enterprise'
  tagList.value = ['Tech', 'Music']

  TosiDialog.alert('Values set programmatically:\n\nRating: 5\nCountry: uk\nTier: enterprise\nInterests: Tech, Music', 'Values Set')
})
```
*/
/*{ "headTitle": "<tosi-form> forms with native validation — tosijs-ui", "parent": "Form Components", "description": "<tosi-form> and <tosi-field> build forms with native client-side validation and a submit callback that receives the form's values." }*/
import { Component as XinComponent, elements, varDefault, withAttributes, } from 'tosijs';
import { colorInput } from './color-input.js';
const { form, slot, tosiSlot, label, input, span } = elements;
function attr(element, name, value) {
    if (value !== '' && value !== false) {
        element.setAttribute(name, value);
    }
    else {
        element.removeAttribute(name);
    }
}
function getInputValue(input) {
    switch (input.type) {
        case 'checkbox':
            return input.checked;
        case 'radio': {
            const picked = input.parentElement?.querySelector(`input[type="radio"][name="${input.name}"]:checked`);
            return picked ? picked.value : null;
        }
        case 'range':
        case 'number':
            return Number(input.value);
        default:
            return Array.isArray(input.value) && input.value.length === 0
                ? null
                : input.value;
    }
}
// Idempotent: write only when the value actually differs. Blindly re-assigning
// `input.value` (even the same string) moves the caret / drops the selection of a
// field being edited, so render must not do it as redundant work — and it lets
// render run any number of times without side-effects.
function setElementValue(input, value) {
    if (!(input instanceof HTMLElement)) {
        // do nothing
    }
    else if (input instanceof HTMLInputElement) {
        switch (input.type) {
            case 'checkbox':
                if (input.checked !== Boolean(value))
                    input.checked = value;
                break;
            case 'radio': {
                const checked = value === input.value;
                if (input.checked !== checked)
                    input.checked = checked;
                break;
            }
            default: {
                const v = String(value || '');
                if (input.value !== v)
                    input.value = v;
            }
        }
    }
    else if (value != null || input.value != null) {
        const v = String(value || '');
        if (input.value !== v)
            input.value = v;
    }
}
/** Whether some content of a field is the control it labels, not words of its caption. */
const isFieldControl = (node) => node instanceof Element &&
    (node.slot === 'input' ||
        !!node.constructor.formAssociated ||
        // Not defined yet, so it can't say: a control, as it has always been taken for.
        node.matches(':not(:defined), input, select, textarea') ||
        node.querySelector('input, select, textarea') !== null);
export class TosiField extends withAttributes({
    caption: '',
    key: '',
    type: '',
    optional: false,
    pattern: '',
    placeholder: '',
    min: '',
    max: '',
    step: '',
    fixedPrecision: -1,
    prefix: '',
    suffix: '',
}) {
    static preferredTagName = 'tosi-field';
    static lightStyleSpec = {
        ':host [part="field"]': {
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            gap: varDefault.prefixSuffixGap('8px'),
        },
        ':host [part="field"][prefix]::before': {
            content: 'attr(prefix)',
        },
        ':host [part="field"][suffix]::after': {
            content: 'attr(suffix)',
        },
        ':host [part="field"] > *, :host [part="input"] > *': {
            width: '100%',
        },
        ':host textarea': {
            resize: 'none',
        },
        ':host input[type="checkbox"]': {
            width: 'fit-content',
        },
        ':host .hidden': {
            position: 'absolute',
            pointerEvents: 'none',
            opacity: 0,
        },
    };
    value = null;
    // `input` is the slot with no name, so all the content arrives there, and connectedCallback
    // moves the words to the caption. (It was named `input`, and tosijs lost the name in cloning
    // the template, so the caption's words stayed there. Fields with a `caption` attribute and a
    // control in no slot came to depend on it.)
    content = () => label(tosiSlot({ part: 'caption', name: 'caption' }), span({ part: 'field' }, tosiSlot({ part: 'input' }), input({ part: 'valueHolder' })));
    handleChange = () => {
        const { input, valueHolder } = this.parts;
        const inputElement = (input.children[0] || valueHolder);
        if (inputElement !== valueHolder) {
            valueHolder.value = inputElement.value;
        }
        this.value = getInputValue(inputElement);
        const form = this.closest('tosi-form');
        if (form && this.key !== '') {
            switch (this.type) {
                case 'checkbox':
                    form.fields[this.key] = inputElement.checked;
                    break;
                case 'number':
                case 'range':
                    if (this.fixedPrecision > -1) {
                        inputElement.value = Number(inputElement.value).toFixed(this.fixedPrecision);
                        form.fields[this.key] = Number(inputElement.value);
                    }
                    else {
                        form.fields[this.key] = Number(inputElement.value);
                    }
                    break;
                default:
                    form.fields[this.key] = inputElement.value;
            }
        }
    };
    connectedCallback() {
        const { hydrated } = this;
        super.connectedCallback();
        const { caption, input, valueHolder } = this.parts;
        if (!hydrated && this.caption === '') {
            caption.append(...Array.from(input.childNodes).filter((node) => !isFieldControl(node)));
        }
        // Initialization from form value is handled by tosi-form.initializeNamedElements()
        valueHolder.addEventListener('change', this.handleChange);
        input.addEventListener('change', this.handleChange, true);
    }
    render() {
        const { input, caption, valueHolder, field } = this.parts;
        if (caption.textContent?.trim() === '') {
            caption.append(this.caption !== '' ? this.caption : this.key);
        }
        // Build the type-specific child ONCE and reuse it. Re-creating the <textarea> /
        // <tosi-color> every render (the old behavior, only avoided by a `valueChanged`
        // timing flag) destroyed focus, caret and selection mid-edit — provably redundant
        // when the child of the right kind already exists. The value is reconciled
        // idempotently by setElementValue below.
        if (this.type === 'text') {
            let textarea = input.children[0];
            if (!(textarea instanceof HTMLTextAreaElement)) {
                input.textContent = '';
                textarea = elements.textarea({ value: this.value });
                input.append(textarea);
            }
            if (this.placeholder) {
                textarea.setAttribute('placeholder', this.placeholder);
            }
        }
        else if (this.type === 'color') {
            if (!input.children[0]?.matches('tosi-color')) {
                input.textContent = '';
                input.append(colorInput({ value: this.value }));
            }
        }
        else if (input.children.length === 0) {
            attr(valueHolder, 'placeholder', this.placeholder);
            attr(valueHolder, 'type', this.type);
            attr(valueHolder, 'pattern', this.pattern);
            attr(valueHolder, 'min', this.min);
            attr(valueHolder, 'max', this.max);
            if (this.step) {
                attr(valueHolder, 'step', this.step);
            }
            else if (this.fixedPrecision > 0 && this.type === 'number') {
                attr(valueHolder, 'step', Math.pow(10, -this.fixedPrecision));
            }
        }
        setElementValue(valueHolder, this.value);
        setElementValue(input.children[0], this.value);
        // Not `this.prefix`: every element has a read-only one from the platform, always null here.
        const prefix = this.getAttribute('prefix');
        if (prefix) {
            field.setAttribute('prefix', prefix);
        }
        else {
            field.removeAttribute('prefix');
        }
        if (this.suffix) {
            field.setAttribute('suffix', this.suffix);
        }
        else {
            field.removeAttribute('suffix');
        }
        valueHolder.classList.toggle('hidden', input.children.length > 0);
        // Beside a control of its own it only holds the value, so it isn't there for the keyboard
        // or a screen reader, which read it as a second field with no name.
        if (input.children.length > 0) {
            valueHolder.setAttribute('tabindex', '-1');
            valueHolder.setAttribute('aria-hidden', 'true');
        }
        else {
            valueHolder.removeAttribute('tabindex');
            valueHolder.removeAttribute('aria-hidden');
        }
        input.style.display = input.children.length === 0 ? 'none' : '';
        attr(valueHolder, 'required', !this.optional);
    }
}
export class TosiForm extends XinComponent {
    static preferredTagName = 'tosi-form';
    context = {};
    value = {};
    get isValid() {
        const widgets = [...this.querySelectorAll('*')].filter((widget) => widget.required !== undefined);
        return widgets.find((widget) => !widget.reportValidity()) === undefined;
    }
    static shadowStyleSpec = {
        ':host': {
            display: 'flex',
            flexDirection: 'column',
        },
        ':host::part(header), :host::part(footer)': {
            display: 'flex',
        },
        ':host::part(content)': {
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden auto',
            height: '100%',
            width: '100%',
            position: 'relative',
            boxSizing: 'border-box',
        },
        ':host form': {
            display: 'flex',
            flex: '1 1 auto',
            position: 'relative',
            overflow: 'hidden',
        },
    };
    content = [
        slot({ part: 'header', name: 'header' }),
        form({ part: 'form' }, slot({ part: 'content' })),
        slot({ part: 'footer', name: 'footer' }),
    ];
    getField = (key) => {
        return this.querySelector(`tosi-field[key="${key}"]`);
    };
    get fields() {
        if (typeof this.value === 'string') {
            try {
                this.value = JSON.parse(this.value);
            }
            catch {
                console.log('<tosi-form> could not use its value, expects valid JSON');
                this.value = {};
            }
        }
        const { getField } = this;
        const dispatch = this.dispatchEvent.bind(this);
        return new Proxy(this.value, {
            get(target, prop) {
                return target[prop];
            },
            set(target, prop, newValue) {
                if (target[prop] !== newValue) {
                    target[prop] = newValue;
                    const field = getField(prop);
                    if (field) {
                        field.value = newValue;
                    }
                    dispatch(new Event('change'));
                }
                return true;
            },
        });
    }
    set fields(values) {
        const fields = [...this.querySelectorAll('tosi-field')];
        for (const field of fields) {
            field.value = values[field.key];
        }
    }
    submit = () => {
        this.parts.form.dispatchEvent(new Event('submit'));
    };
    handleSubmit = (event) => {
        event.preventDefault();
        event.stopPropagation();
        // Sync field values before submitting
        this.syncFieldValues();
        const value = this.fields;
        this.submitCallback(value, this.isValid);
    };
    submitCallback = (value, isValid) => {
        console.log('override submitCallback to handle this data', {
            value,
            isValid,
        });
    };
    connectedCallback() {
        super.connectedCallback();
        const { form } = this.parts;
        form.addEventListener('submit', this.handleSubmit);
        // Listen for change events from named elements to update form value
        // Use 'this' to capture events from slotted content
        this.addEventListener('change', this.handleElementChange, true);
        // Initialize formAssociated components (those with name attribute) from form value
        this.initializeNamedElements();
    }
    handleElementChange = (event) => {
        const target = event.target;
        const name = target.getAttribute('name');
        if (name && 'value' in target) {
            this.fields[name] = target.value;
        }
    };
    syncFieldValues() {
        const formValue = this.fields;
        const namedElements = this.querySelectorAll('[name], [key]');
        for (const el of namedElements) {
            const key = el.getAttribute('name') || el.getAttribute('key');
            if (!key)
                continue;
            if (formValue[key] === undefined) {
                const val = el.value ?? el.getAttribute('value');
                if (val != null) {
                    formValue[key] = val;
                }
            }
        }
    }
    initializeNamedElements() {
        const formValue = this.fields;
        // Handle both 'name' (formAssociated) and 'key' (tosi-field) attributes
        const namedElements = this.querySelectorAll('[name], [key]');
        for (const el of namedElements) {
            const key = el.getAttribute('name') || el.getAttribute('key');
            if (!key)
                continue;
            if (formValue[key] !== undefined) {
                ;
                el.value = formValue[key];
            }
        }
    }
}
export const tosiField = TosiField.elementCreator();
export const tosiForm = TosiForm.elementCreator();
