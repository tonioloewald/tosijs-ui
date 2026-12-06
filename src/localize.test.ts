import { test, expect, beforeEach, afterAll, spyOn } from 'bun:test'
import {
  initLocalization,
  localize,
  localizePhrase,
  i18n,
  applyLocalized,
  setLocale,
  bestLocale,
  tosiLocalized,
  setMissingLocalizationHandler,
  setLocalizationLayers,
  warnMissingLocalization,
  localizeOptional,
  type MissingLocalization,
} from './localize.js'
import {
  initLocalization as coreInit,
  localize as coreLocalize,
  setLocale as coreSetLocale,
} from './localize-core.js'

// Wait long enough for the MutationObserver to flush its records.
const flushMutations = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 0))

const testTSV = [
  'en-US\tfr\tde',
  'English\tFrench\tGerman',
  'English\tFrançais\tDeutsch',
  '🇺🇸\t🇫🇷\t🇩🇪',
  "Okay\tD'accord\tOkay",
  'Cancel\tAnnuler\tAbbrechen',
  'Yes\tOui\tJa',
  'Okay#confirm\t"\t"\t',
  'Okay#accept\tBien\t"',
].join('\n')

// The default warns about strings with no row, and many tests here ask for one on purpose; the
// warning has tests of its own. Other test files get the default back, and no table: they share
// this process, and with a table loaded every untranslated string in them would warn.
afterAll(() => {
  setLocalizationLayers([])
  initLocalization('en-US\nEnglish\nEnglish\n🇺🇸')
  setMissingLocalizationHandler(warnMissingLocalization)
})

beforeEach(() => {
  setMissingLocalizationHandler(null)
  setLocalizationLayers([])
  initLocalization(testTSV)
  i18n.locale.value = 'en-US'
  if (typeof document !== 'undefined') {
    document.body.innerHTML = ''
  }
})

test('basic localization works', () => {
  i18n.locale.value = 'fr'
  expect(localize('Cancel')).toBe('Annuler')
  expect(localize('Yes')).toBe('Oui')
})

test('localize returns ref string for reference locale', () => {
  expect(localize('Cancel')).toBe('Cancel')
})

test('# annotation: returns base string for reference locale', () => {
  expect(localize('Okay#confirm')).toBe('Okay')
  expect(localize('Okay#accept')).toBe('Okay')
})

test('# annotation with ditto: inherits base translation', () => {
  i18n.locale.value = 'fr'
  // Okay#confirm has " for French, so it inherits from Okay -> D'accord
  expect(localize('Okay#confirm')).toBe("D'accord")
})

test('# annotation with specific override', () => {
  i18n.locale.value = 'fr'
  // Okay#accept has "Bien" for French (specific override)
  expect(localize('Okay#accept')).toBe('Bien')
})

test('# annotation with ditto for German', () => {
  i18n.locale.value = 'de'
  // Okay#accept has " for German, so it inherits from Okay -> Okay
  expect(localize('Okay#accept')).toBe('Okay')
})

test('# annotation fallback when annotated key not in map', () => {
  i18n.locale.value = 'fr'
  // Okay#unknown is not in the TSV at all, falls back to Okay -> D'accord
  expect(localize('Okay#unknown')).toBe("D'accord")
})

test('# annotation strips annotation even with no translations', () => {
  // A string not in the map at all but with # annotation
  expect(localize('Missing#tag')).toBe('Missing')
})

test('case preservation with # annotations', () => {
  i18n.locale.value = 'fr'
  // lowercase input -> lowercase output
  expect(localize('okay#confirm')).toBe("d'accord")
})

test('ellipsis works with # annotations', () => {
  i18n.locale.value = 'fr'
  expect(localize('Okay#confirm…')).toBe("D'accord…")
})

// --- data-tosi-localized directive ---------------------------------------

test('data-tosi-localized: applyLocalized writes every mapped attribute', () => {
  i18n.locale.value = 'fr'
  const btn = document.createElement('button')
  btn.setAttribute(
    'data-tosi-localized',
    JSON.stringify({ title: 'Cancel', 'aria-label': 'Yes' })
  )
  applyLocalized(btn)
  expect(btn.getAttribute('title')).toBe('Annuler')
  expect(btn.getAttribute('aria-label')).toBe('Oui')
})

test('data-tosi-localized: re-applies on locale change', async () => {
  const btn = document.createElement('button')
  btn.setAttribute('data-tosi-localized', JSON.stringify({ title: 'Cancel' }))
  document.body.appendChild(btn)
  applyLocalized(btn)
  expect(btn.getAttribute('title')).toBe('Cancel')
  i18n.locale.value = 'fr'
  await flushMutations()
  expect(btn.getAttribute('title')).toBe('Annuler')
  i18n.locale.value = 'de'
  await flushMutations()
  expect(btn.getAttribute('title')).toBe('Abbrechen')
})

