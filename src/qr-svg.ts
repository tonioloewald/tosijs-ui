/*
QR codes as SVG, without a DOM (#5236), so a PDF or a server can draw the same code a page shows.
`<tosi-qr>` (qr.ts) is the element.

Written here rather than taken as a dependency (the owner's call): byte mode only, which is what
a payment payload, a URL or any UTF-8 text needs; versions 1 to 40; error correction L, M, Q and
H; the eight masks, chosen by the penalty rules of ISO/IEC 18004. The tests compare our modules
with qrcode-generator's, module for module, and read our drawn codes back with jsQR.

The text goes in as UTF-8 bytes with no ECI segment, as a European payment QR (EPC069-12)
specifies and as phone cameras read it.
*/

/** How much of the code can be lost and still read: about 7%, 15%, 25% or 30%. */
export type QrErrorCorrection = 'L' | 'M' | 'Q' | 'H'

const LEVELS: Record<QrErrorCorrection, { index: number; bits: number }> = {
  L: { index: 0, bits: 1 },
  M: { index: 1, bits: 0 },
  Q: { index: 2, bits: 3 },
  H: { index: 3, bits: 2 },
}

// Error correction codewords per block, and blocks, by level then version (index 0 unused).
const EC_PER_BLOCK = [
  [
    0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30,
    28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30,
    30, 30, 30,
  ],
  [
    0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26,
    26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28,
    28, 28, 28,
  ],
  [
    0, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28,
    26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30,
    30, 30, 30,
  ],
  [
    0, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28,
    26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30,
    30, 30, 30,
  ],
]
const BLOCKS = [
  [
    0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10,
    12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25,
  ],
  [
    0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17,
    18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49,
  ],
  [
    0, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23,
    23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68,
  ],
  [
    0, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25,
    34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81,
  ],
]

// Modules left for data and error correction once the function patterns are drawn.
function rawModules(version: number): number {
  let result = (16 * version + 128) * version + 64
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2
    result -= (25 * align - 10) * align - 55
    if (version >= 7) result -= 36
  }
  return result
}

const dataCodewords = (version: number, level: number): number =>
  Math.floor(rawModules(version) / 8) -
  EC_PER_BLOCK[level][version] * BLOCKS[level][version]

// --- Reed–Solomon over GF(256), polynomial 0x11D -------------------------

function gfMultiply(x: number, y: number): number {
  let z = 0
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d)
    z ^= ((y >>> i) & 1) * x
  }
  return z
}

function rsDivisor(degree: number): number[] {
  const result: number[] = new Array(degree).fill(0)
  result[degree - 1] = 1
  let root = 1
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = gfMultiply(result[j], root)
      if (j + 1 < degree) result[j] ^= result[j + 1]
    }
    root = gfMultiply(root, 0x02)
  }
  return result
}

function rsRemainder(data: number[], divisor: number[]): number[] {
  const result: number[] = divisor.map(() => 0)
  for (const byte of data) {
    const factor = byte ^ result.shift()!
    result.push(0)
    divisor.forEach((coefficient, i) => {
      result[i] ^= gfMultiply(coefficient, factor)
    })
  }
  return result
}

// --- the data: bits, codewords, blocks ------------------------------------

function utf8(text: string): number[] {
  return Array.from(new TextEncoder().encode(text))
}

// Byte mode: indicator 0100, then the length in 8 bits (versions 1–9) or 16 (10–40).
const countBits = (version: number): number => (version <= 9 ? 8 : 16)

/** The most bytes of text a QR code of `version` (1–40) holds at an error correction level. */
export function qrByteCapacity(
  version: number,
  errorCorrection: QrErrorCorrection = 'M'
): number {
  return Math.floor(
    (dataCodewords(version, LEVELS[errorCorrection].index) * 8 -
      4 -
      countBits(version)) /
      8
  )
}

function chooseVersion(length: number, level: number): number {
  for (let version = 1; version <= 40; version++) {
    if (
      4 + countBits(version) + 8 * length <=
      dataCodewords(version, level) * 8
    ) {
      return version
    }
  }
  throw new Error(
    `${length} bytes is too much for a QR code at this error correction (at most ${
      dataCodewords(40, level) - 3
    })`
  )
}

