/*#
# localize

`tosijs-ui` provides support for localization via the `localize` method and the `<tosi-locale-picker>`
and `<tosi-localized>` custom-elements.

> ## Important note
> This module deals with the **language** used in the user interface. "locale" is
> *not the same thing*. The (usually) two-letter codes used designate **language**
> and **not locale**.
>
> E.g. the US *locale* includes things like measurement systems
> and date format. Most European locales use commas where we use decimal points in the US.
>
> Similarly, `ja` is the code for the Japanese **language** while `jp` is the **locale**.

## `initLocalization(localizationData: string)`

Enables localization from TSV string data.

## TosiLocalePicker

A selector that lets the user pick from among supported languages.

```html
<h3>Locale Picker</h3>
<tosi-locale-picker></tosi-locale-picker>

<h3>Locale Picker with <code>hide-captions</code></h3>
<tosi-locale-picker hide-caption></tosi-locale-picker>
```

## `localize()`

If you just want to localize a string with code, use `localize(s: string): string`.

If the reference string only matches when both are converted to
lowercase, the output string will also be lowercase.

E.g. if you have localized `Cancel` as `Annuler`, then `localize("cancel")
will output `annuler`.

### ellipses

If you end a string with an ellipsis, `localize` will ignore the ellipsis,
localize the string, and then append the ellipsis.

### placeholders

`localize(pattern, values)` fills `{name}` placeholders **after** translating, so the
translation key is the whole sentence:

```js
import { localize } from 'tosijs-ui'

preview.textContent = localize('Add {item}', { item: 'line item' })
```

Do this rather than building the sentence by concatenation. `localize('Add ') + item` makes
the *pattern* untranslatable — a translator can only ever see a dangling fragment, and cannot
move the placeholder to where their language puts it. Neither can they fix
`localize('Sort') + ' ' + localize('Ascending')`, which assumes English word order and
silently imposes it on every language.

An unknown placeholder is left on screen as `{name}` rather than blanked, so a typo in a
translation is visible instead of a hole.

### whole sentences, with a fallback

When a caption is built from parts, `localizePhrase(key, fragments)` asks for the **sentence**
first and joins the fragments only if nobody has translated it:

```js
import { localizePhrase } from 'tosijs-ui'

preview.textContent = localizePhrase('Sort Ascending', [
  'Sort#order',
  'Ascending#sort-order',
])
```

The sentence key needs **no `#`** — an annotation answers *"which sense?"*, and a whole
sentence has already answered it.

This is not a style preference; it is the only form that can be right. Measured against this
project's own table, `localize('Sort') + ' ' + localize('Ascending')` was wrong in every
language checked, in three different ways:

| language | joined fragments | correct |
| --- | --- | --- |
| German | `Sortieren Aufsteigend` | `Aufsteigend sortieren` — verb goes last |
| Korean | `정렬 오름차순` | `오름차순 정렬` — modifier first |
| Japanese | `非表示 カラム` | `列を非表示` — particle, and no space |
| Chinese | `隐藏 列` | `隐藏列` — no space between words |
| French | `Cacher Colonne` | `Masquer la colonne` — article |

**The fallback is what makes adopting it safe.** A translation table that predates the
sentence key keeps exactly the behaviour it has, because `localize` returns its input when
nothing matches; add one row and it upgrades. No existing translation is orphaned, so moving
to sentence keys does not have to wait for a major version.

## `setLocale(language: string)`

```js
import { button, p } from 'tosijs'.elements
import { setLocale } from 'tosijs-ui'

preview.append(
  p(
    button(
      {
        onClick() {
          setLocale('en-US')
        }
      },
      'setLocale("en-US")'
    )
  ),
  p(
    button(
      {
        onClick() {
          setLocale('fr')
        }
      },
      'setLocale("fr")'
    )
  ),
  p(
    button(
      {
        onClick() {
          setLocale('qq')
        }
      },
      'setLocale("qq") (see console for error message)'
    )
  ),
)
```

If you want to directly set locale, just use `setLocale()`.

## `data-tosi-localized` directive

Set the `data-tosi-localized` attribute on any element with a JSON object mapping
attribute names to localization keys. The library applies `localize()` to each
key and writes the result to the corresponding attribute — immediately when the
element appears in the DOM, on every locale change, and whenever the
`data-tosi-localized` attribute itself is mutated.

The keys must be reference strings that exist in your localization data — try
switching languages with the locale picker above and watch the `title` and
`placeholder` below update (hover the button to see its tooltip).

```html
<button data-tosi-localized='{"title":"Delete","aria-label":"Delete"}'>
  <tosi-localized>Delete</tosi-localized>
</button>
<input data-tosi-localized='{"placeholder":"Filter…"}'>
```

You never need to set the underlying attributes (`title` / `aria-label` /
`placeholder`) yourself — the data attribute is the source of truth and stays
reactive across locale switches. JSON (not a comma-separated mini-format) is
deliberate: real translation keys contain commas and colons.

**Scope.** The library observes the light DOM with a `MutationObserver`. On
locale change, the walk also descends into **open** shadow roots, so existing
elements get re-applied. *Insertions* inside a shadow root between locale
changes are not picked up automatically — call `applyLocalized(el)` from the
component's `connectedCallback` (or after building the shadow tree) when you
add localized elements inside a shadow root. Closed shadow roots are
inaccessible by design.

If the JSON is malformed, the directive logs a warning and skips that element
— it never throws.

```html
<button
  id="tdl-demo"
  data-tosi-localized='{"title":"Cancel","aria-label":"Cancel"}'
>Hover me</button>
```
```test
test('data-tosi-localized: insert and runtime mutation both apply', async () => {
  const wait = () => new Promise((r) => setTimeout(r, 0))
  // Combine on-insert and runtime-mutation checks into one test — the
  // page-wide locale-change path is exercised by the unit tests and by
  // localization.pw.ts; changing the locale here would cascade through
  // every localized example on the page.
  await wait(); await wait()
  const btn = preview.querySelector('#tdl-demo')
  expect(btn.getAttribute('title')).toBeTruthy()
  expect(btn.getAttribute('title')).toBe(btn.getAttribute('aria-label'))
  const before = btn.getAttribute('title')
  btn.setAttribute('data-tosi-localized', JSON.stringify({ title: 'Yes' }))
  await wait(); await wait()
  expect(btn.getAttribute('title')).not.toBe(before)
})
```

## TosiLocalized

A span-replacement that automatically localizes its text content.
By default the case in the localized data is preserved unless the
reference text is all lowercase, in which case the localized text
is also lowercased.

While viewing this documentation, all `<tosi-localized>` elements should display a **red
underline**.

```html
<h3>Localized Widgets</h3>
<button><tosi-localized>Yes</tosi-localized></button>
<button><tosi-localized>No</tosi-localized></button>
<button><tosi-localized>Open…</tosi-localized></button> <i>note the ellipsis</i>

<h3>Lowercase is preserved</h3>
<button><tosi-localized>yes</tosi-localized></button>
<button><tosi-localized>no</tosi-localized></button>
<button><tosi-localized>open…</tosi-localized></button>

<h3>Localized Attribute</h3>
<input>
```
```css
tosi-localized {
  border-bottom: 2px solid red;
}
```
```js
import { tosiLocalized, localize } from 'tosijs-ui'

preview.append(tosiLocalized({
  refString: 'localized placeholder',
  localeChanged() {
    this.previousElementSibling.setAttribute('placeholder', localize(this.refString))
  }
}))
```

`<tosi-localized>` has a `refString` attribute (which defaults to its initial `textContent`)
which is the text that it localizes. You can set it directly.

It also has an `localeChanged` method which defaults to setting the content of the element
to the localized reference string, but which you can override, to (for example) set a property
or attribute of the parent element.

> `<tosi-localized>` *can* be used inside the shadowDOM of other custom-elements.

## `i18n`

All of the data can be bound in the `i18n` proxy (`xin.i18n`), including the currently selected
locale (which will default to `navigator.language`).

You can take a look at `xin.i18n` in the console. `i18n` can be used to access localization
data directly, and also to determine which locales are available `i18n.locales` and set the
locale programmatically (e.g. `i18n.locale = 'en'`).

```
if (i18n.locales.includes('fr')) {
  i18n.locale = 'fr'
}
```

## String Annotations (`#`)

Sometimes a single term in your reference language needs different translations
depending on context. For example, "OK" might translate to both "D'accord" and
"Bien" in French depending on usage.

Use `#` annotations to create context-specific variants:

- In your TSV data, add rows like `OK#confirm` or `OK#accept` alongside the base `OK` row.
- Use `"` (a double-quote) in any language column to mean "same as the base translation."
  This avoids duplicating translations for languages that don't need a variant.
- `localize('OK#confirm')` looks up the `OK#confirm` entry first. If no entry exists
  (or the cell is empty), it falls back to the base `OK` translation.
- The `#` annotation is always stripped from the output — the user never sees it.

### Literal `#`

An annotation is a **suffix identifier**, so only a `#` that looks like one is treated as
one: immediately preceded by a non-space, followed by letters/digits/`_`/`-`, running to
the end of the string. Everything else is literal:

| string | read as |
| --- | --- |
| `Okay#confirm` | annotation |
| `C# Tutorial` | literal — space after the `#` |
| `Issue #42` | literal — space before the `#` |
| `#hashtag` | literal — nothing before the `#` |
| `C#` | literal — no annotation after the `#` |

Escape with `\#` for a literal that genuinely looks like an annotation (`tag\#42` →
`tag#42`).

Translations are never scanned for annotations — an annotation belongs to the lookup key,
not to the translated text, so a translation may contain `#` freely.

Example TSV rows:
```
OK	D'accord	Ok	好的
OK#confirm	"	"	"
OK#accept	Bien	"	"
```

With the above data:
- `localize('OK')` → `D'accord` (French), `Ok` (Finnish), `好的` (Chinese)
- `localize('OK#confirm')` → `D'accord` (French — inherited via `"`)
- `localize('OK#accept')` → `Bien` (French — specific override), `Ok` (Finnish — inherited)

Ellipsis and case handling work normally with annotations:
- `localize('ok#confirm')` → `d'accord` (lowercase preserved)
- `localize('OK#confirm…')` → `D'accord…`

### A worked example, from our own table

This is not a hypothetical. `<tosi-table>`'s column-header menu used to ask for the bare
word `Right`, and the table shipped with this project had it translated in **the wrong
sense in four of nine languages**:

| language | was | means | should be |
| --- | --- | --- | --- |
| Swedish | `Rätt` | correct | `Höger` |
| Chinese | `正确的` | correct | `右` |
| Spanish | `Bien` | well, fine | `Derecha` |
| Italian | `Giusto` | just, correct | `Destra` |

It was not only `Right`. `Column` came back as `柱子` — a *pillar*. `Sort` became `种类`
and `종류`, both meaning *a kind of thing*. `Show` became `Espectáculo` and `Spettacolo`,
the kind with a stage.

Every one of these is a competent translation of the word it was given. That is the whole
point: **the translator was handed `Right` with no context, and half the time guessed
wrong.** No amount of care downstream fixes a key that does not say which "right" it means
— and nobody notices, because the menu still looks like a menu.

So the menu now asks for `Right#direction`, `Column#table`, `Sort#order`, `Show#reveal`,
and the table has rows to match. The annotation costs one word and is the only place the
disambiguation *can* live: it travels with the key, into the spreadsheet, in front of the
person doing the translating.

**Annotating a key is backward compatible.** `localize('Right#direction')` falls back to a
plain `Right` row when there is no annotated one, so adding an annotation to a library's
key cannot orphan a translation table that predates it. Annotate freely.

Name the annotation for the **sense**, not the call site. `Right#direction` tells a
translator what to do; `Right#1` and `Right#table-menu` tell them where it appears, which
is not the question they need answered.

## Creating Localized String Data

The data is a TSV table (the format is below): write the reference column, then fill in the
rest. Any spreadsheet that exports TSV will hold it.

My [localized](https://docs.google.com/spreadsheets/d/1L0_4g_dDhVCwVVxLzYbMj_H86xSp9lsRCKj7IS9psso/edit?usp=sharing)
Google Sheet is laid out this way, and you're welcome to copy it as a template. Its cells fill
themselves with `googletranslate` formulas. If you code with a language model, **that model is a
far better translator** than the formulas, for the reasons below.

**Translate the whole table at once with a language model, and tell it what each string is.**
Don't translate cell by cell. A per-cell translation formula in a spreadsheet was the simple
option until recently, and it gets the sense wrong all the time, because it sees one word and
cannot know that "Paste" is a button or that "Strong" describes a password. This site's table
was made that way, and in December 2026 about a quarter of its cells were wrong:

- "Chinese" and "Korean" were the words for the people (中国人, 한국인), not the languages
  (中文, 한국어). "Finnish" had the same error before it.
- "Paste" was *dough* in Korean and Italian.
- "Table" was furniture in German, Spanish, Italian and Chinese.
- "Save" was saving money, "Quit" was resigning from a job, and "Justify" was justifying
  oneself.
- Buttons used infinitives where Finnish and Swedish interfaces use imperatives.

Given the whole table, a model can tell which sense each string needs, and it corrected these.
Give it:

- the table, with the reference column filled in and the `#annotations` kept;
- what each string is: a command on a button or menu item, a label or heading, or a word
  describing something (and what it describes);
- which platform's conventions to follow where they differ, e.g. Japanese uses カット and
  ペースト on macOS but 切り取り and 貼り付け on Windows;
- the shape to keep: the same rows and columns, tab-separated, `"` where a cell inherits.

Then have someone who speaks each language read the rows you use before you ship them.

The format of the input data is a table in TSV format, that looks like this:

en-US | fr | fi | sv | zh
------|----|----|----|----
English (US) | French | Finnish | Swedish | Chinese (Mandarin)
English (US) | Français | suomi | svenska | 中文（普通话）
🇺🇸 | 🇫🇷 | 🇫🇮 | 🇸🇪 | 🇨🇳
Icon | Icône | Kuvake | Ikon | 图标
Ok | D'accord | OK | OK | 好的
Cancel | Annuler | Peruuta | Avbryt | 取消

- Column 1 is your reference language.
- Row 1 is [language code](https://en.wikipedia.org/wiki/List_of_ISO_639_language_codes).
- Row 2 is the name of the language in your reference language.
- Row 3 is the name of the language in itself (because it's silly to expect people
  to know the name of their language in a language they don't know)
- Row 4 is the flag emoji for that language (yes, that's problematic, but languages
  do not have flags, per se)
- Rows 5 and on are user interface strings you want to localize

Finally, create a `tsv` file and then turn that into a Typescript file by wrapping
the content thus:

```
export default `( content of tsv file )`
```

You use this data using `initLocalization()`.

## Leveraging TosiLocalized Automatic Updates

If you want to leverage TosiLocalized's automatic updates you simply need to
implement `localeChanged` and register yourself with `TosiLocalized.allInstances`
(which is a `Set<AbstractLocalized>`). `localeChanged` is what a locale change calls;
an instance without one throws, and stops every instance after it updating.

Typically, this would look like something like:

```
class MyLocalizedComponent extends Component {
  ...

  // register yourself as a localized component
  connectedCallback() {
    super.connectedCallback()

    TosiLocalized.allInstances.add(this)
  }

  // avoid leaking!
  disconnectedCallback() {
    super.disconnectedCallback()

    TosiLocalized.allInstances.delete(this)
  }

  // presumably your render method does the right things
  localeChanged = () => {
    this.queueRender()
  }
}
```
*/
/*{ "parent": "Helper Libraries", "description": "Localize an interface: localize() for strings, <tosi-localized> for markup, and <tosi-locale-picker> so readers can choose the language." }*/
import { tosi, tosiValue, elements, bindings, withAttributes } from 'tosijs';
import { makeSorter } from './make-sorter.js';
import { tosiSelect, TosiSelect } from './select.js';
import { deprecatedClass, deprecatedCreator } from './deprecated-alias.js';
const { span } = elements;
export const { i18n } = tosi({
    i18n: {
        locale: window.navigator.language,
        locales: [window.navigator.language],
        languages: [window.navigator.language],
        emoji: [''],
        stringMap: {},
        localeOptions: [
            {
                icon: span(),
                caption: window.navigator.language,
                value: window.navigator.language,
            },
        ],
    },
});
bindings.localeOptions = {
    toDOM(select, options) {
        if (select instanceof TosiSelect) {
            select.options = options;
        }
    },
};
export const setLocale = (language) => {
    if (i18n.locales.value.includes(language)) {
        i18n.locale.value = language;
    }
    else {
        console.error(`language ${language} is not available`);
    }
};
export const updateLocalized = () => {
    const localizeds = Array.from(TosiLocalized.allInstances);
    for (const localized of localizeds) {
        localized.localeChanged();
    }
    applyLocalizedEverywhere();
};
// Use BoxedScalar's observe method directly
i18n.locale.observe(updateLocalized);
// --- data-tosi-localized directive --------------------------------------
const LOCALIZED_ATTR = 'data-tosi-localized';
/**
 * Apply localization to every attribute listed in the element's
 * data-tosi-localized JSON map. Exported so components that build shadow-DOM
 * subtrees with localized children can apply at construction time, since the
 * MutationObserver below does not descend into shadow roots.
 */
