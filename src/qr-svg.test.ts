import { test, expect, describe } from 'bun:test'
import qrcode from 'qrcode-generator'
import jsQR from 'jsqr'
import {
  qrByteCapacity,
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
