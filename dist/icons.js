/*{ "headTitle": "SVG icon library and composition — tosijs-ui", "parent": "Components", "description": "SVG icons as element creators (icons.chevronDown()), themeable with CSS variables, with a small language for composing new icons from old." }*/
/*#
# icons

<div class="center" style="display: flex; flex-wrap: wrap; gap: 10px; padding: 10px">
  <tosi-icon title="tosijs" icon="tosiFavicon" style="--tosi-icon-size: 128px"></tosi-icon>
  <tosi-icon title="tosijs-ui" icon="tosiUi" style="--tosi-icon-size: 128px"></tosi-icon>
  <tosi-icon title="tosi-platform" icon="tosiPlatform" style="--tosi-icon-size: 128px"></tosi-icon>
</div>

`icons` is a proxy that generates an `ElementCreator` for a given icon on demand,
e.g. `icons.chevronDown()` produces an `<svg>` element (class `tosi-icon`) containing a
downward-pointing chevron.

Most of the built-in icons come from [Feather](https://feathericons.com). If you want more
icons in the same style, [lucide](https://lucide.dev) is a fork and expansion of Feather and a
great place to start: its SVGs drop straight into `defineIcons()` (see
[Need More Icons?](#need-more-icons)).

```js
import { tosi, elements } from 'tosijs'
import { icons, svgIcon, postNotification } from 'tosijs-ui'

const { div, span, input, select, option } = elements

const prefixes = ['', 'un', 'check', 'cancel', 'search', 'spin120', 'spin360']
const suffixes = [
  '', '90r', '180r', '_90r', '0f', '1f',
  '50o', '75s', '_ff0000F', '_00fS', '4W',
]

// Named distinctly from the re-exported `iconNames()` FUNCTION at the bottom of this
// file — same word, different thing, and the collision reads like a bug.
const sortedIconNames = Object.keys(icons).sort()

const { iconDemo } = tosi({
  iconDemo: {
    icon: '',
    prefix: '',
    suffix: '',
  }
})

function composeName(prefix, suffix, base) {
  let name = base
  if (prefix) name = prefix + name[0].toUpperCase() + name.slice(1)
  if (suffix) name = name + suffix
  return name
}

// Focusable, so the icon grid scrolls from the keyboard too.
const scroller = div({ class: 'scroller', tabindex: 0, title: 'icons' })

function rebuildGrid() {
  const prefix = iconDemo.prefix.value
  const suffix = iconDemo.suffix.value
  scroller.textContent = ''
  for (const iconName of sortedIconNames) {
    const composed = composeName(prefix, suffix, iconName)
    scroller.append(div(
      {
        class: 'tile',
        onClick() {
          iconDemo.icon = iconDemo.icon != composed ? composed : ''
          postNotification({
            icon: iconName,
            message: `${composed} clicked`,
            duration: 2,
            color: 'hotpink'
          })
        },
        onMouseleave() {
          iconDemo.icon = ''
        }
      },
      svgIcon({ icon: composed, size: 24 }),
      div((prefix || suffix) ? composed : iconName)
    ))
  }
}

iconDemo.prefix.observe(rebuildGrid)
iconDemo.suffix.observe(rebuildGrid)
rebuildGrid()

const detailIcon = svgIcon({
  class: 'icon-detail',
  size: 256,
  bind: {
    binding: {
      toDOM(element, value) {
        element.style.opacity = value ? 1 : 0
        if (value) element.icon = value
      }
    },
    value: iconDemo.icon
  }
})

preview.append(
  div(
    { class: 'toolbar' },
    input({
      placeholder: 'filter icons by name',
      type: 'search',
      onInput(event) {
        const needle = event.target.value.toLocaleLowerCase()
        const tiles = Array.from(scroller.querySelectorAll('.tile'))
        tiles.forEach(tile => {
          tile.style.display = tile.textContent.toLocaleLowerCase().includes(needle) ? '' : 'none'
        })
      }
    }),
    select(
      { bindValue: iconDemo.prefix, title: 'prefix' },
      ...prefixes.map(p => option({ value: p }, p || 'prefix'))
    ),
    select(
      { bindValue: iconDemo.suffix, title: 'suffix' },
      ...suffixes.map(s => option({ value: s }, s || 'suffix'))
    ),
  ),
  scroller,
  detailIcon
)
```
```css
.preview .toolbar {
  display: flex;
  gap: 10px;
  padding: 10px;
  align-items: center;
}

.preview .toolbar input[type=search] {
  flex: 1;
}

.preview .scroller {
  display: grid;
  grid-template-columns: calc(33% - 5px) calc(33% - 5px) calc(33% - 5px);
  grid-auto-rows: 44px;
  flex-wrap: wrap;
  padding: var(--spacing);
  gap: var(--spacing);
  overflow: hidden scroll !important;
  height: 100%;
}

.preview .tile {
  display: flex;
  text-align: center;
  cursor: pointer;
  background: #8882;
  padding: 10px;
  gap: 10px;
  border-radius: 5px;
}

.preview .tile:hover {
  background: #8884;
  color: var(--brand-color);
}

.preview .tile > div {
  font-family: Menlo, Monaco, monospace;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 14px;
  line-height: 1.5;
}

.preview .icon-detail {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  transition: 0.5s ease-out;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  padding: 20px;
  background: #8886;
  border-radius: 20px;
  pointer-events: none;
}
```
```test
const tiles = preview.querySelectorAll('.tile')
test('icons are rendered', () => {
  expect(tiles.length).toBeGreaterThan(100)
})
test('icon tiles have svg icons', () => {
  const firstIcon = tiles[0].querySelector('tosi-icon')
  expect(firstIcon).toBeTruthy()
})
test('filter input and prefix select exist', () => {
  expect(preview.querySelector('input[type="search"]')).toBeTruthy()
  expect(preview.querySelector('select')).toBeTruthy()
})
```

Icons take their colour from the text around them (`currentColor`). Override fill and stroke
with `--tosi-icon-fill` and `--tosi-icon-stroke`, or per icon with the `F` and `S` suffixes
(see [Icon modifier suffixes](#icon-modifier-suffixes)). Strokes have round ends and corners
by default, as feather and lucide draw them; set `--tosi-icon-stroke-linecap` or
`--tosi-icon-stroke-linejoin` to change that. The icon data is generated from a
directory of SVGs (see [Building icon data](#building-icon-data)).

## Importing only the icons you draw

`icons` carries all of them. To carry only the ones you draw, import each from its own module.
It exports the icon as a function, the same one `icons.name` gives you:

```js:static
import { chevronDown } from 'tosijs-ui/icons/chevronDown'
import { x } from 'tosijs-ui/icons/x'

button(x(), 'Close')
```

Each module registers its icon once, however many modules import it, and brings any icon it
is drawn from (`chevronDown` is `chevronRight` turned), so names, suffixes and composition
work for it as for any icon. The two names that are reserved words export `deleteIcon` and
`packageIcon`. tosijs-ui's components import their own icons this way: a `<tosi-tag>`
carries one icon, not all of them.

A component that draws an icon you name — a menu item's `icon: 'folder'`, a select option's,
a rating's — carries only its own. Import the icon's module, or pass the icon itself where an element is
accepted (`icon: folder()`), and it draws at once. A name that nobody registered still draws: on a page that has
not loaded the whole set, it appears a moment late, like a web font, while the whole set
loads. Import `tosijs-ui/icons` (or anything from `tosijs-ui`) up front to rule that out.

`tosijs-ui/icons/data/<name>` exports the icon's SVG source as a string, for code without a
DOM.

## Need More Icons?

[lucide](https://lucide.dev) is a fork and expansion of feather that maintains the style and
adds a lot more options. Obviously it's completely compatible with this icon system and generously licensed. A
good place to find more icons in a pinch.

Concretely: lucide emits the same geometry feather does — `24×24` viewBox, `fill="none"`,
`stroke="currentColor"`, `stroke-width="2"`, round caps and joins — so a downloaded SVG drops
straight into `defineIcons()` below and inherits colour and sizing like any built-in. It is
ISC licensed.

## Adding and redefining icons

Simply pass a map of icon names to svg source strings…

```
defineIcons({
  someIcon: '<svg ....',
  otherIcon: '<svg ...',
})
```

### Icon Classes

Icons will be generated with the class `tosi-icon`.

You can also assign the classes `filled`, `stroked`, and `color` to icons to set default
icon styling.

An icon that is both **`stroked filled`** is an outline in the ink colour over a
**knockout**: its filled parts take the colour behind the icon (`--tosi-icon-knockout`,
default `--tosi-bg`), so a figure drawn over another shape hides what is behind it. A path
with its own `fill="none"` stays open. `tosijs-make-icons` gives an icon both classes when
it sits in a `stroked/filled/` folder.

```js
import { icons, defineIcons } from 'tosijs-ui'

defineIcons({
  knockoutDemo:
    '<svg class="stroked filled" viewBox="0 0 24 24">' +
    '<path d="M3 21 L21 3"/>' +
    '<circle cx="12" cy="12" r="6"/>' +
    '<path fill="none" d="M4 20 A 11 11 0 0 1 20 20"/></svg>',
})
const icon = icons.knockoutDemo()
icon.style.height = '64px'
preview.append(icon)
```
```test
test('a stroked filled icon has strokes and a knockout fill', () => {
  const svg = preview.querySelector('svg.stroked.filled')
  expect(svg.style.stroke).toContain('currentColor')
  expect(svg.style.fill).toContain('--tosi-icon-knockout')
})
```

## `<tosi-icon>`

`<tosi-icon>` is a simple component that lets you embed icons as HTML. Check the CSS tab to see
how it's styled.

`<tosi-icon>` supports five attributes:

- `icon` is the name of the icon
- `size` (defaults to 0) if non-zero sets the height of the icon in pixels
- `fill` is the fill colour
- `stroke` is the stroke colour
- `stroke-width` (defaults to 0, the theme's `--tosi-icon-stroke-width`) is the width of the
  stroke in the icon's own units (most icons are drawn 24 units tall)

### Icons and screen readers

An icon is decoration, beside a caption or in a button with a name, so a screen reader passes
over it (`aria-hidden="true"`). Where it says something nothing else does, name it when you make
it, and it is a picture with that name:

```js:static
icons.check({ 'aria-label': 'paid' })
```
```html:static
<tosi-icon icon="check" title="paid"></tosi-icon>
```

### A style you give an icon wins

The icon's own styles (`fill`, `stroke`, `stroke-width`, round caps and joins, `height`) are
defaults: a property you set yourself is kept. So `icons.star({ style: { fill: 'currentColor' } })`
is a solid star. Before 1.20.3 the defaults were set after your style and replaced it without a
word, and `<tosi-icon>`'s `fill`, `stroke` and `stroke-width` did nothing. The variables
(`--tosi-icon-fill` and the rest) and the `F`/`S`/`W` suffixes worked then and still do.

```js
import { icons } from 'tosijs-ui'

preview.append(
  icons.star({ style: { height: '48px' } }),
  icons.star({ style: { height: '48px', fill: 'currentColor' } }),
  icons.star({ style: { height: '48px', fill: 'gold', stroke: 'darkgoldenrod' } })
)
```
```test
test('a fill, stroke or height given in the style is kept', () => {
  const [outline, solid, gold] = preview.querySelectorAll('svg')
  expect(outline.style.fill).toContain('--tosi-icon-fill')
  expect(solid.style.fill.toLowerCase()).toBe('currentcolor')
  expect(gold.style.stroke).toBe('darkgoldenrod')
  expect(gold.style.height).toBe('48px')
  // what the caller did not set is still the icon's own
  expect(gold.style.strokeWidth).toContain('--tosi-icon-stroke-width')
})
```

## SVGs as data-urls

```js
import { elements } from 'tosijs'
import { icons, svg2DataUrl } from 'tosijs-ui'

preview.append(
  elements.span({
    style: {
      display: 'inline-block',
      width: '120px',
      height: '24px',
      content: '" "',
      background: svg2DataUrl(icons.search(), 'none', '#bbb', 3)
    }
  }),
  elements.span({
    style: {
      display: 'inline-block',
      width: '120px',
      height: '24px',
      content: '" "',
      background: svg2DataUrl(icons.star(), 'gold', 'orange', 4)
    }
  }),
  // Note that this is a color icon whose fill and stroke are "baked in"
  elements.span({
    style: {
      display: 'inline-block',
      width: '100px',
      height: '200px',
      content: '" "',
      background: svg2DataUrl(icons.tosi(), undefined, undefined, 2)
    }
  }),
)
```

`svg2DataUrl(svg: SVGElement, fill?: string, stroke?: string, strokeWidth?: number): string` makes a
`url(…)` for a CSS property from an icon, which it leaves as it was. (The `<tosi-3d>` component
draws its XR widget with it.)

The picture looks like the icon does in black on a page with no theme: the page's colors and
`--tosi-icon-*` variables don't reach an image. Pass a `fill`, `stroke` or `strokeWidth` for all of
its shapes, or style the icon you give it.

## Color Icons

```html
<tosi-icon icon="tosiFavicon" class="demo-icon"></tosi-icon>
<tosi-icon icon="tosiPlatform" class="demo-icon recolored"></tosi-icon>
<tosi-icon icon="tosiXr" class="demo-icon animated"></tosi-icon>
```
```css
.demo-icon {
  --tosi-icon-size: 160px
}

.recolored > svg {
  pointer-events: all;
  transition: 0.25s ease-out;
  transform: scale(1);
  filter: grayscale(0.5)
}

.recolored:hover > svg {
  opacity: 1;
  transform: scale(1.1);
  filter: grayscale(0);
}

.animated > svg {
  animation: 2s linear 0s infinite rainbow;
}

@keyframes rainbow {
  0% {
    filter: hue-rotate(0deg);
  }
  100% {
    filter: hue-rotate(360deg);
  }
}
```

Colored icons have the `color` class added to them, so you can easily create css rules
that, for example, treat all colored icons inside buttons the same way.

> Earlier versions of this library replaced color specifications with CSS-variables in a
> very convoluted way, but in practice this isn't terribly useful as SVG properties can't
> be animated by CSS, so this functionality has been stripped out.

## Icon Composition & Math

<tosi-icon icon="tosi$map50o_brandColorS" size=128></tosi-icon>
<tosi-icon icon="lock50s75o_10y$shield_brandColorS" size=128></tosi-icon>
<tosi-icon icon="unLock_brandColorS" size=128></tosi-icon>
<tosi-icon icon="checkFile" size=128></tosi-icon>
<tosi-icon icon="spin120Loader40s_30x_brandColorS$cloud" size=128></tosi-icon>

### Why?

I needed a pin icon for column pinning in the data table. The only pin
in the feather set is a map pin, so I created a push-pin icon
<tosi-icon icon="pin_brandColorS" size=24></tosi-icon>.
But immediately I also needed unpin, pin-left, and pin-right — a lot
of new icons for one feature. Of course I could flip the pin with CSS, but
this is a problem *everywhere, all the time*: every directional icon
needs 2–4 variants, every action needs a negation, every status needs
an overlay.

Why not fix it once and also eliminate the need to maintain trivial
variations on every icon?

<tosi-icon icon="pin_brandColorS" size=64></tosi-icon>
<tosi-icon icon="pin0f_brandColorS" size=64></tosi-icon>
<tosi-icon icon="unPin_brandColorS" size=64></tosi-icon>

And now we can just create icon languages…

<tosi-icon icon="checkUsers" size=64></tosi-icon>
<tosi-icon icon="searchMap" size=64></tosi-icon>
<tosi-icon icon="cancelHeart" size=64></tosi-icon>

### Icon modifier suffixes

The suffix system is inspired by tosijs's CSS variable math, where
`borderRadius50` becomes `calc(var(--border-radius) * 0.5)` and
`someColor50o` adjusts opacity to 50%. The same `value + letter`
convention works for icons:

- `NNo` — opacity N% (e.g. `lock50o` = 50% opacity)
- `NNs` — scale N% (e.g. `star75s` = 75% scale)
- `NNr` — rotate N° (e.g. `chevronRight90r` = chevron pointing down)
- `_NNr` — rotate -N° (e.g. `arrow_45r`)
- `0f` — flip horizontally (e.g. `sidebar0f`)
- `1f` — flip vertically
- `NNx` — translateX N% (e.g. `plus20x` = shift right 20%)
- `NNy` — translateY N% (e.g. `plus_20y` = shift up 20%)
- `_<HEX>F` — fill color (e.g. `star_FF0000F` = red fill; use uppercase hex)
- `_<HEX>S` — stroke color (e.g. `lock_00FS` = blue stroke)
- `_<camelCase>F` — fill CSS variable (e.g. `star_brandColorF` = `var(--brand-color)`)
- `_<camelCase>S` — stroke CSS variable (e.g. `lock_accentS` = `var(--accent)`)
- CSS color math works too: `star_brandColor40oF` = brand color at 40% opacity
- `NW` — stroke width (e.g. `lock4W` = stroke-width 4)

Suffixes combine freely: `plus50o60s25x25y_f00F` = plus at 50% opacity,
60% scale, shifted 25% right and down, filled red.

### Stacking icons

Use `$` to stack icons: `overlay$base`, or `top$middle$bottom` for
multiple layers. The last segment is the base (sets the size), everything
before it is overlaid on top. Each segment is resolved independently —
suffixes, redirects, and rules all work:

    icons['tosi$map50o']()                // tosi logo on a 50% opacity map
    icons['star45r$circle']()              // rotated star on a circle
    icons['lock50s75o_10y$shield']()       // translucent lock on a shield
    icons['star25o$lock50o$shield']()      // three layers

### Icon redirects

Icon definitions that don't start with `<svg` are treated as redirects.
This is how we eliminate redundant SVG files — `chevronDown` doesn't
need its own SVG:

    defineIcons({
      chevronDown: 'chevronRight90r',
      chevronLeft: 'chevronRight180r',
      chevronUp: 'chevronRight270r',
      userAdd: 'plus50o60s25x25y$user',
    })

### Prefix rules

Rules apply named prefixes to icons. Built-in rules use string rewrites
that feed back into the resolution pipeline:

- `un<Icon>` — translucent slash overlay (e.g. `unPin`, `unLock`)
- `check<Icon>` — green check overlay
- `cancel<Icon>` — red x overlay
- `search<Icon>` — magnifier overlay
- `spin<dps><Icon>` — continuous rotation at N°/second (e.g. `spin360Loader`)
- `spin_<dps><Icon>` — counter-clockwise (e.g. `spin_180Star`)

  The rotation is a CSS animation on an HTML wrapper, not on the `<svg>`, so the browser can
  run it off the main thread and it keeps turning while the page is busy. Under
  `prefers-reduced-motion: reduce` it does not turn.

The overlay rules are just string rewrites — for example, `unFoo`
becomes `slash25o$foo75s75o`. **Overlay icons should have a square
viewBox** for best results on non-square base icons.

#### Explicit rules: `rule:icon`

`checkSquare` is ambiguous: it is a registered icon, and it also reads as
the `check` rule over `square`. A registered icon wins, so it draws the
icon. Put a `:` at the boundary to ask for the rule: `check:square`,
`un:lock`, `spin90:loader`. The explicit form applies the rule (unless
you `defineIcons` that exact name, which warns), needs no capital letter
after the prefix, and takes suffixes and stacking
as usual (`spin90:loader40s`, `un:lock$shield`). Rules chain: a rule
may apply to another rule, so `un:check:square` slashes the checked square
(and `unCheckLock` works too). A `:` is not valid in a
JavaScript identifier, so write `icons['check:square']()`, or
`<tosi-icon icon="check:square">`.

```html
<tosi-icon icon="checkSquare" size="48"></tosi-icon>
<tosi-icon icon="check:square" size="48"></tosi-icon>
<tosi-icon icon="un:lock" size="48"></tosi-icon>
```

### Custom rules

`iconRules` is a mutable array. Each rule has a `prefix` (string or
RegExp) and an `apply` function that returns a **string** (resolved
through the full pipeline), an **Element** (used directly), or **null**
(skip to next rule).

String rewrites are the simplest — just return a composition string:

    // String rewrite: addFoo → plus75o_0000ffS$foo75s50o
    iconRules.push({
      prefix: 'add',
      apply: (baseName) => `plus75o_0000ffS$${baseName}75s50o`,
    })

Function rules can use `resolveIcon()` and `wrapIcon()` (both exported)
for more control:

    // Function rule: glowNNFoo → foo with brightness filter
    iconRules.push({
      prefix: /^glow(\d+)/,
      apply: (baseName, match, parts) => {
        const icon = resolveIcon(baseName, parts)
        icon.style.filter = `brightness(${match[1]}%)`
        return wrapIcon(baseName, parts, icon)
      },
    })

- `resolveIcon(name, parts)` — resolve any icon name through the full
  pipeline (redirects, suffixes, rules, stacking)
- `wrapIcon(name, parts, ...children)` — wrap elements in a composite
  container with proper sizing, `pointer-events: none`, and `data-icon`

### Building an icon vocabulary

You don't need to spell out the DSL every time. The real power is in
defining named patterns that become your application's icon language.
For example, a `remove` prefix that overlays a trash icon:

    iconRules.push({
      prefix: 'remove',
      apply: (baseName) =>
        `trash75o_actionColorS$${baseName}50o`,
    })

Now `removeUser`, `removeFile`, `removeProject` all just work — and
they're consistent. If you redesign the trash icon or change
`--action-color`, every "remove" icon updates automatically.

You can also use `defineIcons` for one-off named compositions. Then just
use `icons.cloudSync()` or `<tosi-icon icon="cloudSync">`: the composition
is invisible to consumers of the icon.

```js
import { defineIcons, icons } from 'tosijs-ui'

defineIcons({
  cloudSync: 'spin120Loader40s_30x$cloud',
  secureShield: 'lock50s75o_10y$shield',
  newFile: 'plus75o60s25x25y$file',
})

preview.style.setProperty('--tosi-icon-size', '48px')
preview.append(icons.cloudSync(), icons.secureShield(), icons.newFile())
```
```test
test('named compositions draw their composites, not the placeholder', () => {
  // A spin layer is a composite of its own, so count only the outer ones.
  const composites = preview.querySelectorAll(':scope > .tosi-icon-composite')
  expect([...composites].map((icon) => icon.dataset.icon)).toEqual([
    'cloudSync',
    'secureShield',
    'newFile',
  ])
  for (const composite of composites) {
    expect(composite.querySelectorAll('svg').length).toBeGreaterThan(1)
  }
})
```

### Composites and `svg2DataUrl`

Composed icons (stacked, overlay rules) are wrapped in a `<span>`, not
a single SVG. `svg2DataUrl()` will render only the base icon and log a
console error. Simple suffix transforms and plain icons work normally
with `svg2DataUrl`.

## Missing Icons

If you ask for an icon that isn't defined, the `icons` proxy will print a warning to console
and render a `square` (in fact, `icons.square()`) as a fallback.

## Icon Sources

Many of these icons are sourced from [Feather Icons](https://github.com/feathericons/feather), but
all the icons have been processed to have integer coordinates in a `viewBox` typically scaled to 1024  &times; 1024.
For more in the same style, [lucide](https://lucide.dev) is a fork and expansion of Feather.

The corporate logos (Google, etc.) are from a variety of sources, in many cases ultimately from the
organizations themselves. It's up to you to use them correctly.

The remaining icons I have created myself using the excellent but sometimes flawed
[Amadine](https://apps.apple.com/us/app/amadine-vector-design-art/id1339198386?mt=12)
and before that [Graphic](https://apps.apple.com/us/app/graphic/id404705039?mt=12).

### Building icon data

Use [make-icon-data](/?make-icon-data.js) to generate icon data from SVG files.
It supports directional folder conventions to auto-generate rotated and flipped
variants, eliminating redundant SVGs.

### Feather Icons Copyright Notice

The MIT License (MIT)

Copyright (c) 2013-2023 Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.
*/
// The whole set, built from the same per-icon modules components import one at a time.
import builtInIcons from './icons/data/index.js';
import { registerAllIcons } from './icon-store.js';
registerAllIcons(builtInIcons);
export * from './icon-core.js';
// Raw-markup accessors live in ./icon-svg (DOM-free).
export { iconSvg, iconNames } from './icon-svg.js';