test('data-tosi-localized: mutating the attribute re-applies', async () => {
  i18n.locale.value = 'fr'
  const btn = document.createElement('button')
  btn.setAttribute('data-tosi-localized', JSON.stringify({ title: 'Cancel' }))
  document.body.appendChild(btn)
  // Drive the apply path directly. The MutationObserver fires it in a real
  // browser; happy-dom holds the callback in a WeakRef that gets collected
  // between tests, so we don't rely on it here.
  applyLocalized(btn)
  expect(btn.getAttribute('title')).toBe('Annuler')
  btn.setAttribute('data-tosi-localized', JSON.stringify({ title: 'Yes' }))
  applyLocalized(btn)
  expect(btn.getAttribute('title')).toBe('Oui')
})

test('data-tosi-localized: locale change descends into open shadow roots', async () => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = host.attachShadow({ mode: 'open' })
  const inner = document.createElement('span')
  inner.setAttribute('data-tosi-localized', JSON.stringify({ title: 'Cancel' }))
  root.appendChild(inner)
  // No MutationObserver inside shadow roots, so apply manually first…
  applyLocalized(inner)
  expect(inner.getAttribute('title')).toBe('Cancel')
  // …then a locale change should sweep all open shadow roots.
  i18n.locale.value = 'fr'
  await flushMutations()
  expect(inner.getAttribute('title')).toBe('Annuler')
})

test('data-tosi-localized: invalid JSON warns and does not throw', () => {
  const original = console.warn
  let warned = false
  console.warn = () => {
    warned = true
  }
  try {
    const btn = document.createElement('button')
    btn.setAttribute('data-tosi-localized', '{not json')
    expect(() => applyLocalized(btn)).not.toThrow()
    expect(warned).toBe(true)
  } finally {
    console.warn = original
  }
})

test('data-tosi-localized: walk finds elements nested under a fresh parent', async () => {
  const wrapper = document.createElement('div')
  const btn = document.createElement('button')
  btn.setAttribute('data-tosi-localized', JSON.stringify({ title: 'Cancel' }))
  wrapper.appendChild(btn)
  document.body.appendChild(wrapper)
  // Force the document walk via a locale change.
  i18n.locale.value = 'fr'
  await flushMutations()
  expect(btn.getAttribute('title')).toBe('Annuler')
})

test('data-tosi-localized: ellipsis is preserved through the directive', () => {
  i18n.locale.value = 'fr'
  const btn = document.createElement('button')
  btn.setAttribute('data-tosi-localized', JSON.stringify({ title: 'Cancel…' }))
  applyLocalized(btn)
  expect(btn.getAttribute('title')).toBe('Annuler…')
})

test('data-tosi-localized: non-string values are skipped silently', () => {
  i18n.locale.value = 'fr'
  const btn = document.createElement('button')
  btn.setAttribute(
    'data-tosi-localized',
    JSON.stringify({ title: 'Cancel', tabIndex: 0 })
  )
  applyLocalized(btn)
  expect(btn.getAttribute('title')).toBe('Annuler')
  expect(btn.hasAttribute('tabIndex')).toBe(false)
})

test('ditto resolution works regardless of row order', () => {
  // annotated rows appear BEFORE their base row
  const reversedTSV = [
    'en-US\tfr\tde',
    'English\tFrench\tGerman',
    'English\tFrançais\tDeutsch',
    '🇺🇸\t🇫🇷\t🇩🇪',
    'Okay#confirm\t"\t"',
    "Okay\tD'accord\tOkay",
  ].join('\n')
  initLocalization(reversedTSV)
  i18n.locale.value = 'fr'
  expect(localize('Okay#confirm')).toBe("D'accord")
})

// ── literal '#' (tosijs-ui#55, reported by snowfox) ──────────────────────────
//
// `#` separates a string from its annotation (`Okay#confirm`), and every `#` used to be
// stripped — so any literal `#` was destroyed. The suite covered annotations thoroughly
// and had no fixture with a literal `#` on either side, which is why this survived: the
// tests encoded the feature, not its boundary.

const literalTSV = [
  'en-US\tfr',
  'English\tFrench',
  'English\tFrançais',
  '🇺🇸\t🇫🇷',
  'C# Tutorial\tTutoriel C#',
  'Sharp\tDièse #1',
  'Issue #42\tProblème #42',
  'Okay#confirm\t"',
].join('\n')

test('a literal # in the SOURCE survives, unlocalized', () => {
  // The reported case. An annotation is a suffix identifier — "# Tutorial" contains a
  // space, so it is prose, not an annotation.
  expect(localize('C# Tutorial')).toBe('C# Tutorial')
  expect(localize('Issue #42')).toBe('Issue #42') // space BEFORE the #
  expect(localize('#hashtag')).toBe('#hashtag') // nothing before the #
  expect(localize('C#')).toBe('C#') // empty annotation
})

