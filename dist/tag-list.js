/*#
# tag-list

Building a tag-list from standard HTML elements is a bit of a nightmare.

`<tosi-tag-list>` allows you to display an editable or read-only tag list (represented either
as a comma-delimited string or an array of strings).

```html
<label style="position: absolute; right: 10px; top: 10px; display: block">
  <input type="checkbox" class="disable-toggle">
  <b>Disable All</b>
</label>
<label>
  <b>Display Only</b>
  <tosi-tag-list
    value="this,that,,the-other"
  ></tosi-tag-list>
</label>
<tosi-tag-list
  class="compact"
  value="this,that,,the-other"
></tosi-tag-list>
<br>
<label>
  <b>Editable</b>
  <tosi-tag-list
    class="editable-tag-list"
    value="belongs,also belongs,has\, comma,custom"
    editable
    available-tags="belongs,also belongs,has\, comma,not initially chosen"
  ></tosi-tag-list>
</label>
<br>
<b>Text-Entry</b>
<tosi-tag-list
  value="this,that,the-other,not,enough,space"
  editable
  text-entry
  available-tags="tomasina,dick,,harriet"
></tosi-tag-list>
```
```css
.preview .compact {
  --spacing: 8px;
  --font-size: 12px;
  --line-height: 18px;
}
.preview label {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}
```
```js
preview.addEventListener('change', (event) => {
  if (event.target.matches('tosi-tag-list')) {
    console.log(event.target, event.target.value)
  }
}, true)
preview.querySelector('.disable-toggle').addEventListener('change', (event) => {
  const tagLists = Array.from(preview.querySelectorAll('tosi-tag-list'))
  for(const tagList of tagLists) {
    tagList.disabled = event.target.checked
  }
})
```
```test
const tagLists = preview.querySelectorAll('tosi-tag-list')
test('tag-lists render', () => {
  expect(tagLists.length).toBe(4)
})
test('first tag-list has correct tags', () => {
  expect(tagLists[0].tags.length).toBe(3)
  expect(tagLists[0].tags).toContain('this')
})
test('editable tag-list has editable attribute', () => {
  expect(tagLists[2].editable).toBe(true)
})
test('a comma inside a tag survives the value round-trip', () => {
  const tl = document.createElement('tosi-tag-list')
  tl.tags = ['New York, NY', 'Boston']
  // the literal comma is escaped in `value` so it is not a delimiter
  expect(tl.value).toBe('New York\\, NY,Boston')
  expect(tl.tags.length).toBe(2)
  expect(tl.tags).toContain('New York, NY')
})
test('an escaped comma in a value string parses as one tag', () => {
  const tl = document.createElement('tosi-tag-list')
  tl.value = 'New York\\, NY,Boston'
  expect(tl.tags.length).toBe(2)
  expect(tl.tags).toContain('New York, NY')
})
```

## Properties

### `value`: string | string[]

A comma-delimited list of tags. A tag that itself contains a comma must
escape it as `\,` — e.g. `value="New York\, NY,Boston"` is two tags. The
`tags` accessor handles this escaping for you in both directions.

### `tags`: string[]

A read-only property giving the value as an array.

## `popSelectMenu`: () => void

This is the method called when the user clicks the menu button. By default it displays a
pick list of tags, but if you wish to customize the behavior, just replace this method — at
any time, including after the element is on the page.

### `available-tags`: string | string[]

A list of tags that will be displayed in the popup menu by default. The popup menu
will always display custom tags (allowing their removal). As with `value`, a
comma inside a tag must be escaped as `\,` when set via the attribute string.

Set as a property, entries may also be **Tag objects**: `{ value, caption?, background?, color? }`.
A tag with a `background` gets it on its chip and as a lozenge behind its caption in the pick
menu (the checkmark keeps its own place). Without a `color`, the text is black or white,
whichever contrasts more with the background.

```js
import { tosiTagList } from 'tosijs-ui'

preview.append(
  tosiTagList({
    editable: true,
    value: ['bug', 'docs'],
    availableTags: [
      { value: 'bug', background: '#d32f2f' },
      { value: 'feature', background: '#2e7d32' },
      { value: 'docs', background: '#1565c0', color: '#ffeb3b' },
      'question',
    ],
  })
)
```
```test
test('coloured tags colour their chips', () => {
  // render now rather than wait for a frame: a background test tab may never paint
  preview.querySelector('tosi-tag-list').render()
  const chips = [...preview.querySelectorAll('tosi-tag-list tosi-tag')]
  expect(chips.length).toBe(2)
  expect(chips[0].style.getPropertyValue('--tag-bg')).toBe('#d32f2f')
  expect(getComputedStyle(chips[1]).color).toBe('rgb(255, 235, 59)')
})
```

### `editable`: boolean

Allows the tag list to be modified via menu and removing tags.

### `text-entry`: boolean

If `editable`, an input field is provided for entering tags directly.

### `placeholder`: string = 'enter tags'

Placeholder shown on input field.
*/
/*{ "parent": "Form Components", "description": "An editable list of tags with suggestions, built on standard inputs and form-associated, so it submits like any other field." }*/
import { elements, vars, varDefault, StyleSheet, withAttributes, } from 'tosijs';
import { tagColors } from './tag-colors.js';
import { popMenu } from './menu.js';
import { chevronDown as chevronDownIcon } from './icons/chevronDown.js';
const { div, input, button } = elements;
// Tags are serialised as a comma-delimited string (the form `value`). A
// literal comma inside a tag is escaped as `\,` so it survives the
// split/join round-trip — both in programmatic values and in the
// `value` / `available-tags` HTML attributes.
const splitTags = (str) => str.split(/(?<!\\),/).map((tag) => tag.trim().replace(/\\,/g, ','));
const joinTags = (tags) => tags.map((tag) => tag.replace(/,/g, '\\,')).join(',');
/*
`<tosi-tag>` lives in tag.ts so a component that only needs chips (`<tosi-search-field>`) does
not import the menu system with them. Re-exported here, where it has always been importable.
*/
export { TosiTag, tosiTag } from './tag.js';
import { TosiTag, tosiTag } from './tag.js';
import { accessibleName, keepNamed, passFocusIn } from './a11y.js';
import { isDisabled, markupValue } from './form-control.js';
import { textWash } from './theme-chain.js';
/*
The pick menu lives outside the tag list (menus float in <body>), so its lozenge style is a
global sheet, injected on first use. A coloured row's CAPTION becomes a lozenge in the tag's
colours; the checkmark keeps its own slot, so selection stays visible.
*/
let tagMenuStylesInjected = false;
function ensureTagMenuStyles() {
    if (tagMenuStylesInjected) {
        return;
    }
    tagMenuStylesInjected = true;
    StyleSheet('tosi-tag-menu', {
        '.tosi-tag-menu-colored > :nth-child(2)': {
            background: vars.tagBg,
            color: vars.tagTextColor,
            borderRadius: varDefault.tagRoundedRadius(vars.spacing50),
            padding: `0 ${vars.spacing75}`,
            justifySelf: 'start',
            // the same height as a chip, centred, rather than stretched to the row
            alignSelf: 'center',
            height: `calc(${vars.lineHeight} + ${vars.spacing50})`,
            lineHeight: `calc(${vars.lineHeight} + ${vars.spacing50})`,
        },
    });
}
export class TosiTagList extends withAttributes({
    name: '',
    textEntry: false,
    editable: false,
    placeholder: 'enter tags',
    disabled: false,
    required: false,
}) {
    static preferredTagName = 'tosi-tag-list';
    static lightStyleSpec = {
        ':host': {
            touchAction: 'manipulation',
            '--touch-size': '44px',
            '--spacing': '16px',
            display: 'grid',
            gridTemplateColumns: 'auto',
            alignItems: 'center',
            // #f8f8f8 on white, and a little lighter than the page in the dark, where that was a
            // white bar with a white arrow on it (#6241).
            background: varDefault.tagListBg(textWash(3)),
            gap: vars.spacing25,
            borderRadius: varDefault.taglistRoundedRadius(vars.spacing50),
            overflow: 'hidden',
        },
        ':host[editable]': {
            gridTemplateColumns: `0px auto ${vars.touchSize}`,
        },
        ':host[editable][text-entry]': {
            gridTemplateColumns: `0px 2fr 1fr ${vars.touchSize}`,
        },
        ':host [part="tagContainer"]': {
            display: 'flex',
            content: '" "',
            alignItems: 'center',
            background: vars.inputBg,
            borderRadius: varDefault.tagContainerRadius(vars.spacing50),
            boxShadow: vars.borderShadow,
            flexWrap: 'nowrap',
            overflow: 'auto hidden',
            gap: vars.spacing25,
            minHeight: `calc(${vars.lineHeight} + ${vars.spacing})`,
            padding: vars.spacing25,
        },
        ':host [part="tagMenu"]': {
            width: vars.touchSize,
            height: vars.touchSize,
            lineHeight: vars.touchSize,
            textAlign: 'center',
            padding: 0,
            margin: 0,
        },
        ':host [hidden]': {
            display: 'none !important',
        },
        ':host button[part="tagMenu"]': {
            background: vars.brandColor,
            color: vars.brandTextColor,
        },
    };
    static formAssociated = true;
    // value is the source of truth (Component watches this for form handling)
    value = '';
    // tags parses value into array
    get tags() {
        // `value` is documented as `string | string[]`, but only a string was handled: an array
        // threw `split is not a function` on render. Found by the #173 doc example.
        const value = this.value;
        return (Array.isArray(value) ? value : splitTags(value)).filter((tag) => tag !== '');
    }
    set tags(v) {
        this.value = joinTags(v);
    }
    _availableTags = [];
    get availableTags() {
        return this._availableTags;
    }
    set availableTags(v) {
        if (typeof v === 'string') {
            this._availableTags = TosiTagList.parseAvailableTagsString(v);
        }
        else {
            this._availableTags = v;
        }
        this.queueRender();
    }
    // Parse available-tags string (comma-delimited; `\,` is a literal comma).
    static parseAvailableTagsString(tagsStr) {
        return splitTags(tagsStr).map((tag) => (tag === '' ? null : tag));
    }
    connectedCallback() {
        passFocusIn(this, () => {
            // A press on a tag isn't a wish to type one, and would bring up a phone's keyboard.
            if (this.#tagPressed)
                return null;
            const { tagInput, tagMenu } = this.parts;
            return tagInput.hidden ? tagMenu : tagInput;
        });
        super.connectedCallback();
        this.addEventListener('mousedown', this.pressTag);
        keepNamed(this, this.#nameParts);
        // Parse available-tags from HTML attribute if present and not already set programmatically
        const tagsAttr = this.getAttribute('available-tags');
        if (tagsAttr && this._availableTags.length === 0) {
            this._availableTags = TosiTagList.parseAvailableTagsString(tagsAttr);
        }
    }
    // The focus follows the press at once.
    #tagPressed = false;
    pressTag = (event) => {
        this.#tagPressed = !!event.target.closest('[role="listitem"]');
        setTimeout(() => {
            this.#tagPressed = false;
        });
    };
    #nameParts = () => {
        const { tagContainer, tagMenu, tagInput } = this.parts;
        const name = accessibleName(this);
        const pick = 'Select tags from list';
        tagMenu.setAttribute('aria-label', name ? `${name}: ${pick}` : pick);
        tagInput.setAttribute('aria-label', name ? `${name}: Enter new tag` : 'Enter new tag');
        // A list of the chips (#3570): each chip is an item, and with none there is no list.
        // Its name goes with the role: `aria-label` is not allowed on an element with none.
        if (this.tags.length) {
            tagContainer.setAttribute('role', 'list');
            tagContainer.setAttribute('aria-label', name || 'Selected tags');
        }
        else {
            tagContainer.removeAttribute('role');
            tagContainer.removeAttribute('aria-label');
        }
    };
    // Form lifecycle callbacks
    formDisabledCallback() {
        this.queueRender();
    }
    formResetCallback() {
        this.value = markupValue(this);
    }
    addTag = (tag) => {
        const trimmed = tag.trim();
        if (trimmed === '' || this.tags.includes(trimmed)) {
            return;
        }
        this.tags = [...this.tags, trimmed];
        this.queueRender(true);
    };
    toggleTag = (toggled) => {
        if (this.tags.includes(toggled)) {
            this.tags = this.tags.filter((t) => t !== toggled);
            this.queueRender(true);
        }
        else {
            this.addTag(toggled);
        }
    };
    enterTag = (event) => {
        const { tagInput } = this.parts;
        switch (event.key) {
            case ',':
                {
                    const tag = tagInput.value.split(',')[0];
                    this.addTag(tag);
                }
                break;
            case 'Enter':
                {
                    const tag = tagInput.value.split(',')[0];
                    this.addTag(tag);
                }
                event.stopPropagation();
                event.preventDefault();
                break;
            default:
            // do nothing
        }
    };
    /** The Tag object in availableTags for this value, if there is one. */
    #tagFor(value) {
        return this.availableTags.find((tag) => tag !== null && typeof tag === 'object' && tag.value === value);
    }
    popSelectMenu = () => {
        const { toggleTag } = this;
        const { tagMenu } = this.parts;
        const tags = [...this.availableTags];
        // Compare by VALUE: availableTags may hold Tag objects, and `includes` on those never
        // matches a string, so a tag that IS available was listed a second time as an extra (#189).
        const available = new Set(tags.map((tag) => (tag && typeof tag === 'object' ? tag.value : tag)));
        const extraTags = this.tags.filter((tag) => !available.has(tag));
        if (extraTags.length) {
            tags.push(null, ...extraTags);
        }
        const menuItems = tags.map((tag) => {
            if (tag === '' || tag === null) {
                return null;
            }
            else if (typeof tag === 'object') {
                const colors = tagColors(tag);
                const item = {
                    checked: () => this.tags.includes(tag.value),
                    // caption is optional on Tag; without the fallback a Tag built as { value, color }
                    // rendered a blank row (#189).
                    caption: tag.caption ?? tag.value,
                    ...(colors
                        ? {
                            properties: {
                                class: 'tosi-tag-menu-colored',
                                // `_tagBg` sets the custom property --tag-bg
                                style: {
                                    _tagBg: colors.background,
                                    _tagTextColor: colors.color,
                                },
                            },
                        }
                        : {}),
                    action() {
                        toggleTag(tag.value);
                    },
                };
                return item;
            }
            else {
                return {
                    checked: () => this.tags.includes(tag),
                    caption: tag,
                    action() {
                        toggleTag(tag);
                    },
                };
            }
        });
        ensureTagMenuStyles();
        popMenu({
            target: tagMenu,
            width: 'auto',
            menuItems,
        });
    };
    content = () => [
        // this button is simply here to eat click events sent via a label
        button({ type: 'button', style: { visibility: 'hidden' }, tabindex: -1 }),
        div({
            part: 'tagContainer',
            class: 'row',
        }),
        input({
            part: 'tagInput',
            class: 'elastic',
            ariaLabel: 'Enter new tag',
            onKeydown: this.enterTag,
        }),
        button({
            type: 'button',
            title: 'add tag',
            ariaLabel: 'Select tags from list',
            ariaHaspopup: 'menu',
            ariaExpanded: 'false',
            part: 'tagMenu',
            // Deliberately a wrapper, the exception to the arrow-property rule: popSelectMenu is a
            // documented "replace this method" hook, and passing the property captured the ORIGINAL
            // function at hydration, so a replacement made after connection did nothing (#172).
            onClick: () => this.popSelectMenu(),
        }, chevronDownIcon()),
    ];
    #refocus = -1;
    removeTag = (event) => {
        if (this.editable && !isDisabled(this)) {
            const tag = event.target.closest(TosiTag.tagName);
            // By the value the chip stands for: its caption may be the tag's caption instead (#5463).
            const value = tag.dataset.value ?? tag.caption;
            // The button pressed goes with its tag, and took the focus with it. It goes to the next
            // tag's, the last one's, or the menu's when none is left.
            if (tag.contains(document.activeElement)) {
                this.#refocus = this.tags.indexOf(value);
            }
            this.tags = this.tags.filter((t) => t !== value);
            tag.remove();
            this.queueRender(true);
        }
        event.stopPropagation();
        event.preventDefault();
    };
    render() {
        super.render();
        const { tagContainer, tagMenu, tagInput } = this.parts;
        tagMenu.disabled = isDisabled(this);
        tagInput.value = '';
        tagInput.setAttribute('placeholder', this.placeholder);
        if (this.editable && !isDisabled(this)) {
            tagMenu.toggleAttribute('hidden', false);
            tagInput.toggleAttribute('hidden', !this.textEntry);
        }
        else {
            tagMenu.toggleAttribute('hidden', true);
            tagInput.toggleAttribute('hidden', true);
        }
        this.#nameParts();
        tagContainer.textContent = '';
        for (const tag of this.tags) {
            // The caption the menu shows for this tag, as the menu does (#5463); the value stays the key.
            const chip = tosiTag({
                caption: this.#tagFor(tag)?.caption ?? tag,
                removeable: this.editable && !isDisabled(this),
                removeCallback: this.removeTag,
            });
            chip.dataset.value = tag;
            chip.setAttribute('role', 'listitem');
            // Chips take their colours from the matching Tag in availableTags (#173).
            const colors = tagColors(this.#tagFor(tag));
            if (colors?.background)
                chip.style.setProperty('--tag-bg', colors.background);
            if (colors?.color)
                chip.style.setProperty('--tag-text-color', colors.color);
            tagContainer.append(chip);
        }
        if (this.#refocus > -1) {
            const chips = tagContainer.children;
            const next = chips[Math.min(this.#refocus, chips.length - 1)];
            this.#refocus = -1;
            const button = next?.querySelector('[part="remove"]');
            (button ?? tagMenu).focus();
        }
    }
}
export const tosiTagList = TosiTagList.elementCreator();