export function applyLocalized(el) {
    const spec = el.getAttribute(LOCALIZED_ATTR);
    if (!spec)
        return;
    let map;
    try {
        map = JSON.parse(spec);
    }
    catch (err) {
        console.warn(`[data-tosi-localized] invalid JSON: ${spec}`, err);
        return;
    }
    if (!map || typeof map !== 'object')
        return;
    for (const [attr, key] of Object.entries(map)) {
        if (typeof key !== 'string')
            continue;
        el.setAttribute(attr, localize(key));
    }
}
function* walkLocalizedRoots(root) {
    for (const el of Array.from(root.querySelectorAll(`[${LOCALIZED_ATTR}]`))) {
        yield el;
    }
    for (const el of Array.from(root.querySelectorAll('*'))) {
        const shadow = el
            .shadowRoot;
        if (shadow)
            yield* walkLocalizedRoots(shadow);
    }
}
function applyLocalizedEverywhere() {
    if (typeof document === 'undefined')
        return;
    for (const el of walkLocalizedRoots(document)) {
        applyLocalized(el);
    }
}
// Module-level reference keeps the observer (and its callback) alive. happy-dom
// holds mutation listeners via WeakRef, so a locally-scoped instance can get GC'd
// between test runs and silently stop firing.
let localizedObserver = null;
if (typeof document !== 'undefined' &&
    typeof MutationObserver !== 'undefined') {
    const startObserver = () => {
        if (!document.body) {
            queueMicrotask(startObserver);
            return;
        }
        localizedObserver = new MutationObserver((records) => {
            for (const rec of records) {
                if (rec.type === 'attributes' && rec.target instanceof Element) {
                    applyLocalized(rec.target);
                    continue;
                }
                for (const node of Array.from(rec.addedNodes)) {
                    if (!(node instanceof Element))
                        continue;
                    if (node.hasAttribute(LOCALIZED_ATTR))
                        applyLocalized(node);
                    for (const el of Array.from(node.querySelectorAll(`[${LOCALIZED_ATTR}]`))) {
                        applyLocalized(el);
                    }
                }
            }
        });
        localizedObserver.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: [LOCALIZED_ATTR],
        });
        // Pick up any elements that were already in the DOM before this module ran.
        applyLocalizedEverywhere();
    };
    startObserver();
}
const captionSort = makeSorter((locale) => [
    locale.caption.toLocaleLowerCase(),
]);
export function initLocalization(localizedStrings) {
    const [locales, , languages, emoji, ...strings] = localizedStrings
        .split('\n')
        .map((line) => line.split('\t'));
    if (locales && languages && emoji && strings) {
        i18n.locales.value = locales;
        i18n.languages.value = languages;
        i18n.emoji.value = emoji;
        i18n.stringMap.value = strings.reduce((map, row) => {
            map[row[0].toLocaleLowerCase()] = row;
            return map;
        }, {});
        i18n.localeOptions.value = locales
            .map((locale, index) => ({
            icon: span({ title: locales[index] }, emoji[index]),
            caption: languages[index],
            value: locale,
        }))
            .sort(captionSort);
        // if user locale isn't available, find the best match
        if (!i18n.locales.value.includes(i18n.locale.value)) {
            const language = i18n.locale.value.substring(0, 2);
            i18n.locale.value =
                i18n.locales.value.find((locale) => locale.substring(0, 2) === language) || i18n.locales.value[0];
        }
        updateLocalized();
    }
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
const ANNOTATION = /(?<=[^\s\\])#[A-Za-z0-9_-]+$/;
/** Index of the annotation's `#`, or -1 when the string has none. */
function annotationIndex(ref) {
    const m = ANNOTATION.exec(ref);
    return m ? m.index : -1;
}
/** The string without its annotation, and with `\#` collapsed to a literal `#`. */
function stripAnnotation(ref) {
    const at = annotationIndex(ref);
    return (at === -1 ? ref : ref.slice(0, at)).replace(/\\#/g, '#');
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
function interpolate(text, values) {
    return text.replace(/\{([A-Za-z0-9_]+)\}/g, (whole, name) => Object.prototype.hasOwnProperty.call(values, name)
        ? String(values[name])
        : whole);
}
export function localize(ref, values) {
    if (values)
        return interpolate(localize(ref), values);
    if (ref.endsWith('…')) {
        return localize(ref.substring(0, ref.length - 1)) + '…';
    }
    const index = i18n.locales.value.indexOf(i18n.locale.value);
    if (index > -1) {
        const stringMapValue = tosiValue(i18n.stringMap);
        const lowerRef = ref.toLocaleLowerCase();
        const map = stringMapValue[lowerRef];
        let localized = map && map[index];
        // fall back to base string for ditto marks (") and missing annotations
        const at = annotationIndex(lowerRef);
        if ((!localized || localized === '"') && at > -1) {
            const baseMap = stringMapValue[lowerRef.substring(0, at)];
            localized = baseMap && baseMap[index];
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
                const suffix = lowerRef.slice(at);
                if (localized.toLocaleLowerCase().endsWith(suffix)) {
                    localized = localized.slice(0, -suffix.length);
                }
            }
            localized = localized.replace(/\\#/g, '#');
            ref =
                ref.toLocaleLowerCase() === ref
                    ? localized.toLocaleLowerCase()
                    : localized;
        }
        else {
            ref = stripAnnotation(ref);
        }
    }
    else {
        ref = stripAnnotation(ref);
    }
    return ref;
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
export function localizePhrase(key, fragments) {
    /*
    Ask whether a ROW EXISTS, rather than whether the output differs from the input.
  
    Comparing the result to the key was wrong twice. A locale that deliberately maps a phrase to
    itself — an English variant, or a language that borrows the term — read as "nobody
    translated this" and fell back to joined fragments, which is the behaviour the row was added
    to replace. And it re-implemented annotation stripping with a weaker regex than this
    module's own `stripAnnotation`, whose lookbehind and `\#` un-escaping exist because of
    tosijs-ui#55 — so the two already disagreed about a key like `tag\#42`.
    */
    const index = i18n.locales.value.indexOf(i18n.locale.value);
    if (index > -1) {
        const map = tosiValue(i18n.stringMap);
        const lower = key.toLocaleLowerCase();
        const row = map[lower] ?? map[stripAnnotation(key).toLocaleLowerCase()];
        const cell = row && row[index];
        // A ditto mark means "same as the base translation", which `localize` resolves — but it
        // is still a row, so the sentence wins over the fragments.
        if (cell)
            return localize(key);
    }
    return fragments.map((f) => localize(f)).join(' ');
}
export class TosiLocalePicker extends withAttributes({
    hideCaption: false,
}) {
    static preferredTagName = 'tosi-locale-picker';
    content = () => {
        return tosiSelect({
            part: 'select',
            showIcon: true,
            title: localize('Language'),
            bindValue: i18n.locale,
            bindLocaleOptions: i18n.localeOptions,
        });
    };
    render() {
        super.render();
        this.parts.select.toggleAttribute('hide-caption', this.hideCaption);
    }
}
/** @deprecated Use TosiLocalePicker instead */
export const LocalePicker = TosiLocalePicker;
export const tosiLocalePicker = TosiLocalePicker.elementCreator();
/** @deprecated Use tosiLocalePicker instead */
export const localePicker = tosiLocalePicker;
export class TosiLocalized extends withAttributes({
    refString: '',
}) {
    static preferredTagName = 'tosi-localized';
    static lightStyleSpec = {
        ':host': {
            pointerEvents: 'none',
        },
    };
    static allInstances = new Set();
    contents = () => elements.tosiSlot();
    connectedCallback() {
        super.connectedCallback();
        TosiLocalized.allInstances.add(this);
    }
    disconnectedCallback() {
        super.disconnectedCallback();
        TosiLocalized.allInstances.delete(this);
    }
    localeChanged() {
        if (!this.refString) {
            this.refString = this.textContent || '';
        }
        this.textContent = this.refString ? localize(this.refString) : '';
    }
    render() {
        super.render();
        this.localeChanged();
    }
}
/** @deprecated Use TosiLocalized instead */
export const XinLocalized = deprecatedClass(TosiLocalized, 'XinLocalized', 'TosiLocalized');
export const tosiLocalized = TosiLocalized.elementCreator();
/** @deprecated Use tosiLocalized instead */
export const xinLocalized = deprecatedCreator(tosiLocalized, 'xinLocalized', 'tosiLocalized');
