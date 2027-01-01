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

## Behaviour

- **Name it, and its slides:** `aria-label` on the carousel, and on each slide. A slide without
  one is read as "1 out of 8".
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
