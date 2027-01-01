From https://ui.tosijs.net/localize/#string-annotations-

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
