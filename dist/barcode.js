/*#
# barcode

`<tosi-barcode>` draws its `value` as a Code 128 barcode, in SVG. It takes printable ASCII, and
packs runs of digits two to a bar pattern, so a long number stays short: a Finnish bank barcode
(*pankkiviivakoodi*) is 54 digits.

```html
<tosi-barcode value="458101710000001220004829900000000559582243294671120131"></tosi-barcode>
<tosi-barcode value="Hello, World! 123456"></tosi-barcode>
<div class="tall">
  <tosi-barcode vertical value="458101710000001220004829900000000559582243294671120131"></tosi-barcode>
</div>
```
```css
.preview {
  display: grid;
  gap: 20px;
  padding: 20px;
}
.preview tosi-barcode {
  max-width: 30em;
}
.preview .tall {
  height: 16em;
}
```
```test
test('draws the bars as an image, crisp and stretched to its box', () => {
  const [bank, text, tall] = preview.querySelectorAll('tosi-barcode')
  // 332 modules for the bank barcode, and 10 of quiet zone on each side
  expect(bank.querySelector('svg').getAttribute('viewBox')).toBe('0 0 352 53')
  expect(text.getAttribute('role')).toBe('img')
  expect(tall.querySelector('svg').getAttribute('viewBox')).toBe('0 0 53 352')
})
```

| attribute | |
|---|---|
| `value` | the text to encode: printable ASCII, space to `~` |
| `vertical` | turn it a quarter, the bars running across, to fill a phone held upright |
| `quiet` | modules of space on each side (default 10, the least Code 128 asks for) |
| `label` | what a screen reader says (default "Barcode", localized) |

It stretches to the box you give it (as wide as its container by default; give a `vertical` one
a height), dark on light: `--tosi-barcode-dark` (`#000`) and `--tosi-barcode-light` (`#fff`).
Text it can't encode (outside printable ASCII) logs an error and draws nothing.

## Without a DOM

`tosijs-ui/barcode-svg` draws the same bars where there is no DOM, for a PDF or a server:

```js:static
import { barcodeSvg, code128Modules, barRuns } from 'tosijs-ui/barcode-svg'

barcodeSvg('1234', { vertical: false, quiet: 10, depth: 0.15 }) // an <svg> string
code128Modules('1234') // '1101001110010110011100…', 1 a bar, 0 a space
barRuns(code128Modules('1234'), 10) // the bars as [start, width]
```

Its tests read the bars back with ZXing, and check the Finnish bank barcode guide's test invoices
against the check symbols it prints. Set A (control characters) and GS1-128's FNC codes aren't
supported.
*/
/*{ "headTitle": "<tosi-barcode> Code 128 barcodes in SVG — tosijs-ui", "parent": "Components", "description": "<tosi-barcode> draws text as a Code 128 barcode in SVG, packing digits two to a symbol, and tosijs-ui/barcode-svg draws the same bars without a DOM." }*/
import { varDefault, withAttributes } from 'tosijs';
import { barcodeSvg } from './barcode-svg.js';
import { localizeAt } from './locale-scope.js';
export class TosiBarcode extends withAttributes({
    vertical: false,
    quiet: 10,
    label: '',
}) {
    // the text to encode: Component's value property, which tosijs also reads from the attribute
    value = '';
    static preferredTagName = 'tosi-barcode';
    static lightStyleSpec = {
        ':host': { display: 'block', lineHeight: '0' },
        ':host > svg': { display: 'block', width: '100%', height: 'auto' },
        ':host([vertical])': { height: '100%', width: 'fit-content' },
        ':host([vertical]) > svg': { width: 'auto', height: '100%' },
        ':host .light': { fill: varDefault.tosiBarcodeLight('#fff') },
        ':host .dark': { fill: varDefault.tosiBarcodeDark('#000') },
    };
    content = null;
    // What the drawn bars were made from, so a render that changes nothing redraws nothing.
    #drawn = '';
    render() {
        super.render();
        this.setAttribute('role', 'img');
        this.setAttribute('aria-label', this.label || localizeAt(this, 'Barcode'));
        const key = JSON.stringify([this.value, this.vertical, this.quiet]);
        if (key === this.#drawn)
            return;
        this.#drawn = key;
        if (!this.value) {
            this.replaceChildren();
            return;
        }
        try {
            // our own markup: the text becomes bars, never markup
            this.innerHTML = barcodeSvg(this.value, {
                vertical: this.vertical,
                quiet: this.quiet,
            });
        }
        catch (error) {
            this.replaceChildren();
            console.error(`<tosi-barcode>: ${error.message}`);
        }
    }
}
export const tosiBarcode = TosiBarcode.elementCreator();