test('REGRESSION: a literal # in the TRANSLATION survives even when the source has none', () => {
  /*
  The worse half. Annotations were stripped from the translated VALUE too, so a translator
  writing an ordinary string containing `#` had it silently truncated — with nothing in the
  source to hint why. Escaping cannot fix this: it would require every translator, in every
  language, to escape a marker that is meaningless to them.

  An annotation cannot appear in a translation, because the translation is what the
  annotation resolved TO.
  */
  initLocalization(literalTSV)
  i18n.locale.value = 'fr'
  expect(localize('Sharp')).toBe('Dièse #1') // source has NO '#'
  expect(localize('C# Tutorial')).toBe('Tutoriel C#')
  expect(localize('Issue #42')).toBe('Problème #42')
})

test('real annotations still resolve and are still stripped from the key', () => {
  initLocalization(literalTSV)
  i18n.locale.value = 'fr'
  // ditto mark inherits the base translation; the annotation never reaches the output
  expect(localize('Okay#confirm')).toBe('Okay')
  i18n.locale.value = 'en-US'
  expect(localize('Okay#confirm')).toBe('Okay')
})

test('an unmatched annotation falls back to the bare string', () => {
  initLocalization(literalTSV)
  i18n.locale.value = 'fr'
  expect(localize('Sharp#nosuch')).toBe('Dièse #1')
})

test('\\# escapes a # that would otherwise read as an annotation', () => {
  // The residue: a literal that genuinely looks like a suffix annotation.
  expect(localize('tag\\#42')).toBe('tag#42')
  expect(localize('issue\\#7')).toBe('issue#7')
})

test('the ellipsis path keeps literal # too', () => {
  // `…` recurses before annotation handling, so it has to survive the same treatment.
  expect(localize('C# Tutorial…')).toBe('C# Tutorial…')
})

const patternTSV = [
  'en-US\tfr',
  'English\tFrench',
  'English\tFrançais',
  '🇺🇸\t🇫🇷',
  // French puts the noun before the adjective — which is the whole reason the KEY has to be
  // the sentence rather than two words a caller sticks together.
  'Add {item}\tAjouter {item}',
  'Sort ascending by {column}\tTrier par {column} par ordre croissant',
].join('\n')

test('placeholders are filled AFTER translation', () => {
  initLocalization(patternTSV)
  i18n.locale.value = 'fr'
  expect(localize('Add {item}', { item: 'ligne' })).toBe('Ajouter ligne')
  // The translation moved the placeholder to the middle. Concatenation could not have.
  expect(localize('Sort ascending by {column}', { column: 'prix' })).toBe(
    'Trier par prix par ordre croissant'
  )
})

test('an untranslated pattern still interpolates', () => {
  initLocalization(patternTSV)
  i18n.locale.value = 'en-US'
  expect(localize('Remove {item}', { item: 'tag' })).toBe('Remove tag')
})

test('an unknown placeholder is left visible, not blanked', () => {
  // A typo in a translation should look like a typo, not like missing data.
  expect(localize('Add {itme}', { item: 'x' })).toBe('Add {itme}')
})

test('no values argument means no interpolation at all', () => {
  // Braces in an ordinary string are not placeholders.
  expect(localize('use {} for an empty object')).toBe(
    'use {} for an empty object'
  )
})

test('REGRESSION: annotating a key does not orphan an un-annotated table', () => {
  /*
  The backward-compatibility guarantee that makes it safe for a LIBRARY to add annotations
  to its keys — `<tosi-table>`'s column menu did exactly that. An adopter whose table
  predates the annotation keeps their translation; they can add an annotated row later to
  disambiguate, and it wins when they do.
  */
  const legacy = [
    'en-US\tfr',
    'English\tFrench',
    'English\tFrançais',
    '🇺🇸\t🇫🇷',
    'Right\tDroite',
    'Sort\tTrier',
  ].join('\n')
  initLocalization(legacy)
  i18n.locale.value = 'fr'
  expect(localize('Right#direction')).toBe('Droite')
  expect(localize('Sort#order')).toBe('Trier')
})

test('an annotated row wins over the bare one — which is the point', () => {
  // The bare row holds the WRONG sense here, exactly as the shipped table did for `Right`.
  const both = [
    'en-US\tfr',
    'English\tFrench',
    'English\tFrançais',
    '🇺🇸\t🇫🇷',
    'Right\tBien',
    'Right#direction\tDroite',
  ].join('\n')
  initLocalization(both)
  i18n.locale.value = 'fr'
  expect(localize('Right#direction')).toBe('Droite')
  expect(localize('Right')).toBe('Bien')
})

