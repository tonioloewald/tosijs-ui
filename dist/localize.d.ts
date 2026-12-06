import { TosiSelect } from './select.js';
import { type TranslationMap } from './localize-core.js';
export { bestLocale, initLocalization, localize, localizePhrase, setLocale, } from './localize-core.js';
interface LocaleOption {
    icon: any;
    caption: string;
    value: string;
}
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
export declare const updateLocalized: () => void;
/**
 * Apply localization to every attribute listed in the element's
 * data-tosi-localized JSON map. Exported so components that build shadow-DOM
 * subtrees with localized children can apply at construction time, since the
 * MutationObserver below does not descend into shadow roots.
 */
export declare function applyLocalized(el: Element): void;
declare const TosiLocalePicker_base: import("tosijs").WithAttributes<{
    hideCaption: boolean;
}>;
export declare class TosiLocalePicker extends TosiLocalePicker_base {
    static preferredTagName: string;
    content: () => TosiSelect;
    render(): void;
}
/** @deprecated Use TosiLocalePicker instead */
export type LocalePicker = TosiLocalePicker;
/** @deprecated Use TosiLocalePicker instead */
export declare const LocalePicker: typeof TosiLocalePicker;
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
}>;
export declare class TosiLocalized extends TosiLocalized_base {
    static preferredTagName: string;
    static lightStyleSpec: {
        ':host': {
            pointerEvents: string;
        };
    };
    static allInstances: Set<AbstractLocalized>;
    contents: () => any;
    private _values;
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
export declare const tosiLocalized: import("tosijs").ElementCreator<TosiLocalized>;
/** @deprecated Use tosiLocalized instead */
export declare const xinLocalized: import("tosijs").ElementCreator<TosiLocalized>;
