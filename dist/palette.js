/*#
# palette

`<tosi-palette>` looks like a small search field. Click it (or press its shortcut) and it
opens a centred modal: a query field on top, ranked results below, and the keys to drive it
along the bottom. It is the "command palette" pattern, for search, navigation, or anything else
you can turn a query into a list of things to pick.

Results come from **sources**: functions from the query to a list of results, or a promise of
one. A slow source shows a spinner and never holds up the fast ones; one that takes longer than
`timeout` milliseconds (10 seconds by default) is abandoned and says so. Each keystroke aborts
the previous search's sources through the `signal` they are given.

Rows can be different kinds of thing: a result's `kind` picks a **renderer** for it, and any
kind without one gets the default row (an icon, the title with the query highlighted, a
one-line description and a path). Results are ranked by `score` and grouped by `group`; set
`rank` to order them yourself. With nothing typed, `quickLinks` are listed instead.

Choosing a result fires `action` (with the result as `event.detail`) and calls the result's own
`action`, then closes the palette, unless that `action` returns `false`.

```js
import { tosiPalette, postNotification } from 'tosijs-ui'

const fruit = ['Apple', 'Apricot', 'Banana', 'Blackberry', 'Cherry', 'Grape', 'Mango', 'Orange']

const palette = tosiPalette({
  placeholder: 'Search fruit and colours',
  shortcut: 'mod+k',
  quickLinks: [
    { title: 'Apple', description: 'A quick link, shown before you type', icon: 'star' },
    { title: 'Cherry', icon: 'star' },
  ],
  sources: [
    // a plain function: answers at once
    (query) =>
      fruit
        .filter((name) => name.toLowerCase().includes(query.toLowerCase()))
        .map((name) => ({
          title: name,
          description: `${name} is a fruit`,
          path: `fruit/${name.toLowerCase()}`,
          icon: 'heart',
          group: 'Fruit',
          score: name.toLowerCase().startsWith(query.toLowerCase()) ? 2 : 1,
        })),
    // an async function: the palette shows a spinner until it answers
    async (query, { signal }) => {
      await new Promise((resolve) => setTimeout(resolve, 600))
      if (signal.aborted) return []
      return ['red', 'green', 'blue']
        .filter((colour) => colour.includes(query.toLowerCase()))
        .map((colour) => ({
          title: colour,
          kind: 'colour',
          group: 'Colours (slow source)',
          colour,
        }))
    },
  ],
  // a renderer for one kind of row
  renderers: {
    colour: (result) => {
      const row = document.createElement('div')
      row.style.cssText = 'display:flex;align-items:center;gap:8px'
      const swatch = document.createElement('span')
      swatch.style.cssText = `width:16px;height:16px;border-radius:4px;background:${result.colour}`
      row.append(swatch, result.title)
      return row
    },
  },
})
palette.addEventListener('action', (event) => {
  postNotification({ message: `You chose ${event.detail.title}`, duration: 2 })
})
preview.append(palette)
```
```test
test('opens a centred modal, ranks results and closes on a choice', async () => {
  const palette = preview.querySelector('tosi-palette')
  palette.open()
  const dialog = palette.querySelector('dialog')
  expect(dialog.open).toBe(true)
  palette.search('ap')
  const titles = [...palette.querySelectorAll('[role="option"]')].map((o) => o.textContent)
  expect(titles[0]).toContain('Apple')
  expect(titles.some((t) => t.includes('Grape'))).toBe(true)
  palette.close()
  expect(dialog.open).toBe(false)
})
```

## Properties

- `placeholder` — the hint in the field, and in the trigger.
- `localizer` — a function every caption the palette owns goes through before it is shown
  or announced (the placeholder, `emptyCaption`, `quickLinksCaption`, the footer's Navigate,
  Select and Close, and the Search and Clear names), such as `localize` from `tosijs-ui`. Call `queueRender()` when the locale changes. A function rather
  than a `localized` attribute so the palette does not import the localization module (and,
  through it, `<tosi-select>`) for every page that uses it.
- `shortcut` — a key that opens it from anywhere on the page, such as `mod+k` (`mod` is ⌘ on a
  Mac and Ctrl elsewhere). Empty by default: a page decides whether it wants a global shortcut.
  The modifiers are `mod`, `meta` (also `cmd`), `ctrl`, `shift` and `alt` (also `option`); a
  shortcut naming any other is ignored, with a console warning, rather than binding the bare
  key. When two palettes share a shortcut, the first to see the keystroke opens. One with no
  modifier, such as `/`, is left alone while somebody is typing in a field.
- `multiline` — the query is a growing text box: Enter chooses, Shift+Enter starts a new line,
  and ↑/↓ move through results only from the first or last line. For a prompt rather than a
  search.
- `timeout` — milliseconds before a slow source is abandoned (default 10000).
- `sources`, `renderers`, `rank`, `quickLinks` — described above.
- `value` — the query. Setting it from code puts it in the field (and searches, when the
  palette is open), so `open()` after setting `value` starts from that query.

- `trigger` — what shows on the page: `field` (default) the search-field pill, which shrinks
  to its icon when it has less than `compactWidth` pixels (160); `icon`, always just the icon;
  `none`, nothing at all, for a palette opened from code or its `shortcut`. Any other value
  falls back to `field`, with one console warning naming the value.

`open()`, `close()` and `search(query)` drive it from code, so any button can open it. Pressing Enter with no result
chosen fires `action` with `{ query }` as its detail, so a multiline prompt can be submitted.

```typescript
interface PaletteResult {
  title: string
  description?: string
  path?: string
  icon?: string | Element // an icon name, or an element
  kind?: string           // picks a renderer
  group?: string
  score?: number          // higher first
  action?: (result: PaletteResult, palette: TosiPalette) => void | boolean
}
```

## Helpers

`rankResults(results)` is the default ranking (grouped, best first), `defaultPaletteRow(result,
query)` the default row, and `highlight(text, query)` the row's title with each query word in a
`<mark>`, as nodes, never HTML. `matchesShortcut(event, shortcut)` and
`describeShortcut(shortcut)` (⌘K on a Mac, Ctrl K elsewhere) are the shortcut rules.
*/
/*{ "headTitle": "<tosi-palette> command palette — tosijs-ui", "parent": "Components", "description": "<tosi-palette> is a command palette: a search field that opens a keyboard-driven modal of ranked results from sources you supply." }*/
import { elements, vars, varDefault, withAttributes, } from 'tosijs';
import { icons } from './icon-core.js';
import { search as searchIcon } from './icons/search.js';
import { loader as loaderIcon } from './icons/loader.js';
import { x as xIcon } from './icons/x.js';
import { isKey, isMac, isTyping } from './pressed-key.js';
import { chainElevation, chainRadius, chainSurface, chainSurfaceFilter, chainText, } from './theme-chain.js';
const { button, span, kbd, div, dialog, input, textarea, mark } = elements;
const MODIFIERS = ['mod', 'meta', 'ctrl', 'shift', 'alt'];
const MODIFIER_ALIASES = {
    cmd: 'meta',
    command: 'meta',
    control: 'ctrl',
    option: 'alt',
};
const warnedShortcuts = new Set();
const TRIGGERS = ['field', 'icon', 'none'];
const warnedTriggers = new Set();
/** Does this keydown match a shortcut such as `mod+k` or `ctrl+shift+p`? */
export function matchesShortcut(event, shortcut) {
    const parts = shortcut
        .toLowerCase()
        .split('+')
        .map((p) => p.trim());
    const wanted = parts.pop();
    const modifiers = parts.map((p) => MODIFIER_ALIASES[p] ?? p);
    // An unknown modifier used to be ignored, so `hyper+k` bound the bare k key page-wide.
    const unknown = modifiers.filter((p) => !MODIFIERS.includes(p));
    if (unknown.length) {
        if (!warnedShortcuts.has(shortcut)) {
            warnedShortcuts.add(shortcut);
            console.warn(`tosi-palette: shortcut "${shortcut}" has unknown modifier(s) ${unknown.join(', ')} and is ignored; use ${MODIFIERS.join(', ')}`);
        }
        return false;
    }
    if (!wanted || !isKey(event, wanted))
        return false;
    const want = new Set(modifiers);
    const mod = want.has('mod');
    const meta = want.has('meta') || (mod && isMac());
    const ctrl = want.has('ctrl') || (mod && !isMac());
    return (event.metaKey === meta &&
        event.ctrlKey === ctrl &&
        event.shiftKey === want.has('shift') &&
        event.altKey === want.has('alt'));
}
/** The shortcut in `aria-keyshortcuts` form: `mod+k` is `Meta+K` on a Mac, `Control+K` elsewhere. */
export function ariaShortcut(shortcut) {
    const mac = isMac();
    const names = {
        mod: mac ? 'Meta' : 'Control',
        meta: 'Meta',
        ctrl: 'Control',
        shift: 'Shift',
        alt: 'Alt',
    };
    return shortcut
        .split('+')
        .map((p) => {
        const raw = p.trim().toLowerCase();
        const part = MODIFIER_ALIASES[raw] ?? raw;
        return names[part] ?? (part.length === 1 ? part.toUpperCase() : part);
    })
        .join('+');
}
/** The shortcut as a person reads it: `mod+k` is ⌘K on a Mac, Ctrl K elsewhere. */
export function describeShortcut(shortcut) {
    const mac = isMac();
    return shortcut
        .split('+')
        .map((p) => {
        const raw = p.trim().toLowerCase();
        const part = MODIFIER_ALIASES[raw] ?? raw;
        if (part === 'mod')
            return mac ? '⌘' : 'Ctrl';
        if (part === 'meta')
            return '⌘';
        if (part === 'ctrl')
            return mac ? '⌃' : 'Ctrl';
        if (part === 'shift')
            return mac ? '⇧' : 'Shift';
        if (part === 'alt')
            return mac ? '⌥' : 'Alt';
        return part.length === 1 ? part.toUpperCase() : part;
    })
        .join(mac ? '' : ' ');
}
/** `text` with every occurrence of the query's words wrapped in <mark>, as nodes (no HTML). */
export function highlight(text, query) {
    const tokens = query
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean)
        .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!tokens.length)
        return [document.createTextNode(text)];
    // split() with a capture group alternates text, match, text…: odd indices are matches.
    // Decide that BEFORE dropping empty pieces, or the parity shifts.
    return text
        .split(new RegExp(`(${tokens.join('|')})`, 'gi'))
        .map((part, i) => part === ''
        ? null
        : i % 2 === 1
            ? mark(part)
            : document.createTextNode(part))
        .filter((node) => node !== null);
}
/** Group by `group`, groups in the order of their best result, best first within each. */
export function rankResults(results) {
    const sorted = results
        .map((result, i) => ({ result, i }))
        .sort((a, b) => (b.result.score ?? 0) - (a.result.score ?? 0) || a.i - b.i)
        .map(({ result }) => result);
    const groups = new Map();
    for (const result of sorted) {
        const key = result.group ?? '';
        if (!groups.has(key))
            groups.set(key, []);
        groups.get(key).push(result);
    }
    return [...groups.values()].flat();
}
const iconFor = (icon) => {
    if (icon instanceof Element)
        return icon;
    if (!icon)
        return null;
    const make = icons[icon];
    return typeof make === 'function' ? make() : null;
};
/** The row a result gets when its kind has no renderer of its own. */
export function defaultPaletteRow(result, query) {
    return div({ class: 'palette-row' }, span({ class: 'palette-icon' }, iconFor(result.icon) ?? ''), div({ class: 'palette-text' }, div({ class: 'palette-title' }, ...highlight(result.title, query)), result.description
        ? div({ class: 'palette-description' }, result.description)
        : '', result.path ? div({ class: 'palette-path' }, result.path) : ''));
}
export class TosiPalette extends withAttributes({
    placeholder: 'Search',
    shortcut: '',
    multiline: false,
    timeout: 10000,
    quickLinksCaption: 'Quick links',
    trigger: 'field',
    compactWidth: 160,
    emptyCaption: 'No results',
}) {
    static preferredTagName = 'tosi-palette';
    static lightStyleSpec = {
        ':host': {
            touchAction: 'manipulation',
            display: 'inline-flex',
        },
        ':host > .palette-trigger': {
            display: 'flex',
            alignItems: 'center',
            gap: vars.spacing50,
            width: '100%',
            font: 'inherit',
            // #0009, not #0008: 4.46:1 on a near-white field, just under AA's 4.5:1 (#3572).
            color: varDefault.paletteTriggerColor('#0009'),
            background: varDefault.inputBg('#fff'),
            border: 'none',
            borderRadius: varDefault.searchFieldRadius(varDefault.inputRadius(vars.spacing50)),
            boxShadow: varDefault.inputBorderShadow('inset 0 0 2px #0006'),
            padding: `${vars.spacing25} ${vars.spacing50}`,
            cursor: 'pointer',
            textAlign: 'left',
        },
        // `trigger="icon"`, or a field squeezed narrower than `compactWidth`: just the icon.
        ':host.-icon > .palette-trigger': {
            justifyContent: 'center',
            width: 'auto',
            marginLeft: 'auto',
            background: 'transparent',
            boxShadow: 'none',
            color: 'inherit',
            padding: vars.spacing25,
        },
        ':host.-icon > .palette-trigger > .palette-trigger-label, :host.-icon > .palette-trigger > kbd': {
            display: 'none',
        },
        // `trigger="none"`: opened only from code or its shortcut. The host stays rendered, because
        // a modal <dialog> inside a display:none ancestor is not shown even in the top layer.
        ':host.-no-trigger > .palette-trigger': {
            display: 'none',
        },
        // The trigger's shortcut hint is plain text: an outline inside the field's own outline
        // read as a second control. The hints in the open palette keep theirs.
        // No fade either: the hint is text, and must stay as readable as the label (AA, #3520).
        ':host > .palette-trigger > kbd': {
            boxShadow: 'none',
        },
        ':host > .palette-trigger > .palette-trigger-label': {
            flex: '1 1 auto',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
        },
        ':host kbd, :host > dialog kbd': {
            lineHeight: 'normal',
            alignSelf: 'center',
            font: 'inherit',
            fontSize: vars.fontSize75,
            padding: `0 ${vars.spacing25}`,
            borderRadius: vars.spacing25,
            boxShadow: 'inset 0 0 0 1px #0003',
            whiteSpace: 'nowrap',
        },
        ':host > dialog': {
            /*
            The theme's `--tosi-*` colours first. The palette is often placed in a header that
            recolours its own text (white on a brand bar, by redefining `--text-color`), and the
            dialog is in that header's subtree, so `--text-color` gave white text on a light dialog.
            `--tosi-text` is set once at the root and resolved there, so it survives.
            */
            _paletteBg: chainSurface('#fff'),
            _paletteColor: chainText('#222'),
            _paletteAccent: varDefault.tosiAccent(varDefault.brandColor('#0064d2')),
            // A tint of the accent, so the active row follows the theme (pink on the doc site).
            _paletteActiveBg: `color-mix(in srgb, ${vars.paletteAccent} 12%, transparent)`,
            width: 'min(40em, calc(100vw - 32px))',
            maxHeight: 'min(36em, calc(100vh - 64px))',
            marginTop: '10vh',
            padding: 0,
            border: 'none',
            borderRadius: chainRadius(2),
            background: vars.paletteBg,
            backdropFilter: chainSurfaceFilter,
            color: vars.paletteColor,
            boxShadow: chainElevation.high('0 10px 40px #0005'),
            overflow: 'hidden',
            flexDirection: 'column',
            // Its own text metrics: a palette placed in a header inherits the header's (a line
            // height sized for the site title, and nowrap), which tripled every row's height.
            lineHeight: 1.35,
            whiteSpace: 'normal',
            textAlign: 'left',
            fontSize: varDefault.fontSize('16px'),
        },
        ':host > dialog[open]': {
            display: 'flex',
        },
        ':host > dialog::backdrop': {
            background: '#0004',
            backdropFilter: 'blur(2px)',
        },
        ':host > dialog .palette-header': {
            display: 'flex',
            alignItems: 'flex-start',
            gap: vars.spacing50,
            padding: vars.spacing,
            boxShadow: '0 1px 0 #0002',
            background: 'transparent',
            color: 'inherit',
        },
        ':host > dialog .palette-header > svg, :host > dialog .palette-header .palette-spinner': {
            flex: '0 0 auto',
            marginTop: vars.spacing25,
            opacity: 0.6,
        },
        ':host > dialog .palette-input': {
            flex: '1 1 auto',
            font: 'inherit',
            fontSize: vars.fontSize125,
            color: 'inherit',
            background: 'transparent',
            border: 'none',
            outline: 'none',
            padding: 0,
            resize: 'none',
            boxShadow: 'none',
            borderRadius: 0,
            lineHeight: 1.4,
            maxHeight: '8em',
        },
        ':host > dialog .palette-clear[hidden]': {
            display: 'none',
        },
        ':host > dialog .palette-clear': {
            flex: '0 0 auto',
            background: 'transparent',
            border: 'none',
            boxShadow: 'none',
            padding: vars.spacing25,
            cursor: 'pointer',
            color: 'inherit',
            opacity: 0.6,
        },
        ':host > dialog .palette-list': {
            flex: '1 1 auto',
            overflowY: 'auto',
            padding: vars.spacing50,
            overscrollBehavior: 'contain',
        },
        ':host > dialog .palette-group': {
            padding: `${vars.spacing50} ${vars.spacing}`,
            fontSize: vars.fontSize90,
            opacity: 0.6,
        },
        ':host > dialog .palette-status': {
            padding: vars.spacing,
            opacity: 0.6,
        },
        ':host > dialog [role="option"]': {
            padding: `${vars.spacing50} ${vars.spacing}`,
            borderRadius: vars.spacing50,
            cursor: 'pointer',
            background: 'transparent',
            color: 'inherit',
        },
        ':host > dialog [role="option"].-active': {
            background: vars.paletteActiveBg,
        },
        ':host > dialog .palette-row': {
            display: 'flex',
            alignItems: 'center',
            gap: vars.spacing,
            minWidth: 0,
        },
        ':host > dialog .palette-icon': {
            flex: '0 0 auto',
            display: 'flex',
            opacity: 0.6,
        },
        ':host > dialog [role="option"].-active .palette-icon': {
            color: vars.paletteAccent,
            opacity: 1,
        },
        ':host > dialog .palette-text': {
            flex: '1 1 auto',
            minWidth: 0,
        },
        ':host > dialog .palette-title': {
            fontWeight: 600,
        },
        ':host > dialog .palette-title mark': {
            background: 'transparent',
            color: 'inherit',
            textDecoration: 'underline',
        },
        ':host > dialog .palette-description, :host > dialog .palette-path': {
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
        },
        ':host > dialog .palette-path': {
            fontSize: vars.fontSize90,
            opacity: 0.6,
        },
        ':host > dialog [role="option"].-active .palette-path': {
            color: vars.paletteAccent,
            opacity: 1,
        },
        ':host > dialog .palette-footer': {
            display: 'flex',
            alignItems: 'center',
            gap: vars.spacing50,
            padding: `${vars.spacing50} ${vars.spacing}`,
            fontSize: vars.fontSize90,
            boxShadow: '0 -1px 0 #0002',
        },
        ':host > dialog .palette-footer .elastic': {
            flex: '1 1 auto',
        },
        ':host > dialog .palette-keys': {
            display: 'flex',
            alignItems: 'center',
            gap: vars.spacing50,
        },
        ':host > dialog .palette-close': {
            display: 'flex',
            alignItems: 'center',
            gap: vars.spacing50,
            font: 'inherit',
            color: 'inherit',
            background: 'transparent',
            border: 'none',
            boxShadow: 'none',
            padding: `${vars.spacing25} ${vars.spacing50}`,
            borderRadius: vars.spacing50,
            cursor: 'pointer',
            lineHeight: 'inherit',
        },
        '@media (hover: hover)': {
            ':host > dialog .palette-close:hover': {
                background: vars.paletteActiveBg,
            },
        },
        // A touch screen has no arrow keys or Escape to hint at.
        '@media (hover: none) and (pointer: coarse)': {
            'tosi-palette > dialog .palette-keys, tosi-palette > dialog .palette-close > kbd': {
                display: 'none',
            },
        },
        '@keyframes tosi-palette-spin': {
            from: { transform: 'rotate(0deg)' },
            to: { transform: 'rotate(360deg)' },
        },
        ':host > dialog .palette-spinner': {
            display: 'inline-flex',
            animation: 'tosi-palette-spin 1s linear infinite',
        },
        ':host > dialog .palette-spinner[hidden]': {
            display: 'none',
        },
    };
    sources = [];
    renderers = {};
    rank = null;
    quickLinks = [];
    query = '';
    /** The query. Setting it from code updates the field, and re-searches when open. */
    get value() {
        return this.query;
    }
    set value(query) {
        query = String(query ?? '');
        if (query === this.query)
            return;
        if (this.dialogElement?.open) {
            this.search(query);
        }
        else {
            this.query = query;
            if (this.field)
                this.field.value = query;
        }
    }
    /** What is listed now, in order. */
    results = [];
    active = -1;
    searching = null;
    generation = 0;
    pending = 0;
    problems = [];
    dialogElement = null;
    listElement = null;
    spinner = null;
    field = null;
    listId = `tosi-palette-${Math.random().toString(36).slice(2, 8)}`;
    handleDocumentKeydown = (event) => {
        // Another palette (or the page) already took this keystroke: one shortcut opens one dialog.
        if (event.defaultPrevented)
            return;
        // `/` in a field is a slash.
        if (!this.shortcut || isTyping(event))
            return;
        if (!matchesShortcut(event, this.shortcut))
            return;
        event.preventDefault();
        if (this.dialogElement?.open)
            this.close();
        else
            this.open();
    };
    handleFieldInput = () => {
        this.grow();
        this.search(this.field.value);
    };
    handleFieldKeydown = (event) => {
        const field = this.field;
        const atStart = field.selectionStart === 0 && field.selectionEnd === 0;
        const atEnd = field.selectionStart === field.value.length;
        const multiline = field instanceof HTMLTextAreaElement;
        switch (event.key) {
            case 'ArrowDown':
                if (multiline && !atEnd && field.value.includes('\n'))
                    return;
                event.preventDefault();
                this.moveActive(1);
                break;
            case 'ArrowUp':
                if (multiline && !atStart && field.value.includes('\n'))
                    return;
                event.preventDefault();
                this.moveActive(-1);
                break;
            case 'Enter':
                if (event.shiftKey && multiline)
                    return;
                if (event.isComposing)
                    return;
                event.preventDefault();
                if (this.results[this.active])
                    this.choose(this.results[this.active]);
                else
                    this.submit();
                break;
        }
    };
    handleListPointer = (event) => {
        const option = event.target.closest('[role="option"]');
        if (!option)
            return;
        const index = Number(option.dataset.index);
        if (event.type === 'click')
            this.choose(this.results[index]);
        else if (index !== this.active)
            this.setActive(index);
    };
    handleDialogClick = (event) => {
        // A click on the backdrop lands on the <dialog> itself.
        if (event.target === this.dialogElement)
            this.close();
    };
    handleCancel = (event) => {
        event.preventDefault();
        this.close();
    };
    closeClicked = () => {
        this.close();
    };
    clearField = () => {
        this.field.value = '';
        this.grow();
        this.search('');
        this.field.focus();
    };
    /**
     * Localizes every caption the palette owns (see `localizer` in the docs above); `null` shows
     * them as they are. Declared before `content`, which reads it.
     */
    localizer = null;
    content = () => [
        button({
            class: 'palette-trigger',
            part: 'trigger',
            type: 'button',
            ariaHaspopup: 'dialog',
            // Named from the start by its label text, not first at render(): a trigger with no
            // name is a button a screen reader announces as just "button". render() adds an
            // aria-label only for the icon trigger, which shows no text.
            onClick: () => this.open(),
        }, searchIcon(), span({ class: 'palette-trigger-label', part: 'label' }, this.hint), kbd({ part: 'shortcut', hidden: true })),
        dialog({
            part: 'dialog',
            ariaLabel: this.localized('Search'),
            onCancel: this.handleCancel,
            onClick: this.handleDialogClick,
        }, div({ class: 'palette-header' }, searchIcon(), span({ class: 'palette-spinner', hidden: true }, loaderIcon()), div({ class: 'palette-field', style: { display: 'contents' } }), button({
            class: 'palette-clear',
            // Shown only with something to clear: an ✕ in a dialog's corner reads as "close".
            hidden: true,
            type: 'button',
            title: this.localized('Clear'),
            ariaLabel: this.localized('Clear'),
            onClick: this.clearField,
        }, xIcon())), div({
            class: 'palette-list',
            role: 'listbox',
            id: this.listId,
            onClick: this.handleListPointer,
            onMousemove: this.handleListPointer,
        }), div({ class: 'palette-footer' }, span({ class: 'palette-keys' }, kbd('↑'), kbd('↓'), span({ class: 'palette-caption', 'data-caption': 'Navigate' }, this.localized('Navigate')), kbd('↵'), span({ class: 'palette-caption', 'data-caption': 'Select' }, this.localized('Select'))), span({ class: 'elastic' }), 
        // A button as well as a key hint: on a phone it is the way to close.
        button({
            class: 'palette-close',
            type: 'button',
            onClick: this.closeClicked,
        }, span({ class: 'palette-caption', 'data-caption': 'Close' }, this.localized('Close')), kbd('Esc')))),
    ];
    /*
    A field trigger shrinks to its icon when the room it is given drops below `compactWidth`. The
    host's width comes from its container (give it a flex basis and `min-width`), not from its
    content: if hiding the label shrank the host, it would never grow back.
    */
    resizeObserver = null;
    compact = false;
    handleResize = () => {
        const compact = this.clientWidth < Number(this.compactWidth);
        if (compact !== this.compact) {
            this.compact = compact;
            this.queueRender();
        }
    };
    /** The placeholder as shown. */
    get hint() {
        return this.localized(this.placeholder);
    }
    /** Any caption the palette shows or speaks, through `localizer` (tosijs-ui#247). */
    localized(caption) {
        return this.localizer ? this.localizer(caption) : caption;
    }
    connectedCallback() {
        super.connectedCallback();
        document.addEventListener('keydown', this.handleDocumentKeydown);
        if (typeof ResizeObserver === 'function') {
            this.resizeObserver = new ResizeObserver(this.handleResize);
            this.resizeObserver.observe(this);
        }
    }
    disconnectedCallback() {
        super.disconnectedCallback();
        document.removeEventListener('keydown', this.handleDocumentKeydown);
        this.resizeObserver?.disconnect();
        this.resizeObserver = null;
    }
    /** The query field: a text box when `multiline`, re-made when that changes. */
    ensureField() {
        const wantArea = Boolean(this.multiline);
        if (this.field && this.field instanceof HTMLTextAreaElement === wantArea)
            return this.field;
        const props = {
            class: 'palette-input',
            part: 'input',
            role: 'combobox',
            autocomplete: 'off',
            spellcheck: false,
            ariaAutocomplete: 'list',
            ariaControls: this.listId,
            ariaExpanded: 'true',
            ariaLabel: this.hint,
            onInput: this.handleFieldInput,
            onKeydown: this.handleFieldKeydown,
        };
        const field = wantArea
            ? textarea({ ...props, rows: 1 })
            : input({ ...props, type: 'text' });
        if (this.field)
            this.field.replaceWith(field);
        else
            this.querySelector('.palette-field').append(field);
        field.value = this.query;
        this.field = field;
        return field;
    }
    grow() {
        const field = this.field;
        if (!(field instanceof HTMLTextAreaElement))
            return;
        field.style.height = 'auto';
        field.style.height = `${field.scrollHeight}px`;
    }
    open() {
        this.dialogElement = this.querySelector('dialog');
        this.listElement = this.querySelector('.palette-list');
        this.spinner = this.querySelector('.palette-spinner');
        const field = this.ensureField();
        field.placeholder = this.hint;
        // showModal() puts the dialog in the top layer, above everything. Do not raise the
        // element: it also holds the trigger, which then stayed above a maximized example.
        if (!this.dialogElement.open)
            this.dialogElement.showModal();
        field.focus();
        field.select();
        this.grow();
        this.search(field.value);
    }
    close() {
        this.searching?.abort();
        /*
        Back to the trigger only if focus was in the palette. An action that focused something
        else (a dialog it opened, a field it filled) keeps that focus: closing took it away (#5412).
        The dialog itself hands focus back to its opener when it closes, which covers no trigger.
        */
        const focusWasInside = this.dialogElement?.contains(document.activeElement) ?? false;
        if (this.dialogElement?.open)
            this.dialogElement.close();
        if (focusWasInside) {
            this.querySelector('.palette-trigger')?.focus();
        }
    }
    /** Run every source for `query`, listing results as each answers. */
    search(query) {
        if (this.field && this.field.value !== query) {
            this.field.value = query;
            this.grow();
        }
        this.query = query;
        const clear = this.querySelector('.palette-clear');
        if (clear)
            clear.hidden = query === '';
        this.searching?.abort();
        const controller = new AbortController();
        this.searching = controller;
        const generation = ++this.generation;
        this.problems = [];
        this.active = -1;
        const collected = this.sources.map(() => []);
        if (query.trim() === '') {
            this.pending = 0;
            this.show(this.quickLinks.map((link) => ({
                ...link,
                group: link.group ?? this.localized(this.quickLinksCaption),
            })), query);
            return;
        }
        const update = () => {
            if (generation !== this.generation)
                return;
            const all = collected.flat();
            this.show(this.rank ? this.rank(all, query) : rankResults(all), query);
        };
        this.pending = 0;
        const timeoutMs = Number(this.timeout) || 10000;
        this.sources.forEach((source, i) => {
            let answer;
            try {
                answer = source(query, { signal: controller.signal, palette: this });
            }
            catch (error) {
                this.problems.push(String(error.message ?? error));
                return;
            }
            if (!(answer instanceof Promise)) {
                collected[i] = answer ?? [];
                return;
            }
            this.pending++;
            let timer;
            const timedOut = new Promise((resolve) => {
                timer = setTimeout(() => resolve('timeout'), timeoutMs);
            });
            Promise.race([answer, timedOut])
                .then((result) => {
                if (generation !== this.generation)
                    return;
                if (result === 'timeout') {
                    this.problems.push('A source took too long and was skipped');
                }
                else {
                    collected[i] = result ?? [];
                }
            })
                .catch((error) => {
                if (generation !== this.generation || controller.signal.aborted)
                    return;
                this.problems.push(String(error?.message ?? error));
            })
                .finally(() => {
                clearTimeout(timer);
                if (generation !== this.generation)
                    return;
                this.pending--;
                update();
            });
        });
        update();
    }
    /** List `results`, keeping the first one active. */
    show(results, query) {
        this.results = results;
        const list = this.listElement ?? this.querySelector('.palette-list');
        if (!list)
            return;
        if (this.spinner)
            this.spinner.hidden = this.pending === 0;
        const rows = [];
        let group;
        results.forEach((result, index) => {
            if ((result.group ?? '') !== (group ?? '') ||
                (index === 0 && result.group)) {
                group = result.group;
                if (group)
                    rows.push(div({ class: 'palette-group', role: 'presentation' }, group));
            }
            const render = (result.kind && this.renderers[result.kind]) || defaultPaletteRow;
            rows.push(div({
                role: 'option',
                id: `${this.listId}-${index}`,
                ariaSelected: 'false',
                'data-index': String(index),
            }, render(result, query)));
        });
        if (!results.length &&
            query.trim() &&
            this.pending === 0 &&
            !this.problems.length) {
            rows.push(div({ class: 'palette-status' }, this.localized(this.emptyCaption)));
        }
        for (const problem of this.problems)
            rows.push(div({ class: 'palette-status' }, problem));
        list.replaceChildren(...rows);
        this.setActive(results.length ? 0 : -1);
    }
    setActive(index) {
        const list = this.listElement;
        if (!list)
            return;
        list.querySelector('[role="option"].-active')?.classList.remove('-active');
        list
            .querySelectorAll('[role="option"][aria-selected="true"]')
            .forEach((option) => option.setAttribute('aria-selected', 'false'));
        this.active = index;
        const option = index >= 0 ? list.querySelector(`#${this.listId}-${index}`) : null;
        if (option) {
            option.classList.add('-active');
            option.setAttribute('aria-selected', 'true');
            option.scrollIntoView({ block: 'nearest' });
            this.field?.setAttribute('aria-activedescendant', option.id);
        }
        else {
            this.field?.removeAttribute('aria-activedescendant');
        }
    }
    moveActive(step) {
        if (!this.results.length)
            return;
        const count = this.results.length;
        this.setActive((this.active + step + count) % count);
    }
    /** Act on a result: the `action` event, then its own action, then close (unless it said not to). */
    choose(result) {
        if (!result)
            return;
        this.dispatchEvent(new CustomEvent('action', { detail: result, bubbles: true }));
        const keepOpen = result.action?.(result, this) === false;
        if (!keepOpen)
            this.close();
    }
    /** Enter with nothing chosen: hand the query itself to whoever listens. */
    submit() {
        this.dispatchEvent(new CustomEvent('action', {
            detail: { query: this.query },
            bubbles: true,
        }));
    }
    /** `trigger`, or `field` (with one console warning per value) when it is not one we know. */
    get triggerMode() {
        const trigger = String(this.trigger);
        if (TRIGGERS.includes(trigger))
            return trigger;
        if (!warnedTriggers.has(trigger)) {
            warnedTriggers.add(trigger);
            console.warn(`tosi-palette: unknown trigger "${trigger}"; using "field" (expected ${TRIGGERS.join(', ')})`);
        }
        return 'field';
    }
    render() {
        super.render();
        const mode = this.triggerMode;
        this.classList.toggle('-icon', mode === 'icon' || (mode === 'field' && this.compact));
        this.classList.toggle('-no-trigger', mode === 'none');
        const label = this.querySelector('.palette-trigger-label');
        if (label)
            label.textContent = this.hint;
        // Every other caption it owns, so a locale change reaches them too (tosijs-ui#247).
        for (const caption of this.querySelectorAll('.palette-caption'))
            caption.textContent = this.localized(caption.dataset.caption);
        this.querySelector('dialog')?.setAttribute('aria-label', this.localized('Search'));
        const clear = this.querySelector('.palette-clear');
        if (clear) {
            clear.title = this.localized('Clear');
            clear.setAttribute('aria-label', this.localized('Clear'));
        }
        const hint = this.querySelector('.palette-trigger > kbd');
        if (hint) {
            hint.hidden = !this.shortcut;
            hint.textContent = this.shortcut ? describeShortcut(this.shortcut) : '';
        }
        /*
        The trigger's name. As a field, its visible text names it ("Search ⌘K"), so the name always
        contains what a sighted voice-control user reads and says (WCAG 2.5.3; an aria-label of
        "Search (⌘K)" failed it on every doc site, #3569). As an icon nothing visible names it, so it
        needs an aria-label. The shortcut is announced through aria-keyshortcuts either way.
        */
        const trigger = this.querySelector('.palette-trigger');
        if (trigger) {
            if (this.classList.contains('-icon'))
                trigger.setAttribute('aria-label', this.hint);
            else
                trigger.removeAttribute('aria-label');
            if (this.shortcut)
                trigger.setAttribute('aria-keyshortcuts', ariaShortcut(this.shortcut));
            else
                trigger.removeAttribute('aria-keyshortcuts');
        }
        // The open palette's field too, so a locale change while it is open reaches it.
        if (this.field) {
            this.field.placeholder = this.hint;
            this.field.setAttribute('aria-label', this.hint);
        }
        if (this.dialogElement?.open)
            this.ensureField();
    }
}
export const tosiPalette = TosiPalette.elementCreator();
