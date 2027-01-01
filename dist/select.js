/*#
# select

`<tosi-select>` (`tosiSelect` is the `ElementCreator`) is a replacement for the lamentable
built in `<select>` element that addresses its various shortcomings.

- since `<tosi-select>` is powered by `popMenu`, and supports separators and submenus.
- options can have icons.
- `<tosi-select>` will retain and display a value even if the matching option is missing.
- its displayed value can be made `editable`, allowing use as a "combo box".
- options can have `async` callbacks that return a value.
- picking an item triggers an `action` event even if the value hasn't changed.
- available options are set via the `options` attribute or the element's `options` property (not `<option>` elements)

```js
import { elements } from 'tosijs'
import { tosiSelect, icons } from 'tosijs-ui'

const { div } = elements

const simpleSelect = tosiSelect({
  title: 'simple select',
  options: 'this,that,,the other',
  value: 'not an option!'
})

const captionsSelect = tosiSelect({
  showIcon: true,
  title: 'has captions',
  class: 'captions',
  value: 'image'
})

const iconsSelect = tosiSelect({
  showIcon: true,
  title: 'combo select with icons',
  class: 'icons',
  editable: true,
  placeholder: 'pick an icon'
})

const iconsOnly = tosiSelect({
  showIcon: true,
  hideCaption: true,
  title: 'icons only',
  class: 'icons-only',
  placeholder: 'pick an icon'
})

preview.append(
  div(
    {
      style: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        gap: 'var(--tosi-spacing-sm, 8px)',
      },
    },
    simpleSelect,
    captionsSelect,
    iconsSelect,
    iconsOnly
  )
)

captionsSelect.options = [
  {
    caption: 'a heading',
    value: 'heading'
  },
  {
    caption: 'a paragraph',
    value: 'paragraph'
  },
  null,
  {
    caption: 'choose some other',
    options: [
      {
        icon: 'image',
        caption: 'an image',
        value: 'image'
      },
      {
        icon: 'fileText',
        caption: 'a text file',
        value: 'text',
      },
      {
        icon: 'video',
        caption: 'a video',
        value: 'video'
      },
      null,
      {
        caption: 'anything goes…',
        value: () => prompt('Enter your other', 'other') || undefined
      },
      {
        caption: 'brother… (after 1s delay)',
        value: async () => new Promise(resolve => {
          setTimeout(() => resolve('brother'), 1000)
        })
      }
    ]
  }
]

iconsSelect.options = iconsOnly.options = Object.keys(icons).sort().map(icon =>({
  icon,
  caption: icon,
  value: icon
}))

preview.addEventListener('action', (event) => {
  console.log(event.target.title, 'user picked', event.target.value)
}, true)

preview.addEventListener('change', (event) => {
  console.log(event.target.title, 'changed to', event.target.value)
}, true)
```
```test
const selects = preview.querySelectorAll('tosi-select')
test('selects render', () => {
  expect(selects.length).toBe(4)
})
test('simple select has value', () => {
  expect(selects[0].value).toBe('not an option!')
})
test('captions select has value', () => {
  expect(selects[1].value).toBe('image')
})
```

## Form Integration

`<tosi-select>` is form-associated, meaning it works directly in native `<form>` elements:

```html
<form>
  <label>Choice <tosi-select name="choice" options="a,b,c" required></tosi-select></label>
  <button type="submit">Submit</button>
</form>
```

## Naming a select

A screen reader takes a combobox's name only from what names it, never from its caption (the
caption is read as its value). So give every select a name, in any of these ways, in this order
of precedence:

- `aria-labelledby`, the ids of elements whose text names it
- `aria-label` or `title`
- a `<label>` around it, or one whose `for` is its `id`
- `placeholder`, as a last resort

A select with none of them is announced as a pop-up button with no name.

## `options`

    type OptionRequest = () => Promise<string | undefined>

    export interface SelectOption {
      icon?: string | HTMLElement
      caption: string
      value: string | OptionRequest
      shortcut?: string
    }

    export interface SelectOptionSubmenu {
      icon?: string | HTMLElement
      caption: string
      options: SelectOptions
    }

    export type SelectOptions = Array<string | null | SelectOption | SelectOptionSubmenu>

A `<tosi-select>` can be assigned `options` as a string of comma-delimited choices
in the format `value=caption:icon` (where caption and icon are optional),
or be provided a `SelectOptions` array (which allows for submenus, separators, etc.).

An option's `shortcut` (menu syntax, e.g. `'ctrl-1'` or `'meta-shift-p'`) is shown in the popup
and picks that option from the keyboard, even while the popup is closed. A pick by shortcut sets
`value` and dispatches `change` exactly as a click does. A disabled select ignores its shortcuts.

Examples:
- `"apple,banana,cherry"` - simple values (value equals caption)
- `"us=United States,uk=United Kingdom"` - value with caption
- `"us=United States:flag,uk=United Kingdom:flag"` - value with caption and icon

## Attributes

`<tosi-select>` supports several attributes:

- `editable` lets the user directly edit the value (like a "combo box"). Typing filters the
  list. The up and down arrows move through it while the field keeps the focus, Return picks,
  and Escape closes it.
- `show-icon` displays the icon corresponding to the currently selected value. The icon sits
  where a select without icons starts its text (`--tosi-select-icon-padding-start`, 16px), and
  keeps its room when the value has none, so stacked selects line up and a pick doesn't move
  the text. (`--tosi-select-icon-color` colours the icon and the caret, editable or not.)
- `placeholder-icon` is the icon a select that shows icons displays, dimmed like the
  placeholder, while it has no value (`helpCircle`; `placeholder-icon=""` leaves the room empty).
- `hide-caption` hides the caption. With `show-icon`, the caret sits close beside the icon
  (`--tosi-select-icon-only-gap`, 4px).
- `placeholder` allows you to set a placeholder.
- `options` allows you to assign options as a comma-delimited string attribute.
- `required` marks the field as required for form validation.
- `name` the form field name (for formAssociated support).

## Events

Picking an option triggers an `action` event (whether or not this changes the value).

Changing the value, either by typing in an editable `<tosi-select>` or picking a new
value triggers a `change` event.

You can look at the console to see the events triggered by the second example.

## Localization

`<tosi-select>` supports the `localized` attribute which automatically localizes
options.

```js
import { tosiSelect } from 'tosijs-ui'

preview.append(
  tosiSelect({
    localized: true,
    placeholder: 'localized placeholder',
    options: 'yes,no,,moderate'
  })
)
```
*/
/*{ "headTitle": "<tosi-select> styleable select menu — tosijs-ui", "parent": "Form Components", "description": "<tosi-select> replaces <select> with a styleable menu that supports icons, separators, submenus, editable values and missing options." }*/
import { elements, vars, varDefault, throttle, withAttributes, } from 'tosijs';
import { icons } from './icon-core.js';
import { chevronDown as chevronDownIcon } from './icons/chevronDown.js';
import { popMenu, removeLastMenu, resolveMenuItems, mayBeShortcut, startSteeringMenu, steerMenu, } from './menu.js';
import { TosiLocalized } from './localize.js';
import { localizeAt } from './locale-scope.js';
import { splitCaptionIcon } from './caption-icon.js';
import { accessibleName, keepNamed, passFocusIn, setAttr } from './a11y.js';
import { matchShortcut } from './match-shortcut.js';
import { isDisabled, markupValue } from './form-control.js';
const { button, div, span, input } = elements;
/*
The select's variables are read with a default, never declared on the element (#5667). A
declaration on the element beats the value a theme sets on :root or an ancestor, and ties with a
look's own `tosi-select` rule, which then lost on stylesheet order: ours goes in when the first
select connects, after the look's.
*/
const selectGap = varDefault.tosiSelectGap('var(--tosi-spacing-sm, 8px)');
const selectTouchSize = varDefault.tosiSelectTouchSize('var(--tosi-touch-size, 44px)');
const selectPadding = varDefault.tosiSelectPadding('0 var(--tosi-spacing-sm, 8px)');
const selectValuePadding = varDefault.tosiSelectValuePadding('0 var(--tosi-spacing-sm, 8px)');
const selectIconWidth = varDefault.tosiSelectIconWidth('24px');
const selectFieldWidth = varDefault.tosiSelectFieldWidth('140px');
// Where a select that shows icons puts its icon: where a caption's text starts in one that
// doesn't (padding plus value padding), so stacked selects line up whatever they lead with.
const selectIconPaddingStart = varDefault.tosiSelectIconPaddingStart('calc(var(--tosi-spacing-sm, 8px) * 2)');
// The options themselves are asked: making menu items of them at each keystroke cost a long list.
const optionWithShortcut = (options, event) => {
    for (const option of options) {
        if (!option || typeof option === 'string')
            continue;
        const { shortcut } = option;
        if (shortcut) {
            if (matchShortcut(event, shortcut))
                return option;
            continue;
        }
        const { options: more } = option;
        const found = more && optionWithShortcut(more, event);
        if (found)
            return found;
    }
    return undefined;
};
// What works the list from an editable select's field (steerMenu).
const STEERING_KEYS = [
    'ArrowDown',
    'ArrowUp',
    'ArrowLeft',
    'ArrowRight',
    'Enter',
];
const hasValue = (options, value) => {
    return !!options.find((option) => {
        if (option === null || value == null) {
            return false;
        }
        else if (Array.isArray(option)) {
            return hasValue(option, value);
        }
        else if (option.value === value || option === value) {
            return true;
        }
    });
};
export class TosiSelect extends withAttributes({
    editable: false,
    placeholder: '',
    showIcon: false,
    hideCaption: false,
    localized: false,
    disabled: false,
    required: false,
    name: '',
    /*
    Extra class for the popped listbox. Same reasoning as `<tosi-menu>`'s (#148): the popup
    mounts in a body-level `<tosi-float>`, so it is not a descendant of this element and
    custom properties set here never reach it.
    */
    menuClass: '',
    // Shown, dimmed, in the icon's room while a select that shows icons has no value (#5685).
    placeholderIcon: 'helpCircle',
}) {
    static preferredTagName = 'tosi-select';
    static formAssociated = true;
    static lightStyleSpec = {
        ':host': {
            touchAction: 'manipulation',
            // Legacy aliases for backward compatibility
            '--gap': selectGap,
            '--touch-size': selectTouchSize,
            '--padding': selectPadding,
            '--value-padding': selectValuePadding,
            '--icon-width': selectIconWidth,
            '--fieldWidth': selectFieldWidth,
            display: 'inline-flex',
            position: 'relative',
        },
        ':host button': {
            display: 'flex',
            alignItems: 'center',
            justifyItems: 'center',
            gap: selectGap,
            textAlign: 'left',
            height: selectTouchSize,
            padding: selectPadding,
            position: 'relative',
            width: '100%',
        },
        ':host:not([show-icon]) button > :first-child': {
            display: 'none',
        },
        /*
        Stacked selects line up (#5685). A select that shows icons starts its icon where one that
        doesn't starts its text (16px), as an icon-only one already did (#5600); it started it at
        8px. It keeps the icon's room when its value has none (a value no option matches, an option
        without an icon): the empty slot took no room but still took a gap, so picking an option
        with an icon moved the text and widened the control. With no value at all it shows
        `placeholder-icon`, dimmed like the placeholder text. Logical, so right to left mirrors it.
        */
        ':host[show-icon] button, :host[show-icon] [part="field"]': {
            paddingInlineStart: selectIconPaddingStart,
        },
        ':host[show-icon] button > span:first-child:empty, :host[show-icon] [part="field"] > span:first-child:empty': {
            width: varDefault.tosiIconSize('16px'),
            flexShrink: '0',
        },
        ':host button > .-placeholder:first-child, :host [part="field"] > .-placeholder:first-child': {
            opacity: '0.6',
        },
        /*
        The icon and the caret, in the button and in an editable select's field alike. Each took
        its control's colour, so where a theme colours buttons (the doc site's are brand) the
        editable one's were the text colour and its neighbours' were not.
        */
        ':host button > :first-child, :host button > svg:last-child, :host [part="field"] > :first-child, :host [part="field"] > svg:last-child': {
            color: varDefault.tosiSelectIconColor('currentColor'),
        },
        ':host[hide-caption] button > :nth-child(2)': {
            display: 'none',
        },
        /*
        Icon only (#5600): the caret sits close to the icon, as on a pull-down button. The caret's
        icon box has room of its own, so a small gap is enough: 4px, because an emoji flag fills its
        box edge to edge and at 2px crowded the caret where a text code, with its side bearings,
        did not.
        */
        ':host[show-icon][hide-caption] button': {
            gap: varDefault.tosiSelectIconOnlyGap('var(--tosi-spacing-xs, 4px)'),
        },
        /*
        Two controls, one shown (#3571). A select you pick from is its button: the button IS the
        combobox, and shows the caption as text. An editable one is its input, in a field of its
        own. An input inside a button was both at once, which HTML forbids and a screen reader
        reads as two controls, neither with a name.
        */
        ':host [part="caption"]': {
            width: selectFieldWidth,
            padding: selectValuePadding,
            flex: '1',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
        },
        ':host [part="caption"].-placeholder': {
            opacity: '0.6',
        },
        ':host [part="field"]': {
            display: 'flex',
            alignItems: 'center',
            gap: selectGap,
            height: selectTouchSize,
            padding: selectPadding,
            width: '100%',
            borderRadius: varDefault.tosiSelectFieldRadius(varDefault.inputRadius(vars.spacing50)),
            boxShadow: varDefault.inputBorderShadow('inset 0 0 0 1px #8888'),
        },
        ':host:not([show-icon]) [part="field"] > :first-child': {
            display: 'none',
        },
        ':host [part="field"][hidden], :host [part="button"][hidden]': {
            display: 'none',
        },
        ':host [part="field"] > svg': {
            cursor: 'pointer',
        },
        ':host [part="value"]': {
            width: selectFieldWidth,
            padding: selectValuePadding,
            height: selectTouchSize,
            lineHeight: selectTouchSize,
            boxShadow: 'none',
            whiteSpace: 'nowrap',
            outline: 'none',
            background: 'transparent',
            flex: '1',
        },
        // See-through, so in the colour of what it is on: the browser's black was black on a dark page
        // (#6241). Weightless, so an app's rule for its inputs still says otherwise.
        ':where(:host [part="value"])': { color: 'inherit' },
        ':host [part="value"]:not(:focus)': {
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            background: 'transparent',
        },
    };
    _options = [];
    get options() {
        return this._options;
    }
    set options(v) {
        if (typeof v === 'string') {
            this._options = TosiSelect.parseOptionsString(v);
        }
        else {
            this._options = v;
        }
        this.queueRender();
    }
    // Parse options string format: value=caption:icon (caption and icon are optional)
    static parseOptionsString(optionsStr) {
        return optionsStr.split(',').map((option) => {
            const trimmed = option.trim();
            if (trimmed === '')
                return null;
            const [value, remains] = trimmed.split('=').map((v) => v.trim());
            if (!remains) {
                // Simple format: just "value" means value=caption
                return { value, caption: value };
            }
            const [caption, iconName] = splitCaptionIcon(remains);
            return {
                value,
                caption: caption || value,
                icon: iconName || undefined,
            };
        });
    }
    value = '';
    filter = '';
    isExpanded = false;
    // Form-associated lifecycle callbacks
    formDisabledCallback() {
        this.queueRender();
    }
    formResetCallback() {
        this.value = markupValue(this);
    }
    setValue = (value, triggerAction = false) => {
        if (this.value !== value) {
            this.value = value;
            this.queueRender(true);
        }
        if (triggerAction) {
            this.#typed = false;
            this.filter = '';
            this.dispatchEvent(new Event('action'));
        }
    };
    getValue = () => this.value;
    get selectOptions() {
        return this.options;
    }
    buildOptionMenuItem = (option) => {
        if (option === null) {
            return null;
        }
        const { setValue, getValue } = this;
        let icon;
        let caption;
        let value;
        let tooltip;
        let properties;
        let shortcut;
        if (typeof option === 'string') {
            caption = value = option;
        }
        else {
            ;
            ({ icon, caption, value, tooltip, properties, shortcut } =
                option);
        }
        if (this.localized) {
            caption = localizeAt(this, caption);
        }
        const { options } = option;
        if (options) {
            return {
                icon,
                caption,
                tooltip,
                properties,
                checked: () => hasValue(options, getValue()),
                menuItems: options.map(this.buildOptionMenuItem),
            };
        }
        return {
            icon,
            caption,
            tooltip,
            properties,
            shortcut,
            checked: () => getValue() === value,
            action: typeof value === 'function'
                ? async () => {
                    const newValue = await value();
                    if (newValue !== undefined) {
                        setValue(newValue, true);
                    }
                }
                : () => {
                    if (typeof value === 'string') {
                        setValue(value, true);
                    }
                },
        };
    };
    poppedOptions = [];
    get optionsMenu() {
        const options = this.selectOptions.map(this.buildOptionMenuItem);
        if (this.filter === '') {
            return options;
        }
        const showOption = (option) => {
            if (option === null || typeof option === 'function') {
                return true;
            }
            else if (option.menuItems) {
                const resolved = resolveMenuItems(option.menuItems);
                const shown = resolved.filter(showOption);
                option.menuItems = shown;
                return shown.some((item) => item !== null);
            }
            else {
                return option.caption.toLocaleLowerCase().includes(this.filter);
            }
        };
        return options.filter(showOption);
    }
    handleChange = (event) => {
        const { value } = this.parts;
        const newValue = value.value || '';
        // The field shows the value's caption. Leaving it there is not a new value.
        if (this.value !== String(newValue) && newValue !== this.#shown()) {
            // Which sends `change`. One more from here was a second one for whoever listened to the select.
            this.value = newValue;
        }
        this.filter = '';
        event.stopPropagation();
        event.preventDefault();
    };
    handleKey = (event) => {
        /*
        Enter in the editable field must not submit its form. On the button it is the button's
        activation, which opens the list: cancelling it there made a select you pick from ignore
        Enter (1.17.0 review M1).
        */
        const { value } = this.parts;
        const inField = event.target === value;
        if (event.key === 'Enter' && inField) {
            event.preventDefault();
        }
        if (inField && event.key === 'Tab') {
            this.#typed = false;
            if (this.isExpanded)
                removeLastMenu(0);
            return;
        }
        if (inField && this.isExpanded) {
            // The keys act on what is typed, whether or not the list has caught up with it.
            if (STEERING_KEYS.includes(event.key))
                this.#refilter();
            if (steerMenu(value, event))
                return;
        }
        if (event.key === 'ArrowDown' && !this.isExpanded) {
            event.preventDefault();
            this.popOptions();
            if (inField && this.isExpanded)
                startSteeringMenu(value);
        }
    };
    /*
    The combobox's name: what the page names the host with (a11y.ts), else the
    placeholder. The host's `aria-labelledby` goes to the control as it is (render), and wins, as
    it does in ARIA. The caption is the combobox's value, which browsers already read from its
    text.
    */
    controlName() {
        return (accessibleName(this) ||
            (this.localized ? localizeAt(this, this.placeholder) : this.placeholder));
    }
    // The select is light DOM, so the ids it names resolve from the control too (#5789).
    #nameControls = () => {
        const { value, button } = this.parts;
        const labelledBy = this.getAttribute('aria-labelledby');
        const name = labelledBy ? '' : this.controlName();
        for (const control of [button, value]) {
            setAttr(control, 'aria-labelledby', labelledBy);
            setAttr(control, 'aria-label', name);
        }
    };
    // Typed in the field, and the list not filtered by it yet: `filterMenu` is throttled.
    #typed = false;
    #refilter = () => {
        if (!this.#typed)
            return;
        this.#typed = false;
        this.filter = this.parts.value.value.toLocaleLowerCase();
        removeLastMenu(0);
        this.popOptions();
    };
    filterMenu = throttle(this.#refilter);
    handleInput = () => {
        this.#typed = true;
        this.filterMenu();
    };
    popOptions = (event) => {
        if (event && event.type === 'click') {
            this.filter = '';
        }
        this.poppedOptions = this.optionsMenu;
        popMenu({
            target: this,
            menuItems: this.poppedOptions,
            showChecked: true,
            role: 'listbox',
            id: this.listId,
            label: this.controlName(),
            menuClass: this.menuClass,
            // An editable select's field brings up a phone's keyboard, which scrolls (#5701).
            remainOnScroll: this.editable ? 'follow' : 'remove',
            onClose: this.updateAriaExpanded,
        });
        this.updateAriaExpanded();
    };
    /*
    The whole field opens the list, not its input and caret each on their own (#5701): where a
    theme makes icons click-through, as the doc site's does, a click on the caret lands on the
    field, and nothing was listening there. On the caret it opens the list without focusing the
    input, so a phone shows the list and not its keyboard; an input that has focus keeps it.
  
    Listened for on the field itself: tosijs delegates `onClick` from the document, and iOS sends
    no click for an element that isn't a control unless it, or something it is in, listens.
    */
    handleFieldClick = (event) => {
        if (!isDisabled(this))
            this.popOptions(event);
    };
    keepFieldFocus = (event) => {
        if (event.target !== this.parts.value)
            event.preventDefault();
    };
    get listId() {
        return `${this.instanceId}-options`;
    }
    // What the control opened is at the end of the document, so it says which list is its own.
    updateAriaExpanded = () => {
        // Asked, not assumed: a second click on the button closes it, no options opens nothing, and
        // a submenu that closes says so here too.
        this.isExpanded = document.getElementById(this.listId) !== null;
        const { value, button } = this.parts;
        for (const control of [value, button]) {
            control.setAttribute('aria-expanded', String(this.isExpanded));
            setAttr(control, 'aria-controls', this.isExpanded ? this.listId : null);
        }
        if (!this.isExpanded)
            value.removeAttribute('aria-activedescendant');
    };
    content = () => [
        button({
            type: 'button',
            part: 'button',
            // As `render` leaves them, a frame early: what is hidden can't take the focus, and a page
            // may give it as soon as the select is in place.
            hidden: this.editable,
            role: 'combobox',
            ariaHaspopup: 'listbox',
            ariaExpanded: 'false',
            onClick: this.popOptions,
            onKeydown: this.handleKey,
        }, span(), span({ part: 'caption' }), chevronDownIcon()),
        div({ part: 'field', hidden: !this.editable }, span(), input({
            part: 'value',
            value: this.value,
            role: 'combobox',
            ariaHaspopup: 'listbox',
            ariaExpanded: 'false',
            ariaAutocomplete: 'list',
            onKeydown: this.handleKey,
            onInput: this.handleInput,
            onChange: this.handleChange,
        }), chevronDownIcon()),
    ];
    get allOptions() {
        const all = [];
        function flatten(some) {
            for (const option of some) {
                if (typeof option === 'string') {
                    all.push({ caption: option, value: option });
                    // Defined, not truthy: `{ value: '', caption: 'All' }` is an option (#5412).
                }
                else if (option?.value !== undefined) {
                    all.push(option);
                }
                else if (option?.options) {
                    flatten(option.options);
                }
            }
        }
        flatten(this.selectOptions);
        return all;
    }
    findOption() {
        const found = this.allOptions.find((option) => option.value === this.value);
        return found || { caption: this.value, value: this.value };
    }
    /** What the control shows for its value: the option's caption, in the page's language. */
    #shown() {
        const { caption } = this.findOption();
        return this.localized ? localizeAt(this, caption) : caption;
    }
    localeChanged = () => {
        this.queueRender();
    };
    /*
    Option shortcuts (#188). The popup is a menu, so an option's `shortcut` shows there; this also
    makes it work while the popup is closed, as a <tosi-menu>'s shortcuts do. A pick by shortcut
    runs the option's own menu action, so it sets `value` and dispatches `change` exactly as a
    click does: one code path for consumers.
    */
    handleShortcut = (event) => {
        if (isDisabled(this) || !mayBeShortcut(event))
            return;
        const option = optionWithShortcut(this.selectOptions, event);
        if (!option)
            return;
        event.preventDefault();
        event.stopImmediatePropagation();
        const { action } = this.buildOptionMenuItem(option);
        if (action instanceof Function) {
            action();
        }
    };
    connectedCallback() {
        passFocusIn(this, () => this.editable ? this.parts.value : this.parts.button);
        super.connectedCallback();
        keepNamed(this, this.#nameControls);
        document.addEventListener('keydown', this.handleShortcut, true);
        // The same functions each time, so a reconnect adds nothing.
        const { field } = this.parts;
        field.addEventListener('click', this.handleFieldClick);
        field.addEventListener('mousedown', this.keepFieldFocus);
        // Parse options from HTML attribute if present and not already set programmatically
        const optionsAttr = this.getAttribute('options');
        if (optionsAttr && this._options.length === 0) {
            this._options = TosiSelect.parseOptionsString(optionsAttr);
        }
        if (this.localized) {
            TosiLocalized.allInstances.add(this);
        }
    }
    disconnectedCallback() {
        super.disconnectedCallback();
        // `true` must match the add: removeEventListener only removes a capture listener when
        // told it is one.
        document.removeEventListener('keydown', this.handleShortcut, true);
        // Whatever `localized` is now: it may have been turned off since this was added (#5412).
        TosiLocalized.allInstances.delete(this);
    }
    render() {
        super.render();
        const { value, button, caption, field } = this.parts;
        button.disabled = value.disabled = isDisabled(this);
        button.hidden = this.editable;
        field.hidden = !this.editable;
        this.#nameControls();
        const icon = button.firstElementChild;
        const option = this.findOption();
        let newIcon = span();
        const shown = this.#shown();
        value.value = shown;
        const placeholder = this.localized
            ? localizeAt(this, this.placeholder)
            : this.placeholder;
        caption.textContent = shown || placeholder;
        caption.classList.toggle('-placeholder', !shown);
        if (option.icon) {
            if (option.icon instanceof HTMLElement) {
                newIcon = option.icon.cloneNode(true);
            }
            else {
                newIcon = icons[option.icon]();
            }
        }
        else if (!shown && this.placeholderIcon) {
            newIcon = icons[this.placeholderIcon]();
            newIcon.classList.add('-placeholder');
        }
        icon.replaceWith(newIcon);
        field.firstElementChild.replaceWith(newIcon.cloneNode(true));
        value.setAttribute('placeholder', placeholder);
    }
}
export const tosiSelect = TosiSelect.elementCreator();
