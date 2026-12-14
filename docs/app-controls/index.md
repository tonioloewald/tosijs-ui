<!--{ "title": "App controls", "pin": "bottom", "description": "The controls a phone app needs and a web page doesn't: platform list rows, a page with its top bar, bottom tabs and push navigation, each in iOS's or Material's way, from tosijs-native." }-->

# App controls

The controls a phone app needs that a web page doesn't: list rows in the platform's style, a page
with its top bar, a bottom tab bar, and a stack of pages pushed and popped. They come from
[tosijs-native](https://github.com/tonioloewald/tosijs-native), whose apps ship them on iPhones
and Android phones, and they move here one at a time, leaf first.

Each is its own module, out of the root barrel, so an app that doesn't use them carries none of
them:

```js:static
import { tosiList, listRow } from 'tosijs-ui/app/list'
import { setNavStyle } from 'tosijs-ui/app/nav-style'
```

## The platform: `setNavStyle`

An app control follows a platform's conventions, and that is behaviour as well as style. iOS has
large titles, back buttons that name the page they go back to, a swipe from the left edge to go
back, and pages that slide over each other. Material has a small bar with the title at the start,
a back arrow, and pages that pass each other with a short slide and a fade.

So the app says which platform it runs on, once, from the device:

```js:static
import { setNavStyle } from 'tosijs-ui/app/nav-style'

setNavStyle(isIOS ? 'ios' : isAndroid ? 'material' : 'plain')
```

`setNavStyle(style, root?)` sets the CSS property `--tosi-nav-style` and the attribute
`data-tosi-nav-style` on the root, or on any element for part of a page (a phone mock-up in a
document), and the controls showing re-read it. `null` takes it off. Unset, it is `plain`.
`navStyle(element)` reads it.

It is set from the device, not the theme: a theme preset is a look, and a Glass site opened on an
Android phone should still go back the Android way. tosijs-native's look sets it for its apps.

## What is here

- [`<tosi-list>` and `listRow()`](/list/): rows for tosijs virtual lists, in inset groups, with
  switches and swipe actions that also work by keyboard.

The page and its top bar, the tab bar, and the nav stack follow, the stack last: it needs one owner
of the browser's history, shared with [router](/router/), [hash-state](/hash-state/) and the doc
browser, before it moves.

<!-- toc -->
- [tosi-list and listRow()](/list/)
<!-- /toc -->
