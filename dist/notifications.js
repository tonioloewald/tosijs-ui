/*#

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
*/
/*{ "parent": "Components", "description": "postNotification() shows stacked toast notifications: info, success, warning, error or progress, timed or persistent, newest on top." }*/
import { Component, elements, vars, varDefault } from 'tosijs';
import { icons } from './icon-core.js';
import { info as infoIcon } from './icons/info.js';
import { alertCircle } from './icons/alertCircle.js';
import { alertTriangle } from './icons/alertTriangle.js';
import { checkCircle } from './icons/checkCircle.js';
import { messageSquare } from './icons/messageSquare.js';
import { x as xIcon } from './icons/x.js';
import { findHighestZ } from './track-drag.js';
import { inFront, mountInFront } from './top-layer.js';
import { chainDuration, chainEasing, chainElevation, chainRadius, chainPressable, chainPressed, chainSafeArea, chainSurface, chainSurfaceFilter, enablePressFeedback, chainText, } from './theme-chain.js';
const { div, button } = elements;
/*
A type's colour is a hue, mixed with the notification's text colour so it reads on the theme's
surface, light or dark: the old exact red suited a white card and was too dark on a dark one,
and the old royalblue clashed with every accent but its own. Info and progress take the theme's
accent; log is the text colour, muted. It colours the icon only: the card is the theme's.
Each is a variable (`--notification-error-color`, …); a note's own `color` is used as given.
*/
const TEXT = vars.notificationTextColor;
const toned = (color) => `color-mix(in oklch, ${color} 75%, ${TEXT})`;
const hued = (hue) => toned(`oklch(0.62 0.17 ${hue})`);
const ACCENT = toned(varDefault.tosiAccent('royalblue'));
const TYPE_COLOR = {
    error: varDefault.notificationErrorColor(hued(27)),
    warn: varDefault.notificationWarnColor(hued(65)),
    success: varDefault.notificationSuccessColor(hued(150)),
    info: varDefault.notificationInfoColor(ACCENT),
    progress: varDefault.notificationProgressColor(ACCENT),
    log: varDefault.notificationLogColor(`color-mix(in srgb, ${TEXT} 60%, transparent)`),
};
/*
Each type has its own icon as well as its colour, so a note's kind does not rest on colour
alone (WCAG 1.4.1): once the colour left the border, an error and a success differed only in
the tint of the same info icon.
*/
const TYPE_ICON = {
    error: alertCircle,
    warn: alertTriangle,
    success: checkCircle,
    log: messageSquare,
};
/** How long a closing note fades in place before the others move. */
const FADE_MS = 150;
/** How long the others take to move to their new places. */
const MOVE_MS = 200;
const nextFrame = (fn) => typeof requestAnimationFrame === 'function'
    ? requestAnimationFrame(fn)
    : setTimeout(fn, 16);
