/*#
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

*/

/*{ "headTitle": "<tosi-dialog> modal dialogs and prompts — tosijs-ui", "parent": "Components", "description": "<tosi-dialog> wraps the native <dialog> element with an OK button, a footer slot, and promise-based alert, confirm and prompt helpers." }*/
import { Component, PartsMap, elements, on, vars, varDefault } from 'tosijs'
import { findHighestZ } from './track-drag.js'
// localize-core, not localize: the same table, without pulling select and menu into a dialog
import { localize } from './localize-core.js'
import { localizeAt } from './locale-scope.js'
import { accessibleName, setAttr } from './a11y.js'
import {
  chainElevation,
  chainRadius,
  chainSurface,
  chainSurfaceFilter,
  chainText,
} from './theme-chain.js'

const { dialog, button, header, footer, tosiSlot, h3, p, label, input, div } =
  elements

interface DialogParts extends PartsMap {
  dialog: HTMLDialogElement
  ok: HTMLButtonElement
}

/** Options for `TosiDialog.alert`, `confirm` and `prompt`. */
export interface DialogOptions {
  /** The heading. Default: Alert, Confirm or Prompt, localized. */
  title?: string
  /** The OK button's caption. Name what it does ("Delete request"). Default: OK, localized. */
  ok?: string
  /** The Cancel button's caption (`confirm` and `prompt`). Default: Cancel, localized. */
  cancel?: string
  /** A destructive action: the OK button looks it, and Cancel takes the first focus. */
  danger?: boolean
  /** The message, title and captions are keys in your localization table: translate them. */
  localized?: boolean
  /**
   * The language to show it in, when not the app's: sets `lang` on the dialog, so its words and
   * anything localized inside it follow. A payer's confirmation beside a seller's UI.
   */
  lang?: string
}

/** Options for `TosiDialog.prompt`. */
export interface PromptOptions extends DialogOptions {
  /** What the field starts with. */
  value?: string
}

const dialogOptions = <T extends DialogOptions>(
  options: string | T | undefined
): T =>
  (typeof options === 'string' ? { title: options } : (options ?? {})) as T

// The library's own words always go through localize; the caller's only when they ask.
const wording = ({ localized, lang }: DialogOptions) => {
  const say = (text: string) => localize(text, null, { locale: lang })
  return (text: string | undefined, fallback = ''): string =>
    text === undefined ? say(fallback) : localized ? say(text) : text
}

/*
Put a helper's dialog on the page with its OK button labelled and showing. The parts exist only
once the dialog is in the document.
*/
function present(helper: TosiDialog, options: DialogOptions): void {
  if (options.lang !== undefined) helper.lang = options.lang
  document.body.append(helper)
  if (options.ok !== undefined) {
    helper.parts.ok.textContent = wording(options)(options.ok)
  }
  helper.parts.ok.classList.toggle('danger', !!options.danger)
  helper.showModal()
}

export class TosiDialog extends Component<DialogParts> {
  static preferredTagName = 'tosi-dialog'

  static lightStyleSpec = {
    ':host > dialog::backdrop': {
      backdropFilter: 'blur(8px)',
    },
    ':host > dialog:not([open])': {
      display: 'none',
    },
    ':host > dialog[open]': {
      minWidth: 300,
      border: 0,
      borderRadius: chainRadius(2),
      overflow: 'hidden',
      maxHeight: 'calc(100% - 20px)',
      padding: 0,
      display: 'flex',
      flexDirection: 'column',
      gap: 5,
      _dialogShadow: chainElevation.high(
        varDefault.menuShadow('0 5px 10px #0004')
      ),
      _dialogBackground: chainSurface(varDefault.background('#fafafa')),
      backdropFilter: chainSurfaceFilter,
      _dialogColor: chainText('#222'),
      boxShadow: vars.dialogShadow,
      background: vars.dialogBackground,
      color: vars.dialogColor,
    },
    // Not a menu popped in it, nor the notifications, which are put here too (top-layer.ts).
    ':host > dialog > :where(:not(tosi-float, tosi-notification))': {
      padding: '0 20px',
    },
    ':host > dialog > header': {
      display: 'flex',
      justifyContent: 'center',
      gap: 10,
    },
    ':host > dialog > footer': {
      display: 'flex',
      justifyContent: 'flex-end',
      gap: 10,
      paddingBottom: 20,
    },
    // The footer's own buttons are its flex items, so two of them get the gap too.
    ':host > dialog > footer > tosi-slot': {
      display: 'contents',
    },
    ':host > dialog > footer > button.danger': {
      background: varDefault.dialogDangerBg(varDefault.tosiError('#c00')),
      color: varDefault.dialogDangerColor('#fff'),
    },
  }

