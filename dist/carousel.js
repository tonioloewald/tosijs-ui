/*#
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

test('it starts on its first page, and only that is in reach', async () => {
  await carousel.whenHydrated
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(carousel.value).toBe(0)
  expect(next.textContent).toBe('Next')
  expect([...carousel.children].map((slide) => slide.inert)).toEqual([false, true, true])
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
*/
/*{ "parent": "Components", "description": "A minimal carousel with optional arrows and dots, several items per page, looping, and auto-advance that holds still while someone is looking." }*/
import { elements, varDefault, vars, withAttributes, } from 'tosijs';
import { chevronLeft as chevronLeftIcon } from './icons/chevronLeft.js';
import { chevronRight as chevronRightIcon } from './icons/chevronRight.js';
import { prefersReducedMotion } from './reduced-motion.js';
import { keepNamed, nameIfUnnamed, setAttr } from './a11y.js';
import { localizeAt } from './locale-scope.js';
import { textWash } from './theme-chain.js';
const { button, slot, div } = elements;
// How far a finger goes before it is a swipe and not a tap, in px, and how fast a flick is, in px/ms.
const SWIPE_SLOP = 8;
const FLICK_SPEED = 0.3;
// A `touch-action` for where a swipe is ours (see handleSwipe). Up and down is still the page's.
const OURS = 'pan-y pinch-zoom';
export class TosiCarousel extends withAttributes({
    dots: false,
    arrows: false,
    maxVisibleItems: 1,
    snapDuration: 0.25,
    snapDelay: 0.1,
    loop: false,
    auto: 0,
    inertOthers: false,
}) {
    static preferredTagName = 'tosi-carousel';
    lastAutoAdvance = Date.now();
    interval;
    hovered = false;
    focusedVisibly = false;
    touched = false;
    resizeObserver;
    /*
    `auto` holds still while someone is looking at it (#204): under a mouse hover, while keyboard
    focus is inside it, and always under `prefers-reduced-motion: reduce`. A swipe already
    restarts the countdown (every scroll resets `lastAutoAdvance`), so a slide someone just chose
    stays up for a full `auto` interval.
    */
    get autoPaused() {
        return (this.hovered ||
            this.touched ||
            this.focusedVisibly ||
            prefersReducedMotion());
    }
    autoAdvance = () => {
        if (this.auto <= 0)
            return;
        if (this.autoPaused) {
            this.lastAutoAdvance = Date.now();
            return;
        }
        if (this.auto > 0 && this.auto * 1000 < Date.now() - this.lastAutoAdvance) {
            this.forward();
        }
    };
    // Mouse only. A phone's tap also sends pointerenter (and focus), and nothing ever sends the
    // matching leave, so treating a touch as "hover" would stop the carousel for good.
    handlePointerEnter = (event) => {
        if (event.pointerType === 'mouse')
            this.hovered = true;
    };
    handlePointerLeave = (event) => {
        if (event.pointerType === 'mouse')
            this.hovered = false;
    };
    // A finger on it is looking, until it lifts. On what was touched, which hears of it even if the
    // slide is gone by then.
    handleTouch = (event) => {
        this.touched = true;
        const lifted = () => {
            this.touched = false;
            this.lastAutoAdvance = Date.now();
            this.#settle();
        };
        for (const type of ['touchend', 'touchcancel'])
            event.target.addEventListener(type, lifted, { once: true });
    };
    // Keyboard focus only (`:focus-visible`), for the same reason: a tap focuses too.
    handleFocusIn = (event) => {
        const target = event.composedPath()[0];
        this.focusedVisibly = target?.matches?.(':focus-visible') === true;
    };
    handleFocusOut = (event) => {
        const next = event.relatedTarget;
        if (!next || !this.contains(next))
            this.focusedVisibly = false;
    };
    // A resize (rotation, a window drag) changes the slide width, so re-seat the current page
    // without animating; otherwise it rests partway into the next slide until it next moves.
    realign = () => {
        if (!this.hydrated)
            return;
        const { scroller } = this.parts;
        this.#endMove();
        this.#width = scroller.offsetWidth;
        this.#scrolled = this.page * this.#width;
    };
    // The width it was last seated at.
    #width;
    // How far the strip is from its first slide. Right to left, `scrollLeft` runs from 0 down (#5849).
    get #rightToLeft() {
        return getComputedStyle(this.parts.scroller).direction === 'rtl';
    }
    get #scrolled() {
        return Math.abs(this.parts.scroller.scrollLeft);
    }
    set #scrolled(distance) {
        this.parts.scroller.scrollLeft = this.#rightToLeft ? -distance : distance;
    }
    _page = 0;
    get page() {
        return this._page;
    }
    set page(p) {
        this.#wanted = undefined;
        this.#turnTo(p);
    }
    #turnTo(p) {
        const { scroller } = this.parts;
        if (this.lastPage <= 0) {
            p = 0;
        }
        else {
            p = Math.max(0, Math.min(this.lastPage, p));
            p = isNaN(p) ? 0 : p;
        }
        if (this._page !== p) {
            this._page = isNaN(p) ? 0 : p;
            this.animateScroll(this._page * scroller.offsetWidth);
        }
        this.#stopAtEnds();
        this.#announce();
    }
    /**
     * The page it is on, from 0, as an `<input>` has a value: set it to go there, bind it with
     * `bindValue`, and `change` says it is on another.
     */
    get value() {
        return this.#shown ? this.page : (this.#wanted ?? this.page);
    }
    set value(value) {
        const page = Math.max(0, Math.round(Number(value)) || 0);
        this.#wanted = this.#shown && page <= this.lastPage ? undefined : page;
        if (this.#shown)
            this.#turnTo(page);
        else if (this.hydrated)
            this.queueRender();
    }
    // Asked for before there was such a page: it goes there once there is, unless the reader has turned
    // the page by then.
    #wanted;
    // Until it has been seen, a page that is set is where it starts (`render` goes there), and not a
    // change: a binding's comes a moment late, when the strip may have no length to scroll yet.
    #shown = false;
    // What `change` last spoke of.
    #announced = 0;
    #announce() {
        if (this._page === this.#announced)
            return;
        this.#announced = this._page;
        this.dispatchEvent(new Event('change'));
    }
    // A swipe has changed the page when the strip is still, and no finger is on it. By the clock:
    // `scrollend` is too new in Safari.
    #settling;
    #settle() {
        clearTimeout(this.#settling);
        if (this._page === this.#announced)
            return;
        this.#settling = setTimeout(() => {
            if (this.touched)
                return;
            this.#wanted = undefined;
            this.#announce();
        }, 100);
    }
    #seat() {
        if (this.#wanted === undefined)
            return;
        this._page = this.#announced = Math.min(this.#wanted, this.lastPage);
        if (this.#wanted <= this.lastPage)
            this.#wanted = undefined;
        this.realign();
    }
    // With `inert-others`, the page on show is all there is to reach. A slide its author made
    // inert stays so.
    #inert = new Set();
    #keepReach() {
        const away = this.inertOthers
            ? this.visibleItems.filter((_, index) => Math.floor(index / this.maxVisibleItems) !== this.page)
            : [];
        for (const item of this.#inert) {
            if (away.includes(item))
                continue;
            item.inert = false;
            this.#inert.delete(item);
        }
        let left = false;
        for (const item of away) {
            if (item.inert)
                continue;
            left ||= item.matches(':focus-within');
            item.inert = true;
            this.#inert.add(item);
        }
        // Its Next button went with the slide it was on: the keys, and a screen reader, go on here.
        if (left)
            this.#focusStrip();
    }
    #stopAtEnds() {
        const { back, forward } = this.parts;
        const only = this.lastPage <= 0;
        const held = this.shadowRoot?.activeElement;
        back.disabled = only || (this.page <= 0 && !this.loop);
        forward.disabled = only || (this.page >= this.lastPage && !this.loop);
        // Pressed until there was no further to go: a disabled button hears no keys.
        if (held?.disabled)
            this.#focusStrip();
    }
    get visibleItems() {
        return [...this.children].filter((element) => getComputedStyle(element).display !== 'none');
    }
    get lastPage() {
        return Math.max(Math.ceil(this.visibleItems.length / (this.maxVisibleItems || 1)) - 1, 0);
    }
    static shadowStyleSpec = {
        ':host': {
            _carouselIconSize: 24,
            _carouselButtonColor: textWash(27),
            _carouselButtonHoverColor: textWash(40),
            _carouselButtonActiveColor: textWash(80),
            // `--carouse-button-width`, as it was spelled until 1.22.3, still sets it.
            _carouselButtonWidth: varDefault.carouseButtonWidth('48px'),
            _carouselDotCurrentColor: textWash(53),
            _carouselDotSize: 8,
            /*
            16px of spacing puts the dots 24px apart: WCAG 2.5.8 takes a target under 24px as long
            as a 24px circle on each one touches no neighbour, and at 16px apart they overlapped
            (#3573).
            */
            _carouselDotSpacing: 16,
            // The tappable area around each dot; the dot itself stays --carousel-dot-size (#204).
            _carouselDotHitSize: 44,
            _carouselProgressPadding: 12,
            _carouselDotTransition: '0.125s ease-in-out',
            display: 'flex',
            flexDirection: 'column',
            position: 'relative',
        },
        ':host:focus': {
            outline: 'none',
            boxShadow: 'none',
        },
        ':host svg': {
            height: vars.carouselIconSize,
        },
        ':host button': {
            outline: 'none',
            border: 'none',
            boxShadow: 'none',
            background: 'transparent',
            color: vars.carouselButtonColor,
            padding: 0,
            // Two quick taps are two pages, not a double-tap that zooms the page.
            touchAction: 'manipulation',
        },
        ':host::part(back), :host::part(forward)': {
            position: 'absolute',
            top: 0,
            bottom: 0,
            width: vars.carouselButtonWidth,
            zIndex: 2,
            touchAction: OURS,
        },
        ':host::part(back)': {
            insetInlineStart: 0,
        },
        ':host::part(forward)': {
            insetInlineEnd: 0,
        },
        // Each arrow points the way it goes. Not `transform`: an icon may have one of its own.
        ':host button:dir(rtl) svg': {
            scale: '-1 1',
        },
        ':host button:disabled': {
            opacity: 0.5,
            pointerEvents: 'none',
        },
        // A phone's tap leaves the button under :hover until the next one, looking pointed at.
        '@media (hover: hover)': {
            ':host button:hover': {
                color: vars.carouselButtonHoverColor,
            },
            ':host .dot:not(.current):hover::before': {
                background: vars.carouselButtonHoverColor,
                height: vars.carouselDotSize150,
                width: vars.carouselDotSize150,
            },
        },
        ':host button:active': {
            color: vars.carouselButtonActiveColor,
        },
        ':host::part(pager)': {
            position: 'relative',
        },
        ':host::part(scroller)': {
            overflow: 'auto hidden',
            position: 'relative',
            scrollSnapType: 'x mandatory',
        },
        // One for each page, for the browser to settle a swipe on; a slide may be half a page.
        ':host::part(stops)': {
            position: 'absolute',
            top: 0,
            insetInlineStart: 0,
            height: 1,
            display: 'flex',
            pointerEvents: 'none',
        },
        ':host .stop': {
            flex: '1 1 0',
            scrollSnapAlign: 'start',
            scrollSnapStop: 'always',
        },
        ':host::part(grid)': {
            display: 'grid',
            justifyItems: 'center',
        },
        ':host *::-webkit-scrollbar, *::-webkit-scrollbar-thumb': {
            display: 'none',
        },
        /*
        Each dot is a button drawing a --carousel-dot-size dot (#204). Its hit area is the dot's
        whole PITCH across (dot + spacing, so the strip has no gaps and no two dots overlap) and
        --carousel-dot-hit-size (44px, a touch target) tall. A negative vertical margin gives the
        extra height back to the layout, so the strip is sized as before and the hit area reaches
        past it — over the slide, where an overlaid dot strip sits, which is exactly where a tap
        that just missed a dot used to open the slide instead.
    
        Not 44px across: the first cut did that, and with dots 16px apart each dot's hit area
        covered its neighbour's centre, so a tap dead on one dot selected the next.
        */
        ':host .dot': {
            position: 'relative',
            zIndex: 3,
            display: 'grid',
            placeItems: 'center',
            flex: `0 0 calc(${vars.carouselDotSize} + ${vars.carouselDotSpacing})`,
            width: `calc(${vars.carouselDotSize} + ${vars.carouselDotSpacing})`,
            height: vars.carouselDotHitSize,
            margin: `calc((${vars.carouselDotSize} - ${vars.carouselDotHitSize}) / 2) 0`,
            background: 'transparent',
        },
        // What is drawn in a dot is a wash of the text's colour, not of a button's, which is one already.
        ':host .dot, :host .dot:hover, :host .dot:active': {
            color: 'inherit',
        },
        ':host .dot::before': {
            content: '""',
            display: 'block',
            background: vars.carouselButtonColor,
            borderRadius: vars.carouselDotSize,
            height: vars.carouselDotSize,
            width: vars.carouselDotSize,
            transition: vars.carouselDotTransition,
        },
        ':host .dot:not(.current):active::before': {
            background: vars.carouselButtonActiveColor,
        },
        ':host .dot.current::before': {
            background: vars.carouselDotCurrentColor,
        },
        ':host::part(scroller):focus-visible': {
            outline: `2px solid ${vars.carouselButtonActiveColor}`,
            outlineOffset: '-2px',
        },
        ':host .dot:focus-visible::before': {
            boxShadow: `0 0 0 2px ${vars.carouselButtonActiveColor}`,
        },
        ':host::part(progress)': {
            display: 'flex',
            // the spacing is inside each dot's hit area (see .dot), so no gap between them
            gap: 0,
            justifyContent: 'center',
            padding: vars.carouselProgressPadding,
        },
    };
    easing = (t) => {
        return Math.sin(t * Math.PI * 0.5);
    };
    // Called as it scrolls, whoever is scrolling it.
    indicateCurrent = () => {
        this.snapPosition();
        const page = this.#nearest;
        [...this.parts.progress.children].forEach((dot, index) => {
            const current = Math.floor(index / this.maxVisibleItems) === page;
            dot.classList.toggle('current', current);
            setAttr(dot, 'aria-current', current ? 'true' : null);
        });
        this.#keepReach();
        this.lastAutoAdvance = Date.now();
    };
    // The page is the one nearest.
    snapPosition = () => {
        const { scroller } = this.parts;
        if (!scroller.offsetWidth)
            return; // not shown, and so nowhere
        // Resized since, and not seated again yet: where it is says nothing about the page.
        if (scroller.offsetWidth !== this.#width) {
            this.realign();
            return;
        }
        this._page = this.#nearest;
        this.#stopAtEnds();
        this.#settle();
    };
    // Rounded: a page is rarely a whole number of pixels wide.
    get #nearest() {
        const { offsetWidth } = this.parts.scroller;
        if (!offsetWidth)
            return this.page;
        return Math.min(Math.round(this.#scrolled / offsetWidth), this.lastPage);
    }
    // From any of the carousel's own controls. A slide's may have a use for the arrows themselves.
    handleKey = (event) => {
        const { key, altKey, ctrlKey, metaKey, shiftKey } = event;
        if (key !== 'ArrowLeft' && key !== 'ArrowRight')
            return;
        if (altKey || ctrlKey || metaKey || shiftKey)
            return;
        if (event.target.getRootNode() !== this.shadowRoot)
            return;
        event.preventDefault();
        const { back, forward } = this.parts;
        // What the arrow button on that side does, which at an end may be nothing (#5850).
        const onward = (key === 'ArrowRight') !== this.#rightToLeft;
        if (onward && !forward.disabled)
            this.forward();
        else if (!onward && !back.disabled)
            this.back();
    };
    // Safari gives a button that is clicked no focus, and the keys would go nowhere.
    keepKeys = () => {
        if (!this.shadowRoot?.activeElement)
            this.#focusStrip();
    };
    #focusStrip() {
        ;
        this.parts.scroller.focus({ preventScroll: true });
    }
    back = () => {
        this.page = this.page > 0 ? this.page - 1 : this.lastPage;
    };
    forward = () => {
        this.page = this.page < this.lastPage ? this.page + 1 : 0;
    };
    handleDotClick = (event) => {
        const { progress } = this.parts;
        const index = [...progress.children].indexOf(event.target);
        if (index > -1) {
            this.page = Math.floor(index / this.maxVisibleItems);
        }
    };
    // What it called each of its parts: another title there is the app's own, and stays.
    #titles = new Map();
    // What a screen reader hears, and a tooltip says, in the reader's language. A slide its author
    // gave no name (an image's is its `alt`) says which it is, of how many.
    #speak = () => {
        const title = (part, words) => {
            if (part.title !== (this.#titles.get(part) ?? ''))
                return;
            part.title = words;
            this.#titles.set(part, words);
        };
        const { visibleItems } = this;
        const { back, forward, scroller, progress } = this.parts;
        title(back, localizeAt(this, 'previous slide'));
        title(forward, localizeAt(this, 'next slide'));
        title(scroller, localizeAt(this, 'slides'));
        title(progress, localizeAt(this, 'choose slide to display'));
        visibleItems.forEach((item, index) => {
            const n = index + 1;
            const max = visibleItems.length;
            nameIfUnnamed(item, localizeAt(this, '{value} out of {max}', { value: n, max }));
            const dot = progress.children[index];
            if (dot)
                dot.title = localizeAt(this, 'item {n}', { n });
        });
    };
    /*
    The strip is ON the new page at once, and only drawn on its way there, so the browser alone moves the
    scroll position. When a script moved it too, a finger put down in the middle of a move had the strip
    spring back under it.
    */
    #move;
    #movedAt = -Infinity;
    animateScroll(position) {
        const { scroller, grid } = this.parts;
        const from = scroller.scrollLeft - this.#offset;
        this.#endMove();
        this.#scrolled = position;
        const distance = scroller.scrollLeft - from;
        if (!distance || prefersReducedMotion() || !grid.animate)
            return;
        const steps = 24;
        const move = grid.animate(Array.from({ length: steps + 1 }, (_, step) => ({
            transform: `translateX(${distance * (1 - this.easing(step / steps))}px)`,
        })), this.snapDuration * 1000);
        move.onfinish = () => {
            if (this.#move !== move)
                return;
            this.#endMove();
            // `auto` is the time a slide stays, so it counts from when it gets there.
            this.lastAutoAdvance = Date.now();
            this.#movedAt = performance.now();
        };
        this.#move = move;
        scroller.style.touchAction = OURS;
    }
    #endMove() {
        const { scroller, grid } = this.parts;
        this.#move?.cancel();
        this.#move = undefined;
        grid.style.transform = '';
        scroller.style.touchAction = '';
    }
    // How far to the side of its place the strip is drawn.
    get #offset() {
        const { transform } = getComputedStyle(this.parts.grid);
        return !transform || transform === 'none' ? 0 : new DOMMatrix(transform).m41;
    }
    /*
    The swipes the browser can't do. One that begins on an arrow: a thumb often does, since an arrow is
    as tall as the slide, and it isn't in the strip. And one that catches the strip in the middle of a
    move: the browser settles by where it is scrolled to, which isn't where it is drawn.
    */
    handleSwipe = (down) => {
        if (down.pointerType === 'mouse' || !down.isPrimary)
            return;
        const { scroller, grid } = this.parts;
        const held = down.currentTarget;
        const caught = held === scroller;
        // For a moment after a move the browser may still think the next touch is ours. If not, it cancels.
        if (caught && !this.#move && performance.now() - this.#movedAt > 50)
            return;
        const width = scroller.offsetWidth;
        let start;
        let travel = 0;
        const begin = ({ clientX, timeStamp }) => {
            this.touched = true;
            // Where it is drawn, from the page nearest to that, wherever it was going.
            const drawn = scroller.scrollLeft - this.#offset;
            this.#endMove();
            this.#scrolled = Math.round(Math.abs(drawn) / width) * width;
            start = {
                x: clientX,
                time: timeStamp,
                offset: scroller.scrollLeft - drawn,
            };
            grid.style.transform = `translateX(${start.offset}px)`;
        };
        const move = (event) => {
            if (!start) {
                if (Math.abs(event.clientX - down.clientX) < SWIPE_SLOP)
                    return;
                begin(event);
            }
            travel = event.clientX - start.x;
            const side = this.#rightToLeft ? 1 : -1;
            const along = (start.offset + travel) * side;
            // Past either end it gives a little, as the strip itself does.
            const inside = Math.max(-this.#scrolled, Math.min(this.lastPage * width - this.#scrolled, along));
            const drawn = inside + (along - inside) / 3;
            grid.style.transform = `translateX(${drawn * side}px)`;
        };
        const up = ({ type, timeStamp }) => {
            for (const [name, listener] of listeners)
                held.removeEventListener(name, listener);
            if (!start)
                return;
            const drawn = Math.abs(scroller.scrollLeft - this.#offset) / width;
            const flicked = type === 'pointerup' &&
                Math.abs(travel) / (timeStamp - start.time || 1) > FLICK_SPEED;
            const onward = travel > 0 === this.#rightToLeft;
            const page = !flicked
                ? Math.round(drawn)
                : onward
                    ? Math.floor(drawn) + 1
                    : Math.ceil(drawn) - 1;
            this.animateScroll(Math.max(0, Math.min(this.lastPage, page)) * width);
            this.touched = false;
            this.lastAutoAdvance = Date.now();
            this.#settle();
        };
        const listeners = [
            ['pointermove', move],
            ['pointerup', up],
            ['pointercancel', up],
        ];
        for (const [name, listener] of listeners)
            held.addEventListener(name, listener);
        if (caught)
            begin(down);
    };
    content = () => [
        div({ part: 'pager' }, button({ part: 'back' }, chevronLeftIcon()), div(
        /*
        Focusable, so the strip can be scrolled from the keyboard (#3573); ← and → page it,
        like the arrow buttons (see handleKey).
        */
        { role: 'group', part: 'scroller', tabindex: 0 }, div({ part: 'stops' }), div({ part: 'grid' }, slot())), button({ part: 'forward' }, chevronRightIcon())),
        div({ role: 'group', part: 'progress' }),
    ];
    connectedCallback() {
        super.connectedCallback();
        // A role description says nothing without a role, and neither did the rest.
        if (!this.hasAttribute('role'))
            this.setAttribute('role', 'group');
        this.ariaRoleDescription = 'carousel';
        const { back, forward, scroller, progress } = this.parts;
        back.addEventListener('click', this.back);
        forward.addEventListener('click', this.forward);
        scroller.addEventListener('scroll', this.indicateCurrent);
        progress.addEventListener('click', this.handleDotClick);
        for (const part of [back, forward, progress])
            part.addEventListener('click', this.keepKeys);
        for (const part of [back, forward, scroller])
            part.addEventListener('pointerdown', this.handleSwipe);
        this.shadowRoot?.addEventListener('keydown', this.handleKey);
        scroller.addEventListener('touchstart', this.handleTouch, { passive: true });
        this.addEventListener('pointerenter', this.handlePointerEnter);
        this.addEventListener('pointerleave', this.handlePointerLeave);
        this.addEventListener('focusin', this.handleFocusIn);
        this.addEventListener('focusout', this.handleFocusOut);
        if (typeof ResizeObserver !== 'undefined') {
            this.resizeObserver ??= new ResizeObserver(this.realign);
            this.resizeObserver.observe(scroller);
        }
        keepNamed(this, this.#speak);
        document.addEventListener('visibilitychange', this.#keepTime);
        this.#keepTime();
    }
    // A timer only while it has something to do: on a phone, ten wake-ups a second are not free (#5850).
    #keepTime = () => {
        const wanted = this.auto > 0 && this.isConnected && !document.hidden;
        if (wanted === (this.interval !== undefined))
            return;
        clearInterval(this.interval);
        this.lastAutoAdvance = Date.now();
        this.interval = wanted ? setInterval(this.autoAdvance, 100) : undefined;
    };
    disconnectedCallback() {
        super.disconnectedCallback();
        document.removeEventListener('visibilitychange', this.#keepTime);
        this.#keepTime();
        this.resizeObserver?.disconnect();
        clearTimeout(this.#settling);
        this.#endMove();
        this.hovered = this.touched = this.focusedVisibly = false;
        // Put back, or moved, it is on the page it was on: its strip starts again at the first.
        this.#wanted ??= this._page;
        this.#shown = false;
    }
    render() {
        super.render();
        const { dots, arrows, visibleItems, lastPage } = this;
        const { progress, back, forward, grid, stops } = this.parts;
        visibleItems.forEach((item) => {
            item.role = 'group';
            item.ariaRoleDescription ??= 'slide';
        });
        grid.style.gridTemplateColumns = `${100 / this.maxVisibleItems / (1 + this.lastPage)}% `
            .repeat(visibleItems.length)
            .trim();
        grid.style.width = stops.style.width = (1 + this.lastPage) * 100 + '%';
        stops.replaceChildren(...Array.from({ length: 1 + lastPage }, () => div({ class: 'stop' })));
        progress.textContent = '';
        progress.append(...visibleItems.map(() => button({ class: 'dot' })));
        this.#speak();
        this.#seat();
        this.indicateCurrent();
        requestAnimationFrame(() => {
            this.#shown = true;
        });
        this.#stopAtEnds();
        this.#keepTime();
        progress.style.display = dots && lastPage > 0 ? '' : 'none';
        back.hidden = forward.hidden = !(arrows && lastPage > 0);
    }
}
export const tosiCarousel = TosiCarousel.elementCreator();
