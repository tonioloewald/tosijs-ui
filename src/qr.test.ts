import { test, expect, describe, afterEach, afterAll } from 'bun:test'
import { tosiQr, TosiQr } from './qr.js'
import { tosiBarcode, TosiBarcode } from './barcode.js'
import { qrSvg, qrByteCapacity } from './qr-svg.js'
import { barcodeSvg } from './barcode-svg.js'
import {
  initLocalization,
  setLocale,
  setMissingLocalizationHandler,
  warnMissingLocalization,
} from './localize-core.js'

// <tosi-qr> and <tosi-barcode> (#5236): the elements around qr-svg and barcode-svg.

// Renders land after the current task.
const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

// An SVG string as the DOM writes it back (`<rect/>` comes back as `<rect></rect>`).
const asHtml = (svg: string) => {
  const holder = document.createElement('div')
  holder.innerHTML = svg
  return holder.innerHTML
}

afterEach(() => document.body.replaceChildren())

afterAll(() => {
  initLocalization('en-US\nEnglish\nEnglish\n🇺🇸')
  setLocale('en-US')
  setMissingLocalizationHandler(warnMissingLocalization)
})

describe('<tosi-qr>', () => {
  test('draws its value as an image, and redraws when it changes', async () => {
    const qr = tosiQr({ value: 'Hello' }) as TosiQr
    document.body.append(qr)
    await settle()
    expect(qr.getAttribute('role')).toBe('img')
    expect(qr.getAttribute('aria-label')).toBe('QR code')
    expect(qr.innerHTML).toBe(asHtml(qrSvg('Hello')))
    qr.value = 'https://ui.tosijs.net/'
    qr.errorCorrection = 'H'
    await settle()
    expect(qr.innerHTML).toBe(
      asHtml(qrSvg('https://ui.tosijs.net/', { errorCorrection: 'H' }))
    )
    qr.value = ''
    await settle()
    expect(qr.children.length).toBe(0)
  })

  test('text too long for a QR code logs an error and draws nothing', async () => {
    const errors: string[] = []
    const original = console.error
    console.error = (message: string) => errors.push(message)
    try {
      const qr = tosiQr({
        value: 'a'.repeat(qrByteCapacity(40, 'H') + 1),
        errorCorrection: 'H',
      }) as TosiQr
      document.body.append(qr)
      await settle()
      expect(qr.children.length).toBe(0)
      expect(errors).toHaveLength(1)
      expect(errors[0]).toMatch(/<tosi-qr>: .*too much for a QR code/)
    } finally {
      console.error = original
    }
  })

  test('its label is in the language of its part of the page, or what you give it', async () => {
    setMissingLocalizationHandler(null)
    initLocalization(
      'en-US\tfr\nEnglish\tFrench\nEnglish\tFrançais\n🇺🇸\t🇫🇷\nQR code\tCode QR\nBarcode\tCode-barres'
    )
    setLocale('en-US')
    const payer = document.createElement('div')
    payer.lang = 'fr'
    const qr = tosiQr({ value: 'x' })
    const barcode = tosiBarcode({ value: 'x' })
    const named = tosiQr({ value: 'x', label: 'Pay with your bank' })
    payer.append(qr, barcode)
    document.body.append(payer, named)
    await settle()
    expect(qr.getAttribute('aria-label')).toBe('Code QR')
    expect(barcode.getAttribute('aria-label')).toBe('Code-barres')
    expect(named.getAttribute('aria-label')).toBe('Pay with your bank')
  })
})

describe('<tosi-barcode>', () => {
  test('draws its value, either way round', async () => {
    const barcode = tosiBarcode({ value: '1234' }) as TosiBarcode
    document.body.append(barcode)
    await settle()
    expect(barcode.innerHTML).toBe(asHtml(barcodeSvg('1234')))
    barcode.vertical = true
    await settle()
    expect(barcode.innerHTML).toBe(
      asHtml(barcodeSvg('1234', { vertical: true }))
    )
  })

  test('text it cannot encode logs an error and draws nothing', async () => {
    const errors: string[] = []
    const original = console.error
    console.error = (message: string) => errors.push(message)
    try {
      const barcode = tosiBarcode({ value: 'café' }) as TosiBarcode
      document.body.append(barcode)
      await settle()
      expect(barcode.children.length).toBe(0)
      expect(errors[0]).toMatch(/<tosi-barcode>: .*printable ASCII/)
    } finally {
      console.error = original
    }
  })
})
