/*#
# rating

`TosiRating` / `<tosi-rating>` provides a drop-in replacement for an `<input>`
that renders a rating using icons.

```js
import { tosiRating } from 'tosijs-ui'
preview.append(
  tosiRating({ value: 3.4 }),
  tosiRating({ min: 0, value: 3.4, step: 0.5, hollow: true }),
  tosiRating({ value: 3.4, ratingFill: 'deepskyblue', ratingStroke: 'deepskyblue' }),
  tosiRating({ value: 3.1, max: 10, ratingFill: 'hotpink', ratingStroke: 'hotpink', icon: 'heart', iconSize: 32 }),
  tosiRating({ class: 'color', value: 3.1, max: 5, icon: 'tosiPlatform', iconSize: 32 }),
)
```
```test
const rating = preview.querySelector('tosi-rating')
test('rating renders', () => {
  expect(rating).toBeTruthy()
  expect(rating.tagName.toLowerCase()).toBe('tosi-rating')
})
test('rating has correct value', () => {
  expect(rating.value).toBe(3.4)
})
test('rating has correct max', () => {
  expect(rating.max).toBe(5)
})
```
```css
.preview {
  display: flex;
  flex-direction: column;
}

.preview .color::part(empty) {
  filter: grayscale(1);
  opacity: 0.25;
}
```

## Attributes

- `icon-size` (24 by default) determines the height of the control and along with `max` its width
- `max` maximum rating
- `min` (1 by default) can be 0 or 1 (allowing ratings of 0 to max or 1 to max)
- `step` (0.5 by default) granularity of rating
- `icon` ('star' by default) determines the icon used
- `rating-stroke` (#e81 by default) is the stroke of the filled (active) icons
- `rating-fill` (#f91 by default) is the fill of the filled (active) icons
- `empty-stroke` (#ccc by default) is the stroke of the empty icons
- `empty-fill` (#ccc by default) is the fill of the empty icons (ignored when `hollow`)
- `readonly` (false by default) prevents the user from changing the rating
- `hollow` (false by default) makes the empty rating icons hollow (outline only).
- `required` (false by default) marks the field as required for form validation
- `name` the form field name (for formAssociated support)

## Form Integration

`<tosi-rating>` is form-associated, meaning it works directly in native `<form>` elements:

```html
<form>
  <tosi-rating name="rating" required></tosi-rating>
  <button type="submit">Submit</button>
</form>
```

## Keyboard

A rating is a slider to a screen reader: "Service, 3 out of 5". Name it as you would an
`<input>`: with a `<label>`, `aria-label` or `title`. Otherwise it is just "Rating". A
`readonly` one is a picture with the same words, and Tab skips it.

The up (or right) key increases the rating, down (or left) decreases it, and Home and End go to
the lowest and the highest. This is the same
as the behavior of `<input type="number">`, [Shoelace's rating widget](https://shoelace.style/components/rating/),
and (in my opinion) common sense, but  not like [MUI's rating widget](https://mui.com/material-ui/react-rating/).
*/
/*{ "headTitle": "<tosi-rating> star rating input — tosijs-ui", "parent": "Form Components", "description": "<tosi-rating> is a form-associated rating input drawn with icons, with half steps, custom icons and sizes, that behaves like an <input>." }*/
import { elements, withAttributes } from 'tosijs';
import { icons } from './icon-core.js';
import { chainDuration, chainTransition } from './theme-chain.js';
import { DELEGATES_FOCUS, accessibleName, keepNamed, setAttr } from './a11y.js';
import { isDisabled, markupValue } from './form-control.js';
import { localizeAt } from './locale-scope.js';
// The default icon, drawn by name.
import './icons/star.js';
const { span } = elements;
export class TosiRating extends withAttributes({
    max: 5,
    min: 1,
    icon: 'star',
    step: 1,
    ratingStroke: '#e81',
    ratingFill: '#f91',
    emptyStroke: '#ccc',
    emptyFill: '#ccc',
    readonly: false,
    disabled: false,
    iconSize: 24,
    hollow: false,
    required: false,
    name: '',
}) {
    static preferredTagName = 'tosi-rating';
    static formAssociated = true;
    value = '';
    // Form-associated lifecycle callbacks
    formDisabledCallback() {
        this.queueRender();
    }
    formResetCallback() {
        this.value = markupValue(this);
    }
    /** Nothing to rate: `readonly` is its author's, and disabled its form's too. */
    get #still() {
        return this.readonly || isDisabled(this);
    }
    static shadowStyleSpec = {
        // Safari doesn't carry it from the host into the shadow DOM.
        ':host, :host > *': { touchAction: 'manipulation' },
        ':host': {
            display: 'inline-block',
            position: 'relative',
            width: 'fit-content',
        },
        ':host::part(container)': {
            position: 'relative',
            display: 'inline-block',
        },
        ':host::part(empty), :host::part(filled)': {
            height: '100%',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
        },
        ':host::part(empty)': {
            pointerEvents: 'none',
        },
        ':host::part(filled)': {
            position: 'absolute',
            left: 0,
            transition: chainTransition(['width'], 0.15),
        },
        ':host svg': {
            transform: 'scale(0.9)',
            pointerEvents: 'all !important',
            transition: `${chainDuration(0.25)} ease-in-out`,
        },
        '@media (hover: hover)': {
            ':host svg:hover': {
                transform: 'scale(1)',
            },
        },
        ':host svg:active': {
            transform: 'scale(1.1)',
        },
    };
    content = () => span({ part: 'container' }, span({ part: 'empty' }), span({ part: 'filled' }));
    displayValue(value) {
        const { empty, filled } = this.parts;
        // A <tosi-field> hands its control the value as text.
        const numValue = Number(value) || 0;
        const roundedValue = Math.round(numValue / this.step) * this.step;
        filled.style.width = (roundedValue / this.max) * empty.offsetWidth + 'px';
    }
    update = (event) => {
        if (this.#still)
            return;
        const { empty } = this.parts;
        const x = event instanceof MouseEvent
            ? event.pageX - empty.getBoundingClientRect().x
            : 0;
        const value = Math.min(Math.max(this.min, Math.round(((x / empty.offsetWidth) * this.max) / this.step + this.step * 0.5) * this.step), this.max);
        if (event.type === 'click') {
            this.value = value;
        }
        else if (event.type === 'mousemove') {
            this.displayValue(value);
        }
        else {
            this.displayValue(this.value || 0);
        }
    };
    handleKey = (event) => {
        if (this.#still)
            return;
        let value = this.value === '' ? NaN : Number(this.value);
        if (isNaN(value)) {
            value = Math.round((this.min + this.max) * 0.5 * this.step) * this.step;
        }
        let blockEvent = false;
        switch (event.key) {
            case 'Home':
                value = this.min;
                blockEvent = true;
                break;
            case 'End':
                value = this.max;
                blockEvent = true;
                break;
            case 'ArrowUp':
            case 'ArrowRight':
                value += this.step;
                blockEvent = true;
                break;
            case 'ArrowDown':
            case 'ArrowLeft':
                value -= this.step;
                blockEvent = true;
                break;
        }
        if (blockEvent) {
            this.value = Math.max(Math.min(value, this.max), this.min);
            event.stopPropagation();
            event.preventDefault();
        }
    };
    attachShadow(init) {
        return super.attachShadow({ ...init, ...DELEGATES_FOCUS });
    }
    connectedCallback() {
        super.connectedCallback();
        const { container } = this.parts;
        container.addEventListener('mousemove', this.update, true);
        container.addEventListener('mouseleave', this.update);
        container.addEventListener('blur', this.update);
        container.addEventListener('click', this.update);
        container.addEventListener('keydown', this.handleKey);
        keepNamed(this, this.#speak);
    }
    /*
    The slider is the element that takes the focus. The role was on the host, whose focus is on
    the box inside it, so landing on a rating said nothing; and a name built from the value
    replaced whatever the page called it.
    */
    #speak = () => {
        const { container } = this.parts;
        const rated = this.value !== '' && this.value != null;
        const name = accessibleName(this) || localizeAt(this, 'Rating');
        const said = rated
            ? localizeAt(this, '{value} out of {max}', {
                value: this.value,
                max: this.max,
            })
            : localizeAt(this, 'No rating');
        const still = this.#still;
        container.setAttribute('role', still ? 'img' : 'slider');
        container.setAttribute('aria-label', still ? `${name}: ${said}` : name);
        const slider = {
            'aria-valuemin': String(this.min),
            'aria-valuemax': String(this.max),
            // Required, so an empty rating is at its lowest, and `valuetext` says it is empty.
            'aria-valuenow': String(rated ? this.value : this.min),
            'aria-valuetext': said,
        };
        for (const [attribute, value] of Object.entries(slider))
            setAttr(container, attribute, still ? null : value);
    };
    #drawn = '';
    render() {
        super.render();
        const height = this.iconSize + 'px';
        this.style.setProperty('--tosi-icon-size', height);
        const { container, empty, filled } = this.parts;
        this.#speak();
        // A picture of a rating is nothing to tab to.
        if (this.#still)
            container.removeAttribute('tabindex');
        else
            container.tabIndex = 0;
        // Icons are single fill+stroke SVGs now: empty stars are gray (outlined when
        // `hollow`, solid otherwise), active stars are solid. Colors cascade to the
        // SVGs via these CSS variables.
        empty.style.setProperty('--tosi-icon-fill', this.hollow ? 'none' : this.emptyFill);
        empty.style.setProperty('--tosi-icon-stroke', this.emptyStroke);
        filled.style.setProperty('--tosi-icon-fill', this.ratingFill);
        filled.style.setProperty('--tosi-icon-stroke', this.ratingStroke);
        const { icon, max } = this;
        if (this.#drawn !== `${icon} ${max}`) {
            this.#drawn = `${icon} ${max}`;
            for (const row of [empty, filled])
                row.replaceChildren(...Array.from({ length: max }, () => icons[icon]()));
        }
        this.displayValue(this.value);
    }
}
export const tosiRating = TosiRating.elementCreator();
