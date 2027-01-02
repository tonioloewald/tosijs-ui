# carousel

```html
<tosi-carousel arrows dots max-visible-items=2 auto=2 snap-duration=0.5 loop>
  <tosi-icon icon="tosiFavicon" class="thing"></tosi-icon>
  <tosi-icon icon="tosi" class="thing"></tosi-icon>
  <tosi-icon icon="tosiUi" class="thing"></tosi-icon>
  <tosi-icon icon="tosiPlatform" class="thing"></tosi-icon>
  <tosi-icon icon="tosiXr" class="thing"></tosi-icon>
  <tosi-icon icon="blueprint" class="thing"></tosi-icon>
  <tosi-icon icon="cmy" class="thing"></tosi-icon>
  <tosi-icon icon="rgb" class="thing"></tosi-icon>
</tosi-carousel>
```
```css
.thing {
  --tosi-icon-size: 160px;
  height: 160px;
  margin: 30px 0 70px;
  position: relative;
}

.thing::after {
  content: attr(icon);
  color: white;
  position: absolute;
  bottom: -50px;
  left: 50%;
  padding: 5px 15px;
  transform: translateX(-50%);
  filter: drop-shadow(0 1px 1px #0008);
  background: #0004;
  border-radius: 5px;
}

.preview tosi-carousel {
  background: #8883;
  margin: 10px;
  border-radius: 10px;
}
```

This is a minimalist carousel component that supports the usual stuff.

## Attributes

- `arrows` (boolean, false by default) shows/hides the arrow paging controls
- `dots` (boolean, false by default) shows/hides the dot progress indicators
- `max-visible-items` (number, 1 by default) determines how many items are shown at once.
- `snap-duration` (number, 0.25 [seconds] by default) determines the time taken to move to a slide that was
  chosen with a button, a dot, or a key, or by `auto`.
- `snap-delay` has no effect since 1.22.3: the browser settles a swipe, as part of it.
- `loop` (boolean, false by default) causes next/previous buttons to loop
- `auto` (number, 0 [seconds] by default) if > 0, automatically advances after that many seconds (always loops!)
- `inert-others` (boolean, false by default) leaves only the page on show in reach: Tab, a screen reader, and the
  browser's own search skip the rest. For a tour, or anything else where each slide is a step.

## Value

`value` is the page it is on, from 0, and `change` says it is on another: a swipe's once it has
settled, a button's, a key's, or `auto`'s as it sets off. So it binds as an `<input>` does.
`event.target` tells it from the `change` of a field in one of the slides.

```js
import { tosiCarousel } from 'tosijs-ui'
import { elements, tosi } from 'tosijs'

const { button, div, h3, p } = elements
const { tour } = tosi({ tour: { page: 0, done: false } })

const steps = [
  ['Gather', 'Everything on the table.'],
  ['Mix', 'The dry things first.'],
  ['Bake', 'Forty minutes, or until golden.'],
]
const last = steps.length - 1

preview.append(
  div(
    { class: 'tour', hidden: tour.done },
    tosiCarousel(
      { dots: true, inertOthers: true, bindValue: tour.page, ariaLabel: 'How it works' },
      ...steps.map(([title, text]) => div(h3(title), p(text)))
    ),
    button({
      class: 'next',
      bind: {
        value: tour.page,
        binding: (next, page) => {
          next.textContent = page < last ? 'Next' : 'Done'
        },
      },
      onClick() {
        if (tour.page.value < last) tour.page.value += 1
        else tour.done.value = true
      },
    })
  )
)
```
```css
.tour {
  width: 280px;
  margin: 20px auto;
  padding: 10px;
  text-align: center;
  border-radius: 10px;
  background: #8882;
}
.tour[hidden] {
  display: none;
}
```
```test
const carousel = preview.querySelector('tosi-carousel')
const next = preview.querySelector('.next')
const settled = () => new Promise((resolve) => setTimeout(resolve, 100))

test('Next follows the page, and the page follows Next', async () => {
  await carousel.whenHydrated
  await settled()
  expect(next.textContent).toBe('Next')
  expect([...carousel.children].map((slide) => slide.inert)).toEqual([false, true, true])
  next.click()
  await settled()
  expect(carousel.value).toBe(1)
  expect([...carousel.children].map((slide) => slide.inert)).toEqual([true, false, true])
  carousel.value = 2
  await settled()
  expect(next.textContent).toBe('Done')
  carousel.value = 0
})
```

## Behaviour

- **Name it, and its slides:** `aria-label` on the carousel, and on each slide. A slide without
  one is read as "1 out of 8". The names of its buttons and dots are translated, if your
  localization table has them.
- **`auto` holds still while someone is looking:** while a mouse hovers over it or a finger is
  on it, while keyboard focus is inside it, and always when the reader asks for reduced motion
  (`prefers-reduced-motion: reduce`, which also makes paging jump instead of animating). A swipe
  or a chosen slide restarts the countdown. A touch is not a hover: it ends when the finger lifts.
- **The dots are tappable:** each draws a `--carousel-dot-size` dot (8px) but answers taps across
  its whole slot and `--carousel-dot-hit-size` (44px) tall, so a tap that just misses a dot
  doesn't open the slide underneath. Dots sit 24px apart (`--carousel-dot-spacing`, 16px), the
  spacing WCAG 2.5.8 asks of a target smaller than 24px.
- **A swipe is the browser's own,** and stops at the next page. It can begin on an arrow, and a finger
  stops the carousel in the middle of a move and takes it from there.
- **The keyboard:** ← and → do what the arrow buttons do, from any of the carousel's controls or from
  the slides, which take focus. They stop at either end unless it loops.
- **Right to left,** the first slide is on the right, and the buttons and keys change sides with it.
- **Resizing keeps the current slide in place** (rotation, a window resize) instead of leaving
  it partway into the next one.

In Arabic, Hebrew, and other languages that run from right to left, nothing needs setting: it
follows the page's direction, or that of anything around it.

```html
<tosi-carousel dir="rtl" arrows dots auto="3" loop>
  <div class="rtl-slide" style="background: #2a6">واحد</div>
  <div class="rtl-slide" style="background: #26a">اثنان</div>
  <div class="rtl-slide" style="background: #a26">ثلاثة</div>
  <div class="rtl-slide" style="background: #62a">أربعة</div>
</tosi-carousel>
```
```css
tosi-carousel[dir='rtl']::part(back),
tosi-carousel[dir='rtl']::part(forward) {
  color: white;
}

.rtl-slide {
  display: grid;
  place-content: center;
  width: 100%;
  height: 140px;
  color: white;
  font-size: 40px;
}
```

<tosi-css-var-editor element-selector="tosi-carousel"></tosi-css-var-editor>
