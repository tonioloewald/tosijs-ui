/*#
# valueRenderer

`valueRenderer(type)` turns a compact **type string** into a reusable renderer for
displaying a value — localized number / currency / byte formatting, scientific or
engineering notation, fixed precision, or a boolean-as-icon — each with a sensible
**default alignment**. `<tosi-table>` uses it for column `type`, and it's exported so
you can render a typed value consistently anywhere.

A renderer exposes three things:

- `format(value, locale?)` → a `string` (numeric types) or a `Node` (icon types), in `locale`
  when given, else the app's current one.
- `toDOM(element, value)` → writes the formatted value into an element, in the language of the
  part of the page the element is in (a `lang` on it or an ancestor, else the app's).
- `align` → the type's default alignment (`'right'` numeric, `'center'` boolean, else undefined).

## Type strings

Arguments go in parentheses, comma-separated.

| type | renders | align |
| --- | --- | --- |
| `number` | localized number | right |
| `currency` / `currency(USD)` | localized currency (default `USD`) | right |
| `fixed` / `fixed(2)` | localized, N decimals (`fixed` = `fixed(2)`) | right |
| `percent` / `percent(1)` | localized percent of a **fraction** (`0.5` → `50%`; `percent` = 0 decimals) | right |
| `sci` | scientific notation | right |
| `eng` | engineering notation | right |
| `bytes` / `bytes(iec)` | SI byte units (`kB`, `MB`, …; ÷1000), or IEC binary (`KiB`, `MiB`, …; ÷1024) | right |
| `boolean` / `boolean(t)` / `boolean(t,f)` | icons via the `icons` proxy (default `checkSquare`/`square`; `boolean(t)` shows nothing when false) | center |

Formatting follows the app's current locale (`i18n.locale`, i.e. `setLocale()`), and inside an
element with a `lang` attribute, that language: a payer's bill in a seller's UI shows the payer's
number format. It falls back to the runtime default.

Numeric cells also get a **`-negative`** or **`-zero`** state class by value sign, so you
can style them in CSS without a custom cell — e.g. `.-negative { color: #d32f2f }` for red
negatives. The renderer only marks the sign; CSS decides the look.

```js
import { valueRenderer } from 'tosijs-ui'

const money = valueRenderer('currency(EUR)')
const size = valueRenderer('bytes')
preview.append(
  document.createTextNode(`${money.format(1234.5)} · ${size.format(1500000)}`)
)
```
*/

/*{ "parent": "Helper Libraries", "description": "valueRenderer() turns a short type string into a formatter for numbers, currency, bytes or booleans, each with a default alignment." }*/

import { i18n } from './localize.js'
import { intlLocale, localize } from './localize-core.js'
import { scopedLocale } from './locale-scope.js'
import { icons } from './icon-core.js'
// The boolean format's default icons, drawn by name.
import './icons/checkSquare.js'
import './icons/square.js'

export type Alignment = 'left' | 'right' | 'center'

/**
 * A value-renderer type string. The bare base names autocomplete; parameterized
 * forms (`fixed(2)`, `currency(EUR)`, `boolean(check,x)`) come in through the
 * `string` fallback — TypeScript can't express the parenthesized-argument grammar,
 * but tjs-lang validates the full string. The `& {}` keeps the literal suggestions
 * from being widened away by the `string` member.
 */
export type ValueRendererType =
  | 'number'
  | 'currency'
  | 'fixed'
  | 'percent'
  | 'sci'
  | 'eng'
  | 'bytes'
  | 'boolean'
  // `string & {}` keeps the union's literal autocomplete while still accepting any
  // string. (The ban-types disable that used to sit here named a rule removed in
  // typescript-eslint v8 — a disable for a nonexistent rule is itself an error, which is
  // what kept `bunx eslint src` red and unusable as a gate.)
  | (string & {})

export interface ValueRenderer {
  /** Default alignment for the type — 'right' for numerics, 'center' for booleans. */
  align?: Alignment
  /**
   * Format a value to text (numeric types) or a Node (icon types), in `locale` (a BCP 47 tag)
   * when given, else the app's current one.
   */
  format(value: unknown, locale?: string): string | Node
  /**
   * Render a value into an element (sets textContent, or replaces children with a node), in the
   * language of the part of the page the element is in.
   */
  toDOM(element: HTMLElement, value: unknown): void
}

interface ParsedType {
  base: string
  args: string[]
}

/** Parse `base(arg1, arg2)` — the type-string mini-syntax. */
export function parseValueType(type: string): ParsedType {
  const m = /^\s*([a-zA-Z]+)\s*(?:\(([^)]*)\))?\s*$/.exec(type)
  if (!m) return { base: type.trim().toLowerCase(), args: [] }
  const args =
    m[2] === undefined
      ? []
      : m[2]
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
  return { base: m[1].toLowerCase(), args }
}

function currentLocale(): string | undefined {
  try {
    return (i18n as { locale: { value: string } }).locale.value || undefined
  } catch {
    return undefined
  }
}

/**
 * Memoize an `Intl.NumberFormat` per locale, so formatting stays locale-reactive
 * (`setLocale()`) without reconstructing a formatter on every cell — construction
 * is the expensive part. One per locale rather than only the last, because a page can show two
 * languages at once (#5323), and cells alternating between them would rebuild it every time.
 */
function byLocale(build: (locale: string | undefined) => Intl.NumberFormat) {
  const built = new Map<string | undefined, Intl.NumberFormat>()
  return (locale?: string): Intl.NumberFormat => {
    const loc = locale ?? currentLocale()
    let nf = built.get(loc)
    if (!nf) {
      nf = build(intlLocale(loc, currentLocale()))
      built.set(loc, nf)
    }
    return nf
  }
}

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : null
}

