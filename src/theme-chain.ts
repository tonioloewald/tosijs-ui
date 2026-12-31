/*
The theme chain, as components read it.

A theme sets a few roots (`--tosi-radius`, `--tosi-duration`, `--tosi-surface`, the three
elevations, …) and every component scales or wears them, so changing a root restyles the whole
library. Each reader carries the component's own look as its fallback, and the scales are
chosen so that the chain's defaults (5px corners, 0.2s motion) reproduce it: a tooltip's 6px
corner is `chainRadius(1.2)`. A page that sets no chain, or the stock chain, looks as before.

No digits in a chain name: tosijs reads a trailing number as a scale, so `vars.tosiElevation2`
is `calc(var(--tosi-elevation) * 0.02)`.
*/

import { varDefault } from 'tosijs'

const RADIUS = varDefault.tosiRadius('5px')
const DURATION = varDefault.tosiDuration('0.2s')

const round = (n: number) => Math.round(n * 1000) / 1000

/** `--tosi-radius` (5px by default) times `scale`. */
export const chainRadius = (scale = 1): string =>
  scale === 1 ? RADIUS : `calc(${RADIUS} * ${round(scale)})`

/** A duration of `seconds` at the default speed, scaled with `--tosi-duration`. */
export const chainDuration = (seconds = 0.2): string =>
  seconds === 0.2 ? DURATION : `calc(${DURATION} * ${round(seconds / 0.2)})`

export const chainEasing: string = varDefault.tosiEasing('ease-out')

/** `transition` for each property, at `seconds` on the chain's clock and easing. */
export const chainTransition = (properties: string[], seconds = 0.2): string =>
  properties
    .map((property) => `${property} ${chainDuration(seconds)} ${chainEasing}`)
    .join(', ')

/** What sits above the page: `low` for controls, `mid` for what floats, `high` over it. */
export const chainElevation = {
  low: (fallback: string): string => varDefault.tosiElevationLow(fallback),
  mid: (fallback: string): string => varDefault.tosiElevationMid(fallback),
  high: (fallback: string): string => varDefault.tosiElevationHigh(fallback),
}

/**
 * A floating surface's fill: a preset's `--tosi-surface`, then `--tosi-bg`, which `createTheme` and
 * `createDarkTheme` set, then the legacy `--background`, then the fallback. All of it, because
 * the text on it (`chainText`) has a source for each: a dialog that left out `--tosi-bg` was
 * near-white text on white in a dark theme (#6241).
 */
export const chainSurface = (fallback: string): string =>
  varDefault.tosiSurface(varDefault.tosiBg(varDefault.background(fallback)))

/**
 * Text on a theme's surface: the theme's `--tosi-text`, then the legacy `--text-color`, then the
 * fallback. Use it wherever the background goes through `chainSurface`: a dialog drew `#222` on a
 * preset's dark surface because only its background was chained (#5334).
 */
export const chainText = (fallback = '#222'): string =>
  varDefault.tosiText(varDefault.textColor(fallback))

/**
 * What a field with a fill of its own is drawn in: the theme's pair, as a surface's is, and with no
 * theme the browser's (`Field` is white, unless the page's `color-scheme` is dark, and then its
 * text isn't black). A search field was white whatever was typed in it (#6241). Not
 * `--text-color`: a header that is all brand colour redefines that for what is on it, and a
 * field in it has its own fill.
 */
export const chainField = {
  background: varDefault.inputBg(varDefault.tosiInputBg('Field')),
  text: varDefault.tosiText('FieldText'),
}

/** A wash of the text's own colour, so it reads on a light surface and a dark one alike. */
export const textWash = (percent: number): string =>
  `color-mix(in srgb, currentColor ${percent}%, transparent)`

/*
What a row of a menu and a suggestion of a search field are drawn in. The text and the surface are
the theme's pair (#4813, #6241): the rows were #222 on any surface. The literals stay as the
fallback, so a page with no theme looks as before.
*/
const menuText = varDefault.menuItemColor(chainText('#222'))
export const chainMenu = {
  background: varDefault.menuBg(chainSurface('#fafafa')),
  text: menuText,
  activeText: varDefault.menuItemActiveColor(menuText),
  hoverBackground: varDefault.menuItemHoverBg(textWash(6)),
  activeBackground: varDefault.menuItemActiveBg(textWash(35)),
  // Not pressed for a moment but chosen for as long as it takes to read.
  chosenBackground: varDefault.menuItemActiveBg(textWash(25)),
}

/** The blur behind a surface (`none` unless a glass theme sets one). */
export const chainSurfaceFilter: string = varDefault.tosiSurfaceFilter('none')

