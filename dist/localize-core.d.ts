export interface TranslationMap {
    [key: string]: string[];
}
export interface LocalizationData {
    locales: string[];
    languages: string[];
    emoji: string[];
    stringMap: TranslationMap;
}
/**
 * Where the current language and table live. A plain object until `tosijs-ui/localize`
 * installs one backed by the observable `i18n`.
 *
 * @internal used by `tosijs-ui/localize`; not part of the public API.
 */
export interface LocalizationStore {
    locale(): string;
    setLocale(locale: string): void;
    locales(): string[];
    stringMap(): TranslationMap;
    /** Replace the table (`initLocalization`). */
    load(data: LocalizationData): void;
    /** Called after `initLocalization`, when the strings changed but the language may not have. */
    changed?(): void;
}
/**
 * The app's current language, for `Intl` (a date said in words).
 *
 * @internal `i18n.locale` is the public one; this doesn't pull in the elements.
 */
export declare const currentLocale: () => string | undefined;
/**
 * The first of `tags` that `Intl` will take, or `undefined` for the device's own. `Intl` throws at
 * a tag it can't read, and the usual one is a system's name for a language: `en_US` is `en-US`.
 *
 * @internal
 */
export declare function intlLocale(...tags: Array<string | undefined>): string | undefined;
/**
 * The state as it stands, for a store taking over from the plain one.
 *
 * @internal used by `tosijs-ui/localize`.
 */
export declare function localizationSnapshot(): LocalizationData & {
    locale: string;
};
/**
 * Move the state into another store.
 *
 * @internal used by `tosijs-ui/localize`, which installs one backed by `i18n`.
 */
export declare function setLocalizationStore(next: LocalizationStore): void;
/**
 * The best locale in the table for a requested one: exact, then exact ignoring case, then the
 * first locale with the same language (`de` for `de-AT`, `zh` for `zh-Hans-CN`). `undefined`
 * when the table has nothing in that language. Doesn't switch to it: `setLocale` does.
 */
export declare function bestLocale(language: string, locales?: string[]): string | undefined;
/**
 * Switch the interface language. Takes the best match in the table (`de-AT` → `de`, see
 * `bestLocale`), and with no argument, the device's language. A language the table doesn't
 * have logs an error and changes nothing.
 */
export declare function setLocale(language?: string): void;
/**
 * Load a translation table: TSV, one column per locale, the first column the reference
 * language. Four header rows (locale codes, each language's name in the reference language,
 * its name in itself, a flag emoji), then one row per string. A `Key#annotation` row gives a
 * sense of its own, and a `"` cell in it means "as the bare `Key` row". If the current
 * locale isn't in the table, switches to the best match, else the first column.
 *
 * Warns about rows that can never be read (keys equal once lowercased). A key ending in `…`
 * is stored without it. See https://ui.tosijs.net/localize/
 */
export declare function initLocalization(localizedStrings: string): void;
/** A table over the app's, from `setLocalizationLayers`. */
export interface LocalizationLayer {
    /** What warnings call it. */
    name: string;
    /**
     * TSV in `initLocalization`'s format. Its first column must be the app's reference language,
     * and only columns for languages the app's table has are used.
     */
    strings: string;
    /**
     * Let this layer's strings replace the app's own. Off by default: the app's table has the
     * final word, and the layer only adds strings it doesn't have.
     */
    override?: boolean;
}
/**
 * Put tables over the app's own (`initLocalization`'s): a customer's strings, or a user's.
 * One call sets the whole list, in order; `[]` removes them all. The interface updates as it
 * does on a language change.
 *
 * By default the app's table has the final word: a layer only adds strings the app's table
 * doesn't have, and earlier layers win over later ones. A layer set with `override: true`
 * replaces the app's strings too, cell by cell, where it has a translation. A layer can't add a
 * language: columns for languages the app's table lacks are dropped, with a warning.
 *
 * Layers set before the app's table loads apply when it does.
 * See https://ui.tosijs.net/localize/
 */