function dataBits(bytes: number[], version: number, level: number): number[] {
  const bits: number[] = []
  const put = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1)
  }
  put(0b0100, 4)
  put(bytes.length, countBits(version))
  bytes.forEach((byte) => put(byte, 8))
  const capacity = dataCodewords(version, level) * 8
  put(0, Math.min(4, capacity - bits.length)) // the terminator
  put(0, (8 - (bits.length % 8)) % 8)
  for (let pad = 0xec; bits.length < capacity; pad ^= 0xec ^ 0x11) put(pad, 8)
  return bits
}

// The codewords in the order they are drawn: data interleaved across blocks, then the EC.
/*
The codewords in the order they are drawn, and which block each belongs to: a logo can hide
only as many codewords of each block as that block's error correction can spare.
*/
function codewords(
  bits: number[],
  version: number,
  level: number
): { words: number[]; blockOf: number[] } {
  const data: number[] = []
  for (let i = 0; i < bits.length; i += 8) {
    data.push(bits.slice(i, i + 8).reduce((byte, bit) => (byte << 1) | bit, 0))
  }
  const blocks = BLOCKS[level][version]
  const ecLength = EC_PER_BLOCK[level][version]
  const raw = Math.floor(rawModules(version) / 8)
  const shortBlocks = blocks - (raw % blocks)
  const shortData = Math.floor(raw / blocks) - ecLength
  const divisor = rsDivisor(ecLength)
  const split: Array<{ data: number[]; ec: number[] }> = []
  for (let b = 0, at = 0; b < blocks; b++) {
    const length = shortData + (b < shortBlocks ? 0 : 1)
    const block = data.slice(at, at + length)
    at += length
    split.push({ data: block, ec: rsRemainder(block, divisor) })
  }
  const words: number[] = []
  const blockOf: number[] = []
  for (let i = 0; i <= shortData; i++) {
    split.forEach((block, b) => {
      if (i < block.data.length) {
        words.push(block.data[i])
        blockOf.push(b)
      }
    })
  }
  for (let i = 0; i < ecLength; i++) {
    split.forEach((block, b) => {
      words.push(block.ec[i])
      blockOf.push(b)
    })
  }
  return { words, blockOf }
}

// --- the symbol ------------------------------------------------------------

function alignmentPositions(version: number): number[] {
  if (version === 1) return []
  const count = Math.floor(version / 7) + 2
  const size = version * 4 + 17
  const step =
    version === 32 ? 26 : Math.ceil((size - 13) / (count * 2 - 2)) * 2
  const result = [6]
  for (let at = size - 7; result.length < count; at -= step) {
    result.splice(1, 0, at)
  }
  return result
}

const MASKS: Array<(x: number, y: number) => boolean> = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
]

class QrSymbol {
  readonly size: number
  readonly dark: boolean[][]
  readonly fixed: boolean[][]

  constructor(readonly version: number) {
    this.size = version * 4 + 17
    this.dark = Array.from({ length: this.size }, () =>
      new Array(this.size).fill(false)
    )
    this.fixed = Array.from({ length: this.size }, () =>
      new Array(this.size).fill(false)
    )
    this.drawFunctionPatterns()
  }

  set(x: number, y: number, dark: boolean): void {
    this.dark[y][x] = dark
    this.fixed[y][x] = true
  }

  drawFunctionPatterns(): void {
    const { size } = this
    for (let i = 0; i < size; i++) {
      this.set(6, i, i % 2 === 0)
      this.set(i, 6, i % 2 === 0)
    }
    this.drawFinder(3, 3)
    this.drawFinder(size - 4, 3)
    this.drawFinder(3, size - 4)
    const align = alignmentPositions(this.version)
    align.forEach((x, i) =>
      align.forEach((y, j) => {
        // not where a finder is
        const corner =
          (i === 0 && j === 0) ||
          (i === 0 && j === align.length - 1) ||
          (i === align.length - 1 && j === 0)
        if (!corner) this.drawAlignment(x, y)
      })
    )
    // reserve the format areas (written once the mask is known) and the version blocks
    this.drawFormat(0, 0)
    this.drawVersion()
  }