const OPENED_OR_CLOSED = { attributes: true, attributeFilter: ['open'] };
const isDialog = (node) => node.localName === 'dialog';
// An app's unit tests may post a note in a DOM that has none, and used not to need one.
const observer = (changed) => typeof MutationObserver === 'function' ? new MutationObserver(changed) : null;
/** How much a note's type demands attention, for the colour of Dismiss all's ×. */
const SEVERITY = {
    error: 4,
    warn: 3,
    progress: 2,
    info: 2,
    success: 1,
    log: 0,
};
const severity = (note) => Math.max(0, ...[...note.classList].map((name) => SEVERITY[name] ?? 0));
export class TosiNotification extends Component {
    static preferredTagName = 'tosi-notification';
    static singleton;
    static shadowStyleSpec = {
        // Safari doesn't carry it from the host into the shadow DOM.
        ':host, :host > *': { touchAction: 'manipulation' },
        ':host': {
            _notificationSpacing: 8,
            _notificationWidth: 360,
            _notificationPadding: `${vars.notificationSpacing} ${vars.notificationSpacing50} ${vars.notificationSpacing} ${vars.notificationSpacing200}`,
            /*
            Follow the THEME, do not hardcode a light palette.
      
            These were `#fafafa` and `#444`, so a notification on a dark page arrived as a bright
            white card with dark text — the one element in the library that appears unbidden, over
            whatever the user is looking at, was also the one that ignored their theme.
      
            The literals stay as the FALLBACK, so a page that sets no theme looks exactly as before,
            and `--notification-bg`/`--notification-text-color` still override as they always did.
            */
            _notificationBg: chainSurface('#fafafa'),
            // The theme's text first: an app's theme sets --tosi-text, not the doc site's
            // --text-color, so in a dark app the message was #444 on a dark card.
            _notificationTextColor: chainText('#444'),
            _notificationAccentColor: `color-mix(in srgb, ${TEXT} 60%, transparent)`,
            _notificationIconSize: vars.notificationSpacing300,
            _notificationButtonSize: 48,
            _notificationMaxLines: '4',
            _notificationBorderRadius: chainRadius(0.8),
            _notificationShadow: chainElevation.high('0 2px 8px #0006'),
            /*
            On a phone (#4718): clear of what the system covers (the home indicator, Android's
            navigation bar) and of what the app pins to the same edge (a tab bar sets
            --notification-bottom-inset), never wider than the screen, and over the app's own bars.
            It sat at bottom: 0 at 360px, so on a 320px screen it overflowed, and it was under both.
            */
            position: 'fixed',
            left: chainSafeArea('left'),
            right: chainSafeArea('right'),
            bottom: `calc(${chainSafeArea('bottom')} + ${varDefault.notificationBottomInset('0px')})`,
            paddingBottom: vars.notificationSpacing,
            width: vars.notificationWidth,
            maxWidth: `calc(100% - ${chainSafeArea('left')} - ${chainSafeArea('right')} - ${vars.notificationSpacing200} - ${vars.notificationSpacing200})`,
            zIndex: varDefault.notificationZIndex('1000'),
            display: 'flex',
            flexDirection: 'column-reverse',
            margin: '0 auto',
            gap: vars.notificationSpacing,
            // No scrolling: past `maxVisible`, the bottom note becomes a stack (see layout).
            boxShadow: 'none !important',
            color: vars.notificationTextColor,
        },
        // In a modal dialog it is a popover (see `place`), and looks as it does on the page.
        ':host([popover])': {
            // What it is in may centre its text, or, as a game does, hide the pointer.
            textAlign: 'start',
            textTransform: 'none',
            letterSpacing: 'normal',
            whiteSpace: 'normal',
            cursor: 'auto',
            top: 'auto',
            height: 'auto',
            paddingTop: 0,
            paddingLeft: 0,
            paddingRight: 0,
            border: 'none',
            overflow: 'visible',
            background: 'none',
        },
        /*
        From the top, as an in-app banner is on iOS: the same column mirrored, so the oldest note
        is nearest the edge and the stack peeks out above the front card.
        */
        ':host([placement="top"])': {
            top: `calc(${chainSafeArea('top')} + ${varDefault.notificationTopInset('0px')})`,
            bottom: 'auto',
            flexDirection: 'column',
            paddingBottom: 0,
            paddingTop: vars.notificationSpacing,
        },
        ':host .note': {
            display: 'grid',
            background: vars.notificationBg,
            padding: vars.notificationPadding,
            // minmax(0, …): a bare `1fr` grows to fit an unbreakable word and pushes the close
            // button out of the note.
            gridTemplateColumns: `${vars.notificationIconSize} minmax(0, 1fr) ${vars.notificationButtonSize}`,
            gap: vars.notificationSpacing,
            alignItems: 'center',
            borderRadius: vars.notificationBorderRadius,
            backdropFilter: chainSurfaceFilter,
            // The theme's elevation (Glass's carries its rim), not a ring in the type's colour.
            boxShadow: vars.notificationShadow,
            // None unless asked for, and then neutral: the type's colour is the icon's.
            borderWidth: varDefault.notificationBorderWidth('0'),
            borderStyle: 'solid',
            borderColor: varDefault.notificationBorderColor(varDefault.tosiBorder(`color-mix(in srgb, ${TEXT} 20%, transparent)`)),
            /*
            Only arriving and leaving animate. Restacking (a card moving into or out of the stack, the
            room under the front card) used to transition too, and every post or close slid cards in
            from wherever their last offset left them.
            */
            animation: `tosi-note-in ${chainDuration()} ${chainEasing}`,
            zIndex: 1,
        },
        /*
        The notes behind the bottom one: out of the flow, their bottoms aligned with the front
        card's and offset down by layout().
        */
        ':host .note.stacked': {
            position: 'absolute',
            left: 0,
            right: 0,
            pointerEvents: 'none',
            // layout() gives it the front card's height, border included.
            boxSizing: 'border-box',
        },
        /*
        A card in the stack is its edge and nothing else. Its content showed: through a Glass front
        card, which is translucent, and below an opaque one, where a card taller than the front
        card put its second line in the strip that should show only edges. It goes at once, as the
        card slides in behind, and fades back in when the card comes forward.
        */
        ':host .note > *': {
            transition: `opacity ${chainDuration()} ${chainEasing}`,
        },
        ':host .note.stacked > *': {
            opacity: 0,
            transitionDuration: '0s',
        },
        // Hidden outright, so a pile of subtle shadows does not darken into a smudge.
        ':host .note.buried': {
            visibility: 'hidden',
        },
        ':host .dismiss-all': {
            alignSelf: 'center',
            // Above the stacked cards' edges, which it overlaps.
            position: 'relative',
            zIndex: 2,
            display: 'flex',
            alignItems: 'center',
            gap: vars.notificationSpacing50,
            _tosiIconSize: vars.notificationSpacing200,
            font: 'inherit',
            fontSize: vars.fontSize75,
            color: vars.notificationTextColor,
            background: vars.notificationBg,
            border: 'none',
            borderRadius: 99,
            padding: `${vars.notificationSpacing50} ${vars.notificationSpacing150}`,
            backdropFilter: chainSurfaceFilter,
            boxShadow: vars.notificationShadow,
            cursor: 'pointer',
            ...chainPressable,
        },
        // The colour of the most severe note open, hidden ones included (layout()), on the × only:
        // a ring in it suited no theme, as it did not on the cards.
        ':host .dismiss-all svg': {
            color: vars.notificationAccentColor,
            pointerEvents: 'none',
        },
        ':host .dismiss-all:active': chainPressed,
        ':host .dismiss-all[hidden]': {
            display: 'none',
        },
        ':host .note button': {
            display: 'flex',
            lineHeight: vars.notificationButtonSize,
            padding: 0,
            margin: 0,
            height: vars.notificationButtonSize,
            width: vars.notificationButtonSize,
            background: 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: 'none',
            border: 'none',
            borderRadius: 99,
            position: 'relative',
            color: 'inherit',
            cursor: 'pointer',
            // The theme's press, as every pressable control has (#4739). Last: background-image.
            ...chainPressable,
        },
        ':host .note button:active': chainPressed,
        ':host .note svg': {
            height: vars.notificationIconSize,
            width: vars.notificationIconSize,
            pointerEvents: 'none',
        },
        // The type's colour, on the type's icon only.
        ':host .note > svg, :host .note > .tosi-icon-composite': {
            color: vars.notificationAccentColor,
        },
        ':host .message': {
            display: 'flex',
            flexDirection: 'column',
            // Left-aligned, as both platforms set a message; it was centred.
            alignItems: 'stretch',
            gap: vars.notificationSpacing,
            minWidth: 0,
        },
        ':host progress': {
            accentColor: vars.notificationAccentColor,
            width: '100%',
        },
        ':host .text': {
            display: '-webkit-box',
            WebkitBoxOrient: 'vertical',
            WebkitLineClamp: vars.notificationMaxLines,
            overflow: 'hidden',
            overflowWrap: 'anywhere',
            maxWidth: '100%',
        },
        ':host .note.closing': {
            opacity: 0,
            zIndex: 0,
            pointerEvents: 'none',
            transition: `opacity ${FADE_MS}ms ease-in`,
        },
        '@keyframes tosi-note-in': {
            from: { opacity: '0' },
            to: { opacity: '1' },
        },
    };
    /** How many notes are shown in full; older ones stack behind them. */
    static maxVisible = 3;
    /**
     * How far (px) each stacked note peeks out below the one in front of it. Notes beyond the last
     * offset are hidden.
     */
    static stackOffsets = [16, 8, 4];
    /**
     * Which edge the notifications come from: `'bottom'`, as a Material snackbar does, or
     * `'top'`, as an iOS banner does. A platform matter, so the app sets it, not a theme.
     */
    static placement = 'bottom';
    static closers = new WeakMap();
    /*
    Closing is two steps, so that nothing moves twice. The note fades where it is, keeping its
    place; then it leaves, the stack is laid out once, and everything that changed place glides
    there from where it was (FLIP). Collapsing the note while restacking at once made cards pop up
    and slide back, and left the stack hanging where the old front card had been.
  
    Notes that finish fading in the same frame (Dismiss all) leave together, in one move.
    */
    static leaving = new Set();
    static removeNote(note) {
        if (note.classList.contains('closing'))
            return;
        note.classList.add('closing');
        setTimeout(() => {
            const first = TosiNotification.leaving.size === 0;
            TosiNotification.leaving.add(note);
            if (!first)
                return;
            nextFrame(() => {
                const notes = [...TosiNotification.leaving];
                TosiNotification.leaving.clear();
                const singleton = TosiNotification.singleton;
                if (singleton) {
                    singleton.moveTo(() => notes.forEach((n) => n.remove()));
                    singleton.place();
                }
                else
                    notes.forEach((n) => n.remove());
            });
        }, FADE_MS);
    }
    /*
    A modal dialog is drawn above everything in the page, and makes everything outside itself dead to
    the pointer and the keyboard, so "Couldn't save" was behind the dialog that couldn't save (#6091).
    While one is open the notes are in it, or in the one on top; when it closes, they go to the one
    below it, or back to the page. One that opens or closes without a post moves them too. An element
    that is full screen is the same (#6240).
    */
    over = null;
    following = false;
    place({ posting = false, reopened = false } = {}) {
        const notes = [
            ...(this.shadowRoot?.querySelectorAll('.note') ?? []),
        ];
        const wanted = posting || notes.length > 0;
        this.follow(wanted);
        // Taken off the page by hand, the notes stay off it until the next one is posted.
        if (!posting && !this.isConnected && !this.over)
            return;
        const front = wanted ? inFront() : null;
        if (this.isConnected && this.over === front && !(front && reopened))
            return;
        // An element that is moved starts its CSS animations again, and only an arriving note fades in.
        for (const note of notes)
            note.style.animation = 'none';
        this.over = front;
        mountInFront(this, front);
        // This one may be in a shadow root, which the document's observer doesn't see into.
        if (front)
            this.modals?.observe(front, OPENED_OR_CLOSED);
    }
    modals = observer((changes) => {
        const dialogs = changes.map(({ target }) => target).filter(isDialog);
        // Closed and opened again at once, the dialog we are in is above us.
        if (dialogs.length)
            this.place({ reopened: dialogs.some((dialog) => dialog === this.over) });
    });
    // A dialog takes the focus as it opens, which is all there is to see of one in a shadow root.
    focused = (event) => {
        const inAnother = event
            .composedPath()
            .some((node) => isDialog(node) && node !== this.over);
        if (inAnother)
            this.place();
    };
    fullScreen = () => this.place({ reopened: true });
    follow(on) {
        if (on === this.following)
            return;
        this.following = on;
        if (on) {
            this.modals?.observe(document, { ...OPENED_OR_CLOSED, subtree: true });
            document.addEventListener('focusin', this.focused);
            document.addEventListener('fullscreenchange', this.fullScreen);
        }
        else {
            this.modals?.disconnect();
            document.removeEventListener('focusin', this.focused);
            document.removeEventListener('fullscreenchange', this.fullScreen);
        }
    }
    // The dialog was taken out of the page with the notes in it, or was emptied.
    disconnectedCallback() {
        super.disconnectedCallback();
        if (this.over)
            nextFrame(() => this.isConnected || this.place());
    }
    /**
     * Apply `change`, lay out, and animate every note (and the Dismiss all button) from where it
     * was to where it now is. A note coming out of hiding fades in.
     */
    moveTo(change) {
        const root = this.shadowRoot;
        if (!root)
            return change();
        const selector = '.note:not(.closing), .dismiss-all';
        const before = new Map();
        const hidden = new Set();
        for (const el of root.querySelectorAll(selector)) {
            before.set(el, el.getBoundingClientRect().top);
            if (el.classList.contains('buried') || el.hidden)
                hidden.add(el);
        }
        change();
        this.layout();
        for (const el of root.querySelectorAll(selector)) {
            const was = before.get(el);
            if (was === undefined || typeof el.animate !== 'function')
                continue;
            if (hidden.has(el)) {
                if (!el.classList.contains('buried') && !el.hidden)
                    el.animate([{ opacity: 0 }, { opacity: 1 }], MOVE_MS);
                continue;
            }
            const dy = was - el.getBoundingClientRect().top;
            if (Math.abs(dy) < 0.5)
                continue;
            const settled = el.style.transform;
            el.animate([
                { transform: `translateY(${dy}px) ${settled}` },
                { transform: settled || 'none' },
            ], { duration: MOVE_MS, easing: 'ease-out' });
        }
    }
    /** Close every open notification, as if the user had closed each one. */
    static dismissAll() {
        const root = TosiNotification.singleton?.shadowRoot;
        if (!root)
            return;
        for (const note of root.querySelectorAll('.note:not(.closing)')) {
            TosiNotification.closers.get(note)?.();
        }
    }
    /**
     * Lay out the open notes. They are in the DOM oldest first, which `column-reverse` puts at
     * the bottom, so the newest is on top. The newest `maxVisible` sit in a column; the lowest of
     * them is the front of a stack, with every older note behind it, newest first. With
     * `placement` top, all of it is mirrored: the front card is the highest, the stack peeks out
     * above it.
     */
    layout() {
        const root = this.shadowRoot;
        if (!root)
            return;
        const notes = [...root.querySelectorAll('.note:not(.closing)')];
        const { maxVisible, stackOffsets } = TosiNotification;
        const fromTop = this.getAttribute('placement') === 'top';
        // The front card's side towards the edge, and the opposite one.
        const [edge, away] = fromTop ? ['top', 'bottom'] : ['bottom', 'top'];
        // The newest `maxVisible` stay in the column; the oldest of them is the front of the stack,
        // and everything older sits behind it, newest first.
        const visible = Math.max(maxVisible, 1);
        const split = Math.max(notes.length - visible, 0);
        const behind = notes.slice(0, split).reverse();
        const stacked = new Set(behind);
        const front = notes[split];
        for (const note of notes) {
            note.style.removeProperty('margin-bottom');
            note.style.removeProperty('margin-top');
            if (stacked.has(note))
                continue;
            note.classList.remove('stacked', 'buried');
            note.inert = false;
            for (const prop of ['transform', 'z-index', 'bottom', 'top', 'height']) {
                note.style.removeProperty(prop);
            }
        }
        const dismiss = root.querySelector('.dismiss-all');
        if (dismiss) {
            dismiss.hidden = notes.length < 2;
            let worst;
            let worstSeverity = -1;
            for (const note of notes) {
                const level = severity(note);
                if (level > worstSeverity)
                    [worst, worstSeverity] = [note, level];
            }
            if (worst)
                dismiss.style.setProperty('--notification-accent-color', worst.style.getPropertyValue('--notification-accent-color'));
        }
        dismiss?.style.removeProperty('margin-top');
        dismiss?.style.removeProperty('margin-bottom');
        if (!behind.length)
            return;
        const depthShown = Math.min(behind.length, stackOffsets.length);
        const room = stackOffsets
            .slice(0, depthShown)
            .reduce((sum, step) => sum + step, 0);
        // Room between the front card and the edge for the cards peeking out from under it, which
        // the Dismiss all button then rides over.
        front.style.setProperty(`margin-${edge}`, `${room}px`);
        dismiss?.style.setProperty(`margin-${away}`, `${-room}px`);
        // Out of the flow before measuring: a note just pushed into the stack still takes room.
        for (const note of behind)
            note.classList.add('stacked');
        // Distance from the host's edge to the front card's edge: it does not move when notes
        // beyond the front card come and go, because the host grows away from its edge.
        const frontInset = fromTop
            ? front.offsetTop
            : this.clientHeight - front.offsetTop - front.offsetHeight;
        const towardEdge = fromTop ? -1 : 1;
        // Every card behind is the front card's size, so only edges show: a taller one rose above
        // the front card, a shorter one did not reach its far side.
        const frontHeight = front.offsetHeight;
        let offset = 0;
        behind.forEach((note, depth) => {
            const buried = depth >= stackOffsets.length;
            if (!buried)
                offset += stackOffsets[depth];
            note.classList.add('stacked');
            note.classList.toggle('buried', buried);
            note.inert = true;
            note.style.removeProperty(away);
            note.style.setProperty(edge, `${frontInset}px`);
            note.style.height = `${frontHeight}px`;
            note.style.transform = `translateY(${offset * towardEdge}px)`;
            note.style.zIndex = String(-1 - depth);
        });
    }
    static post(spec) {
        const { message, duration, type, close, progress, icon, color } = Object.assign({ type: 'info', duration: -1 }, typeof spec === 'string' ? { message: spec } : spec);
        if (!this.singleton) {
            this.singleton = tosiNotification();
        }
        const singleton = this.singleton;
        singleton.place({ posting: true });
        enablePressFeedback();
        singleton.setAttribute('placement', TosiNotification.placement);
        /*
        Over the page: --notification-z-index (1000) unless something is already higher. It was
        only ever the highest z-index at the moment of posting, so a tab bar that mounted after the
        first note drew over it (#4718).
        */
        singleton.style.removeProperty('z-index');
        const highest = findHighestZ('body *:not(tosi-notification)');
        if (highest >= (parseFloat(getComputedStyle(singleton).zIndex) || 0))
            singleton.style.zIndex = String(highest + 1);
        const root = singleton.shadowRoot;
        let dismiss = root.querySelector('.dismiss-all');
        if (!dismiss) {
            // Its label names it; the × is decoration in the colour of the worst note open.
            const dismissIcon = xIcon();
            dismissIcon.setAttribute('aria-hidden', 'true');
            // First child, so `column-reverse` puts it below the bottom note.
            dismiss = button({
                class: 'dismiss-all',
                hidden: true,
                apply(elt) {
                    elt.addEventListener('click', TosiNotification.dismissAll);
                },
            }, dismissIcon, 'Dismiss all');
            root.prepend(dismiss);
        }
        const _notificationAccentColor = color || TYPE_COLOR[type];
        const progressBar = progress || type === 'progress' ? elements.progress() : {};
        const closeCallback = () => {
            if (close) {
                close();
            }
            TosiNotification.removeNote(note);
        };
        const iconElement = icon instanceof SVGElement
            ? icon
            : icon
                ? icons[icon]()
                : (TYPE_ICON[type] ?? infoIcon)();
        // Use assertive for errors/warnings, polite for info/success
        const isUrgent = type === 'error' || type === 'warn';
        const note = div({
            class: `note ${type}`,
            role: isUrgent ? 'alert' : 'status',
            ariaLive: isUrgent ? 'assertive' : 'polite',
            style: {
                _notificationAccentColor,
            },
        }, iconElement, div({ class: 'message' }, div({ class: 'text', title: message }, message), progressBar), button({
            class: 'close',
            title: 'close',
            ariaLabel: 'Close notification',
            // we can't use onClick because this lives inside a shadowDOM
            apply(elt) {
                elt.addEventListener('click', closeCallback);
            },
        }, xIcon()));
        TosiNotification.closers.set(note, closeCallback);
        singleton.moveTo(() => root.append(note));
        if (progressBar instanceof HTMLProgressElement &&
            progress instanceof Function) {
            progressBar.setAttribute('max', String(100));
            progressBar.value = progress();
            const interval = setInterval(() => {
                if (!singleton.shadowRoot.contains(note)) {
                    clearInterval(interval);
                    return;
                }
                const percentage = progress();
                progressBar.value = percentage;
                if (percentage >= 100) {
                    TosiNotification.removeNote(note);
                }
            }, 1000);
        }
        if (duration > 0) {
            setTimeout(() => {
                TosiNotification.removeNote(note);
            }, duration * 1000);
        }
        return closeCallback;
    }
    content = null;
}
export const tosiNotification = TosiNotification.elementCreator();
export function postNotification(spec) {
    return TosiNotification.post(spec);
}
