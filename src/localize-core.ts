/*
The DOM-free half of `localize` (#4904): looking strings up, loading the table, choosing the
language. `tosijs-ui/localize` re-exports all of it beside the elements, so most code never
imports this file by name. Code that only translates (a formatter, a test without happy-dom,
`tjs check` running a module's examples) imports `tosijs-ui/localize-core` instead, and runs
where there is no DOM.

**Where the state lives.** Nothing here imports `tosijs`, because its main entry defines
`Component extends HTMLElement` at import and so throws without a DOM. `tosijs/state` does not,
but it is a separate bundle with its OWN registry (measured: a value registered through it is
invisible to `tosijs`'s `observe` and `xin`), so an `i18n` built on it would break every
binding to `xin.i18n`. So the state starts in a plain object here, and `tosijs-ui/localize` —
which has a DOM — moves it into the observable `i18n` when it loads (`setLocalizationStore`).
One source of truth at any moment: the plain object before that, `i18n` after.
*/

export interface TranslationMap {
  [key: string]: string[]
}

export interface LocalizationData {
  locales: string[]
  languages: string[]
  emoji: string[]
  stringMap: TranslationMap
}

/**
 * Where the current language and table live. A plain object until `tosijs-ui/localize`
 * installs one backed by the observable `i18n`.
 *
 * @internal used by `tosijs-ui/localize`; not part of the public API.
 */
export interface LocalizationStore {
  locale(): string
  setLocale(locale: string): void
  locales(): string[]
  stringMap(): TranslationMap
  /** Replace the table (`initLocalization`). */
  load(data: LocalizationData): void
  /** Called after `initLocalization`, when the strings changed but the language may not have. */
  changed?(): void
}

const deviceLanguage = (): string =>
  (globalThis as { navigator?: { language?: string } }).navigator?.language ||
  'en-US'

const plain: LocalizationData & { locale: string } = {
  locale: deviceLanguage(),
  locales: [deviceLanguage()],
  languages: [deviceLanguage()],
  emoji: [''],
  stringMap: {},
}

let store: LocalizationStore = {
  locale: () => plain.locale,
  setLocale(locale) {
    plain.locale = locale
  },
  locales: () => plain.locales,
  stringMap: () => plain.stringMap,
  load(data) {
    Object.assign(plain, data)
  },
}

/**
 * The app's current language, for `Intl` (a date said in words).
 *
 * @internal `i18n.locale` is the public one; this doesn't pull in the elements.
 */
export const currentLocale = (): string | undefined =>
  store.locale() || undefined

/**
 * The first of `tags` that `Intl` will take, or `undefined` for the device's own. `Intl` throws at
 * a tag it can't read, and the usual one is a system's name for a language: `en_US` is `en-US`.
 *
 * @internal
 */
export function intlLocale(
  ...tags: Array<string | undefined>
): string | undefined {
  for (const tag of tags) {
    if (!tag) continue
    for (const spelling of [tag, tag.replace(/_/g, '-')]) {
      try {
        return Intl.getCanonicalLocales(spelling)[0]
      } catch {
        // Not one it can read: try the next.
      }
    }
  }
  return undefined
}

/**
 * The state as it stands, for a store taking over from the plain one.
 *
 * @internal used by `tosijs-ui/localize`.
 */
export function localizationSnapshot(): LocalizationData & { locale: string } {
  return { ...plain }
}

/**
 * Move the state into another store.
 *
 * @internal used by `tosijs-ui/localize`, which installs one backed by `i18n`.
 */
export function setLocalizationStore(next: LocalizationStore): void {
  store = next
}

/*
It used to live only inside `initLocalization`, as `substring(0, 2)`, so `setLocale` refused
`de-AT` against a table with `de` and an app offering "the device's language" had to copy the
rule (#4903). `substring(0, 2)` was also wrong for three-letter codes (`fil`, `yue`).
*/
/**
 * The best locale in the table for a requested one: exact, then exact ignoring case, then the
 * first locale with the same language (`de` for `de-AT`, `zh` for `zh-Hans-CN`). `undefined`
 * when the table has nothing in that language. Doesn't switch to it: `setLocale` does.
 */
export function bestLocale(
  language: string,
  locales: string[] = store.locales()
): string | undefined {
  if (locales.includes(language)) return language
  const lower = language.toLocaleLowerCase()
  const caseless = locales.find((l) => l.toLocaleLowerCase() === lower)
  if (caseless) return caseless
  const primary = lower.split('-')[0]
  return locales.find((l) => l.toLocaleLowerCase().split('-')[0] === primary)
}

