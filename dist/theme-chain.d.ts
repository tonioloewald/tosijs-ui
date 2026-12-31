/** `--tosi-radius` (5px by default) times `scale`. */
export declare const chainRadius: (scale?: number) => string;
/** A duration of `seconds` at the default speed, scaled with `--tosi-duration`. */
export declare const chainDuration: (seconds?: number) => string;
export declare const chainEasing: string;
/** `transition` for each property, at `seconds` on the chain's clock and easing. */
export declare const chainTransition: (properties: string[], seconds?: number) => string;
/** What sits above the page: `low` for controls, `mid` for what floats, `high` over it. */
export declare const chainElevation: {
    low: (fallback: string) => string;
    mid: (fallback: string) => string;
    high: (fallback: string) => string;
};
/**
 * A floating surface's fill: a preset's `--tosi-surface`, then `--tosi-bg`, which `createTheme` and
 * `createDarkTheme` set, then the legacy `--background`, then the fallback. All of it, because
 * the text on it (`chainText`) has a source for each: a dialog that left out `--tosi-bg` was
 * near-white text on white in a dark theme (#6241).
 */
export declare const chainSurface: (fallback: string) => string;
/**
 * Text on a theme's surface: the theme's `--tosi-text`, then the legacy `--text-color`, then the
 * fallback. Use it wherever the background goes through `chainSurface`: a dialog drew `#222` on a
 * preset's dark surface because only its background was chained (#5334).
 */
export declare const chainText: (fallback?: string) => string;
/**
 * What a field with a fill of its own is drawn in: the theme's pair, as a surface's is, and with no
 * theme the browser's (`Field` is white, unless the page's `color-scheme` is dark, and then its
 * text isn't black). A search field was white whatever was typed in it (#6241). Not
 * `--text-color`: a header that is all brand colour redefines that for what is on it, and a
 * field in it has its own fill.
 */
export declare const chainField: {
    background: string;
    text: string;
};
/** A wash of the text's own colour, so it reads on a light surface and a dark one alike. */
export declare const textWash: (percent: number) => string;
export declare const chainMenu: {
    background: string;
    text: string;
    activeText: string;
    hoverBackground: string;
    activeBackground: string;
    chosenBackground: string;
};
/** The blur behind a surface (`none` unless a glass theme sets one). */
export declare const chainSurfaceFilter: string;
export declare const chainRow: {
    display: string;
    height: string;
    gridAutoRows: string;
    alignContent: string;
    alignItems: string;
    lineHeight: string;
};
/**
 * The words of a `chainRow`. The room above and below them keeps two rows apart when they wrap. It
 * comes out of the row's height, so one line is as high as the row says; only text over 20px, which
 * may leave none, adds to it.
 */
export declare const chainRowWords: {
    padding: string;
    whiteSpace: string;
    overflowWrap: string;
};
/** The transition a pressable control needs; add its own after a comma if it has any. */
export declare const chainPressTransition: string;
/**
 * Spread LAST into a pressable control's rule: it sets `background-image` (the layer, clear
 * until pressed) and `transition`. A `background` shorthand after it would clear the layer.
 */
export declare const chainPressable: {
    backgroundImage: string;
    transition: string;
};
/** Spread into the control's `:active` rule. */
export declare const chainPressed: {
    _tosiPressAmount: string;
    opacity: string;
    transitionDuration: string;
};
/**
 * Make presses show on touch screens, once per page; tosijs-ui's pressable components call it
 * when they connect, and applyThemePreset does. It registers `--tosi-press-amount`, so a press
 * fades out, and adds a passive touchstart listener to the document, because WebKit applies
 * `:active` to a touched element only when there is a touch listener (without one, a tapped
 * row on an iPhone shows nothing).
 */
export declare function enablePressFeedback(): void;
/**
 * The part of the screen's `side` that the system covers (the home indicator, a navigation
 * bar, a notch), or `--tosi-safe-<side>` if that is larger. The variable is for a host that
 * knows better than the browser: Android's WebView before 136 reports only the cutout, so
 * tosijs-native's shell sets it. `env()` is 0 unless the page's viewport meta says
 * `viewport-fit=cover`.
 */
export declare const chainSafeArea: (side: "top" | "right" | "bottom" | "left") => string;
