import { test, expect, describe } from 'bun:test'
import qrcode from 'qrcode-generator'
import jsQR from 'jsqr'
import {
  BinaryBitmap,
  HybridBinarizer,
  QRCodeReader,
  RGBLuminanceSource,
} from '@zxing/library'
import {
  isQrFinder,
  qrByteCapacity,
  qrLogoArea,
  qrMatrix,
  qrRuns,
  qrSvg,
  type QrErrorCorrection,
} from './qr-svg.js'

/*
Our QR encoder against two we didn't write (#5236): qrcode-generator's modules, compared one for
one, and jsQR reading back the code we draw. Both are dev dependencies only.
*/

const LEVELS: QrErrorCorrection[] = ['L', 'M', 'Q', 'H']

const utf8 = (text: string) => Array.from(new TextEncoder().encode(text))

// qrcode-generator reads a string's low bytes, so UTF-8 goes in as one character per byte.
function theirs(text: string, level: QrErrorCorrection): boolean[][] {
  const code = qrcode(0, level)
  code.addData(String.fromCharCode(...utf8(text)), 'Byte')
  code.make()
  const size = code.getModuleCount()
  return Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => code.isDark(y, x))
  )
}

// The mask a code was drawn with, from its format bits (beside the top-left finder).
function maskOf(matrix: boolean[][]): number {
  const at = (x: number, y: number) => (matrix[y][x] ? 1 : 0)
  const bits = [
    ...[0, 1, 2, 3, 4, 5].map((i) => at(8, i)),
    at(8, 7),
    at(8, 8),
    at(7, 8),
    ...[9, 10, 11, 12, 13, 14].map((i) => at(14 - i, 8)),
  ].reduce((sum, bit, i) => sum | (bit << i), 0)
  return ((bits ^ 0x5412) >>> 10) & 7
}

// Deterministic text, so a failure names a payload that can be rebuilt.
function payload(length: number, seed: number): string {
  let s = seed
  let out = ''
  while (out.length < length) {
    s = (s * 16807) % 2147483647
    out += String.fromCharCode(32 + (s % 95))
  }
  return out
}

// Pixels for jsQR: `scale` per module, a 4-module quiet zone, drawn from the runs.
function read(matrix: boolean[][], scale = 3): string | undefined {
  const size = (matrix.length + 8) * scale
  const pixels = new Uint8ClampedArray(size * size * 4).fill(255)
  for (const [x0, y, width] of qrRuns(matrix)) {
    for (let x = x0; x < x0 + width; x++) {
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const at = (((y + 4) * scale + dy) * size + (x + 4) * scale + dx) * 4
          pixels.fill(0, at, at + 3)
        }
      }
    }
  }
  return jsQR(pixels, size, size)?.data
}

/*
What ZXing reads, `scale` pixels per module with the 4-module quiet zone: a second reader beside
jsQR, written independently of it. Drawn 2 pixels a module, it reads every code here. Larger, its
JavaScript port misreads some clean codes: from version 11 up at 5 pixels a module whichever
mask is chosen (measured on 84 codes at 4 scales: 24 failures with our masks, 26 with the ISO
reference's, 43 with qrcode-generator's), and one version-2 code here ('Båt och Bit' at Q) at
every scale from 3 up with the mask our scoring chose, where the other seven masks read. No
penalty rule in the standard measures what tripped it; phones are the test that settles it.
*/
function readZxing(matrix: boolean[][], scale = 2): string | undefined {
  const size = (matrix.length + 8) * scale
  const luminance = new Uint8ClampedArray(size * size).fill(255)
  matrix.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (!dark) return
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          luminance[((y + 4) * scale + dy) * size + (x + 4) * scale + dx] = 0
        }
      }
    })
  )
  try {
    const bitmap = new BinaryBitmap(
      new HybridBinarizer(new RGBLuminanceSource(luminance, size, size))
    )
    return new QRCodeReader().decode(bitmap).getText()
  } catch {
    return undefined
  }
}

