/*
What a CSS value comes to, for the two editors that show it: <tosi-css-value> and
<tosi-theme-editor>. Each had its own copy, and they disagreed (#4367): one read `16` as 16px, which
it isn't, and the other showed the page's text colour for a colour that doesn't parse.
*/

/** The units a length field offers. */
export const LENGTH_UNITS = ['px', 'rem', 'em', '%', 'vw', 'vh', 'ch', 'pt']

/**
 * `16px` → `{ amount: 16, unit: 'px' }`; null for anything else: `calc(…)`, a `var()`, or a number
 * with no unit, which is a length only when it is 0.
 */
export function splitLength(
  value: string
): { amount: number; unit: string } | null {
  const match = /^(-?\d*\.?\d+)([a-z%]*)$/i.exec(value.trim())
  if (!match) return null
  const unit = match[2].toLowerCase() || (Number(match[1]) === 0 ? 'px' : '')
  return LENGTH_UNITS.includes(unit) ? { amount: Number(match[1]), unit } : null
}

/** What `value` computes to as a `property` inside `scope`, or null when it isn't one. */
function computedIn(
  scope: Element | ShadowRoot,
  property: 'color' | 'width',
  value: string
): string | null {
  const probe = document.createElement('span')
  probe.hidden = true
  probe.style[property] = value
  // Not taken, so what is computed would be the scope's own.
  if (!probe.style[property]) return null
  scope.append(probe)
  const computed = getComputedStyle(probe)[property]
  probe.remove()
  return computed || null
}

let canvas: CanvasRenderingContext2D | null | undefined

/**
 * What a colour value comes to inside `scope`, as `#rrggbb` (or `#rrggbbaa` when translucent):
 * variables substituted, `color-mix()` mixed, any colour space converted. Null for what isn't a
 * colour, and where the browser cannot tell (no canvas).
 */
export function resolveColor(
  scope: Element | ShadowRoot,
  value: string
): string | null {
  const computed = computedIn(scope, 'color', value)
  if (!computed) return null
  if (canvas === undefined) {
    canvas =
      document
        .createElement('canvas')
        .getContext?.('2d', { willReadFrequently: true }) ?? null
  }
  if (!canvas) return null
  // A canvas pixel converts whatever the browser computed (oklab, display-p3) to sRGB bytes.
  canvas.clearRect(0, 0, 1, 1)
  canvas.fillStyle = computed
  canvas.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data
  const hex = (n: number) => n.toString(16).padStart(2, '0')
  return `#${hex(r)}${hex(g)}${hex(b)}${a < 255 ? hex(a) : ''}`
}

/** What a length value comes to inside `scope` (`calc(var(--h) / 2)` → `16px`), or null. */
export const resolveLength = (
  scope: Element | ShadowRoot,
  value: string
): string | null => computedIn(scope, 'width', value)
