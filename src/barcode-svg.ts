/*
Code 128 as SVG, without a DOM (#5236), so a PDF or a server can draw the same bars a page shows.
`<tosi-barcode>` (barcode.ts) is the element.

From an invoicing app's own encoder (Viivat's barcode.tjs, offered on the board), widened from
set C alone to sets B and C: printable ASCII, with runs of digits packed two to a symbol. A
string of an even number of digits encodes exactly as Viivat's set C does, which is what a
Finnish bank barcode (pankkiviivakoodi, 54 digits) needs.

Set A (control characters) and FNC codes (GS1-128) aren't here: nothing has asked for them.
*/

/*
Each symbol's bar and space widths in modules: bar, space, bar, space, bar, space (the stop has
a seventh, a bar). ISO/IEC 15417; the tests read our bars back with ZXing.
*/
const WIDTHS = (
  '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 ' +
  '221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 ' +
  '221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 ' +
  '212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 ' +
  '231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 ' +
  '231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 ' +
  '314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 ' +
  '112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 ' +
  '111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 ' +
  '214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 ' +
  '114131 311141 411131 211412 211214 211232 2331112'
).split(' ')

const CODE_C = 99
const CODE_B = 100
const START_B = 104
const START_C = 105
const STOP = 106

const isDigit = (ch: string | undefined): boolean =>
  ch !== undefined && ch >= '0' && ch <= '9'

// How many digits in a row from `at`.
const digitRun = (text: string, at: number): number => {
  let end = at
  while (isDigit(text[end])) end++
  return end - at
}

/**
 * The Code 128 symbol values for `text`: a start, the data, the check symbol, the stop. Runs of
 * digits are packed two to a symbol (set C) where that is shorter (at the start or end of the
 * text, four or more; in the middle, six or more); everything else is set B. Throws for a
 * character outside printable ASCII (space to `~`).
 */
export function code128Symbols(text: string): number[] {
  for (const ch of text) {
    const code = ch.codePointAt(0)!
    if (code < 32 || code > 126) {
      throw new Error(
        `Code 128 here encodes printable ASCII (space to ~), and ${JSON.stringify(ch)} isn't`
      )
    }
  }
  const symbols: number[] = []
  const startRun = digitRun(text, 0)
  let setC =
    (startRun === text.length && startRun >= 2 && startRun % 2 === 0) ||
    startRun >= 4
  symbols.push(setC ? START_C : START_B)
  let at = 0
  while (at < text.length) {
    if (setC) {
      if (isDigit(text[at]) && isDigit(text[at + 1])) {
        symbols.push(Number(text.slice(at, at + 2)))
        at += 2
        continue
      }
      symbols.push(CODE_B)
      setC = false
    }
    const run = digitRun(text, at)
    const reachesEnd = at + run === text.length
    if (run >= 6 || (run >= 4 && reachesEnd)) {
      // An odd run leaves its first digit in set B, so the rest pairs up.
      if (run % 2) {
        symbols.push(text.charCodeAt(at) - 32)
        at++
      }
      symbols.push(CODE_C)
      setC = true
      continue
    }
    symbols.push(text.charCodeAt(at) - 32)
    at++
  }
  const check =
    symbols.reduce((sum, value, i) => sum + value * (i || 1), 0) % 103
  symbols.push(check, STOP)
  return symbols
}

/** The modules from the first bar to the last: `1` a bar, `0` a space. */
export function code128Modules(text: string): string {
  return code128Symbols(text)
    .map((symbol) =>
      WIDTHS[symbol]
        .split('')
        .map((width, i) => (i % 2 === 0 ? '1' : '0').repeat(Number(width)))
        .join('')
    )
    .join('')
}

/**
 * The bars as `[start, width]` runs in modules, for drawing (SVG, PDF), with `quiet` modules of
 * space before the first bar.
 */
export function barRuns(modules: string, quiet = 10): Array<[number, number]> {
  const runs: Array<[number, number]> = []
  let start = -1
  for (let i = 0; i <= modules.length; i++) {
    const bar = modules[i] === '1'
    if (bar && start < 0) start = i
    if (!bar && start >= 0) {
      runs.push([start + quiet, i - start])
      start = -1
    }
  }
  return runs
}

export interface BarcodeSvgOptions {
  /** Turn it a quarter, the bars running across, to fill a phone held upright. */
  vertical?: boolean
  /** Modules of space on each side (default 10, the least Code 128 asks for). */
  quiet?: number
  /** How deep the bars are, as a fraction of the barcode's length (default 0.15). */
  depth?: number
}

/**
 * `text` as a Code 128 barcode in SVG: black bars on white, edges crisp, stretching to whatever
 * box it is given (`preserveAspectRatio="none"`).
 */
export function barcodeSvg(
  text: string,
  options: BarcodeSvgOptions = {}
): string {
  const { vertical = false, quiet = 10, depth: fraction = 0.15 } = options
  const modules = code128Modules(text)
  const length = modules.length + quiet * 2
  const depth = Math.max(1, Math.round(length * fraction))
  const rects = barRuns(modules, quiet)
    .map(([at, width]) =>
      vertical
        ? `<rect x="0" y="${at}" width="${depth}" height="${width}"/>`
        : `<rect x="${at}" y="0" width="${width}" height="${depth}"/>`
    )
    .join('')
  const [w, h] = vertical ? [depth, length] : [length, depth]
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" ` +
    `shape-rendering="crispEdges"><rect class="light" width="${w}" height="${h}" fill="#fff"/>` +
    `<g class="dark" fill="#000">${rects}</g></svg>`
  )
}
