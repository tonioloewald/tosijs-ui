From https://ui.tosijs.net/icons/#prefix-rules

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