/*
A row of a list that floats: a menu's item, a search field's suggestion. It is
`--menu-item-height` high, and higher if its words need it: they wrap rather than be cut off, as
they were at a phone's accessibility text sizes (#5842).

The height is the grid row's, not a `min-height`, so that a site's own `height` still wins.
*/
const ROW_HEIGHT = varDefault.menuItemHeight('48px')

export const chainRow = {
  display: 'grid',
  height: 'auto',
  gridAutoRows: `minmax(${ROW_HEIGHT}, auto)`,
  alignContent: 'center',
  alignItems: 'center',
  lineHeight: '1.25',
}

/**
 * The words of a `chainRow`. The room above and below them keeps two rows apart when they wrap. It
 * comes out of the row's height, so one line is as high as the row says; only text over 20px, which
 * may leave none, adds to it.
 */
export const chainRowWords = {
  padding: `max(0px, min((${ROW_HEIGHT} - 1.25em) / 2, 0.5em), min(1em - 20px, 0.5em) / 2) 0`,
  whiteSpace: 'normal',
  overflowWrap: 'anywhere',
}

/*
A press, as a native control shows one (#4739): at once, and fading out over
`--tosi-press-release` (0.25s) when it ends. Easing it in, as a transition on the control does,
puts it over before a quick tap shows it. What it looks like is the theme's: a layer laid over
the control (`--tosi-press-bg`; Material's is the content colour at 12%, its state layer) and a
dim (`--tosi-press-opacity`; Glass's is 0.55, as iOS dims).

The layer is a background image, so a control's own background, focus ring and shadows stay.
It fades because `--tosi-press-amount` is a registered percentage that transitions
(enablePressFeedback registers it); where it cannot be registered, the press still shows, it
just ends at once.
*/
const PRESS_BG = varDefault.tosiPressBg(
  'color-mix(in srgb, currentColor 12%, transparent)'
)
const PRESS_AMOUNT = varDefault.tosiPressAmount('0%')
const PRESS_RELEASE = varDefault.tosiPressRelease('0.25s')
const PRESS_LAYER_COLOR = `color-mix(in srgb, ${PRESS_BG} ${PRESS_AMOUNT}, transparent)`

/** The transition a pressable control needs; add its own after a comma if it has any. */
export const chainPressTransition = `--tosi-press-amount ${PRESS_RELEASE} ease-out, opacity ${PRESS_RELEASE} ease-out`

/**
 * Spread LAST into a pressable control's rule: it sets `background-image` (the layer, clear
 * until pressed) and `transition`. A `background` shorthand after it would clear the layer.
 */
export const chainPressable = {
  backgroundImage: `linear-gradient(${PRESS_LAYER_COLOR}, ${PRESS_LAYER_COLOR})`,
  transition: chainPressTransition,
}

/** Spread into the control's `:active` rule. */
export const chainPressed = {
  _tosiPressAmount: '100%',
  opacity: varDefault.tosiPressOpacity('1'),
  transitionDuration: '0s',
}

let pressFeedback = false
/**
 * Make presses show on touch screens, once per page; tosijs-ui's pressable components call it
 * when they connect, and applyThemePreset does. It registers `--tosi-press-amount`, so a press
 * fades out, and adds a passive touchstart listener to the document, because WebKit applies
 * `:active` to a touched element only when there is a touch listener (without one, a tapped
 * row on an iPhone shows nothing).
 */
export function enablePressFeedback(): void {
  if (pressFeedback || typeof document === 'undefined') return
  pressFeedback = true
  // Without registerProperty (an old browser, happy-dom) a press still shows; it ends at once.
  if (
    typeof CSS !== 'undefined' &&
    typeof CSS.registerProperty === 'function'
  ) {
    try {
      CSS.registerProperty({
        name: '--tosi-press-amount',
        syntax: '<percentage>',
        inherits: false,
        initialValue: '0%',
      })
    } catch (e) {
      // Another copy of tosijs-ui on the page registered it first, with the same descriptor.
      if ((e as Error).name !== 'InvalidModificationError') throw e
    }
  }
  document.addEventListener('touchstart', () => {}, { passive: true })
}

const SAFE = {
  top: varDefault.tosiSafeTop('0px'),
  right: varDefault.tosiSafeRight('0px'),
  bottom: varDefault.tosiSafeBottom('0px'),
  left: varDefault.tosiSafeLeft('0px'),
}

/**
 * The part of the screen's `side` that the system covers (the home indicator, a navigation
 * bar, a notch), or `--tosi-safe-<side>` if that is larger. The variable is for a host that
 * knows better than the browser: Android's WebView before 136 reports only the cutout, so
 * tosijs-native's shell sets it. `env()` is 0 unless the page's viewport meta says
 * `viewport-fit=cover`.
 */
export const chainSafeArea = (
  side: 'top' | 'right' | 'bottom' | 'left'
): string => `max(env(safe-area-inset-${side}, 0px), ${SAFE[side]})`