  drawFinder(cx: number, cy: number): void {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx
        const y = cy + dy
        if (x < 0 || y < 0 || x >= this.size || y >= this.size) continue
        const ring = Math.max(Math.abs(dx), Math.abs(dy))
        this.set(x, y, ring !== 2 && ring !== 4)
      }
    }
  }

  drawAlignment(cx: number, cy: number): void {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        this.set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
      }
    }
  }

  drawFormat(levelBits: number, mask: number): void {
    const data = (levelBits << 3) | mask
    let rem = data
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
    const bits = ((data << 10) | rem) ^ 0x5412
    const bit = (i: number) => ((bits >>> i) & 1) === 1
    const { size } = this
    for (let i = 0; i <= 5; i++) this.set(8, i, bit(i))
    this.set(8, 7, bit(6))
    this.set(8, 8, bit(7))
    this.set(7, 8, bit(8))
    for (let i = 9; i < 15; i++) this.set(14 - i, 8, bit(i))
    for (let i = 0; i < 8; i++) this.set(size - 1 - i, 8, bit(i))
    for (let i = 8; i < 15; i++) this.set(8, size - 15 + i, bit(i))
    this.set(8, size - 8, true) // the dark module
  }

  drawVersion(): void {
    if (this.version < 7) return
    let rem = this.version
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25)
    const bits = (this.version << 12) | rem
    for (let i = 0; i < 18; i++) {
      const dark = ((bits >>> i) & 1) === 1
      const a = this.size - 11 + (i % 3)
      const b = Math.floor(i / 3)
      this.set(a, b, dark)
      this.set(b, a, dark)
    }
  }

  // Which codeword each module carries a bit of (-1: none), for the logo's budget.
  readonly owner: number[][] = []

  drawData(words: number[]): void {
    const { size } = this
    this.owner.length = 0
    for (let y = 0; y < size; y++) this.owner.push(new Array(size).fill(-1))
    let i = 0
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5 // the vertical timing pattern
      const upward = ((right + 1) & 2) === 0
      for (let vert = 0; vert < size; vert++) {
        const y = upward ? size - 1 - vert : vert
        for (let j = 0; j < 2; j++) {
          const x = right - j
          if (this.fixed[y][x]) continue
          if (i < words.length * 8) {
            this.dark[y][x] = ((words[i >>> 3] >>> (7 - (i & 7))) & 1) === 1
            this.owner[y][x] = i >>> 3
            i++
          }
        }
      }
    }
  }

  applyMask(mask: number): void {
    const test = MASKS[mask]
    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        if (!this.fixed[y][x] && test(x, y)) this.dark[y][x] = !this.dark[y][x]
      }
    }
  }

  // ISO/IEC 18004's penalty: lower reads more reliably.
  penalty(): number {
    const { size, dark } = this
    let score = 0
    const lines: boolean[][] = []
    for (let i = 0; i < size; i++) {
      lines.push(dark[i])
      lines.push(dark.map((row) => row[i]))
    }
    for (const line of lines) {
      // runs of five or more alike
      let run = 1
      for (let i = 1; i <= size; i++) {
        if (i < size && line[i] === line[i - 1]) {
          run++
        } else {
          if (run >= 5) score += 3 + (run - 5)
          run = 1
        }
      }
      // a finder-like 1:1:3:1:1 with four light modules beside it
      const text = line.map((d) => (d ? '1' : '0')).join('')
      for (const pattern of ['10111010000', '00001011101']) {
        for (
          let at = text.indexOf(pattern);
          at >= 0;
          at = text.indexOf(pattern, at + 1)
        ) {
          score += 40
        }
      }
    }
    // 2×2 blocks alike
    for (let y = 0; y < size - 1; y++) {
      for (let x = 0; x < size - 1; x++) {
        const d = dark[y][x]
        if (
          d === dark[y][x + 1] &&
          d === dark[y + 1][x] &&
          d === dark[y + 1][x + 1]
        ) {
          score += 3
        }
      }
    }
    // how far from half dark
    const total = size * size
    const darkCount = dark.reduce(
      (sum, row) => sum + row.filter(Boolean).length,
      0
    )
    score += (Math.ceil(Math.abs(darkCount * 20 - total * 10) / total) - 1) * 10
    return score
  }
}

export interface QrOptions {
  /**
   * How much can be lost and still read: default `'M'`, as a European payment QR asks, or
   * `'H'` with a logo.
   */
  errorCorrection?: QrErrorCorrection
  /** One of the eight masks, rather than the one that reads best. For tests. */
  mask?: number
  /**
   * Clear a square in the middle for a logo, as a fraction of the code's width (not counting
   * the quiet zone): `0.25` for a quarter. Throws if the square would hide more than the code
   * can spare, naming the largest that fits.
   */
  logo?: number
}