/**
 * Switch the interface language. Takes the best match in the table (`de-AT` → `de`, see
 * `bestLocale`), and with no argument, the device's language. A language the table doesn't
 * have logs an error and changes nothing.
 */
export function setLocale(language: string = deviceLanguage()): void {
  const locale = bestLocale(language)
  if (locale) {
    store.setLocale(locale)
  } else {
    console.error(`language ${language} is not available`)
  }
}

/*
Rows a table can contain but `localize` could never read (#4901), found by an adopter whose
translators keyed sentences as they appear on screen:

- A key ending in `…`. `localize` strips a trailing ellipsis BEFORE the lookup, so the row
  `Searching…` was never consulted. Such a row is normalised: the ellipsis comes off the key and
  off each cell, and `localize` puts it back.
- Two keys that are equal once lowercased (`on this device` / `On this device`). The map is keyed
  by the lowercased key, so the later row silently replaced the earlier. Nothing can make both
  readable without changing what `localize('ON THIS DEVICE')` means, so this warns, once per load,
  naming both rows.
*/
function buildStringMap(rows: string[][], label = ''): TranslationMap {
  const map: TranslationMap = {}
  // Where each key was last seen, as written, for the warning.
  const seen: Record<string, string> = {}
  const collisions: string[] = []
  rows.forEach((source, i) => {
    if (!source[0]) return
    const row = source[0].endsWith('…')
      ? source.map((cell) => (cell.endsWith('…') ? cell.slice(0, -1) : cell))
      : source
    const key = row[0].toLocaleLowerCase()
    // +5: lines are 1-based and the table has four header rows.
    const where = `"${source[0]}" (line ${i + 5})`
    if (key in map) collisions.push(`  ${seen[key]} and ${where}`)
    map[key] = row
    seen[key] = where
  })
  if (collisions.length) {
    console.warn(
      `[localize]${label} ${collisions.length} row(s) can never be read: their keys match an earlier ` +
        `row's once lowercased (or once a trailing … is removed), and the later row wins. ` +
        `Give one of each pair a #annotation:\n${collisions.join('\n')}`
    )
  }
  return map
}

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
export function initLocalization(localizedStrings: string): void {
  const [locales, , languages, emoji, ...strings] = localizedStrings
    .split('\n')
    .map((line) => line.split('\t'))
  if (locales && languages && emoji && strings) {
    reported.clear()
    appTable = {
      locales,
      languages,
      emoji,
      stringMap: buildStringMap(strings),
    }
    store.load(withLayers(appTable, layers))
    if (!locales.includes(store.locale())) {
      store.setLocale(bestLocale(store.locale(), locales) || locales[0])
    }
    store.changed?.()
  }
}

/** A table over the app's, from `setLocalizationLayers`. */
export interface LocalizationLayer {
  /** What warnings call it. */
  name: string
  /**
   * TSV in `initLocalization`'s format. Its first column must be the app's reference language,
   * and only columns for languages the app's table has are used.
   */
  strings: string
  /**
   * Let this layer's strings replace the app's own. Off by default: the app's table has the
   * final word, and the layer only adds strings it doesn't have.
   */
  override?: boolean
}

/*
Layers (#4907), as the owner decided them:

- **The app names and orders them.** One call sets the whole list, so the order is whatever the
  app passes, and there's no hidden insertion order to reason about.
- **The app has the final word by default.** A layer adds strings the app's table lacks (a
  customer's own field names, a user's extended labels) and can't replace one it defines, so a
  layer can't relabel the app's buttons. `override: true` is the app saying otherwise for one
  layer.
- **A layer can't add a language.** Whoever supplies a layer could otherwise show a whole
  interface in a language the app's translators never saw. Its other columns are dropped, with a
  warning.

The layers are merged into one map whenever the app's table or the layers change, so `localize`,
annotations, ditto marks and the missing-translation handler work exactly as they do on one table.
Per string and language, the answer is the first non-empty cell along: the override layers in
order, the app's table, then (for strings the app doesn't define) the other layers in order.
*/
let appTable: LocalizationData | null = null
let layers: LocalizationLayer[] = []