const phraseTSV = [
  'en-US\tde\tko',
  'English\tGerman\tKorean',
  'English\tDeutsch\t한국어',
  '🇺🇸\t🇩🇪\t🇰🇷',
  'Sort#order\tSortieren\t정렬',
  'Ascending#sort-order\tAufsteigend\t오름차순',
  'Sort Ascending\tAufsteigend sortieren\t오름차순 정렬',
].join('\n')

test('a whole-sentence key beats joined fragments, in both word orders', () => {
  /*
  The reason the key must be the sentence. German puts the verb last and Korean puts the
  modifier first, so `localize('Sort') + ' ' + localize('Ascending')` is wrong in BOTH — and
  no translator can fix it, because neither fragment can move.

  Measured against this project's own shipped table before this landed: all five languages
  checked produced wrong output — de and ko reversed, ja needed a particle and no space, zh
  needed no space, fr needed an article.
  */
  initLocalization(phraseTSV)
  const parts = ['Sort#order', 'Ascending#sort-order']
  i18n.locale.value = 'de'
  expect(localizePhrase('Sort Ascending', parts)).toBe('Aufsteigend sortieren')
  i18n.locale.value = 'ko'
  expect(localizePhrase('Sort Ascending', parts)).toBe('오름차순 정렬')
})

test('REGRESSION: no sentence row means todays behaviour, unchanged', () => {
  /*
  This is what makes adopting a sentence key safe in a MINOR rather than a major: a table
  whose translations predate it keeps exactly what it has, and adding one row upgrades it.
  Without the fallback, moving these four keys would silently drop every adopter's menu back
  to English.
  */
  const noSentence = [
    'en-US\tde',
    'English\tGerman',
    'English\tDeutsch',
    '🇺🇸\t🇩🇪',
    'Hide#conceal\tVerstecken',
    'Column#table\tSpalte',
  ].join('\n')
  initLocalization(noSentence)
  i18n.locale.value = 'de'
  expect(localizePhrase('Hide Column', ['Hide#conceal', 'Column#table'])).toBe(
    'Verstecken Spalte'
  )
})

test('with neither, it reads as English rather than as a key', () => {
  initLocalization(phraseTSV)
  i18n.locale.value = 'en-US'
  expect(localizePhrase('Show Column', ['Show#reveal', 'Column#table'])).toBe(
    'Show Column'
  )
})

test('REGRESSION: a phrase translated to ITSELF still counts as translated', () => {
  /*
  The check used to be "did the output differ from the input?", which reads a deliberate
  identity mapping — an English variant, or a language that borrows the term — as "nobody
  translated this" and falls back to joined fragments. That is exactly the behaviour the row
  was added to replace, so the row silently did nothing.
  */
  initLocalization(
    [
      'en-US\ten-GB',
      'English\tBritish',
      'English\tBritish',
      '🇺🇸\t🇬🇧',
      'Sort#order\tOrder',
      'Ascending#sort-order\tRising',
      'Sort Ascending\tSort Ascending',
    ].join('\n')
  )
  i18n.locale.value = 'en-GB'
  // The row says "Sort Ascending" on purpose; the fragments would give "Order Rising".
  expect(
    localizePhrase('Sort Ascending', ['Sort#order', 'Ascending#sort-order'])
  ).toBe('Sort Ascending')
})

// --- #4900–#4904: found adopting localize in a 356-row, 10-language app ------------------

const deTSV = (...rows: string[]) =>
  [
    'en-US\tfr\tde',
    'English\tFrench\tGerman',
    'English\tFrançais\tDeutsch',
    '🇺🇸\t🇫🇷\t🇩🇪',
    ...rows,
  ].join('\n')

test('#4900: a key that matches exactly keeps the translation as written', () => {
  initLocalization(
    deTSV('45 minutes\t45 minutes\t45 Minuten', 'Cancel\tAnnuler\tAbbrechen')
  )
  i18n.locale.value = 'de'
  // It came back '45 minuten': any all-lowercase reference lowercased the translation.
  expect(localize('45 minutes')).toBe('45 Minuten')
  expect(localize('45 minutes', {})).toBe('45 Minuten')
  // Lowercasing still happens when only a lowercased comparison matches.
  expect(localize('cancel')).toBe('abbrechen')
  expect(localize('Cancel')).toBe('Abbrechen')
  // A reference that is not all lowercase is never lowercased.
  expect(localize('CANCEL')).toBe('Abbrechen')
})

test('#4900: an annotated key that falls back to an exact base row keeps its capitals', () => {
  initLocalization(deTSV('later\tplus tard\tSpäter', 'later#time\t"\t"'))
  i18n.locale.value = 'de'
  expect(localize('later#time')).toBe('Später')
  expect(localize('later')).toBe('Später')
})

