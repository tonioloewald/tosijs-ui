import { test, expect, describe } from 'bun:test'
import { BitArray, Code128Reader } from '@zxing/library'
import {
  barcodeSvg,
  barRuns,
  code128Modules,
  code128Symbols,
} from './barcode-svg.js'

/*
Code 128 against what we didn't write (#5236): ZXing reading back our bars, and the Finnish bank
barcode guide's test invoices (Finanssiala, Pankkiviivakoodi-opas v5.3, section 13), as an invoicing app's
encoder turns them into 54 digits, with the check symbol printed beside each.
*/

// [the invoice's 54 digits, the check symbol the guide prints]. Invoice 12's guide prints 59,
// but its digits (which match the guide's own printed digits) sum to 34 by the guide's method:
// the example was swapped in 2019 and its check wasn't (that app's finding).
const INVOICES: Array<[string, number]> = [
  ['479440520200360820048831500000000868516259619897100612', 40],
  ['458101710000001220004829900000000559582243294671120131', 55],
  ['402500046400013020006938000000069875672083435364110724', 14],
  ['415660100015306410074445400000007758474790647489191219', 63],
  ['416800014000502670009358500000078777679656628687000000', 30],
  ['473313130010000580000000000000000000000000868624130809', 68],
  ['483330100011007751500002000092125374252539897737160525', 45],
  ['439363630020924920000010300000000000000590738390230311', 9],
  ['492393900010033910000000200000000000000001357914991224', 30],
  ['579440520200360820048831509000000868516259619897100612', 74],
  ['558101710000001220004829906000000559582243294671100131', 31],
  ['502500046400013020006938061000000000698756720839110724', 34],
  ['515660100015306410074445484000007758474790647489191219', 16],
  ['516800014000502670009358560000078777679656628687000000', 15],
  ['573313130010000580000000010000000000000000868624130809', 91],
  ['583330100011007751500002071092125374252539897737160525', 80],
  ['539363630020924920000010366000000000000590738390230311', 10],
  ['592393900010033910000000295000000000000001357914991224', 33],
]

// What ZXing reads from our bars, drawn from the runs, inside the quiet zone.
function read(text: string): string {
  const modules = code128Modules(text)
  const row = new BitArray(modules.length + 20)
  for (const [at, width] of barRuns(modules, 10)) {
    for (let i = 0; i < width; i++) row.set(at + i)
  }
  return new Code128Reader().decodeRow(0, row, new Map()).getText()
}

const printable = Array.from({ length: 95 }, (_, i) =>
  String.fromCharCode(32 + i)
).join('')

describe('Code 128', () => {
  test("every test invoice gets the guide's check symbol, in 332 modules", () => {
    const wrong = INVOICES.filter(([digits, check]) => {
      const symbols = code128Symbols(digits)
      return (
        symbols[0] !== 105 || // all set C, as the bank barcode is
        symbols[symbols.length - 2] !== check ||
        code128Modules(digits).length !== 332
      )
    })
    expect(wrong).toEqual([])
    const modules = code128Modules(INVOICES[1][0])
    expect(modules.startsWith('11010011100')).toBe(true) // start C
    expect(modules.endsWith('1100011101011')).toBe(true) // stop
  })

  test('ZXing reads back every invoice, all of printable ASCII, and mixed runs', () => {
    const texts = [
      ...INVOICES.map(([digits]) => digits),
      printable,
      // every pair in set C
      Array.from({ length: 100 }, (_, i) => String(i).padStart(2, '0')).join(
        ''
      ),
      'Hello, World!',
      'ABC123456DEF', // six digits in the middle
      'ABC1234', // four at the end
      '12345', // an odd run at the start
      'A12345678B', // an even run in the middle
      'A1234567B', // an odd one
      'A12345', // an odd run at the end
      '1',
      '12',
      'x',
      ' ',
    ]
    for (const text of texts) expect(read(text)).toBe(text)
  })

  test('digits are packed where that is shorter, and only there', () => {
    expect(code128Symbols('12')[0]).toBe(105) // start C
    expect(code128Symbols('123')[0]).toBe(104) // start B: C saves nothing
    expect(code128Symbols('ABC123456DEF')).toContain(99) // switches to C
    expect(code128Symbols('AB1234CD')).not.toContain(99) // four in the middle: no gain
    // start B, A, code C, ten pairs, check, stop: 15 symbols, where set B alone takes 24
    expect(code128Symbols('A' + '1'.repeat(20))).toHaveLength(15)
    // an odd run at the end leaves its first digit in set B: start B, A, 1, code C, 23, 45,
    // check, stop (pairing from the 1 would need a code B back for the 5)
    expect(code128Symbols('A12345')).toHaveLength(8)
  })

  test('a character it cannot encode says so', () => {
    expect(() => code128Symbols('é')).toThrow(/printable ASCII/)
    expect(() => code128Symbols('a\tb')).toThrow(/printable ASCII/)
  })

  test('its SVG draws exactly the runs, either way round', () => {
    const text = INVOICES[1][0]
    const modules = code128Modules(text)
    const length = modules.length + 20
    const depth = Math.round(length * 0.15)
    for (const vertical of [false, true]) {
      const svg = barcodeSvg(text, { vertical })
      const rects = [
        ...svg.matchAll(
          /<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"\/>/g
        ),
      ].map((m) => m.slice(1).map(Number))
      const runs = rects.map(([x, y, w, h]) => (vertical ? [y, h] : [x, w]))
      expect(runs).toEqual(barRuns(modules, 10))
      for (const [x, y, w, h] of rects) {
        expect(vertical ? [x, w] : [y, h]).toEqual([0, depth])
      }
      expect(svg).toContain(
        vertical
          ? `viewBox="0 0 ${depth} ${length}"`
          : `viewBox="0 0 ${length} ${depth}"`
      )
    }
  })
})
