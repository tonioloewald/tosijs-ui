import { TosiSelect } from './select.js';
import { type TranslationMap } from './localize-core.js';
export { bestLocale, initLocalization, localize, localizeOptional, localizePhrase, setLocale, setLocalizationLayers, setMissingLocalizationHandler, warnMissingLocalization, type LocalizationLayer, type LocalizeOptions, type MissingLocalization, type MissingLocalizationHandler, } from './localize-core.js';
/**
 * The language an element's text is in: the nearest `lang` attribute on it or an ancestor
 * below `<html>` (through shadow roots), else `i18n.locale`. For your own component's words:
 * `localize('Total', null, { locale: localeOf(this) })`. `<tosi-localized>`,
 * `data-tosi-localized` and the library's components do this themselves.
 */
export declare function localeOf(node: Node): string;
interface LocaleOption {
    icon: any;
    caption: string;
    value: string;
}
/**
 * The localization state, observable (`xin.i18n`): `locale` (defaults to the device's
 * language, best-matched when a table loads), `locales`, `languages`, `emoji`, `stringMap`
 * and `localeOptions` (what `<tosi-locale-picker>` lists). Setting `i18n.locale.value` switches
 * the language like `setLocale`, without the best match. To redraw your own UI on a language
 * change: `const stop = i18n.locale.observe(redraw)`.
 */
export declare const i18n: {
    locale: import("tosijs").BoxedScalar<string>;
    locales: import("tosijs").BoxedScalar<string>[] & import("tosijs").TosiProps<string[]> & import("tosijs").BoxedArrayProps<string>;
    languages: import("tosijs").BoxedScalar<string>[] & import("tosijs").TosiProps<string[]> & import("tosijs").BoxedArrayProps<string>;
    emoji: import("tosijs").BoxedScalar<string>[] & import("tosijs").TosiProps<string[]> & import("tosijs").BoxedArrayProps<string>;
    stringMap: {
        [x: string]: import("tosijs").BoxedScalar<string>[] & import("tosijs").TosiProps<string[]> & import("tosijs").BoxedArrayProps<string>;
    } & import("tosijs").TosiProps<TranslationMap>;
    localeOptions: ({
        icon: any;
        caption: import("tosijs").BoxedScalar<string>;
        value: import("tosijs").BoxedScalar<string>;
    } & import("tosijs").TosiProps<LocaleOption>)[] & import("tosijs").TosiProps<LocaleOption[]> & import("tosijs").BoxedArrayProps<LocaleOption>;
} & import("tosijs").TosiProps<{
    locale: string;
    locales: string[];
    languages: string[];
    emoji: string[];
    stringMap: TranslationMap;
    localeOptions: LocaleOption[];
}>;
/**
 * Re-localize everything now: each `TosiLocalized.allInstances` member's `localeChanged()`,
 * and every `data-tosi-localized` element. A language change and `initLocalization` call it.
 */
export declare const updateLocalized: () => void;
/**
 * Apply the element's `data-tosi-localized` attribute: a JSON map of attribute names to
 * keys, e.g. `data-tosi-localized='{"title":"Delete","placeholder":"Filter…"}'`. Each
 * attribute is set to `localize(key)`.
 *
 * You rarely call this: the library applies the directive when an element enters the light
 * DOM, when the attribute changes, and on every language change (open shadow roots
 * included). Call it for an element inserted into a shadow root between language changes,
 * which the MutationObserver can't see.
 */
export declare function applyLocalized(el: Element): void;
declare const TosiLocalePicker_base: import("tosijs").WithAttributes<{
    hideCaption: boolean;
}>;
/**
 * `<tosi-locale-picker>`: a `<tosi-select>` of the table's languages, bound to `i18n.locale`.
 * `hide-caption` shows only the flags.
 */
export declare class TosiLocalePicker extends TosiLocalePicker_base {
    static preferredTagName: string;
    content: () => TosiSelect;
    render(): void;
}
/** @deprecated Use TosiLocalePicker instead */
export type LocalePicker = TosiLocalePicker;
/** @deprecated Use TosiLocalePicker instead */
export declare const LocalePicker: typeof TosiLocalePicker;
/** Creates a `<tosi-locale-picker>`. */
export declare const tosiLocalePicker: import("tosijs").ElementCreator<TosiLocalePicker>;
/** @deprecated Use tosiLocalePicker instead */
export declare const localePicker: import("tosijs").ElementCreator<TosiLocalePicker>;
interface AbstractLocalized {
    localeChanged: () => void;
    connectedCallback: () => void;
    disconnectedCallback: () => void;
}
declare const TosiLocalized_base: import("tosijs").WithAttributes<{
    refString: string;
    optional: boolean;
}>;
/**
 * `<tosi-localized>`: text that follows the language. `refString` is the key (it defaults to
 * the element's initial text), `values` fills its `{placeholders}`, and `localeChanged()` is
 * what a language change calls: by default it sets the text to
 * `localize(refString, values)`, and you can override it to localize something else, such as
 * an attribute of the parent. See https://ui.tosijs.net/localize/
 */
export declare class TosiLocalized extends TosiLocalized_base {
    static preferredTagName: string;
    static lightStyleSpec: {
        ':host': {
            pointerEvents: string;
        };
    };
    /**
     * Everything a language change re-localizes. `<tosi-localized>` adds itself while connected.
     * Your own component can join: add itself in `connectedCallback`, delete itself in
     * `disconnectedCallback`, and implement `localeChanged()` (a member without one throws, and
     * stops every member after it updating). Observing `i18n.locale` is the simpler way to
     * redraw on a language change.
     */
    static allInstances: Set<AbstractLocalized>;
    contents: () => any;
    private _values;
    /**
     * Values for `{name}` placeholders in `refString`, filled after translating:
     * `tosiLocalized({ refString: '{n} episodes', values: { n } })`. Setting it re-renders.
     */
    get values(): Record<string, unknown> | null;
    set values(values: Record<string, unknown> | null);
    connectedCallback(): void;
    disconnectedCallback(): void;
    localeChanged(): void;
    render(): void;
}
/** @deprecated Use TosiLocalized instead */
export type XinLocalized = TosiLocalized;
/** @deprecated Use TosiLocalized instead */
export declare const XinLocalized: typeof TosiLocalized;
/** Creates a `<tosi-localized>`, e.g. `tosiLocalized('Cancel')` or `tosiLocalized({ refString, values })`. */
export declare const tosiLocalized: import("tosijs").ElementCreator<TosiLocalized>;
/** @deprecated Use tosiLocalized instead */
export declare const xinLocalized: import("tosijs").ElementCreator<TosiLocalized>;
