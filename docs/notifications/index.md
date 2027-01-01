# notifications

`TosiNotification` provides a singleton custom `<tosi-notification>` element that manages
a list of notifications.

Notifications stack up from the bottom of the screen, newest on top. Up to
`TosiNotification.maxVisible` (3) they sit in a column. Past that, the newest three stay in view
and the lowest of them becomes the front of a stack: older notifications sit underneath it,
newest first, each one's lower edge showing below
the card in front by `TosiNotification.stackOffsets` (`[16, 8, 4]`, in px: each peeks out half
as far as the last). A card in the stack is only its edge: the front card's size, its content
hidden. Any beyond the offsets are hidden until the ones in front are closed. Close the front
card and the next one comes forward, its content fading in.

When more than one notification is showing, a **Dismiss all** button sits centred at the bottom,
over the edges of any stacked cards. Its × is in the colour of the most severe notification open,
hidden ones included. It closes every notification, firing each one's `close` callback as if the
user had closed it; `TosiNotification.dismissAll()` does the same from code.

A long message is cut off with an ellipsis after four lines (`--notification-max-lines`), so the
close button always stays in view; the full text is the notification's tooltip, and screen
readers get all of it.

You can post a notification simply with `TosiNotification.post()` or `postNotification()`.

```
interface NotificationSpec {
  message: string
  type?: 'success' | 'info' | 'log' | 'warn' | 'error' | 'progress' // default 'info'
  icon?: SVGElement | string // defaults to the type's icon
  duration?: number
  progress?: () => number    // return percentage completion
  close?: () => void
  color?: string             // the icon's colour, used as given
}
```

If you provide a `progress` callback (which is assumed to return a number from `0-100`, with
100+ indicating completion) then `TosiNotification` will poll it every second until the
task completes or the notification is closed. Returning 100 or more will automatically close
the notification.

If you configure a notification's `type = "progress"` but don't provide a `progress` callback
then an indefinite `<progress>` element will be displayed.

If you provide a `close` callback, it will be fired if the user closes the notification.

`postNotification` returns a callback function that closes the note programmatically (e.g.
when an operation completes). This will *also* call any `close` callback function you
provided. (The progress demos in the example exercise this functionality.)

```js
import { postNotification, TosiNotification, icons } from 'tosijs-ui'

const form = preview.querySelector('tosi-form')
const submit = preview.querySelector('.submit')
const closeButton = preview.querySelector('.close')

let close
// read the field itself: the form's value omits a field nobody has edited
const maxVisible = () =>
  Number(preview.querySelector('tosi-field[key=maxVisible] input').value) || 3

form.submitCallback = (value, isValid) => {
  if (!isValid) return
  TosiNotification.maxVisible = maxVisible()
  if (value.type.startsWith('progress')) {
    const startTime = Date.now()
    const { message, duration, icon } = value
    close = postNotification({
      message,
      type: 'progress',
      icon,
      progress: value.type === 'progress' ? () => (Date.now() - startTime) / (10 * duration) : undefined,
      close: () => { postNotification(`${value.message} cancelled`) },
    })
  } else {
    close = postNotification(value)
  }
  closeButton.disabled = false
}

submit.addEventListener('click', form.submit)
preview.querySelector('.burst').addEventListener('click', () => {
  TosiNotification.maxVisible = maxVisible()
  const types = ['error', 'warn', 'info', 'success', 'log']
  for (let i = 1; i <= 8; i++) {
    postNotification({ message: `Notification ${i} of 8`, type: types[i % types.length] })
  }
})
closeButton.addEventListener('click', () => {
  if (close) {
    close()
  }
})

postNotification({
  message: 'Welcome to tosijs-ui notifications, this message will disappear in 2s',
  duration: 2
})
```
```html
<tosi-form>
  <h3 slot="header">Notification Test</h3>
  <tosi-field caption="Message" key="message" type="string" value="This is a test…"></tosi-field>
  <tosi-field caption="Type" key="type" value="info">
    <tosi-select slot="input"
      options="error,warn,info,success,log,,progress,progress (indefinite)"
    ></tosi-select>
  </tosi-field>
  <tosi-field caption="Icon" key="icon" value="info">
    <tosi-select slot="input"
      options="info,bug,thumbsUp,thumbsDown,message,spin120Loader"
    ></tosi-select>
  </tosi-field>
  <tosi-field caption="Duration" key="duration" type="number" value="2"></tosi-field>
  <tosi-field caption="Max visible" key="maxVisible" type="number" value="3"></tosi-field>
  <button slot="footer" class="close" disabled>Close Last Notification</button>
  <button slot="footer" class="burst">Post 8</button>
  <span slot="footer" class="elastic"></span>
  <button slot="footer" class="submit">Post Notification</button>
</tosi-form>
```
```css
tosi-form {
  height: 100%;
}

tosi-form::part(content) {
  display: flex;
  flex-direction: column;
  padding: 10px;
  gap: 10px;
  background: var(--background);
}

tosi-form::part(header),
tosi-form::part(footer) {
  background: #eee;
  justify-content: center;
  padding: 10px;
}

tosi-form h3 {
  margin: 0;
}

tosi-form label {
  display: grid;
  grid-template-columns: 120px 1fr;
}
```
```test
test('notification singleton exists', async () => {
  await waitMs(100)
  const notification = document.querySelector('tosi-notification')
  expect(notification).toBeTruthy()
})
test('form renders', () => {
  const form = preview.querySelector('tosi-form')
  expect(form).toBeTruthy()
})
```