  static async alert(
    message: string,
    options?: string | DialogOptions
  ): Promise<void> {
    const o = dialogOptions(options)
    const say = wording(o)
    const text = say(message)
    return new Promise((resolve) => {
      const said = text.includes('\n')
        ? elements.pre({ style: { whiteSpace: 'pre-wrap', margin: 0 } }, text)
        : p(text)
      const alertDialog = tosiDialog(
        {
          removeOnClose: true,
          describedBy: said,
          closeOnBackgroundClick: true,
          dialogWillClose() {
            resolve()
          },
        },
        h3({ slot: 'header' }, say(o.title, 'Alert')),
        said
      )
      present(alertDialog, o)
    })
  }

  static async confirm(
    message: string,
    options?: string | DialogOptions
  ): Promise<boolean> {
    const o = dialogOptions(options)
    const say = wording(o)
    return new Promise((resolve) => {
      const cancel = button(
        {
          slot: 'footer',
          onClick() {
            confirmDialog.close()
          },
        },
        say(o.cancel, 'Cancel')
      )
      const said = p(say(message))
      const confirmDialog = tosiDialog(
        {
          removeOnClose: true,
          describedBy: said,
          dialogWillClose(reason?: string) {
            resolve(reason === 'confirm')
          },
          // Enter on a destructive OK should never be the reflex that deletes something.
          ...(o.danger ? { initialFocus: () => cancel.focus() } : {}),
        },
        h3({ slot: 'header' }, say(o.title, 'Confirm')),
        said,
        cancel
      )
      present(confirmDialog, o)
    })
  }

  static async prompt(
    message: string,
    options?: string | PromptOptions,
    currentValue?: string
  ): Promise<string | null> {
    const o = dialogOptions(options)
    const say = wording(o)
    return new Promise((resolve) => {
      const inputField = input({ value: currentValue ?? o.value ?? '' })
      const promptDialog = tosiDialog(
        {
          removeOnClose: true,
          dialogWillClose(reason?: string) {
            resolve(reason === 'confirm' ? inputField.value : null)
          },
          initialFocus() {
            inputField.focus()
          },
        },
        h3({ slot: 'header' }, say(o.title, 'Prompt')),
        p(
          label(
            {
              style: {
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'stretch',
                gap: 5,
              },
            },
            div(say(message)),
            inputField
          )
        ),
        button(
          {
            slot: 'footer',
            onClick() {
              promptDialog.close()
            },
          },
          say(o.cancel, 'Cancel')
        )
      )
      present(promptDialog, o)
    })
  }

  removeOnClose = false
  closeOnBackgroundClick = false

  constructor() {
    super()
    on(this, 'click', (event: MouseEvent) => {
      if (!this.closeOnBackgroundClick) return
      const dlg = this.parts.dialog
      if (event.target === dlg) {
        const rect = dlg.getBoundingClientRect()
        const inside =
          rect.width > 0 &&
          rect.height > 0 &&
          event.clientX >= rect.left &&
          event.clientX <= rect.right &&
          event.clientY >= rect.top &&
          event.clientY <= rect.bottom
        if (!inside) this.close()
      } else if (event.target === this) {
        this.close()
      }
    })
  }

  /**
  Called before the dialog closes, with the reason (`'confirm'`, `'cancel'`, or whatever was
  passed to `close()`). Return `false` — or a Promise resolving to `false` — to refuse the
  close, e.g. while an async save is in flight: a dialog that cannot be cancelled must not
  look as though it was.
  */
  dialogWillClose = (
    _reason = 'cancel'
  ): void | boolean | Promise<void | boolean> => {
    /* override to observe or veto */
  }

  initialFocus() {
    this.parts.ok.focus()
  }

