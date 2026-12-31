# dialog

`<tosi-dialog>` is a simple wrapper around the standard HTML `<dialog>` element designed
to make creating dialogs as convenient as possible.

```html
<button>Show Dialog</button>
<tosi-dialog>
  <h3 slot='header'>A Dialog</h3>
  <p>
    Here is some text
  </p>
  <button slot="footer">Custom Button</button>
</tosi-dialog>
```
```js
import { on } from 'tosijs'
import { postNotification } from 'tosijs-ui'

on(
  preview.querySelector('button'),
  'click',
  async () => {
    const response = await preview.querySelector('tosi-dialog').showModal()
    postNotification({
      message: `user clicked ${response}`,
      duration: 2
    })
  }
)
```
```test
const dialog = preview.querySelector('tosi-dialog')
test('dialog renders', () => {
  expect(dialog).toBeTruthy()
  expect(dialog.tagName.toLowerCase()).toBe('tosi-dialog')
})
test('dialog has header slot content', () => {
  const header = dialog.querySelector('[slot="header"]')
  expect(header).toBeTruthy()
  expect(header.textContent).toBe('A Dialog')
})
```

The dialog always supplies its own **OK** button (`part="ok"`, which closes with
`'confirm'`). Buttons you put in the `footer` slot appear **beside** it, not instead of it, so
add a Cancel button there, not a second OK.

## Its name

A screen reader announces a dialog by its heading (the `header` slot), or by an `aria-label` on
the `<tosi-dialog>`. `alert` and `confirm` have their message read with it. For a dialog of your
own whose focus starts past the text that matters, set `describedBy` to the element holding it.

## Closing

Escape closes a menu or a list that is open in the dialog first, and the dialog the next time.

Every way a dialog closes — the OK button, `close(reason)`, a background click when
`closeOnBackgroundClick` is set, **Escape**, or a `<form method="dialog">` — goes through the
same path: `dialogWillClose(reason)` is called, the `showModal()` promise resolves with the
reason, and a `removeOnClose` dialog removes itself. Escape closes with `'cancel'`, and so does
taking an open dialog out of the page.

`dialogWillClose` can **refuse** a close by returning `false`, or a Promise resolving to
`false`. Use it for a dialog that must not be dismissed while it is busy, such as an async save
in flight. `close()` returns whether the dialog closed, or a Promise of that when
`dialogWillClose` is async.

```typescript
const editor = tosiDialog({
  dialogWillClose: () => !saving, // Escape and Cancel do nothing mid-save
})
```

The browser can close a `<dialog>` without asking (a `<form method="dialog">` submission, or a
repeated Escape without fresh user interaction in Chrome). Those cannot be refused; the dialog
still calls `dialogWillClose` and resolves, so nothing waits forever.

## What opens in a dialog

A menu, a `<tosi-select>`'s list, or a tooltip opens above the dialog it is in, and closes with it.
Shortcuts work there too, and one with no modifier, such as `x`, is left alone in a field.

```html
<button class="open">Send a parcel</button>
<tosi-dialog>
  <h3 slot="header">Send a parcel</h3>
  <div class="parcel">
    <label>
      <span>To</span>
      <tosi-select options="Finland,France,Japan,New Zealand" value="Finland"></tosi-select>
    </label>
    <label>
      <span>Reference</span>
      <input placeholder="Try typing an x">
    </label>
    <div class="speed">
      <tosi-menu title="Choose how fast">Speed</tosi-menu>
      <output>Standard</output>
    </div>
    <div class="desk">
      <div class="note">
        A note. Drag its corner.
        <tosi-sizer></tosi-sizer>
      </div>
    </div>
  </div>
</tosi-dialog>
```
```js
const dialog = preview.querySelector('tosi-dialog')
const output = preview.querySelector('output')
const speed = (caption, shortcut) => ({
  caption,
  shortcut,
  action() {
    output.textContent = caption
  },
})
preview.querySelector('tosi-menu').menuItems = [
  speed('Standard', '⌘S'),
  speed('Express', 'x'),
]
preview.querySelector('.open').addEventListener('click', () => dialog.showModal())
```
```css
.parcel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.parcel label,
.parcel .speed {
  display: grid;
  grid-template-columns: 5em 1fr;
  align-items: center;
  gap: 12px;
}
.parcel input {
  box-sizing: border-box;
  width: 100%;
  margin: 0;
}
.parcel .speed tosi-menu {
  justify-self: start;
}
.parcel .desk {
  position: relative;
  height: 120px;
}
.parcel .note {
  position: absolute;
  width: 100%;
  height: 70px;
  min-width: 180px;
  min-height: 70px;
  max-width: 100%;
  max-height: 100%;
  padding: 8px;
  box-sizing: border-box;
  box-shadow: inset 0 0 0 1px #8888;
}
```

