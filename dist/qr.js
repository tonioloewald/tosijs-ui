/*#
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
import { tosiQr } from 'tosijs-ui'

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
| `error-correction` | `L`, `M` (the default), `Q` or `H`: about 7%, 15%, 25% or 30% of the code can be lost and it still reads. A European payment QR (EPC069-12) asks for `M` |
| `quiet` | modules of light margin around the code (default 4, which scanners need) |
| `label` | what a screen reader says (default "QR code", localized) |

It is an image (`role="img"`), as wide as you make it (`10em` by default), dark on light:
`--tosi-qr-dark` (`#000`) and `--tosi-qr-light` (`#fff`). Keep the contrast high and the quiet
zone light; a scanner needs both. Text too long for a QR code at its error correction logs an
error and draws nothing.

## Without a DOM

`tosijs-ui/qr-svg` draws the same code where there is no DOM, for a PDF or a server:

```js:static
import { qrSvg, qrMatrix, qrRuns, qrByteCapacity } from 'tosijs-ui/qr-svg'

qrSvg('https://ui.tosijs.net/', { errorCorrection: 'M', quiet: 4 }) // an <svg> string
qrMatrix('https://ui.tosijs.net/') // rows of modules, true for dark
qrRuns(qrMatrix('https://ui.tosijs.net/')) // each row's dark runs as [x, y, width]
qrByteCapacity(10, 'M') // the most bytes version 10 holds at M: 213
```

The encoder is byte mode, versions 1 to 40, with the mask chosen by the penalty rules of
ISO/IEC 18004. Its tests compare it module for module with qrcode-generator at every version and
level, and read its codes back with jsQR.
*/
/*{ "headTitle": "<tosi-qr> QR codes in SVG — tosijs-ui", "parent": "Components", "description": "<tosi-qr> draws text as a QR code in SVG, with error correction L to H and its quiet zone, and tosijs-ui/qr-svg draws the same code without a DOM." }*/
import { varDefault, withAttributes } from 'tosijs';
import { qrSvg } from './qr-svg.js';
import { localizeAt } from './locale-scope.js';
export class TosiQr extends withAttributes({
    errorCorrection: 'M',
    quiet: 4,
    label: '',
}) {
    // the text to encode: Component's value property, which tosijs also reads from the attribute
    value = '';
    static preferredTagName = 'tosi-qr';
    static lightStyleSpec = {
        ':host': {
            display: 'inline-block',
            width: '10em',
            lineHeight: '0',
            verticalAlign: 'middle',
        },
        ':host > svg': { display: 'block', width: '100%', height: 'auto' },
        ':host .light': { fill: varDefault.tosiQrLight('#fff') },
        ':host .dark': { fill: varDefault.tosiQrDark('#000') },
    };
    content = null;
    // What the drawn code was made from, so a render that changes nothing redraws nothing.
    #drawn = '';
    render() {
        super.render();
        this.setAttribute('role', 'img');
        this.setAttribute('aria-label', this.label || localizeAt(this, 'QR code'));
        const key = JSON.stringify([this.value, this.errorCorrection, this.quiet]);
        if (key === this.#drawn)
            return;
        this.#drawn = key;
        if (!this.value) {
            this.replaceChildren();
            return;
        }
        try {
            // our own markup: the text becomes modules, never markup
            this.innerHTML = qrSvg(this.value, {
                errorCorrection: this.errorCorrection,
                quiet: this.quiet,
            });
        }
        catch (error) {
            this.replaceChildren();
            console.error(`<tosi-qr>: ${error.message}`);
        }
    }
}
export const tosiQr = TosiQr.elementCreator();