// SI (decimal, \u00f71000, `kB`) vs IEC (binary, \u00f71024, `KiB`) \u2014 `bytes` is SI, `bytes(iec)` is IEC.
const BYTE_UNITS_SI = ['B', 'kB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB']
const BYTE_UNITS_IEC = [
  'B',
  'KiB',
  'MiB',
  'GiB',
  'TiB',
  'PiB',
  'EiB',
  'ZiB',
  'YiB',
]

function formatBytes(
  n: number,
  base: 1000 | 1024,
  units: string[],
  scaled: Intl.NumberFormat,
  whole: Intl.NumberFormat
): string {
  const neg = n < 0
  let x = Math.abs(n)
  let i = 0
  while (x >= base && i < units.length - 1) {
    x /= base
    i += 1
  }
  const num = (i === 0 ? whole : scaled).format(x)
  return `${neg ? '-' : ''}${num}\u00a0${units[i]}`
}

function textRenderer(
  align: Alignment | undefined,
  format: (value: unknown, locale?: string) => string
): ValueRenderer {
  return {
    align,
    format,
    toDOM(element, value) {
      element.textContent = format(value)
    },
  }
}

/** Build a reusable renderer for a value type string (see the type table above). */
export function valueRenderer(type: ValueRendererType): ValueRenderer {
  const { base, args } = parseValueType(type)

  // Numeric types right-align AND tag the cell with a `-negative` or `-zero` state
  // class, so CSS can style them (red negatives, muted zeros, …) with no custom
  // dataCell. The renderer stays presentation-agnostic — it marks the value's sign,
  // CSS decides the look.
  const numericRenderer = (
    formatNumber: (n: number, locale?: string) => string
  ): ValueRenderer => ({
    align: 'right',
    format: (v, locale) => {
      const n = toNumber(v)
      return n === null ? '' : formatNumber(n, locale)
    },
    toDOM(element, v) {
      const n = toNumber(v)
      element.textContent =
        n === null ? '' : formatNumber(n, scopedLocale(element))
      element.classList.toggle('-negative', n !== null && n < 0)
      element.classList.toggle('-zero', n === 0)
    },
  })

  const numeric = (build: (l: string | undefined) => Intl.NumberFormat) => {
    const nf = byLocale(build)
    return numericRenderer((n, locale) => nf(locale).format(n))
  }

  switch (base) {
    case 'number':
      return numeric((l) => new Intl.NumberFormat(l))
    case 'currency': {
      const currency = (args[0] || 'USD').toUpperCase()
      return numeric(
        (l) => new Intl.NumberFormat(l, { style: 'currency', currency })
      )
    }
    case 'fixed': {
      const d =
        args[0] !== undefined
          ? Math.max(0, Math.min(20, Math.trunc(Number(args[0])) || 0))
          : 2
      return numeric(
        (l) =>
          new Intl.NumberFormat(l, {
            minimumFractionDigits: d,
            maximumFractionDigits: d,
          })
      )
    }
    case 'percent': {
      // Value is a fraction (0.5 → "50%"). `percent` = 0 decimals; `percent(n)` = n.
      const d =
        args[0] !== undefined
          ? Math.max(0, Math.min(20, Math.trunc(Number(args[0])) || 0))
          : 0
      return numeric(
        (l) =>
          new Intl.NumberFormat(l, {
            style: 'percent',
            minimumFractionDigits: d,
            maximumFractionDigits: d,
          })
      )
    }
    case 'sci':
      return numeric(
        (l) => new Intl.NumberFormat(l, { notation: 'scientific' })
      )
    case 'eng':
      return numeric(
        (l) => new Intl.NumberFormat(l, { notation: 'engineering' })
      )
    case 'bytes': {
      const iec = (args[0] || '').toLowerCase() === 'iec'
      const step = iec ? 1024 : 1000
      const units = iec ? BYTE_UNITS_IEC : BYTE_UNITS_SI
      const scaled = byLocale(
        (l) => new Intl.NumberFormat(l, { maximumFractionDigits: 1 })
      )
      const whole = byLocale(
        (l) => new Intl.NumberFormat(l, { maximumFractionDigits: 0 })
      )
      return numericRenderer((n, locale) =>
        formatBytes(n, step, units, scaled(locale), whole(locale))
      )
    }
    case 'boolean': {
      // boolean            → true: checkSquare, false: square
      // boolean(t)         → true: t,           false: nothing
      // boolean(t, f)      → true: t,           false: f
      const trueIcon = args[0] || 'checkSquare'
      const falseIcon = args.length === 0 ? 'square' : args[1] || null
      // The icon says it to the eye, and its name says it in words: an unnamed one left a
      // screen reader with an empty cell, true or false.
      const iconNode = (v: unknown, locale?: string): Node | null => {
        const name = v ? trueIcon : falseIcon
        if (!name) return null
        const creator = (icons as Record<string, unknown>)[name]
        return typeof creator === 'function'
          ? (creator({
              'aria-label': localize(v ? 'Yes' : 'No', null, { locale }),
            }) as Node)
          : document.createTextNode('')
      }
      return {
        align: 'center',
        format: (v, locale) =>
          iconNode(v, locale) ?? document.createTextNode(''),
        toDOM(element, v) {
          const node = iconNode(v, scopedLocale(element))
          element.replaceChildren(...(node ? [node] : []))
        },
      }
    }
    default:
      // Unknown type → plain text, no imposed alignment.
      return textRenderer(undefined, (v) => (v == null ? '' : String(v)))
  }
}