## Static Functions

`TosiDialog` provides static async functions to replace the built-in dialogs provided by
the browser.

- `alert(message, options?): Promise<undefined>`
- `confirm(message, options?): Promise<boolean>`
- `prompt(message, options?): Promise<string | null>`

`options` is the title as a string, or an object:

| option | |
|---|---|
| `title` | the heading (default Alert, Confirm or Prompt) |
| `ok` | the OK button's caption: name what it does, e.g. `'Delete request'` (default OK) |
| `cancel` | the Cancel button's caption, for `confirm` and `prompt` (default Cancel) |
| `danger` | a destructive action: the OK button looks it, and Cancel takes the first focus, so Enter doesn't delete anything by reflex |
| `localized` | the message, title and captions are keys in your localization table, so translate them |
| `value` | what `prompt`'s field starts with |

```typescript
if (await TosiDialog.confirm('The request and its history will be gone.', {
  title: 'Delete this request?',
  ok: 'Delete request',
  danger: true,
})) {
  deleteRequest()
}
```

The default title and captions go through [localize](/localize/), so a table with rows for
`OK`, `Cancel`, `Alert`, `Confirm` and `Prompt` translates them. What you pass in is shown as
given, unless you add `localized: true`. A `<tosi-dialog>` of your own translates its OK button
the same way, each time it opens, unless you relabelled it (`dialog.parts.ok`).

A danger button uses `--dialog-danger-bg` (falling back to `--tosi-error`, then `#c00`) and
`--dialog-danger-color` (`#fff`); add the class `danger` to `parts.ok` to use it in a dialog of
your own.

The older form, `prompt(message, title, currentValue)`, still works.

You can look at the code that implements them to see how to leverage `TosiDialog` to build
more complex, bespoke dialogs that can be used just as conveniently.

```js
import { elements } from 'tosijs'
import { TosiDialog, postNotification } from 'tosijs-ui'

const { button, div } = elements

preview.append(
  div(
    {
      style: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        gap: 10
      }
    },
    button(
      {
        async onClick() {
          await TosiDialog.alert('This is an alert')
          postNotification({
            message: 'alert dismissed',
            duration: 2
          })
        }
      },
      'TosiDialog.alert',
    ),
    button(
      {
        async onClick() {
          const confirmed = await TosiDialog.confirm('Can you confirm?')
          postNotification({
            message: `user ${confirmed ? 'confirmed' : 'cancelled'}`,
            duration: 2
          })
        }
      },
      'TosiDialog.confirm',
    ),
    button(
      {
        async onClick() {
          const confirmed = await TosiDialog.confirm(
            'The request and its history will be gone.',
            { title: 'Delete this request?', ok: 'Delete request', danger: true }
          )
          postNotification({
            message: confirmed ? 'deleted (not really)' : 'kept',
            duration: 2
          })
        }
      },
      'TosiDialog.confirm, danger',
    ),
    button(
      {
        async onClick() {
          const text = await TosiDialog.prompt('Enter some text please')
          postNotification({
            message: text !== null ? `user entered "${text}"`: 'user cancelled',
            duration: 2
          })
        }
      },
      'TosiDialog.prompt',
    ),
  ),
)
```
```css
.preview {
  padding: 10px;
}
```