/** The square a logo clears: modules from the code's top-left corner (no quiet zone). */
export interface QrLogoArea {
  x: number
  y: number
  size: number
}

/**
 * Where a logo `logo` wide (a fraction of the width) sits in a code `modules` wide: whole
 * modules, an odd number of them, so it is centred.
 */
export function qrLogoArea(modules: number, logo: number): QrLogoArea {
  const size = Math.max(1, 2 * Math.floor((logo * modules) / 2) + 1)
  const at = (modules - size) / 2
  return { x: at, y: at, size }
}

/*
How much a logo may hide (the branding #5236 grew): every codeword with a module under it counts
as lost, and a block may lose at most a QUARTER of its error-correction codewords, which is half
of what it can repair. The other half is left for what a real code meets: a crease, a glare, a
camera at an angle. That also keeps the square far from the three corners' finders: a square
reaching them would hide most of the code.
*/
function logoFits(
  symbol: QrSymbol,
  area: QrLogoArea,
  blockOf: number[],
  ecPerBlock: number
): boolean {
  const lost = new Map<number, Set<number>>()
  for (let y = area.y; y < area.y + area.size; y++) {
    for (let x = area.x; x < area.x + area.size; x++) {
      const word = symbol.owner[y][x]
      if (word < 0) continue
      const block = blockOf[word]
      if (!lost.has(block)) lost.set(block, new Set())
      lost.get(block)!.add(word)
    }
  }
  const spare = Math.floor(ecPerBlock / 4)
  return [...lost.values()].every((words) => words.size <= spare)
}

// How many versions bigger than its text needs a logo may make a code (16 modules a side).
const MAX_LOGO_STEP = 4

/** The QR code for `text` as rows of modules, `true` for dark, without the quiet zone. */
export function qrMatrix(text: string, options: QrOptions = {}): boolean[][] {
  const { logo, mask } = options
  const errorCorrection = options.errorCorrection ?? (logo ? 'H' : 'M')
  const level = LEVELS[errorCorrection]
  if (!level)
    throw new Error(`error correction is L, M, Q or H, not ${errorCorrection}`)
  if (mask !== undefined && !(mask >= 0 && mask <= 7))
    throw new Error(`a mask is 0 to 7, not ${mask}`)
  const bytes = utf8(text)
  const encode = (version: number) =>
    codewords(dataBits(bytes, version, level.index), version, level.index)
  let version = chooseVersion(bytes.length, level.index)
  let encoded = encode(version)
  let area: QrLogoArea | null = null
  if (logo) {
    if (!(logo > 0 && logo < 1))
      throw new Error(`a logo is a fraction of the code's width, not ${logo}`)
    /*
    A codeword is a strip of eight modules, so the square's edge cuts through codewords it
    barely covers, and each counts as lost; in a small code the edge is most of the square.
    So a logo that doesn't fit gets a bigger version rather than a refusal: a denser code, with
    the same guarantee. Up to MAX_LOGO_STEP versions and no further: a denser code has smaller
    modules at the same printed size, and is harder to scan. Unbounded, a 0.35 logo took a
    400-byte code from version 21 to 40, which ZXing then misread.
    */
    const fits = (
      v: number,
      codes: ReturnType<typeof encode>,
      fraction: number
    ) => {
      const layout = new QrSymbol(v)
      layout.drawData(codes.words)
      return logoFits(
        layout,
        qrLogoArea(v * 4 + 17, fraction),
        codes.blockOf,
        EC_PER_BLOCK[level.index][v]
      )
    }
    const limit = Math.min(40, version + MAX_LOGO_STEP)
    let v = version
    while (!fits(v, encoded, logo) && v < limit) encoded = encode(++v)
    if (!fits(v, encoded, logo)) {
      // the largest logo that fits in any code it may use
      let best = 0
      for (let at = version; at <= limit; at++) {
        const codes = encode(at)
        const modules = at * 4 + 17
        for (
          let size = qrLogoArea(modules, logo).size - 2;
          size >= 3;
          size -= 2
        ) {
          if (fits(at, codes, size / modules)) {
            best = Math.max(best, Math.floor((size / modules) * 1000) / 1000)
            break
          }
        }
      }
      throw new Error(
        `a logo ${logo} wide hides more of this code than error correction ` +
          `${errorCorrection} can spare; ` +
          (best
            ? `at most ${best} fits`
            : `none fits, so use more error correction or less text`)
      )
    }
    version = v
    area = qrLogoArea(version * 4 + 17, logo)
  }
  const { words } = encoded
  const draw = (m: number): QrSymbol => {
    const symbol = new QrSymbol(version)
    symbol.drawData(words)
    symbol.applyMask(m)
    symbol.drawFormat(level.bits, m)
    if (area) {
      for (let y = area.y; y < area.y + area.size; y++) {
        for (let x = area.x; x < area.x + area.size; x++)
          symbol.dark[y][x] = false
      }
    }
    return symbol
  }
  if (mask !== undefined) return draw(mask).dark
  let best: QrSymbol | null = null
  let bestScore = Infinity
  for (let m = 0; m < 8; m++) {
    const symbol = draw(m)
    const score = symbol.penalty()
    if (score < bestScore) {
      best = symbol
      bestScore = score
    }
  }
  return best!.dark
}