describe('the QR encoder', () => {
  test('matches qrcode-generator module for module, every version and level', () => {
    const wrong: string[] = []
    const drawn = new Set<string>()
    for (const level of LEVELS) {
      /*
      The fewest and the most bytes each version holds, by our capacity: qrcode-generator must
      draw that version at both, so a capacity of ours that is off by a byte fails here too.
      */
      let previous = 0
      for (let version = 1; version <= 40; version++) {
        const fits = qrByteCapacity(version, level)
        for (const length of [previous + 1, fits]) {
          const text = payload(length, version * 7 + length)
          const expected = theirs(text, level)
          if (expected.length !== version * 4 + 17) {
            wrong.push(
              `${length} bytes at ${level}: theirs is version ${(expected.length - 17) / 4}, ours ${version}`
            )
            continue
          }
          drawn.add(`${version}${level}`)
          const ours = qrMatrix(text, {
            errorCorrection: level,
            mask: maskOf(expected),
          })
          if (JSON.stringify(ours) !== JSON.stringify(expected)) {
            wrong.push(`version ${version} ${level}, ${length} bytes`)
          }
        }
        previous = fits
      }
      // one byte past the most version 40 holds is too much for both
      expect(() => theirs(payload(previous + 1, 1), level)).toThrow()
    }
    expect(wrong).toEqual([])
    // every one of the 160, not a few that happened to come up
    expect(drawn.size).toBe(160)
  }, 60_000)

  test('UTF-8 text matches too', () => {
    for (const text of [
      'Båt och Bit',
      'Purjehdusseura',
      '€ 12,50',
      'ありがとう',
      '🎈',
    ]) {
      const expected = theirs(text, 'M')
      expect(qrMatrix(text, { mask: maskOf(expected) })).toEqual(expected)
    }
  })

  test('jsQR reads back what we draw, with the mask we choose, accents and all', () => {
    const payloads = [
      'https://ui.tosijs.net/',
      'BCD\n002\n1\nSCT\nOKOYFIHH\nPurjehdusseura Bitti ja Paatti Segelsällskapet Bit och Båt\nFI7331313001000058\nEUR999999999.99\n\nRF07663321328510\n\n\n\n2014-01-02',
      payload(300, 3),
      payload(1200, 5),
    ]
    for (const level of LEVELS) {
      for (const text of payloads) {
        expect(read(qrMatrix(text, { errorCorrection: level }))).toBe(text)
      }
    }
  })

  test('ZXing reads back what we draw too, at every level and size', () => {
    const failed: string[] = []
    const texts = [
      'https://ui.tosijs.net/',
      'Båt och Bit',
      'ありがとう',
      ...[10, 40, 100, 250, 500, 800, 1100].map((n) => payload(n, n)),
    ]
    for (const level of LEVELS) {
      for (const text of texts) {
        let matrix: boolean[][]
        try {
          matrix = qrMatrix(text, { errorCorrection: level })
        } catch {
          continue // more than this level holds
        }
        if (readZxing(matrix) !== text) {
          failed.push(`${text.length} chars at ${level}`)
        }
      }
    }
    expect(failed).toEqual([])
  }, 60_000)

  test('each of the eight masks reads', () => {
    for (let mask = 0; mask < 8; mask++) {
      expect(read(qrMatrix('mask test', { mask }))).toBe('mask test')
    }
  })

  test('its SVG path is exactly the matrix, inside a 4-module quiet zone', () => {
    const text = 'BCD\n002\n1\nSCT'
    const matrix = qrMatrix(text)
    const drawn = matrix.map((row) => row.map(() => false))
    const svg = qrSvg(text)
    for (const m of svg.matchAll(/M(\d+) (\d+)h(\d+)v1h-\3z/g)) {
      const [x, y, width] = m.slice(1).map(Number)
      for (let i = 0; i < width; i++) drawn[y - 4][x - 4 + i] = true
    }
    expect(drawn).toEqual(matrix)
    const size = matrix.length + 8
    expect(svg).toContain(`viewBox="0 0 ${size} ${size}"`)
  })

  test('too much text, or a level that is not one, says so', () => {
    expect(() => qrMatrix('a'.repeat(3000), { errorCorrection: 'H' })).toThrow(
      /too much for a QR code/
    )
    expect(() => qrMatrix('a', { errorCorrection: 'X' as any })).toThrow(
      /L, M, Q or H/
    )
  })
})

