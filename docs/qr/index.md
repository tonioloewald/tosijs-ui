# qr

`<tosi-qr>` draws its `value` as a QR code, in SVG: a URL, a payment, any text.

```html
<tosi-qr value="https://ui.tosijs.net/"></tosi-qr>
<tosi-qr value="https://ui.tosijs.net/qr/" error-correction="H" class="big"></tosi-qr>
```
```css
.preview {
  display: flex;
  gap: 20px;
  align-items: center;
  padding: 20px;
}
.preview tosi-qr.big {
  width: 14em;
}
```
```test
test('draws the code as an image with its quiet zone', () => {
  const [qr, big] = preview.querySelectorAll('tosi-qr')
  const svg = qr.querySelector('svg')
  expect(svg).toBeTruthy()
  expect(qr.getAttribute('role')).toBe('img')
  // version 2 at M: 25 modules and 4 of quiet zone on each side
  expect(svg.getAttribute('viewBox')).toBe('0 0 33 33')
  expect(big.querySelector('svg')).toBeTruthy()
})
```

Type into the field and the code follows:

```js
import { elements } from 'tosijs'
import { tosiQr } from 'tosijs-ui/qr'

const { input, div } = elements
const qr = tosiQr({ value: 'Hello' })
preview.append(
  div(
    input({
      value: 'Hello',
      onInput(event) {
        qr.value = event.target.value
      },
    })
  ),
  qr
)
```

| attribute | |
|---|---|
| `value` | the text to encode, as UTF-8 |
| `error-correction` | `L`, `M`, `Q` or `H`: about 7%, 15%, 25% or 30% of the code can be lost and it still reads. The default is `M` (a European payment QR, EPC069-12, asks for it), or `H` with a logo |
| `quiet` | modules of light margin around the code (default 4, which scanners need) |
| `logo` | the square cleared for a logo, as a fraction of the code's width (default 0.25); used when it has a child to show |
| `label` | what a screen reader says (default "QR code", localized) |

It is an image (`role="img"`), as wide as you make it (`10em` by default), dark on light.
Keep the contrast high and the quiet zone light; a scanner needs both. Text too long for a QR
code at its error correction logs an error and draws nothing.

## Branding

A child of `<tosi-qr>` is its logo: an `<img>`, an icon, an inline SVG. The code clears a square
in the middle for it and centres it there, a module in from the square's edges. Colour the code
with `--tosi-qr-dark` (`#000`), `--tosi-qr-light` (`#fff`) and `--tosi-qr-finder`, the three
corner eyes (the dark colour unless you give them one).

```html
<tosi-qr value="https://ui.tosijs.net/" class="brand">
  <img src="/favicon.svg" alt="">
</tosi-qr>
```
```css
.preview tosi-qr.brand {
  width: 14em;
  --tosi-qr-dark: #2b2257;
  --tosi-qr-finder: #d4146f;
}
```
```test
test('a branded code clears a square for its logo', () => {
  const qr = preview.querySelector('tosi-qr.brand')
  expect(qr.querySelector('.logo-area')).toBeTruthy()
  expect(qr.style.getPropertyValue('--tosi-qr-logo-size')).toMatch(/%$/)
  expect(qr.querySelector('img')).toBeTruthy()
})
```

A logo works because error correction rebuilds what it hides, so the code makes sure there is
enough to go round. It works out which codewords the square hides, and refuses a square that
hides more than half of what any block of the code can repair: the other half is left for a
crease, a glare, a camera at an angle. So:

- With a logo, error correction is `H` unless you choose another.
- A logo too big for the smallest code that holds the text moves the code up as many as four
  versions (more, smaller modules) until it fits, and no further: a denser code is harder to scan.
  At `H` a logo of about 0.3 fits, a little more when the text already makes a big code; at `M`,
  about 0.2.
- A logo that doesn't fit logs an error naming the largest that does.

Keep the logo simple, flat shapes in a colour or two: whatever it draws, the scanner sees, and a
busy logo (a photograph, a texture) can look like the code's own patterns. Keep the dark colour
darker than the light one, since most scanners don't read a light code on dark. And keep the text
short: a smaller code has bigger modules at the same printed size, and scans more easily.

## Without a DOM

`tosijs-ui/qr-svg` draws the same code where there is no DOM, for a PDF or a server:

```js:static
import {
  qrSvg,
  qrMatrix,
  qrRuns,
  qrByteCapacity,
  qrLogoArea,
} from 'tosijs-ui/qr-svg'

qrSvg('https://ui.tosijs.net/', { errorCorrection: 'M', quiet: 4 }) // an <svg> string
qrMatrix('https://ui.tosijs.net/') // rows of modules, true for dark
qrRuns(qrMatrix('https://ui.tosijs.net/')) // each row's dark runs as [x, y, width]
qrByteCapacity(10, 'M') // the most bytes version 10 holds at M: 213

// branded: the logo's square cleared, and an image drawn in it
qrSvg('https://ui.tosijs.net/', { logo: 0.25, logoHref: 'https://example.com/logo.svg' })
qrLogoArea(37, 0.25) // where that square is in a code 37 modules wide: { x: 14, y: 14, size: 9 }
```

In the SVG the finders are `path.finder`, the rest of the code `path.dark`, the background
`rect.light`, and the logo's square `rect.logo-area` (drawn even without `logoHref`, so whatever
draws the logo can find it).

The encoder is byte mode, versions 1 to 40, with the mask chosen by the penalty rules of
ISO/IEC 18004. Its tests compare it module for module with qrcode-generator at every version and
level, and read its codes back with jsQR.