test('#4901: a row keyed with a trailing … answers the ellipsis form', () => {
  initLocalization(
    deTSV('Searching…\tRecherche…\tSuche…', 'Back up…\tSauvegarder\tSichern…')
  )
  i18n.locale.value = 'fr'
  // localize strips the … before the lookup, so the row was never read.
  expect(localize('Searching…')).toBe('Recherche…')
  expect(localize('Searching')).toBe('Recherche')
  // A cell without the ellipsis still gets one, as localize always appends it.
  expect(localize('Back up…')).toBe('Sauvegarder…')
  i18n.locale.value = 'de'
  expect(localize('Back up…')).toBe('Sichern…')
})

test('#4901: keys equal once lowercased warn, naming both rows; a clean table does not', () => {
  const warn = spyOn(console, 'warn').mockImplementation(() => {})
  try {
    initLocalization(deTSV('Cancel\tAnnuler\tAbbrechen', 'Yes\tOui\tJa'))
    expect(warn).not.toHaveBeenCalled()

    initLocalization(
      deTSV(
        'On this device\tSur cet appareil\tAuf diesem Gerät',
        'Yes\tOui\tJa',
        'on this device\tsur cet appareil\tauf diesem Gerät gespeichert',
        'Searching\tRecherche\tSuche',
        'Searching…\tRecherche…\tSuche…'
      )
    )
    expect(warn).toHaveBeenCalledTimes(1)
    const message = String(warn.mock.calls[0][0])
    expect(message).toContain('2 row(s)')
    expect(message).toContain('"On this device" (line 5)')
    expect(message).toContain('"on this device" (line 7)')
    expect(message).toContain('"Searching…" (line 9)')
    expect(message).toContain('#annotation')
  } finally {
    warn.mockRestore()
  }
})

test('#4903: setLocale takes the best match, and the device language with no argument', () => {
  const error = spyOn(console, 'error').mockImplementation(() => {})
  try {
    initLocalization(deTSV('Cancel\tAnnuler\tAbbrechen'))
    setLocale('de-AT')
    expect(i18n.locale.value).toBe('de')
    setLocale('EN-us')
    expect(i18n.locale.value).toBe('en-US')
    setLocale('en-GB')
    expect(i18n.locale.value).toBe('en-US')
    setLocale('fr')
    setLocale('qq')
    expect(i18n.locale.value).toBe('fr')
    expect(error).toHaveBeenCalledTimes(1)
    // happy-dom has no navigator.language; the core falls back to en-US, as it does headless.
    setLocale()
    expect(i18n.locale.value).toBe(
      bestLocale(navigator.language || 'en-US') ?? 'fr'
    )
  } finally {
    error.mockRestore()
  }
})

test('#4903: bestLocale compares the language subtag, not two characters', () => {
  expect(bestLocale('de-AT', ['en-US', 'de'])).toBe('de')
  expect(bestLocale('zh-Hans-CN', ['en-US', 'zh'])).toBe('zh')
  // substring(0, 2) read Filipino as Finnish.
  expect(bestLocale('fil-PH', ['fi', 'fil'])).toBe('fil')
  expect(bestLocale('qq', ['en-US', 'de'])).toBeUndefined()
})

test('#4902: <tosi-localized> fills {values}, again when they are set and on a language change', async () => {
  initLocalization(deTSV('Page {n}\tPage {n}\tSeite {n}'))
  i18n.locale.value = 'en-US'
  const el = tosiLocalized({ refString: 'Page {n}', values: { n: 3 } })
  document.body.append(el)
  await flushMutations()
  // A property, not an attribute stringified by the element creator.
  expect(el.hasAttribute('values')).toBe(false)
  expect(el.textContent).toBe('Page 3')
  el.values = { n: 4 }
  expect(el.textContent).toBe('Page 4')
  i18n.locale.value = 'de'
  await flushMutations()
  expect(el.textContent).toBe('Seite 4')
})

test('#4902: observing i18n.locale returns the function that stops it, as the docs say', async () => {
  let calls = 0
  const stop = i18n.locale.observe(() => calls++)
  expect(typeof stop).toBe('function')
  i18n.locale.value = 'fr'
  await flushMutations()
  expect(calls).toBe(1)
  stop()
  i18n.locale.value = 'de'
  await flushMutations()
  expect(calls).toBe(1)
})

// --- missing translations: the owner's callback in place of a coverage report (#4901) ------

/** Collect what the handler hears while `fn` runs, and always remove it. */
const misses = (fn: () => void): MissingLocalization[] => {
  const heard: MissingLocalization[] = []
  setMissingLocalizationHandler((miss) => heard.push(miss))
  try {
    fn()
  } finally {
    setMissingLocalizationHandler(null)
  }
  return heard
}