describe('branding: a logo, and colours', () => {
  // The error correction a code was drawn with, from its format bits (H is 2).
  const levelOf = (matrix: boolean[][]) => {
    const at = (x: number, y: number) => (matrix[y][x] ? 1 : 0)
    const bits = [
      ...[0, 1, 2, 3, 4, 5].map((i) => at(8, i)),
      at(8, 7),
      at(8, 8),
      at(7, 8),
      ...[9, 10, 11, 12, 13, 14].map((i) => at(14 - i, 8)),
    ].reduce((sum, bit, i) => sum | (bit << i), 0)
    return ['M', 'L', 'H', 'Q'][((bits ^ 0x5412) >>> 13) & 3]
  }

  test('a logo clears a centred square, at H unless asked otherwise', () => {
    const matrix = qrMatrix('https://ui.tosijs.net/', { logo: 0.25 })
    const area = qrLogoArea(matrix.length, 0.25)
    expect(area.size % 2).toBe(1)
    expect(area.x * 2 + area.size).toBe(matrix.length)
    for (let y = area.y; y < area.y + area.size; y++) {
      for (let x = area.x; x < area.x + area.size; x++)
        expect(matrix[y][x]).toBe(false)
    }
    expect(levelOf(matrix)).toBe('H')
    expect(
      levelOf(
        qrMatrix('https://ui.tosijs.net/', { logo: 0.2, errorCorrection: 'Q' })
      )
    ).toBe('Q')
    expect(levelOf(qrMatrix('https://ui.tosijs.net/'))).toBe('M')
  })

  /*
  The guarantee: whatever the logo is, the code reads. The logo's place is filled with worse than
  any honest logo (random noise, solid dark, a checkerboard) and jsQR and ZXing must both still
  read it, across payloads, levels and sizes.
  */
  test('the code reads whatever is drawn in the square', () => {
    const texts = [
      'https://ui.tosijs.net/',
      payload(60, 9),
      payload(150, 11),
      payload(400, 13),
    ]
    const failed: string[] = []
    const refused: string[] = []
    let seed = 1
    const random = () => (seed = (seed * 16807) % 2147483647) % 2 === 0
    for (const text of texts) {
      for (const errorCorrection of ['M', 'Q', 'H'] as QrErrorCorrection[]) {
        for (const logo of [0.2, 0.25, 0.3, 0.35]) {
          let matrix: boolean[][]
          try {
            matrix = qrMatrix(text, { logo, errorCorrection })
          } catch {
            refused.push(`${text.length} bytes, ${errorCorrection}, ${logo}`)
            continue
          }
          const area = qrLogoArea(matrix.length, logo)
          for (const fill of ['noise', 'dark', 'checker'] as const) {
            const drawn = matrix.map((row) => [...row])
            // the logo sits a module in from the square's edges, so that ring stays light
            for (let y = area.y + 1; y < area.y + area.size - 1; y++) {
              for (let x = area.x + 1; x < area.x + area.size - 1; x++) {
                drawn[y][x] =
                  fill === 'dark'
                    ? true
                    : fill === 'noise'
                      ? random()
                      : (x + y) % 2 === 0
              }
            }
            if (read(drawn, 2) !== text) {
              failed.push(
                `jsQR: ${text.length} bytes, ${errorCorrection}, ${logo}, ${fill}`
              )
            }
            if (readZxing(drawn, 2) !== text) {
              failed.push(
                `ZXing: ${text.length} bytes, ${errorCorrection}, ${logo}, ${fill}`
              )
            }
          }
        }
      }
    }
    expect(failed).toEqual([])
    // H, the default with a logo, takes every size up to 0.3; 0.35 needs a code already big
    expect(
      refused.filter((r) => r.includes(', H,') && !r.endsWith(', 0.35'))
    ).toEqual([])
  }, 60_000)

  test('a logo makes the code at most four versions bigger than its text needs', () => {
    const version = (m: boolean[][]) => (m.length - 17) / 4
    const text = payload(400, 13)
    const plain = version(qrMatrix(text, { errorCorrection: 'H' }))
    expect(version(qrMatrix(text, { logo: 0.3 }))).toBeLessThanOrEqual(
      plain + 4
    )
    // unbounded, 0.35 took this code from version 21 to 40
    expect(() => qrMatrix(text, { logo: 0.35 })).toThrow(/at most 0.3\d* fits/)
  })

  test('a logo too big says so, and the size it names fits', () => {
    let message = ''
    try {
      qrMatrix('Hello', { logo: 0.9 })
    } catch (error) {
      message = (error as Error).message
    }
    expect(message).toMatch(
      /a logo 0.9 wide hides more of this code than error correction H can spare; at most ([\d.]+) fits/
    )
    const fits = Number(/at most ([\d.]+) fits/.exec(message)![1])
    expect(() => qrMatrix('Hello', { logo: fits })).not.toThrow()
    expect(() => qrMatrix('Hello', { logo: 1.5 })).toThrow(
      /fraction of the code's width/
    )
  })

  test('the finders are a path of their own, and the two paths are the whole code', () => {
    const text = 'https://ui.tosijs.net/'
    const matrix = qrMatrix(text)
    const svg = qrSvg(text)
    const paths = Object.fromEntries(
      [...svg.matchAll(/<path class="(\w+)" d="([^"]*)"/g)].map((m) => [
        m[1],
        m[2],
      ])
    )
    const drawn = (d: string) => {
      const out = matrix.map((row) => row.map(() => false))
      for (const m of d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\3z/g)) {
        const [x, y, width] = m.slice(1).map(Number)
        for (let i = 0; i < width; i++) out[y - 4][x - 4 + i] = true
      }
      return out
    }
    const finder = drawn(paths.finder)
    const dark = drawn(paths.dark)
    matrix.forEach((row, y) =>
      row.forEach((isDark, x) => {
        expect(finder[y][x]).toBe(isDark && isQrFinder(x, y, matrix.length))
        expect(dark[y][x]).toBe(isDark && !isQrFinder(x, y, matrix.length))
      })
    )
  })

  test('the square is marked, and a logo image drawn in it with its address escaped', () => {
    const svg = qrSvg('Hello', { logo: 0.25, logoHref: 'logo.svg?a=1&b="2"' })
    const matrix = qrMatrix('Hello', { logo: 0.25 })
    const area = qrLogoArea(matrix.length, 0.25)
    expect(svg).toContain(
      `<rect class="logo-area" x="${area.x + 4}" y="${area.y + 4}" width="${area.size}" height="${area.size}" fill="none"/>`
    )
    expect(svg).toContain('href="logo.svg?a=1&amp;b=&quot;2&quot;"')
    expect(svg).toContain(
      `x="${area.x + 5}" y="${area.y + 5}" width="${area.size - 2}"`
    )
    expect(qrSvg('Hello')).not.toContain('logo')
  })
})