/** Each row's dark runs as `[x, y, width]`, for drawing (SVG, PDF). */
export function qrRuns(matrix: boolean[][]): Array<[number, number, number]> {
  const runs: Array<[number, number, number]> = []
  matrix.forEach((row, y) => {
    let start = -1
    for (let x = 0; x <= row.length; x++) {
      const dark = row[x] === true
      if (dark && start < 0) start = x
      if (!dark && start >= 0) {
        runs.push([start, y, x - start])
        start = -1
      }
    }
  })
  return runs
}

/** Whether a module is part of one of the three finders (the corner "eyes"), 7 by 7. */
export function isQrFinder(x: number, y: number, modules: number): boolean {
  const near = (at: number) => at < 7
  const far = (at: number) => at >= modules - 7
  return (near(x) && near(y)) || (far(x) && near(y)) || (near(x) && far(y))
}

export interface QrSvgOptions extends QrOptions {
  /** Modules of light margin around the code (default 4, which scanners need). */
  quiet?: number
  /** An image to draw in the logo's square (needs `logo`), a module in from its edges. */
  logoHref?: string
}

const attribute = (text: string): string =>
  text.replace(
    /[&<>"']/g,
    (ch) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        ch
      ]!
  )

const pathOf = (runs: Array<[number, number, number]>, quiet: number): string =>
  runs
    .map(([x, y, width]) => `M${x + quiet} ${y + quiet}h${width}v1h-${width}z`)
    .join('')

/**
 * `text` as a QR code in SVG: dark on light, edges crisp, with its quiet zone. The finders (the
 * corner "eyes") are a path of their own, `class="finder"`, so a brand can colour them; the rest
 * is `class="dark"`, and the background `class="light"`.
 */
export function qrSvg(text: string, options: QrSvgOptions = {}): string {
  const { quiet = 4, logo, logoHref } = options
  const matrix = qrMatrix(text, options)
  const modules = matrix.length
  const size = modules + quiet * 2
  const finder = matrix.map((row, y) =>
    row.map((dark, x) => dark && isQrFinder(x, y, modules))
  )
  const rest = matrix.map((row, y) =>
    row.map((dark, x) => dark && !isQrFinder(x, y, modules))
  )
  // Where the logo goes, marked even without an image, so whatever draws one can find it.
  let logoArea = ''
  if (logo) {
    const area = qrLogoArea(modules, logo)
    logoArea =
      `<rect class="logo-area" x="${area.x + quiet}" y="${area.y + quiet}" ` +
      `width="${area.size}" height="${area.size}" fill="none"/>`
    if (logoHref) {
      const inset = area.size > 2 ? 1 : 0
      logoArea +=
        `<image class="logo" href="${attribute(logoHref)}" x="${area.x + quiet + inset}" ` +
        `y="${area.y + quiet + inset}" width="${area.size - inset * 2}" ` +
        `height="${area.size - inset * 2}" preserveAspectRatio="xMidYMid meet"/>`
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" ` +
    `shape-rendering="crispEdges"><rect class="light" width="${size}" height="${size}" fill="#fff"/>` +
    `<path class="finder" d="${pathOf(qrRuns(finder), quiet)}" fill="#000"/>` +
    `<path class="dark" d="${pathOf(qrRuns(rest), quiet)}" fill="#000"/>${logoArea}</svg>`
  )
}