test('#4901: a string with no row is reported once; an empty cell once per language', () => {
  initLocalization(deTSV('Cancel\tAnnuler\t', 'Yes\tOui\tJa'))
  const heard = misses(() => {
    i18n.locale.value = 'de'
    expect(localize('Yes')).toBe('Ja')
    expect(localize('Cancel')).toBe('Cancel')
    expect(localize('Cancel')).toBe('Cancel')
    // No annotated row, and the bare row's cell is empty: untranslated, not unknown.
    expect(localize('Cancel#dialog')).toBe('Cancel')
    expect(localize('Edited sentence')).toBe('Edited sentence')
    expect(localize('Edited sentence')).toBe('Edited sentence')
    i18n.locale.value = 'fr'
    expect(localize('Cancel')).toBe('Annuler')
    expect(localize('Edited sentence')).toBe('Edited sentence')
  })
  expect(heard).toEqual([
    { ref: 'Cancel', locale: 'de', reason: 'no-translation' },
    { ref: 'Cancel#dialog', locale: 'de', reason: 'no-translation' },
    { ref: 'Edited sentence', locale: 'de', reason: 'no-row' },
  ])
})

test('by default, a string with no row warns once, unless it has no letters; an empty cell does not', () => {
  // The owner's rule: `1.0×` and emoji read the same everywhere, `1.0x` should have used `×`,
  // and an empty cell can be deliberate (a currency prefix one language doesn't have).
  initLocalization(deTSV('Price {amount}\tPrix {amount}\t', 'tosijs'))
  setMissingLocalizationHandler(warnMissingLocalization)
  const refs = [
    'Price {amount}',
    'tosijs',
    '1.0×',
    '→',
    '42%',
    '🙂',
    '🇩🇪',
    '{n} ×',
    '1.0×#zoom',
    'Edited sentence',
    'Edited sentence',
    '1.0x',
  ]
  const warned = warnings(() => {
    i18n.locale.value = 'de'
    refs.forEach((ref) => localize(ref))
    i18n.locale.value = 'fr'
    refs.forEach((ref) => localize(ref))
  })
  expect(warned).toEqual([
    `[localize] "Edited sentence" has no row in the localization table, so it isn't translated`,
    `[localize] "1.0x" has no row in the localization table, so it isn't translated`,
  ])

  // A handler replaces the warning, and null turns reporting off.
  setMissingLocalizationHandler(warnMissingLocalization)
  const replaced = warnings(() => {
    setMissingLocalizationHandler(() => {})
    localize('Another sentence')
    setMissingLocalizationHandler(null)
    localize('A third sentence')
  })
  expect(replaced).toEqual([])
})

test('localizeOptional and <tosi-localized optional> translate, and never report a miss', async () => {
  // The doc browser's nav shows page titles this way: 66 titles warned on every page load.
  initLocalization(deTSV('Cancel\tAnnuler\tAbbrechen'))
  i18n.locale.value = 'de'
  const heard: string[] = []
  setMissingLocalizationHandler((miss) => heard.push(miss.ref))
  try {
    expect(localizeOptional('Cancel')).toBe('Abbrechen')
    expect(localizeOptional('affix')).toBe('affix')
    expect(localizeOptional('Page {n}', { n: 2 })).toBe('Page 2')
    localize('Reported')

    const quiet = tosiLocalized({ optional: true }, 'Helper Libraries')
    const loud = tosiLocalized('Components')
    document.body.append(quiet, loud)
    await flushMutations()
    expect(quiet.textContent).toBe('Helper Libraries')
    // Only what this test asked for: in the whole suite, elements other files left behind
    // re-render on the language change and ask for strings of their own.
    const ours = [
      'Cancel',
      'affix',
      'Page {n}',
      'Reported',
      'Helper Libraries',
      'Components',
    ]
    expect(heard.filter((ref) => ours.includes(ref))).toEqual([
      'Reported',
      'Components',
    ])
  } finally {
    setMissingLocalizationHandler(null)
  }
})

test('#4901: the reported ref is the key to add: annotation kept, values unfilled, … off', () => {
  const heard = misses(() => {
    i18n.locale.value = 'fr'
    // Answered by the bare row, so not missing.
    expect(localize('Cancel#dialog')).toBe('Annuler')
    expect(localize('Nope#dialog')).toBe('Nope')
    expect(localize('Add {item}', { item: 'a row' })).toBe('Add a row')
    expect(localize('Searching…')).toBe('Searching…')
  })
  expect(heard.map((m) => m.ref)).toEqual([
    'Nope#dialog',
    'Add {item}',
    'Searching',
  ])
})