export declare function setLocalizationLayers(list: LocalizationLayer[]): void;
/** A string `localize` had no translation for. */
export interface MissingLocalization {
    /** The string as asked for, annotation included (`Okay#confirm`), before `{values}`. */
    ref: string;
    /** The current locale (for `no-row`, the one it was first noticed in). */
    locale: string;
    /**
     * `no-row`: the table has no row for it, so it's missing in every language (often an
     * English sentence edited after it was translated). `no-translation`: the row exists,
     * but its cell for `locale` is empty.
     */
    reason: 'no-row' | 'no-translation';
}
export type MissingLocalizationHandler = (missing: MissingLocalization) => void;
/**
 * The default missing-translation handler: warns in the console about a string with no row,
 * unless it has no letters (`1.0×`, `→`, emoji), and ignores empty cells. Call it from your own
 * handler to keep the warning, or pass it to `setMissingLocalizationHandler` to put it back.
 */
export declare const warnMissingLocalization: MissingLocalizationHandler;
/**
 * Call `handler` when `localize` (or `localizePhrase`) finds no translation for a string: once
 * for a string the table has no row for, and once per language for an empty cell, until the
 * table is loaded again or the handler is replaced. Nothing is reported before a table is
 * loaded. It's called from inside `localize`, often during a render, so keep it cheap.
 *
 * It replaces the default, `warnMissingLocalization`, which warns in the console about a string
 * with no row unless the string has no letters (`1.0×`, `→`, emoji), and ignores empty cells.
 * `null` turns reporting off.
 *
 *     setMissingLocalizationHandler(({ ref, locale, reason }) =>
 *       errorTracker.note(`${reason} for "${ref}" in ${locale}`)
 *     )
 */
export declare function setMissingLocalizationHandler(handler: MissingLocalizationHandler | null): void;
/**
 * `localize`, for text that may or may not be in the table, such as titles that come from
 * content: it translates when the table has the string, and a miss isn't reported. The doc
 * browser's navigation shows page titles this way.
 */
export declare function localizeOptional(ref: string, values?: Record<string, unknown> | null, options?: LocalizeOptions): string;
/**
 * Translate `ref` into the current language, or return it (without any `#annotation`) when
 * the table has no row for it.
 *
 * - `values` fill `{name}` placeholders after translating, so the key is the whole sentence:
 *   `localize('Add {item}', { item })`. An unknown placeholder is left showing.
 * - A trailing `…` is taken off, the rest translated, and the `…` put back.
 * - Rows are matched without regard to case. When an all-lowercase `ref` matches only that
 *   way (`cancel` for a row keyed `Cancel`), the translation is lowercased; an exact match
 *   keeps it as written.
 * - `Key#annotation` asks for one sense of `Key`, and falls back to the `Key` row.
 * - `{ locale }` translates into that language instead of the current one, best-matched as
 *   `setLocale` does (`de-AT` → `de`); a language the table doesn't have gets the reference
 *   language. For a payer's view beside a seller's UI: `localize('Total', {}, { locale })`.
 *
 * See https://ui.tosijs.net/localize/
 */
export declare function localize(ref: string, values?: Record<string, unknown> | null, options?: LocalizeOptions): string;
/** Options for `localize`, `localizeOptional` and `localizePhrase`. */
export interface LocalizeOptions {
    /** Translate into this language rather than the current one (best-matched, like `setLocale`). */
    locale?: string;
}
/**
 * A whole-sentence key, falling back to joined fragments when nobody has translated it yet.
 *
 * The key is the sentence, which is the only form a translator can actually work with: word
 * order is not universal, so `localize('Sort') + ' ' + localize('Ascending')` can only ever
 * be right in languages that agree with English about which comes first. Measured against
 * this project's own shipped table, all five languages checked were wrong — German and
 * Korean reverse the pair, Japanese needs a particle and no space, Chinese needs no space,
 * French needs an article.
 *
 * The fallback is what makes adopting this **safe**: `localize` returns its input when there
 * is no row, so a table whose translations predate the sentence key keeps exactly the
 * behaviour it has today, and adding one row upgrades it. No translation is orphaned, so this
 * does not have to wait for a major.
 *
 *     localizePhrase('Sort Ascending', ['Sort#order', 'Ascending#sort-order'])
 */
export declare function localizePhrase(key: string, fragments: string[], options?: LocalizeOptions): string;
