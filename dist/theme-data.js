/*#
# theme data

A theme as plain data: a few **base** values (the brand colours) that a generator turns into
every variable a page needs, plus values tuned **by hand** for each mode. It serialises to
JSON, so a project or a customer can save one and load it back, and applying it is one
stylesheet: no editor code, which lives apart on `tosijs-ui/theme-editor`.

```js
import { applyThemeData, componentThemeGenerator } from 'tosijs-ui'

const theme = {
  base: { accent: '#0b7a5c', background: '#fbfaf7', text: '#1d1d1b' },
  modes: { light: { 'tosi-border-radius': '12px' } },
}
// Scoped to the demo; a page's own theme would leave out `selectors`.
const resolved = applyThemeData(theme, componentThemeGenerator, {
  id: 'theme-data-demo',
  selectors: {
    light: '.theme-data-demo',
    dark: '.darkmode .theme-data-demo',
    highContrast: '.high-contrast:not(.darkmode) .theme-data-demo',
    darkHighContrast: '.darkmode.high-contrast .theme-data-demo',
  },
})

preview.append(
  Object.assign(document.createElement('div'), {
    className: 'theme-data-demo',
    textContent: `accent ${resolved.light['tosi-accent']}, radius ${resolved.light['tosi-border-radius']}`,
  })
)
```
```css
.theme-data-demo {
  padding: var(--tosi-spacing);
  border-radius: var(--tosi-border-radius);
  background: var(--tosi-accent);
  color: var(--tosi-accent-text);
}
```
```test
test('base values generate the palette, and a hand-tuned value wins', () => {
  const box = preview.querySelector('.theme-data-demo')
  const style = getComputedStyle(box)
  // The radius tuned in light holds in every mode; the accent is light's only in light.
  expect(style.borderRadius).toBe('12px')
  const light = !document.body.matches('.darkmode, .high-contrast')
  if (light) expect(style.backgroundColor).toBe('rgb(11, 122, 92)')
  else expect(style.backgroundColor).not.toBe('rgb(11, 122, 92)')
})
```

## Modes

A theme's modes are a list (`ThemeModeSpec[]`), and `THEME_MODE_SPECS` is the one used unless
you pass `modes`: `light`, `dark`, `highContrast` and `darkHighContrast`. Each mode names the
selector its values are written under, the classes that put a page in it (for the editor's
preview), the mode it is made `from` (light unless it says otherwise) and how it is made from
it (`derive`):

- `'invert'` inverts luminance; with a generator, its own dark adjustments follow. Dark is
  light inverted, and a value you tuned in light is carried over, inverted.
- `'contrast'` pushes values apart; with a generator, the base background goes to white, the
  text to black, and the accent darkens until it reaches 7:1 (WCAG AAA) against it. Dark high
  contrast is high contrast, inverted.
- `'monochrome'` takes the colour out, and `{ tint: '#3355dd', amount }` takes it out and
  tints toward a hue.
- A function of the values does anything else.

Only colour **literals** are transformed, and of those the hex, `rgb()`, `hsl()` and named ones:
an `oklch()`, `oklab()`, `lab()`, `lch()`, `hwb()` or `color()` literal is the same in every mode
until you tune it. A value derived from others (`color-mix(in oklab,
var(--accent) 20%, white)`) is left as written, and the browser derives it again from the
transformed roots. So a mode needs to change only the few colours everything else hangs from.

A theme declares modes of its own by passing a list, such as a tinted mode under `.tinted`:

```typescript
const modes = [
  ...THEME_MODE_SPECS,
  {
    name: 'tinted',
    label: 'Tinted',
    selector: '.tinted',
    classes: ['tinted'],
    derive: [{ tint: '#3355dd' }],
  },
]
applyThemeData(theme, null, { modes, page })
```

A value tuned by hand in a mode (`theme.modes.dark`) wins over the derived one, and survives
regeneration: change the accent, and every generated value follows while your tuned ones stay
put.

A mode other than the first writes only what differs from what the page would show anyway (so
a font or a size you set once applies in every mode unless a mode tunes it), plus whatever
another mode writes, since mode selectors can match together. Pass `selectors` to write a mode
somewhere else, such as a scoped part of the page.

**No generator.** A design system whose CSS derives its own variables (most do) needs no
generator: pass `null`, and pass `page`, what its CSS declares in each mode, so a derived mode
has roots to transform. A mode with no `derive`, or one the page's CSS declares itself, is then
just what the page declares, plus what you tune: the page's own dark mode is not second-guessed.
`discoverThemeVariables` finds the page's variables and `declaredValues` turns them into `page`;
both come from `tosijs-ui/theme-discovery`, not the package root:

```typescript
import { applyThemeData, THEME_MODE_SELECTORS } from 'tosijs-ui'
import { declaredValues, discoverThemeVariables } from 'tosijs-ui/theme-discovery'

const found = discoverThemeVariables('md-sys-*', { selectors: THEME_MODE_SELECTORS })
applyThemeData(theme, null, { page: declaredValues(found) })
```

## Web fonts

`fonts` lists stylesheets to link, such as a Google Fonts URL; `applyThemeData` links them
(and unlinks ones the theme no longer names), and the doc site's build links them from each
page's `<head>`. Only `fonts.googleapis.com` and `fonts.bunny.net` are accepted, since linking a
stylesheet injects CSS. `parseFontImport` takes whatever Google Fonts offers you to copy (a
`<link>`, an `@import` line, or the URL) and returns the URL and its families.

Values are checked too: a theme is data, never CSS of its own. A variable name is letters,
digits, `-` and `_`, and a value that could close its rule (a brace, a comment, a `;` outside
brackets or quotes, unbalanced brackets or quotes) is left out of the stylesheet; the doc site's
build fails on one in a saved theme file. Treat a theme from someone you do not trust as you
would their images: it can still change how your page looks.

## Generators

A generator says which base values there are, and turns them into each mode's variables:

- `componentThemeGenerator` is the tosijs-ui component theme (`createTheme`), with base values
  `accent`, `background` and `text`;
- the doc system has its own, `docSystemThemeGenerator` (from
  `tosijs-ui/doc-system/doc-system-styles`), which its theme editor uses.

To put the Glass or Material preset on an app's page, light and dark, use `applyThemePreset`
(see [theme presets](/theme-presets/)).

Variable names are CSS custom properties without the leading dashes: `tosi-accent`, not
`--tosi-accent` or `tosiAccent`.
*/
/*{ "parent": "Helper Libraries", "description": "A theme as plain JSON: base colours generate light, dark, high-contrast and declared modes, hand-tuned values win, and one stylesheet applies it." }*/
import { Color, vars, varDefault, } from 'tosijs';
import { createTheme, readableOn, replaceStyleSheet } from './theme.js';
import { allowedFontUrl } from './theme-fonts.js';
import { enablePressFeedback } from './theme-chain.js';
export { FONT_ORIGINS, allowedFontUrl, fontFamilies, parseFontImport, } from './theme-fonts.js';
/** The modes a theme has unless it declares its own. */
export const THEME_MODE_SPECS = [
    { name: 'light', label: 'Light', selector: ':root', classes: [] },
    {
        name: 'dark',
        label: 'Dark',
        selector: '.darkmode',
        classes: ['darkmode'],
        derive: ['invert'],
    },
    {
        name: 'highContrast',
        label: 'High contrast',
        // Not in dark mode, or its values would show through wherever dark high contrast writes
        // nothing of its own.
        selector: '.high-contrast:not(.darkmode)',
        classes: ['high-contrast'],
        derive: ['contrast'],
        variant: { of: 'light', label: 'High contrast' },
    },
    {
        name: 'darkHighContrast',
        label: 'Dark high contrast',
        selector: '.darkmode.high-contrast',
        classes: ['darkmode', 'high-contrast'],
        from: 'highContrast',
        derive: ['invert'],
        variant: { of: 'dark', label: 'High contrast' },
    },
];
export const THEME_MODES = THEME_MODE_SPECS.map((m) => m.name);
export const THEME_MODE_SELECTORS = Object.fromEntries(THEME_MODE_SPECS.map((m) => [m.name, m.selector]));
/** `_tosiAccent` (a XinStyleRule key) → `tosi-accent`. */
const variableName = (key) => key
    .replace(/^(--|_)/, '')
    .replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
    .replace(/\\([0-9a-f]{6})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
/*
The XinStyleRule spelling of a variable: `tosi-accent` → `_tosiAccent`. A name that spelling can't
hold is written as it is (#4367): `color-red-500` came out as `--color-red500`, a variable nothing
reads, and themes edit variables of any design system. `css()` hyphenates capitals in any key, so
those are CSS escapes.
*/
const ruleKey = (name) => {
    const key = '_' + name.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    if (!key.startsWith('__') && variableName(key) === name)
        return key;
    return `--${name.replace(/[A-Z]/g, (c) => `\\${c.charCodeAt(0).toString(16).padStart(6, '0')}`)}`;
};
/** The custom properties a XinStyleRule declares, by variable name, as strings. */
export function ruleValues(rule) {
    const values = {};
    for (const [key, value] of Object.entries(rule ?? {})) {
        if (/^(--|_(?!_))/.test(key) && value != null) {
            values[variableName(key)] = String(value);
        }
    }
    return values;
}
/*
A colour literal, never a font name that happens to be a word: `serif` is not a colour, and
inverting it would write `#fff` into a font stack. Named colours count only where the browser
says so.
*/
const isColor = (value) => {
    const v = value.trim();
    if (/^(#[0-9a-f]{3,8}|(rgb|hsl)a?\([^()]*\))$/i.test(v))
        return true;
    return (/^[a-z]+$/i.test(v) &&
        typeof CSS !== 'undefined' &&
        typeof CSS.supports === 'function' &&
        CSS.supports('color', v));
};
/** The colours among `values`, with their luminance inverted; everything else is dropped. */
export function invertedColors(values) {
    return Object.fromEntries(Object.entries(values)
        .filter(([, value]) => isColor(value))
        .map(([name, value]) => [
        name,
        Color.fromCss(value).inverseLuminance.html,
    ]));
}
/** White background, black text, and the accent darkened to 7:1 against it. */
export function highContrastBase(base) {
    const white = Color.fromCss('#ffffff');
    const out = { ...base };
    if ('background' in base)
        out.background = '#ffffff';
    if ('text' in base)
        out.text = '#000000';
    if (base.accent)
        out.accent = readableOn(Color.fromCss(base.accent), white, 7).html;
    return out;
}
const differences = (values, from) => Object.fromEntries(Object.entries(values).filter(([name, value]) => from[name] !== value));
/*
The colours written literally in `values`, each passed through `change`: a whole value that is
a colour, and the hex and rgb()/hsl() colours inside one (a gradient's stops). A colour inside an
expression changes too, which is what a mode wants: a mix toward `#fff` in light is a mix toward
black in dark. A `url(…)` is left alone, since `#abc` there is a fragment.
*/
const COLOR_TOKEN = /#[0-9a-f]{3,8}\b|(?:rgb|hsl)a?\([^()]*\)/gi;
const mapColors = (values, change) => {
    const out = {};
    for (const [name, value] of Object.entries(values)) {
        const next = isColor(value)
            ? change(Color.fromCss(value)).html
            : /url\(/i.test(value)
                ? value
                : value.replace(COLOR_TOKEN, (token) => change(Color.fromCss(token)).html);
        if (next !== value)
            out[name] = next;
    }
    return out;
};
/**
 * The values among `values` that hold colours without being one (a gradient's stops), with those
 * colours' luminance inverted: what `invertedColors` leaves out.
 */
export function invertedColorsWithin(values) {
    return mapColors(Object.fromEntries(Object.entries(values).filter(([, value]) => !isColor(value))), (color) => color.inverseLuminance);
}
const pushedApart = (l) => (l < 0.5 ? l / 2 : 1 - (1 - l) / 2);
function transformed({ base, values }, transform, generator) {
    if (typeof transform === 'function') {
        return { base, values: { ...values, ...transform(values) } };
    }
    if (transform === 'invert') {
        const inverted = generator
            ? generator.dark(base, values)
            : mapColors(values, (color) => color.inverseLuminance);
        return { base, values: { ...values, ...inverted } };
    }
    if (transform === 'contrast') {
        if (generator) {
            /*
            Regenerate from a high-contrast base and keep only what that CHANGES: a font tuned by
            hand is not something the base generates, and must not be put back to the generated one.
            */
            const contrastBase = highContrastBase(base);
            const changed = differences(generator.light(contrastBase), generator.light(base));
            return { base: contrastBase, values: { ...values, ...changed } };
        }
        return {
            base,
            values: {
                ...values,
                ...mapColors(values, (color) => {
                    const { h, s, l } = color._hsl;
                    return Color.fromHsl(h, s, pushedApart(l), color.a);
                }),
            },
        };
    }
    if (transform === 'monochrome') {
        return {
            base,
            values: {
                ...values,
                ...mapColors(values, (color) => {
                    const { h, l } = color._hsl;
                    return Color.fromHsl(h, 0, l, color.a);
                }),
            },
        };
    }
    const tint = Color.fromCss(transform.tint)._hsl;
    const amount = transform.amount ?? 0.35;
    return {
        base,
        values: {
            ...values,
            ...mapColors(values, (color) => Color.fromHsl(tint.h, tint.s * amount, color._hsl.l, color.a)),
        },
    };
}
/** The modes `spec` is made from, nearest first. */
function ancestors(spec, modes) {
    const out = [];
    let current = spec;
    while (current && current !== modes[0]) {
        const from = current.from ?? modes[0].name;
        if (out.includes(from))
            break;
        out.push(from);
        current = modes.find((each) => each.name === from);
    }
    return out;
}
/**
 * Every mode's values, in full: generated or derived, then what the page declares for the mode,
 * then the hand-tuned values on top.
 */
export function deriveTheme(data, generator, { modes = THEME_MODE_SPECS, page = {} } = {}) {
    const tuned = data.modes ?? {};
    const [root, ...rest] = modes;
    const base = generator ? { ...generator.defaults, ...data.base } : {};
    const states = new Map([
        [
            root.name,
            {
                base,
                values: {
                    ...(generator ? generator.light(base) : page[root.name]),
                    ...tuned[root.name],
                },
            },
        ],
    ]);
    for (const spec of rest) {
        const fromName = spec.from ?? root.name;
        const from = states.get(fromName);
        if (!from) {
            throw new Error(`theme mode "${spec.name}" is made from "${fromName}", which is not declared before it`);
        }
        // Without a generator, a mode the page's CSS declares is the page's own, and not derived.
        const own = !generator && Object.keys(page[spec.name] ?? {}).length > 0;
        const made = (own ? [] : (spec.derive ?? [])).reduce((state, transform) => transformed(state, transform, generator), from);
        /*
        A variant is also the mode it varies: dark high contrast is made from high contrast, but what
        was tuned for dark (a dark backdrop, say) belongs in it too, or light's would show through.
        Not when the varied mode is what it is made from, whose values it already has.
        */
        const varies = spec.variant?.of;
        const layered = varies && !ancestors(spec, modes).includes(varies) ? tuned[varies] : {};
        states.set(spec.name, {
            base: made.base,
            values: {
                ...made.values,
                ...page[spec.name],
                ...layered,
                ...tuned[spec.name],
            },
        });
    }
    return Object.fromEntries([...states].map(([name, { values }]) => [name, values]));
}
/**
 * Every mode's variables as written to the stylesheet. The first mode is written in full with a
 * generator, and only as its tuned values without one (the page's CSS declares the rest). Every
 * other mode writes what makes it differ from what the page would show anyway, and also each
 * variable another mode writes: mode selectors can match together (`.darkmode` matches in dark
 * high contrast too), so one mode's value must never show through in another.
 */
export function resolveTheme(data, generator, options = {}) {
    const { modes = THEME_MODE_SPECS, page = {} } = options;
    const full = deriveTheme(data, generator, options);
    const [root, ...rest] = modes;
    const rootValues = full[root.name];
    const written = {
        [root.name]: generator ? rootValues : { ...data.modes?.[root.name] },
    };
    const changed = new Set();
    for (const { name } of rest) {
        for (const [variable, value] of Object.entries(full[name])) {
            const shown = generator
                ? rootValues[variable]
                : (page[name]?.[variable] ?? rootValues[variable]);
            if (value !== shown || variable in (data.modes?.[name] ?? {})) {
                changed.add(variable);
            }
        }
    }
    for (const { name } of rest) {
        written[name] = Object.fromEntries([...changed]
            .filter((variable) => full[name][variable] !== undefined)
            .map((variable) => [variable, full[name][variable]]));
    }
    return written;
}
/*
A theme's rules carry an id's weight (`:not(#…)` matches every element but raises specificity),
so they win over the page's own declarations of the same variables wherever those appear: a
stylesheet later in the document (a live example's) would otherwise win on order alone.
*/
const OUTRANK = ':not(#tosi-theme-outrank)';
const outranking = (selector) => selector
    .split(',')
    .map((part) => `${part.trim()}${OUTRANK}`)
    .join(', ');
/** The stylesheet for a theme: each mode's variables under its selector. */
/*
A theme is data, and data must not become CSS of its own: a value like `red;} body{display:none}`
would close the rule and write new ones. A name is letters, digits, `-` and `_`; a value has no
braces, no comment, no `</`, and no `;` outside brackets or quotes, and its brackets and quotes
balance (a `;` inside `url(data:…;base64,…)` is part of the value).

An unquoted `url(…)` is one token that ends at the first `)`, whatever is in it, so a quote inside
hid the rest of the value from this check and not from the browser: `url(a"b);display:none;x:url(c"d)`
(1.21.0 review). A quote, a bracket or an escape has no business in one, so each is refused, and
so is an escape in a function's name, which can spell `url`. A form feed is a newline to CSS.
*/
const SAFE_NAME = /^[A-Za-z0-9_-]+$/;
/** Whether `value` stays one declaration's value, whatever rule it is written into. */
export function isSafeCssValue(value) {
    if (/[{}\n\r\f]|\/\*|\*\/|<\//.test(value))
        return false;
    let quote = '';
    // The identifier just read, and whether any of it was escaped: a function's name, if `(` is next.
    let name = '';
    let escaped = false;
    const stack = [];
    for (let i = 0; i < value.length; i++) {
        const c = value[i];
        if (c === '\\') {
            if (i + 1 >= value.length)
                return false;
            const hex = quote
                ? null
                : /^[0-9a-f]{1,6}\s?/i.exec(value.slice(i + 1, i + 8));
            i += hex ? hex[0].length : 1;
            escaped = true;
            continue;
        }
        if (quote) {
            if (c === quote)
                quote = '';
            continue;
        }
        if (/[\w-]/.test(c) || c > '\u007f') {
            name += c;
            continue;
        }
        if (c === '"' || c === "'") {
            quote = c;
        }
        else if (c === '(') {
            if (escaped)
                return false;
            const rest = value.slice(i + 1);
            if (name.toLowerCase() === 'url' && !/^\s*["']/.test(rest)) {
                const url = rest.slice(0, rest.indexOf(')') + 1);
                if (!url || /["'([\]\\]/.test(url))
                    return false;
                i += url.length;
            }
            else {
                stack.push(')');
            }
        }
        else if (c === '[') {
            stack.push(']');
        }
        else if (c === ')' || c === ']') {
            if (stack.pop() !== c)
                return false;
        }
        else if (c === ';' && stack.length === 0) {
            return false;
        }
        name = '';
        escaped = false;
    }
    return !quote && stack.length === 0;
}
/** The declarations among `resolved` that could escape their rule, as `mode: name`. */
export function unsafeThemeValues(resolved) {
    return Object.entries(resolved).flatMap(([mode, values]) => Object.entries(values)
        .filter(([name, value]) => !SAFE_NAME.test(name) || !isSafeCssValue(value))
        .map(([name]) => `${mode}: ${name}`));
}
/**
 * The stylesheet for `resolved`. A declaration that could escape its rule (see
 * `unsafeThemeValues`) is left out, so a half-typed `url(` in an editor applies nothing yet.
 */
export function themeStyleSheet(resolved, selectors = {}, modes = THEME_MODE_SPECS) {
    const sheet = {};
    for (const [mode, values] of Object.entries(resolved)) {
        const selector = selectors[mode] ?? modes.find((spec) => spec.name === mode)?.selector;
        if (!selector)
            throw new Error(`theme mode "${mode}" has no selector`);
        const rule = {};
        for (const [name, value] of Object.entries(values)) {
            if (SAFE_NAME.test(name) && isSafeCssValue(value))
                rule[ruleKey(name)] = value;
        }
        if (Object.keys(rule).length)
            sheet[outranking(selector)] = rule;
    }
    return sheet;
}
/**
 * Apply a theme to the page, as one stylesheet (`id`, updated in place on every call), and return
 * what it wrote.
 */
export function applyThemeData(data, generator, { id = 'tosi-theme-data', selectors = {}, ...options } = {}) {
    const resolved = resolveTheme(data, generator, options);
    replaceStyleSheet(id, themeStyleSheet(resolved, selectors, options.modes ?? THEME_MODE_SPECS));
    applyThemeFonts(data.fonts);
    return resolved;
}
/** The tosijs-ui component theme (`createTheme`), driven by accent, background and text. */
export const componentThemeGenerator = {
    base: [
        { name: 'accent', kind: 'color', label: 'Accent' },
        { name: 'background', kind: 'color', label: 'Background' },
        { name: 'text', kind: 'color', label: 'Text' },
    ],
    defaults: { accent: '#d92270', background: '#fafafa', text: '#222222' },
    light: (base) => ruleValues(createTheme({
        accent: Color.fromCss(base.accent),
        background: Color.fromCss(base.background),
        text: Color.fromCss(base.text),
    })[':root']),
    dark: (_base, light) => invertedColors(light),
};
/*
How `scheme: 'system'` picks each standard mode: from the device's settings, in CSS, so the right
one is there at first paint. High contrast is light-only, as its class selector is, so dark high
contrast never shows it through.
*/
const SYSTEM_MEDIA = {
    dark: '(prefers-color-scheme: dark)',
    highContrast: '(prefers-contrast: more) and (prefers-color-scheme: light)',
    darkHighContrast: '(prefers-contrast: more) and (prefers-color-scheme: dark)',
};
function presetSheet(theme, { accent, scheme = 'system', root = true, selectors = {} }) {
    const data = accent ? { ...theme, base: { ...theme.base, accent } } : theme;
    const resolved = resolveTheme(data, componentThemeGenerator);
    let sheet = {};
    if (scheme === 'classes') {
        sheet = themeStyleSheet(resolved, selectors);
    }
    else {
        for (const [mode, values] of Object.entries(resolved)) {
            const rules = themeStyleSheet({ [mode]: values }, { [mode]: selectors[mode] ?? ':root' });
            const media = SYSTEM_MEDIA[mode];
            if (!media)
                Object.assign(sheet, rules);
            // themeStyleSheet writes rules only, never a nested map or a string.
            else if (Object.keys(rules).length)
                sheet[`@media ${media}`] = rules;
        }
    }
    if (root) {
        // Zero specificity, so a rule of the app's own wins wherever it says otherwise.
        sheet[':where(:root)'] = {
            background: varDefault.tosiBackdrop(vars.tosiBg),
            backgroundAttachment: 'fixed',
            minHeight: '100%',
            colorScheme: scheme === 'system' ? 'light dark' : 'light',
        };
        if (scheme === 'classes')
            sheet[':where(.darkmode)'] = { colorScheme: 'dark' };
        sheet[':where(body)'] = {
            fontFamily: vars.tosiFontFamily,
            color: vars.tosiText,
        };
    }
    return { sheet, resolved };
}
/**
 * The stylesheet for a theme preset (`tosijs-ui/theme-presets`), or any theme for
 * `componentThemeGenerator`, on an app's own page: every mode, and the page rules that paint it.
 */
export function themePresetStyleSheet(theme, options = {}) {
    return presetSheet(theme, options).sheet;
}
/**
 * Put a theme preset on the page (one stylesheet, `id`, updated in place on every call) and
 * return what it wrote. Links the theme's `fonts`, if it names any; the presets name none.
 */
export function applyThemePreset(theme, { id = 'tosi-theme-preset', ...options } = {}) {
    const { sheet, resolved } = presetSheet(theme, options);
    replaceStyleSheet(id, sheet);
    applyThemeFonts(theme.fonts);
    // The presets define a press; on a touch screen it shows only once this has run (#4739).
    enablePressFeedback();
    return resolved;
}
/** Link the theme's font stylesheets, and unlink ones it no longer uses. */
export function applyThemeFonts(urls = []) {
    const wanted = new Set(urls.map(allowedFontUrl).filter((url) => url !== null));
    for (const link of document.querySelectorAll('link[data-tosi-theme-font]')) {
        if (wanted.has(link.href))
            wanted.delete(link.href);
        else
            link.remove();
    }
    for (const href of wanted) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = href;
        link.setAttribute('data-tosi-theme-font', '');
        document.head.append(link);
    }
}