  #modalResolution = (_outcome: string | null) => {
    /* noop */
  }

  /*
  True once this showing's close side effects have run — resolution, removal — so that no path
  runs them twice. Every route to "closed" funnels into #finish, and there are three: close()
  (buttons, background click, callers), Escape (the native `cancel`), and the browser closing
  the element on its own (the native `close` event, below).
  */
  #settled = false

  // The caption this dialog last gave its own OK button. One the app relabelled is left alone.
  #okCaption = ''

  showModal = (): Promise<string | null> => {
    const { ok } = this.parts
    if (ok.textContent === this.#okCaption) {
      // in the language of the moment, not the one the page had when this dialog was made
      ok.textContent = this.#okCaption = localizeAt(this, 'OK')
    }
    this.style.zIndex = String(findHighestZ())
    this.#nameDialog()
    this.#settled = false
    return new Promise((resolve) => {
      this.#modalResolution = resolve
      this.parts.dialog.showModal()
      requestAnimationFrame(() => {
        this.initialFocus()
      })
    })
  }

  /*
  A dialog is announced by its name as it opens, and it had none. Its name is the one given to
  <tosi-dialog>, else its heading. `describedBy` is the message of `alert` and `confirm`, read
  with it: the focus goes to a button, past the text that says what the button does.
  */
  describedBy: Element | null = null
  #nameDialog(): void {
    const element = this.parts.dialog
    const heading = element.querySelector(':scope > header')
    const name = accessibleName(this)
    setAttr(element, 'aria-label', name)
    const labelled = !name && heading?.textContent?.trim()
    if (labelled) heading!.id ||= `${this.instanceId}-heading`
    setAttr(element, 'aria-labelledby', labelled ? heading!.id : null)
    if (this.describedBy) this.describedBy.id ||= `${this.instanceId}-message`
    setAttr(element, 'aria-describedby', this.describedBy?.id)
  }

  /**
  Close the dialog unless `dialogWillClose` vetoes it. Returns whether it closed — a Promise
  of that when `dialogWillClose` is async.
  */
  close = (reason = 'cancel'): boolean | Promise<boolean> => {
    if (this.#settled) {
      return true
    }
    const verdict = this.dialogWillClose(reason)
    if (verdict instanceof Promise) {
      return verdict.then((v) => (v === false ? false : this.#finish(reason)))
    }
    return verdict === false ? false : this.#finish(reason)
  }

  #finish(reason: string): true {
    if (this.#settled) {
      return true
    }
    this.#settled = true
    this.#modalResolution(reason)
    if (this.parts.dialog.open) {
      this.parts.dialog.close()
    }
    if (this.removeOnClose) {
      this.remove()
    }
    return true
  }

  /*
  Escape (#183). The browser would close the <dialog> itself and bypass close(), so the static
  helpers never resolved and removeOnClose leaked the element. Take the close over instead,
  which is also what lets dialogWillClose veto it.
  */
  handleCancel = (event: Event) => {
    // Not that of a file input in the dialog, whose picker was dismissed: it bubbles.
    if (event.target !== this.parts.dialog) return
    event.preventDefault()
    this.close('cancel')
  }

  /*
  The browser can still close the element without asking: Chrome's close-watcher makes a repeat
  `cancel` non-cancelable without fresh user activation, and `<form method="dialog">` closes it
  directly. Too late to veto, so tell dialogWillClose and settle, rather than hang the caller.
  */
  handleNativeClose = () => {
    // It comes a moment after the closing, so if the dialog is open, it has been shown again since.
    if (this.#settled || this.parts.dialog.open) {
      return
    }
    const reason = this.parts.dialog.returnValue || 'cancel'
    this.dialogWillClose(reason)
    this.#finish(reason)
  }

  /*
  Taken out of the page while open, by a router or a container being cleared: too late to veto,
  so settle as a cancel. It left `showModal()`, and `TosiDialog.confirm` and friends, pending for
  ever (#260). Waiting a microtask lets a dialog be moved.
  */
  disconnectedCallback(): void {
    super.disconnectedCallback()
    queueMicrotask(() => {
      if (this.isConnected || this.#settled || !this.parts.dialog.open) return
      this.dialogWillClose('cancel')
      this.#finish('cancel')
    })
  }

  ok = () => {
    this.close('confirm')
  }

  content = () =>
    dialog(
      {
        part: 'dialog',
        onCancel: this.handleCancel,
        onClose: this.handleNativeClose,
      },
      header(tosiSlot({ name: 'header' })),
      tosiSlot(),
      footer(
        tosiSlot({ name: 'footer' }),
        button(
          { part: 'ok', onClick: this.ok },
          (this.#okCaption = localizeAt(this, 'OK'))
        )
      )
    )
}

export const tosiDialog = TosiDialog.elementCreator()