## `postNotification(spec: NotificationSpec | string)`

This is simply a wrapper for `TosiNotification.post()`.

## Colours and icons

A notification is a card of the theme's: its surface, blur, corners and elevation, and its text
in the theme's text colour (`--tosi-text`). What sets one type apart is the icon, in its shape
and its colour, and nothing else, so an error looks like an error in any theme without ringing
the card in a red that suits none of them.

- **Shape:** an error has a circled `!`, a warning a triangle, a success a circled tick, a log a
  speech bubble; info and progress have the info icon. Pass `icon` to choose another.
- **Colour:** a hue (red, amber, green), mixed with the text colour, so it is darker on a light
  card and lighter on a dark one and reads on both. Info and progress take the theme's accent; a
  log is the text colour, muted. Each type's colour is a variable (`--notification-error-color`,
  `--notification-warn-color`, `--notification-success-color`, `--notification-info-color`,
  `--notification-progress-color`, `--notification-log-color`), and a note's own `color` is used
  exactly as given.

`--notification-bg`, `--notification-text-color` and `--notification-shadow` still override the
card, and `--notification-border-width` gives it a border, in a neutral colour
(`--notification-border-color`).

## While a dialog is open

Nothing outside a modal dialog can be seen clearly or pressed, so notifications go above it:
`<tosi-notification>` moves into the dialog on top, and back to the page when that closes. They
keep their place, their time, and their order.

```js
import { postNotification, tosiDialog } from 'tosijs-ui'
import { elements } from 'tosijs'

const { button, h3, p } = elements

const save = button(
  {
    slot: 'footer',
    onClick() {
      postNotification({
        message: 'Couldn’t save: there is no connection.',
        type: 'error',
      })
    },
  },
  'Save'
)
const dialog = tosiDialog(
  { closeOnBackgroundClick: true },
  h3({ slot: 'header' }, 'Rename the project'),
  p('Save fails, and says so. Close the dialog, and the notification stays.'),
  save
)

preview.append(
  button({ onClick: () => dialog.showModal() }, 'Rename…'),
  dialog
)
```

## In full screen

It is the same for an element that is full screen: `<tosi-notification>` moves into it. A `<video>`
shows nothing that is put in it, and nor does a `<canvas>` in Safari. Over one of those a
notification can be read but not pressed, so make the box around it full screen, and not the video
or the canvas itself.

```js
import { postNotification } from 'tosijs-ui'
import { elements } from 'tosijs'

const { button, div, p } = elements

const post = () =>
  postNotification({
    message: 'You have been playing for an hour.',
    type: 'info',
  })

const view = div(
  { class: 'full-screen-view' },
  p('A game, a map, a film.'),
  button({ onClick: post }, 'Notify'),
  button({ onClick: () => document.exitFullscreen() }, 'Leave full screen')
)
// Safari on an iPhone has no full screen for anything but a video.
const open = button(
  {
    disabled: !document.fullscreenEnabled,
    async onClick() {
      await view.requestFullscreen()
      post()
    },
  },
  'Full screen'
)

preview.append(open, view)
```
```css
.full-screen-view {
  display: none;
}

.full-screen-view:fullscreen {
  display: grid;
  place-content: center;
  gap: 10px;
  background: #246;
  color: white;
  text-align: center;
}
```

## On a phone

Notifications keep clear of what the system covers (the home indicator, Android's navigation
bar, a notch) and are never wider than the screen. Three things are the app's to say:

- **Which edge.** `TosiNotification.placement = 'top'` brings them in from the top, as an
  in-app banner is on iOS; the default, `'bottom'`, is where Material puts a snackbar. It is a
  platform matter, not a look, so the theme presets leave it alone. From the top, the column is
  mirrored: the stack peeks out above the front card, and Dismiss all sits at the top.
- **What else is on that edge.** A tab bar or a bottom app bar sets
  `--notification-bottom-inset` to its height (`--notification-top-inset` for a top bar), and
  the notifications sit above it.
- **What the browser does not know.** The safe area comes from `env(safe-area-inset-*)`, which is
  0 unless the page's viewport meta has `viewport-fit=cover`, and which Android's WebView before
  136 reports for the cutout only. A host that knows better sets `--tosi-safe-top`,
  `--tosi-safe-bottom`, `--tosi-safe-left` and `--tosi-safe-right`; the larger value wins.

They sit at z-index 1000 (`--notification-z-index`), or above the highest z-index on the page
when something there is higher.

For an app with a 56px tab bar:

```css:static
:root {
  --notification-bottom-inset: 56px;
}
```
