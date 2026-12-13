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
*/
/*{ "headTitle": "<tosi-qr> QR codes in SVG — tosijs-ui", "parent": "Components", "description": "<tosi-qr> draws text as a QR code in SVG, with error correction L to H, a logo it makes sure the code can read past, and brand colours; tosijs-ui/qr-svg draws the same code without a DOM." }*/
import { varDefault, withAttributes } from 'tosijs';
import { qrSvg } from './qr-svg.js';
import { localizeAt } from './locale-scope.js';
const CODE = 'tosi-qr-code';
export class TosiQr extends withAttributes({
    // '' picks for you: M, or H with a logo
    errorCorrection: '',
    quiet: 4,
    label: '',
    // the logo's square, as a fraction of the code's width, when it has a child to show
    logo: 0.25,
}) {
    // the text to encode: Component's value property, which tosijs also reads from the attribute
    value = '';
    static preferredTagName = 'tosi-qr';
    static lightStyleSpec = {
        ':host': {
            display: 'inline-grid',
            width: '10em',
            lineHeight: '0',
            verticalAlign: 'middle',
        },
        // the code and the logo share one cell, the logo centred over the square cleared for it
        ':host > *': { gridArea: '1 / 1' },
        [`:host > .${CODE} > svg`]: {
            display: 'block',
            width: '100%',
            height: 'auto',
        },
        [`:host > :not(.${CODE})`]: {
            placeSelf: 'center',
            width: varDefault.tosiQrLogoSize('0'),
            height: 'auto',
            aspectRatio: '1',
            objectFit: 'contain',
            boxSizing: 'border-box',
        },
        ':host .light': { fill: varDefault.tosiQrLight('#fff') },
        ':host .dark': { fill: varDefault.tosiQrDark('#000') },
        ':host .finder': {
            fill: varDefault.tosiQrFinder(varDefault.tosiQrDark('#000')),
        },
    };
    content = null;
    // What the drawn code was made from, so a render that changes nothing redraws nothing.
    #drawn = '';
    #code = null;
    // A logo put in after the code was drawn needs the code redrawn around it.
    #children = new MutationObserver(() => this.queueRender());
    connectedCallback() {
        super.connectedCallback();
        this.#children.observe(this, { childList: true });
    }
    disconnectedCallback() {
        this.#children.disconnect();
        super.disconnectedCallback();
    }
    // The children that aren't the code: what goes in the middle.
    get #logoShown() {
        return [...this.children].some((child) => child !== this.#code);
    }
    render() {
        super.render();
        this.setAttribute('role', 'img');
        this.setAttribute('aria-label', this.label || localizeAt(this, 'QR code'));
        const logo = this.#logoShown ? this.logo : 0;
        const key = JSON.stringify([
            this.value,
            this.errorCorrection,
            this.quiet,
            logo,
        ]);
        if (key === this.#drawn)
            return;
        this.#drawn = key;
        if (!this.#code) {
            this.#code = document.createElement('span');
            this.#code.className = CODE;
        }
        if (this.firstElementChild !== this.#code)
            this.prepend(this.#code);
        this.#code.replaceChildren();
        this.style.removeProperty('--tosi-qr-logo-size');
        if (!this.value)
            return;
        try {
            // our own markup: the text becomes modules, never markup
            this.#code.innerHTML = qrSvg(this.value, {
                errorCorrection: this.errorCorrection || undefined,
                quiet: this.quiet,
                logo: logo || undefined,
            });
        }
        catch (error) {
            console.error(`<tosi-qr>: ${error.message}`);
            return;
        }
        const area = this.#code.querySelector('.logo-area');
        if (area) {
            // a module in from the cleared square's edges, as a share of the whole width
            const width = Number(area.getAttribute('width'));
            const total = Number(this.#code.querySelector('svg').getAttribute('viewBox').split(' ')[2]);
            const inset = width > 2 ? 2 : 0;
            this.style.setProperty('--tosi-qr-logo-size', `${(((width - inset) / total) * 100).toFixed(3)}%`);
        }
    }
}
export const tosiQr = TosiQr.elementCreator();
