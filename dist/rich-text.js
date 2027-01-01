/*#
# rich text

`<tosi-rich-text>` is a simple and easily extensible `document.execCommand` WYSIWYG editor with some conveniences.
The class name is `RichText` and the ElementCreator is `tosiRichText`.

## Widget sets

### `default` widgets

```html
<tosi-rich-text>
<h3>Heading</h3>
<p>And some <b>text</b></p>
</tosi-rich-text>
```
```css
tosi-rich-text {
  background: white;
}

tosi-rich-text [part="toolbar"] {
  background: #f8f8f8;
}

tosi-rich-text [part="doc"] {
  padding: 20px;
}
```

### `minimal` widgets

```html
<tosi-rich-text widgets="minimal">
<h3>Heading</h3>
<p>And some <b>text</b></p>
</tosi-rich-text>
```
```css
tosi-rich-text {
  background: white;
}

tosi-rich-text [part="toolbar"] {
  background: #f8f8f8;
}

tosi-rich-text [part="doc"] {
  padding: 20px;
}
```

By default, `<tosi-rich-text>` treats its initial contents as its document, but you can also set (and get)
its `value`.

> `value` is HTML, and is not sanitized: scripts in it, such as an `<img onerror>`, run. Sanitize what
> you didn't write before you set it, and what someone submits before you show it to anyone else.

## toolbar

`<tosi-rich-text>` elements have a `toolbar` slot (actually a tosi-slot because it doesn't use
the shadowDOM).

If you set the `widgets` attribute to `default` or `minimal` you will get a toolbar
for free. Or you can add your own custom widgets.

A button for something that is on or off where the caret is (bold, a list, an alignment) says
which with `aria-pressed`, your own `commandButton`s included.

## helper functions

A number of helper functions are available, including:

- `commandButton(title: string, command: string, iconClass: string)`
- `blockStyle(options: Array<{caption: string, tagType: string}>)`
- `spacer(width = '10px')`
- `elastic(width = '10px')`

These each create a toolbar widget. A `blockStyle`-generated `<select>` element will
automatically have its value changed based on the current selection.

## properties

A `<tosi-rich-text>` element also has `selectedText` and `selectedBlocks` properties, allowing
you to easily perform operations on text selections, and a `selectionChange` callback (which
simply passes through document `selectionchange` events, but also passes a reference to
the `<tosi-rich-text>` component).

## Form Integration

`<tosi-rich-text>` is form-associated, making it work directly in native forms:

```html
<form class="richtext-form">
  <label>
    <b>Compose message (required):</b>
    <tosi-rich-text name="content" widgets="minimal" required style="height: 150px">
    </tosi-rich-text>
  </label>
  <button type="submit">Submit</button>
  <button type="reset">Reset</button>
  <pre class="output" style="max-height: 100px; overflow: auto"></pre>
</form>
```
```css
.preview .richtext-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.preview .richtext-form label {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.preview tosi-rich-text {
  background: white;
}
.preview tosi-rich-text [part="toolbar"] {
  background: #f8f8f8;
}
```
```js
const form = preview.querySelector('.richtext-form')
form.addEventListener('submit', (e) => {
  e.preventDefault()
  const data = new FormData(form)
  form.querySelector('.output').textContent = 'Content: ' + data.get('content')
})
```
*/
/*{ "parent": "Form Components", "description": "<tosi-rich-text> is a small, extensible WYSIWYG editor with a customizable toolbar, editing its own contents or a value you set." }*/
import { elements, deprecated, withAttributes, } from 'tosijs';
import { alignLeft as alignLeftIcon } from './icons/alignLeft.js';
import { alignCenter as alignCenterIcon } from './icons/alignCenter.js';
import { alignRight as alignRightIcon } from './icons/alignRight.js';
import { listBullet as listBulletIcon } from './icons/listBullet.js';
import { listNumber as listNumberIcon } from './icons/listNumber.js';
import { indent as indentIcon } from './icons/indent.js';
import { outdent as outdentIcon } from './icons/outdent.js';
import { fontBold as fontBoldIcon } from './icons/fontBold.js';
import { fontItalic as fontItalicIcon } from './icons/fontItalic.js';
import { fontUnderline as fontUnderlineIcon } from './icons/fontUnderline.js';
import { tosiSelect, TosiSelect } from './select.js';
import { spacer as layoutSpacer } from './layout.js';
import { accessibleName, keepNamed, passFocusIn, setAttr } from './a11y.js';
import { isDisabled } from './form-control.js';
import { localizeAt } from './locale-scope.js';
const { tosiSlot, div, button } = elements;
const blockStyles = [
    {
        caption: 'Title',
        tagType: 'H1',
    },
    {
        caption: 'Heading',
        tagType: 'H2',
    },
    {
        caption: 'Subheading',
        tagType: 'H3',
    },
    {
        caption: 'Minor heading',
        tagType: 'H4',
    },
    {
        caption: 'Body',
        tagType: 'P',
    },
    {
        caption: 'Code Block',
        tagType: 'PRE',
    },
];
export function blockStyle(options = blockStyles) {
    return tosiSelect({
        title: 'paragraph style',
        slot: 'toolbar',
        class: 'block-style',
        options: options.map(({ caption, tagType }) => ({
            caption,
            value: `formatBlock,${tagType}`,
        })),
    });
}
const spacer = () => layoutSpacer({ slot: 'toolbar' });
export function commandButton(title, dataCommand, icon) {
    return button({ slot: 'toolbar', dataCommand, title }, icon);
}
const paragraphStyleWidgets = () => [
    commandButton('left-justify', 'justifyLeft', alignLeftIcon()),
    commandButton('center', 'justifyCenter', alignCenterIcon()),
    commandButton('right-justify', 'justifyRight', alignRightIcon()),
    spacer(),
    commandButton('bullet list', 'insertUnorderedList', listBulletIcon()),
    commandButton('numbered list', 'insertOrderedList', listNumberIcon()),
    spacer(),
    commandButton('indent', 'indent', indentIcon()),
    commandButton('outdent', 'outdent', outdentIcon()),
];
const characterStyleWidgets = () => [
    commandButton('bold', 'bold', fontBoldIcon()),
    commandButton('italic', 'italic', fontItalicIcon()),
    commandButton('underline', 'underline', fontUnderlineIcon()),
];
const minimalWidgets = () => [
    blockStyle(),
    spacer(),
    ...characterStyleWidgets(),
];
export const richTextWidgets = () => [
    blockStyle(),
    spacer(),
    ...paragraphStyleWidgets(),
    spacer(),
    ...characterStyleWidgets(),
];
// Commands that are on or off where the caret is; the rest (indent, undo) only do something.
const TOGGLES = [
    'bold',
    'italic',
    'underline',
    'strikeThrough',
    'subscript',
    'superscript',
    'justifyLeft',
    'justifyCenter',
    'justifyRight',
    'justifyFull',
    'insertOrderedList',
    'insertUnorderedList',
];
export class RichText extends withAttributes({
    widgets: 'default',
    name: '',
    required: false,
    disabled: false,
}) {
    static preferredTagName = 'tosi-rich-text';
    static lightStyleSpec = {
        ':host': {
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
        },
        ':host [part="toolbar"]': {
            touchAction: 'manipulation',
            padding: 4,
            display: 'flex',
            gap: '0px',
            flex: '0 0 auto',
            flexWrap: 'wrap',
        },
        ':host [part="toolbar"] > button': {
            // The default for these icons; a theme's `--tosi-icon-size` still wins.
            _tosiIconHostSize: '18px',
            // WCAG 2.5.8's minimum target: a page whose buttons have no padding made them 16px.
            minHeight: '24px',
            minWidth: '24px',
        },
    };
    static formAssociated = true;
    isInitialized = false;
    savedValue = '';
    // Form lifecycle callbacks
    formDisabledCallback() {
        this.queueRender();
    }
    formResetCallback() {
        this.value = '';
    }
    _value = '';
    get value() {
        return this.isInitialized ? this.parts.doc.innerHTML : this._value;
    }
    set value(docHtml) {
        const oldValue = this._value;
        this._value = docHtml;
        if (this.isInitialized) {
            if (this.parts.doc.innerHTML !== docHtml) {
                this.parts.doc.innerHTML = docHtml;
            }
            this.#sent = this.value;
        }
        // Notify tosijs of the change for form value updates
        if (oldValue !== docHtml && this.internals) {
            this.internals.setFormValue(docHtml);
        }
    }
    blockElement(elt) {
        const { doc } = this.parts;
        while (elt.parentElement !== null && elt.parentElement !== doc) {
            elt = elt.parentElement;
        }
        return elt.parentElement === doc ? elt : undefined;
    }
    get selectedBlocks() {
        const { doc } = this.parts;
        const selObject = window.getSelection();
        if (selObject === null) {
            return [];
        }
        const blocks = [];
        for (let i = 0; i < selObject.rangeCount; i++) {
            const range = selObject.getRangeAt(i);
            if (!doc.contains(range.commonAncestorContainer)) {
                continue;
            }
            /*
            A range that starts or ends at the editor itself (an empty editor, select-all) has the
            editor as its container and a child index as its offset. Asking blockElement() for the
            editor gave undefined, which then crashed on `.nextElementSibling` (#5412).
            */
            const at = (container, offset, end) => {
                if (container !== doc)
                    return this.blockElement(container);
                const child = doc.childNodes[end ? offset - 1 : offset] ??
                    (end ? doc.lastChild : doc.firstChild);
                return child ? this.blockElement(child) : undefined;
            };
            let block = at(range.startContainer, range.startOffset, false);
            const lastBlock = at(range.endContainer, range.endOffset, true) ?? block;
            if (block == null)
                continue;
            blocks.push(block);
            while (block !== lastBlock) {
                block = block.nextElementSibling;
                if (block == null)
                    break;
                blocks.push(block);
            }
        }
        return blocks;
    }
    get selectedText() {
        const selObject = window.getSelection();
        if (selObject === null) {
            return '';
        }
        return this.selectedBlocks.length ? selObject.toString() : '';
    }
    selectionChange = () => {
        /* no not care */
    };
    /** The style the toolbar's menu shows because the caret is in it, not because it was picked. */
    #blockStyle = '';
    handleSelectChange = (event) => {
        const target = event.target;
        const select = target?.closest(TosiSelect.tagName);
        if (select == null) {
            return;
        }
        // One that the page put in the toolbar is the page's: it hears of it as before.
        if (!select.matches('.block-style')) {
            this.doCommand(select.value);
            return;
        }
        // It is a button of ours, and no news to the page's form.
        event.stopPropagation();
        if (select.value === this.#blockStyle)
            return;
        this.#blockStyle = select.value;
        this.doCommand(select.value);
    };
    /** What `change` was last sent for. */
    #sent = '';
    /*
    As a <textarea> does: when somebody has edited it and goes elsewhere, not at every letter, which
    `input` is for, and not for a value the app sets.
    */
    #commit = () => {
        const { value } = this;
        if (value === this.#sent)
            return;
        this.#sent = value;
        this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    };
    handleButtonClick = (event) => {
        const target = event.target;
        const button = target?.closest('button');
        if (button == null) {
            return;
        }
        this.doCommand(button.dataset.command);
    };
    content = [
        tosiSlot({
            name: 'toolbar',
            part: 'toolbar',
            role: 'toolbar',
            onClick: this.handleButtonClick,
            onChange: this.handleSelectChange,
        }),
        div({
            part: 'doc',
            contenteditable: true,
            // An editable <div> is announced as nothing in particular; it is a text field.
            role: 'textbox',
            ariaMultiline: 'true',
            style: {
                flex: '1 1 auto',
                outline: 'none',
            },
        }),
        tosiSlot({
            part: 'content',
        }),
    ];
    doCommand(command) {
        if (command === undefined) {
            return;
        }
        const args = command.split(',');
        document.execCommand(args[0], false, ...args.slice(1));
        // From a button that has the focus, the editor isn't going to lose it.
        if (document.activeElement !== this.parts.doc)
            this.#commit();
    }
    updateBlockStyle() {
        const select = this.parts.toolbar.querySelector('.block-style');
        if (select === null) {
            return;
        }
        let blockTags = this.selectedBlocks.map((block) => block.tagName);
        blockTags = [...new Set(blockTags)];
        this.#blockStyle =
            blockTags.length === 1 ? `formatBlock,${blockTags[0]}` : '';
        select.value = this.#blockStyle;
    }
    /** Says on each toggle button whether it is on for the selection. */
    updateToggles() {
        if (!this.selectedBlocks.length)
            return;
        const buttons = this.parts.toolbar.querySelectorAll('[data-command]');
        for (const el of Array.from(buttons)) {
            const command = el.dataset.command ?? '';
            if (TOGGLES.includes(command)) {
                const on = document.queryCommandState?.(command) === true;
                el.setAttribute('aria-pressed', String(on));
            }
        }
    }
    // Check if the editor has meaningful content
    hasContent() {
        const text = this.parts.doc.textContent || '';
        return text.trim().length > 0;
    }
    // Update form value and validity when content changes
    handleInput = () => {
        if (this.internals) {
            this.internals.setFormValue(this.parts.doc.innerHTML);
            this.updateValidity();
        }
    };
    updateValidity() {
        if (this.internals) {
            if (this.required && !this.hasContent()) {
                this.internals.setValidity({ valueMissing: true }, 'Please enter some content', this.parts.doc);
            }
            else {
                this.internals.setValidity({});
            }
        }
    }
    connectedCallback() {
        passFocusIn(this, () => this.parts.doc);
        super.connectedCallback();
        const { doc, content } = this.parts;
        if (!this.isInitialized && this._value) {
            // A value given before it was on the page was dropped. It wins over the slot.
            doc.innerHTML = this._value;
        }
        else if (content.innerHTML !== '' && doc.innerHTML === '') {
            doc.innerHTML = content.innerHTML;
            content.innerHTML = '';
        }
        this.isInitialized = true;
        this.#sent = this.value;
        content.style.display = 'none';
        // Listen for content changes
        doc.addEventListener('input', this.handleInput);
        doc.addEventListener('blur', this.#commit);
        // Initialize validity state
        this.updateValidity();
        document.addEventListener('selectionchange', this.handleSelectionChange);
        keepNamed(this, this.#nameParts);
    }
    #nameParts = () => {
        const { toolbar, doc } = this.parts;
        setAttr(doc, 'aria-label', accessibleName(this) || localizeAt(this, 'Rich text'));
        setAttr(toolbar, 'aria-label', localizeAt(this, 'Formatting'));
    };
    disconnectedCallback() {
        super.disconnectedCallback();
        document.removeEventListener('selectionchange', this.handleSelectionChange);
    }
    handleSelectionChange = (event) => {
        this.updateBlockStyle();
        this.updateToggles();
        this.selectionChange(event, this);
    };
    render() {
        const { toolbar, doc } = this.parts;
        super.render();
        this.#nameParts();
        setAttr(doc, 'aria-required', this.required ? 'true' : null);
        const disabled = isDisabled(this);
        doc.contentEditable = disabled ? 'false' : 'true';
        setAttr(doc, 'aria-disabled', disabled ? 'true' : null);
        toolbar.inert = disabled;
        if (toolbar.children.length === 0) {
            switch (this.widgets) {
                case 'minimal':
                    toolbar.append(...minimalWidgets());
                    break;
                case 'default':
                    toolbar.append(...richTextWidgets());
                    break;
            }
        }
    }
}
export const tosiRichText = RichText.elementCreator();
/** @deprecated Use tosiRichText instead (tag is now <tosi-rich-text>) */
export const richText = deprecated((...args) => tosiRichText(...args), 'richText is deprecated, use tosiRichText instead (tag is now <tosi-rich-text>)');