test('#4901: localizePhrase reports the sentence when it falls back to fragments', () => {
  initLocalization(phraseTSV)
  const heard = misses(() => {
    i18n.locale.value = 'de'
    expect(
      localizePhrase('Sort Ascending', ['Sort#order', 'Ascending#sort-order'])
    ).toBe('Aufsteigend sortieren')
    localizePhrase('Hide Column', ['Sort#order', 'Column#table'])
  })
  expect(heard).toEqual([
    { ref: 'Hide Column', locale: 'de', reason: 'no-row' },
    { ref: 'Column#table', locale: 'de', reason: 'no-row' },
  ])
})

test('#4901: nothing before a table is loaded; a reload or a new handler hears misses afresh', () => {
  const heard: MissingLocalization[] = []
  setMissingLocalizationHandler((miss) => heard.push(miss))
  try {
    initLocalization(deTSV())
    localize('Cancel')
    expect(heard).toEqual([])

    initLocalization(testTSV)
    localize('Missing')
    localize('Missing')
    expect(heard.length).toBe(1)
    initLocalization(testTSV)
    localize('Missing')
    expect(heard.length).toBe(2)
    setMissingLocalizationHandler((miss) => heard.push(miss))
    localize('Missing')
    expect(heard.length).toBe(3)

    setMissingLocalizationHandler(null)
    localize('Also missing')
    expect(heard.length).toBe(3)
  } finally {
    setMissingLocalizationHandler(null)
  }
})

// --- layers (#4907): the app names and orders them, and has the final word by default ------

const layer = (name: string, header: string, ...rows: string[]) => ({
  name,
  strings: [header, header, header, header, ...rows].join('\n'),
})

/** Run `fn` with console.warn captured, and return what it was given. */
const warnings = (fn: () => void): string[] => {
  const warn = spyOn(console, 'warn').mockImplementation(() => {})
  try {
    fn()
    return warn.mock.calls.map((call) => String(call[0]))
  } finally {
    warn.mockRestore()
  }
}

test('#4907: a layer adds strings the app lacks, and cannot replace the app’s', () => {
  initLocalization(deTSV('Cancel\tAnnuler\tAbbrechen', 'Save\tEnregistrer\t'))
  const warned = warnings(() =>
    setLocalizationLayers([
      layer(
        'customer',
        'en-US\tfr\tde',
        'Cancel\tFiche\tWeg',
        // the app answers Cancel#dialog from its bare Cancel row
        'Cancel#dialog\tFiche\tWeg',
        // the app defines Save, even with an empty German cell
        'Save\tGarder\tSpeichern',
        'Invoice number\tNuméro de facture\tRechnungsnummer'
      ),
    ])
  )
  i18n.locale.value = 'de'
  expect(localize('Cancel')).toBe('Abbrechen')
  expect(localize('Cancel#dialog')).toBe('Abbrechen')
  expect(localize('Save')).toBe('Save')
  expect(localize('Invoice number')).toBe('Rechnungsnummer')
  expect(warned.length).toBe(1)
  expect(warned[0]).toContain('layer "customer": 3 row(s) ignored')
  expect(warned[0]).toContain('"Cancel", "Cancel#dialog", "Save"')
  expect(warned[0]).toContain('override: true')
})

test('#4907: earlier layers win, an empty cell falls through, and [] removes them', () => {
  initLocalization(deTSV('Cancel\tAnnuler\tAbbrechen'))
  setLocalizationLayers([
    layer('user', 'en-US\tfr\tde', 'Invoice\t\tMeine Rechnung'),
    layer('customer', 'en-US\tde\tfr', 'Invoice\tRechnung\tFacture'),
  ])
  i18n.locale.value = 'de'
  expect(localize('Invoice')).toBe('Meine Rechnung')
  i18n.locale.value = 'fr'
  // columns are matched by locale, not position
  expect(localize('Invoice')).toBe('Facture')
  setLocalizationLayers([])
  expect(localize('Invoice')).toBe('Invoice')
})

test('#4907: override replaces the app’s strings cell by cell, where it has a translation', () => {
  initLocalization(deTSV('Cancel\tAnnuler\tAbbrechen', 'Save\tEnregistrer\t'))
  setLocalizationLayers([
    {
      ...layer(
        'brand',
        'en-US\tfr\tde',
        'Cancel\t\tVerwerfen',
        'Save\t\tSichern'
      ),
      override: true,
    },
  ])
  i18n.locale.value = 'de'
  expect(localize('Cancel')).toBe('Verwerfen')
  expect(localize('Save')).toBe('Sichern')
  i18n.locale.value = 'fr'
  expect(localize('Cancel')).toBe('Annuler')
  // the app's key, as written, still decides case
  expect(localize('cancel')).toBe('annuler')
})

