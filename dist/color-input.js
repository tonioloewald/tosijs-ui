/*#

# color input field

This is a color input field that supports opacity

```js
const colorInput = preview.querySelector('tosi-color')
const circle = preview.querySelector('div')

colorInput.addEventListener('change', () => {
  circle.style.background = colorInput.value
})
```
```html
<tosi-color value="red"></tosi-color>
<div
  style="
    width: 200px;
    height: 200px;
    background: red;
    border-radius: 100px;
  "
></div>
```


<tosi-css-var-editor element-selector="tosi-color"></tosi-css-var-editor>
*/
/*{ "parent": "Form Components", "description": "<tosi-color> is a colour input that also edits opacity, so it can produce translucent colours that the native colour picker cannot." }*/
import { Component, elements, Color, vars, } from 'tosijs';
import { accessibleName, keepNamed, setAttr, titleOf } from './a11y.js';
const { input } = elements;
const defaultColor = Color.fromCss('#8888');
class ColorInput extends Component {
    static preferredTagName = 'tosi-color';
    value = defaultColor.rgba;
    color = defaultColor;
    static shadowStyleSpec = {
        ':host': {
            _gap: 8,
            _swatchSize: 32,
            _cssWidth: 72,
            _alphaWidth: 72,
            display: 'inline-flex',
            gap: vars.gap,
            alignItems: 'center',
        },
        ':host input[type="color"]': {
            border: 0,
            width: vars.swatchSize,
            height: vars.swatchSize,
            background: 'transparent',
        },
        ':host::part(alpha)': {
            width: vars.alphaWidth,
        },
        ':host::part(css)': {
            width: vars.cssWidth,
            fontFamily: 'monospace',
        },
    };
    content = [
        input({ title: 'base color', type: 'color', part: 'rgb' }),
        input({
            type: 'range',
            title: 'opacity',
            part: 'alpha',
            min: 0,
            max: 1,
            step: 0.05,
        }),
        input({ title: 'css color spec', part: 'css' }),
    ];
    update = (event) => {
        const { rgb, alpha, css } = this.parts;
        if (event.type === 'input') {
            this.color = Color.fromCss(rgb.value);
            this.color.a = Number(alpha.value);
            css.value = this.color.html;
        }
        else {
            this.color = Color.fromCss(css.value);
            rgb.value = this.color.html.substring(0, 7);
            alpha.value = String(this.color.a);
        }
        rgb.style.opacity = String(this.color.a);
        this.value = this.color.rgba;
    };
    connectedCallback() {
        super.connectedCallback();
        const { rgb, alpha, css } = this.parts;
        rgb.addEventListener('input', this.update);
        alpha.addEventListener('input', this.update);
        css.addEventListener('change', this.update);
        keepNamed(this, this.#nameParts);
    }
    // Three controls for one colour: each says which colour, and which part of it.
    #nameParts = () => {
        const { rgb, alpha, css } = this.parts;
        const name = accessibleName(this);
        for (const control of [rgb, alpha, css]) {
            const part = titleOf(control);
            setAttr(control, 'aria-label', name ? `${name}, ${part}` : part);
        }
    };
    render() {
        const { rgb, alpha, css } = this.parts;
        this.#nameParts();
        this.color = Color.fromCss(this.value);
        const rgba = this.color.rgba;
        const alphaStr = String(this.color.a);
        // Idempotent: only WRITE an input whose value doesn't already represent this
        // colour. Compare the PARSED colour, not the string — `#rrggbb` and `rgba(...)`
        // are the same colour, so a string compare (or a blind write) would clobber the
        // caret / selection and re-round-trip the user's format on the field they're
        // editing, every render. Skipping provably-redundant work is right; a `valueChanged`
        // timing flag to decide it was the fragile part (broke under tosijs 1.7.7).
        const sameColor = (v) => {
            try {
                return Color.fromCss(v).rgba === rgba;
            }
            catch {
                return false;
            }
        };
        if (!sameColor(rgb.value))
            rgb.value = this.color.html.substring(0, 7);
        if (rgb.style.opacity !== alphaStr)
            rgb.style.opacity = alphaStr;
        if (alpha.value !== alphaStr)
            alpha.value = alphaStr;
        if (!sameColor(css.value))
            css.value = this.color.html;
    }
}
export const colorInput = ColorInput.elementCreator();