function withLayers(
  app: LocalizationData,
  list: LocalizationLayer[]
): LocalizationData {
  if (!list.length) return app
  const { locales } = app
  const parsed = list.flatMap((layer) => {
    const label = ` layer "${layer.name}"`
    const [header, , , , ...rows] = layer.strings
      .split('\n')
      .map((line) => line.split('\t'))
    if (!header || header[0] !== locales[0]) {
      console.warn(
        `[localize]${label} ignored: its first column is "${header?.[0] ?? ''}", and must ` +
          `be the app's reference language, "${locales[0]}".`
      )
      return []
    }
    const extra = header.slice(1).filter((l) => l && !locales.includes(l))
    if (extra.length) {
      console.warn(
        `[localize]${label}: column(s) ${extra.join(', ')} ignored: a layer can't add a ` +
          `language the app's table doesn't have.`
      )
    }
    // For each of the app's columns, the layer's column holding it, or -1.
    const columns = locales.map((locale, i) =>
      i === 0 ? 0 : header.indexOf(locale)
    )
    return [{ layer, label, columns, map: buildStringMap(rows, label + ':') }]
  })
  // A layer's row with its cells moved into the app's column order.
  const remap = (columns: number[], row: string[]): string[] =>
    columns.map((c) => (c > -1 ? (row[c] ?? '') : ''))

  /*
  Does the app's table answer this key? Its own row, or for `Key#sense`, the bare `Key` row it
  falls back to: otherwise a layer adding `Cancel#dialog` would relabel a button the app's own
  `Cancel` row answers.
  */
  const appAnswers = (key: string): boolean => {
    if (app.stringMap[key]) return true
    const at = annotationIndex(key)
    return at > -1 && !!app.stringMap[key.slice(0, at)]
  }

  const stringMap: TranslationMap = { ...app.stringMap }
  const ignored = new Map<string, string[]>()
  const keys = new Set(parsed.flatMap(({ map }) => Object.keys(map)))
  for (const key of keys) {
    const own = app.stringMap[key]
    const sources: string[][] = []
    for (const p of parsed) {
      if (p.layer.override && p.map[key])
        sources.push(remap(p.columns, p.map[key]))
    }
    if (own) sources.push(own)
    const answered = appAnswers(key)
    for (const p of parsed) {
      if (p.layer.override || !p.map[key]) continue
      if (answered) {
        ignored.set(p.label, [...(ignored.get(p.label) ?? []), p.map[key][0]])
      } else {
        sources.push(remap(p.columns, p.map[key]))
      }
    }
    if (!sources.length || (sources.length === 1 && sources[0] === own)) {
      continue
    }
    stringMap[key] = locales.map((_, i) =>
      i === 0
        ? (own ?? sources[0])[0]
        : (sources.find((row) => row[i])?.[i] ?? '')
    )
  }
  for (const [label, rows] of ignored) {
    const shown = rows
      .slice(0, 5)
      .map((k) => `"${k}"`)
      .join(', ')
    console.warn(
      `[localize]${label}: ${rows.length} row(s) ignored: the app's table already has them, ` +
        `and a layer only adds strings unless it's set with override: true. ` +
        `${shown}${rows.length > 5 ? ', …' : ''}`
    )
  }
  return { ...app, stringMap }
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
export function setLocalizationLayers(list: LocalizationLayer[]): void {
  layers = [...list]
  if (!appTable) return
  reported.clear()
  store.load(withLayers(appTable, layers))
  store.changed?.()
}

/** A string `localize` had no translation for. */
export interface MissingLocalization {
  /** The string as asked for, annotation included (`Okay#confirm`), before `{values}`. */
  ref: string
  /** The current locale (for `no-row`, the one it was first noticed in). */
  locale: string
  /**
   * `no-row`: the table has no row for it, so it's missing in every language (often an
   * English sentence edited after it was translated). `no-translation`: the row exists,
   * but its cell for `locale` is empty.
   */
  reason: 'no-row' | 'no-translation'
}

export type MissingLocalizationHandler = (missing: MissingLocalization) => void

/*
Instead of a coverage report (#4901): the owner's call was a callback the app wires to whatever
it already uses — a console table in development, an error tracker in production — rather than a
report format chosen here. The fallback that makes adoption safe (no row → the input comes back)
is also what hides a missing string, so this is the one place a miss can be seen.

Once per string (and, for an empty cell, per language): `localize` runs on every render and every
language change, and a handler wired to an error tracker must not hear the same miss hundreds of
times. A missing row is missing in every language, so it's one report, not one per language.
*/

/*
Does a string need translating at all? Only if it has a letter, once its annotation and
`{placeholders}` are set aside: `1.0×`, `→`, `42%` and emoji read the same in every language, so
a localized menu of zoom levels mustn't warn. `1.0x` does warn, and should: `×` is the glyph.
*/
const needsTranslating = (ref: string): boolean =>
  /\p{L}/u.test(stripAnnotation(ref).replace(/\{[A-Za-z0-9_]+\}/g, ''))

/*
The default, the owner's call: warn about a string with no row, unless it has no letters. An
empty cell doesn't warn, because it can be deliberate: a currency symbol that comes before the
number in one language is an empty prefix in another.
*/
/**
 * The default missing-translation handler: warns in the console about a string with no row,
 * unless it has no letters (`1.0×`, `→`, emoji), and ignores empty cells. Call it from your own
 * handler to keep the warning, or pass it to `setMissingLocalizationHandler` to put it back.
 */
export const warnMissingLocalization: MissingLocalizationHandler = ({
  ref,
  reason,
}) => {
  if (reason === 'no-row' && needsTranslating(ref)) {
    console.warn(
      `[localize] "${ref}" has no row in the localization table, so it isn't translated`
    )
  }
}

let missingHandler: MissingLocalizationHandler | null = warnMissingLocalization
const reported = new Set<string>()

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
export function setMissingLocalizationHandler(
  handler: MissingLocalizationHandler | null
): void {
  missingHandler = handler
  reported.clear()
}

/*
How deep we are in `localizeOptional`. A counter rather than a flag, so a nested call can't
turn reporting back on early.
*/
let optional = 0

/**
 * `localize`, for text that may or may not be in the table, such as titles that come from
 * content: it translates when the table has the string, and a miss isn't reported. The doc
 * browser's navigation shows page titles this way.
 */
export function localizeOptional(
  ref: string,
  values?: Record<string, unknown> | null,
  options?: LocalizeOptions
): string {
  optional++
  try {
    return localize(ref, values, options)
  } finally {
    optional--
  }
}

function reportMissing(
  ref: string,
  reason: MissingLocalization['reason'],
  map: TranslationMap,
  locale: string
): void {
  if (!missingHandler || optional) return
  const key = reason === 'no-row' ? `*\t${ref}` : `${locale}\t${ref}`
  if (reported.has(key)) return
  // Before a table is loaded every string is "missing", and that isn't news.
  if (Object.keys(map).length === 0) return
  reported.add(key)
  missingHandler({ ref, locale, reason })
}

/*
Where does an annotation start — and is there one at all?

`#` separates a string from a context annotation (`Okay#confirm`). It used to be treated
as an annotation marker EVERYWHERE, so any literal `#` was destroyed: `'C# Tutorial'`
became `'C'` and `'#hashtag'` became `''` (tosijs-ui#55).

An annotation is a **suffix identifier**, so require it to look like one: `#` immediately
preceded by a non-space, followed by identifier characters, running to the end. That makes
every prose `#` literal with no author action and no data migration, while every documented
annotation form keeps working:

    Okay#confirm   → annotation        C# Tutorial → literal (space after)
    tag#42         → annotation        Issue #42   → literal (space before)
                                       #hashtag    → literal (nothing before)
                                       C#          → literal (empty annotation)

`\#` escapes the residue — a literal that genuinely looks like a suffix annotation.
*/
const ANNOTATION = /(?<=[^\s\\])#[A-Za-z0-9_-]+$/

/** Index of the annotation's `#`, or -1 when the string has none. */
function annotationIndex(ref: string): number {
  const m = ANNOTATION.exec(ref)
  return m ? m.index : -1
}

/** The string without its annotation, and with `\#` collapsed to a literal `#`. */
function stripAnnotation(ref: string): string {
  const at = annotationIndex(ref)
  return (at === -1 ? ref : ref.slice(0, at)).replace(/\\#/g, '#')
}

/*
`{name}` placeholders, filled AFTER translation.

The point is that the KEY is the whole sentence — `'Add {item}'`, never `'Add ' + item` — so
a translator sees the sentence and can put the placeholder where their language puts it.
Concatenating translated fragments cannot express that: word order is not universal, and
`localize('Sort') + ' ' + localize('Ascending')` is only correct in languages that happen to
agree with English about which comes first.

An unknown placeholder is left alone rather than blanked, so a typo in a translation shows up
as `{itme}` on screen instead of a silent hole.
*/
function interpolate(text: string, values: Record<string, unknown>): string {
  return text.replace(/\{([A-Za-z0-9_]+)\}/g, (whole, name) =>
    Object.prototype.hasOwnProperty.call(values, name)
      ? String(values[name])
      : whole
  )
}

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
export function localize(
  ref: string,
  values?: Record<string, unknown> | null,
  options?: LocalizeOptions
): string {
  const locale = localeFor(options)
  return values
    ? interpolate(translate(ref, locale), values)
    : translate(ref, locale)
}

/** Options for `localize`, `localizeOptional` and `localizePhrase`. */
export interface LocalizeOptions {
  /** Translate into this language rather than the current one (best-matched, like `setLocale`). */
  locale?: string
}

// The table's locale to translate into: '' (none) for a language it doesn't have.
const localeFor = (options?: LocalizeOptions): string =>
  options?.locale === undefined
    ? store.locale()
    : (bestLocale(options.locale) ?? '')

function translate(ref: string, locale: string): string {
  if (ref.endsWith('…')) {
    return translate(ref.substring(0, ref.length - 1), locale) + '…'
  }
  const index = store.locales().indexOf(locale)
  if (index > -1) {
    const stringMapValue = store.stringMap()
    const lowerRef = ref.toLocaleLowerCase()
    const row = stringMapValue[lowerRef]
    let localized = row && row[index]
    // Did the reference match its row exactly, or only once both were lowercased?
    let exact = !!row && row[0] === ref
    let hasRow = !!row
    // fall back to base string for ditto marks (") and missing annotations
    const at = annotationIndex(lowerRef)
    if ((!localized || localized === '"') && at > -1) {
      const baseRow = stringMapValue[lowerRef.substring(0, at)]
      localized = baseRow && baseRow[index]
      exact = exact || (!!baseRow && baseRow[0] === ref.substring(0, at))
      hasRow = hasRow || !!baseRow
    }
    if (localized) {
      /*
      Strip the annotation from the value ONLY when the value is the key echoed back.

      `initLocalization` fills the reference-locale column with the key itself, annotation
      and all (`okay#confirm → ["Okay#confirm", …]`), so that one case does need stripping.
      Everything else must not be touched: the previous code ran
      `localized.split('#', 2)[0]` unconditionally, which truncated genuine translations
      containing `#` even when the source string had none — `'Sharp'` → `'Dièse #1'` came
      back as `'Dièse '` (tosijs-ui#55).

      Matching on the exact annotation suffix, rather than on any `#`, is what separates
      the two: an echoed key ends with the same `#annotation` the key does; a translation
      that happens to contain `#` does not.
      */
      if (at > -1) {
        const suffix = lowerRef.slice(at)
        if (localized.toLocaleLowerCase().endsWith(suffix)) {
          localized = localized.slice(0, -suffix.length)
        }
      }
      localized = localized.replace(/\\#/g, '#')
      /*
      Lowercase the translation only when a lowercase reference matched a row keyed
      otherwise: `localize('cancel')` for a row keyed `Cancel` gives `annuler`.

      It used to lowercase whenever the reference was all lowercase, exact match or not, so a
      row keyed `45 minutes` came back `45 minuten`, and every German noun in a naturally
      lowercase key lost its capital (#4900: 68 rows of one adopter's 356).
      */
      ref =
        !exact && ref.toLocaleLowerCase() === ref
          ? localized.toLocaleLowerCase()
          : localized
    } else {
      reportMissing(
        ref,
        hasRow ? 'no-translation' : 'no-row',
        stringMapValue,
        locale
      )
      ref = stripAnnotation(ref)
    }
  } else {
    ref = stripAnnotation(ref)
  }
  return ref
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
export function localizePhrase(
  key: string,
  fragments: string[],
  options?: LocalizeOptions
): string {
  const locale = localeFor(options)
  /*
  Ask whether a ROW EXISTS, rather than whether the output differs from the input.

  Comparing the result to the key was wrong twice. A locale that deliberately maps a phrase to
  itself — an English variant, or a language that borrows the term — read as "nobody
  translated this" and fell back to joined fragments, which is the behaviour the row was added
  to replace. And it re-implemented annotation stripping with a weaker regex than this
  module's own `stripAnnotation`, whose lookbehind and `\#` un-escaping exist because of
  tosijs-ui#55 — so the two already disagreed about a key like `tag\#42`.
  */
  const index = store.locales().indexOf(locale)
  if (index > -1) {
    const map = store.stringMap()
    const lower = key.toLocaleLowerCase()
    const row = map[lower] ?? map[stripAnnotation(key).toLocaleLowerCase()]
    const cell = row && row[index]
    // A ditto mark means "same as the base translation", which `localize` resolves — but it
    // is still a row, so the sentence wins over the fragments.
    if (cell) return translate(key, locale)
    // The fragments are a stopgap; the sentence is what a translator should add.
    reportMissing(key, row ? 'no-translation' : 'no-row', map, locale)
  }
  return fragments.map((f) => translate(f, locale)).join(' ')
}
