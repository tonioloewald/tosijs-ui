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
export declare function bestLocale(language: string, locales?: string[]): string | undefined;
/**
 * Switch the interface language. Takes the best match in the table (`de-AT` → `de`), and with
 * no argument, the device's language.
 */
export declare function setLocale(language?: string): void;
/** Load a translation table (TSV). See the localize docs for its layout. */
export declare function initLocalization(localizedStrings: string): void;
export declare function localize(ref: string, values?: Record<string, unknown>): string;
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
export declare function localizePhrase(key: string, fragments: string[]): string;