test('#4907: a layer cannot add a language', () => {
  initLocalization(deTSV('Cancel\tAnnuler\tAbbrechen'))
  const warned = warnings(() =>
    setLocalizationLayers([
      layer('extra', 'en-US\tko\tde', 'Invoice\t청구서\tRechnung'),
      layer('wrong-first', 'de\ten-US', 'Rechnung\tInvoice'),
    ])
  )
  expect(warned).toEqual([
    expect.stringContaining('layer "extra": column(s) ko ignored'),
    expect.stringContaining(
      'layer "wrong-first" ignored: its first column is "de", and must be the app\'s reference language, "en-US"'
    ),
  ])
  expect(i18n.locales.value).toEqual(['en-US', 'fr', 'de'])
  const error = spyOn(console, 'error').mockImplementation(() => {})
  try {
    setLocale('ko')
    expect(error).toHaveBeenCalled()
  } finally {
    error.mockRestore()
  }
  i18n.locale.value = 'de'
  expect(localize('Invoice')).toBe('Rechnung')
  expect(localize('Rechnung')).toBe('Rechnung')
})

test('#4907: layers set first apply when the app’s table loads, and the UI follows a change', async () => {
  setLocalizationLayers([
    layer('user', 'en-US\tfr\tde', 'Invoice\tFacture\tRechnung'),
  ])
  initLocalization(deTSV('Cancel\tAnnuler\tAbbrechen'))
  i18n.locale.value = 'de'
  const el = tosiLocalized({ refString: 'Invoice' })
  document.body.append(el)
  await flushMutations()
  expect(el.textContent).toBe('Rechnung')
  setLocalizationLayers([
    layer('user', 'en-US\tfr\tde', 'Invoice\tFacture\tFaktura'),
  ])
  await flushMutations()
  expect(el.textContent).toBe('Faktura')
})

test('#4907: annotations and ditto marks work through layers; misses are what no table answers', () => {
  initLocalization(deTSV('Okay\tD’accord\tIn Ordnung'))
  setLocalizationLayers([
    layer(
      'user',
      'en-US\tfr\tde',
      'Ship#verb\tExpédier\tVersenden',
      'Ship#noun\t"\tSchiff',
      'Ship\tNavire\t'
    ),
  ])
  const heard = misses(() => {
    i18n.locale.value = 'fr'
    expect(localize('Ship#noun')).toBe('Navire')
    expect(localize('Ship#verb')).toBe('Expédier')
    i18n.locale.value = 'de'
    expect(localize('Ship#noun')).toBe('Schiff')
    expect(localize('Ship')).toBe('Ship')
    expect(localize('Okay')).toBe('In Ordnung')
  })
  expect(heard).toEqual([
    { ref: 'Ship', locale: 'de', reason: 'no-translation' },
  ])
})

test('#4904: the core and the element module share one table and one language', () => {
  coreInit(deTSV('Cancel\tAnnuler\tAbbrechen'))
  expect(i18n.locales.value).toEqual(['en-US', 'fr', 'de'])
  coreSetLocale('fr')
  expect(i18n.locale.value).toBe('fr')
  expect(coreLocalize('Cancel')).toBe('Annuler')
  i18n.locale.value = 'de'
  expect(coreLocalize('Cancel')).toBe('Abbrechen')
})

test('#4904: localize-core imports nothing, so it loads where there is no DOM', async () => {
  /*
  The invariant is at the source: tosijs's main entry needs a DOM at import (Component extends
  HTMLElement), and `tosijs/state` is a separate registry, so the core must import nothing.
  Then prove it on the BUILT file, in a child process with no happy-dom preload: that is what
  `tjs check` or a bare `bun test` sees.
  */
  const src = await Bun.file(`${import.meta.dir}/localize-core.ts`).text()
  expect(src.match(/^import .*$/gm) ?? []).toEqual([])

  const { mkdtemp, rm } = await import('fs/promises')
  const { tmpdir } = await import('os')
  const { join } = await import('path')
  const dir = await mkdtemp(join(tmpdir(), 'localize-core-'))
  try {
    const core = JSON.stringify(
      join(import.meta.dir, '../dist/localize-core.js')
    )
    const script = [
      `const { initLocalization, setLocale, localize } = await import(${core})`,
      `initLocalization(${JSON.stringify(deTSV('45 minutes\t45 minutes\t45 Minuten'))})`,
      `setLocale('de-AT')`,
      `console.log(typeof document, typeof HTMLElement, localize('45 minutes'))`,
    ].join('\n')
    const proc = Bun.spawn(['bun', '-e', script], {
      cwd: dir,
      stdout: 'pipe',
      stderr: 'pipe',
    })
    const [out, err] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
    ])
    expect(await proc.exited, err).toBe(0)
    expect(out.trim()).toBe('undefined undefined 45 Minuten')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}, 30_000)
