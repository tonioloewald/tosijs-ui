/*#
# tooltip

Automatic tooltips for any element with `data-tooltip` or `title` attributes.
Call `initTooltips()` once to activate. By default, `title` attributes are
converted to `data-tooltip` so the browser's native tooltip is replaced.

A tooltip shows under the pointer, and for an element the keyboard has moved the focus to. A
screen reader gets its text as the element's description, and a converted `title` goes on
naming an element that has no other name. Escape, or any other key, hides it.

Calling `initTooltips()` again changes the options.

Tooltip text is parsed as **markdown** (if `marked` is available), so you
can use `*bold*`, `` `code` ``, links, etc.

```js
import { elements } from 'tosijs'
import { initTooltips } from 'tosijs-ui'

const { button, div } = elements

initTooltips()

preview.append(
  div(
    { style: { display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' } },
    button({ dataTooltip: 'Save your work' }, 'Save'),
    button({ dataTooltip: '**Bold** and `code` work' }, 'Markdown'),
    button({ title: 'This was a title attribute' }, 'Title → Tooltip'),
  )
)
```

## Options

```
initTooltips({
  convertTitles: true,  // convert title attrs to data-tooltip (default true)
  delay: 250,           // ms before showing (default 250)
  localize: false,      // pass tooltip text through localize() (default false)
})
```
*/
/*{ "headTitle": "Markdown tooltips — tosijs-ui", "parent": "Components", "description": "Replace native title tooltips with styled ones that render markdown: call initTooltips() once, then use data-tooltip or title." }*/
import { elements, StyleSheet, varDefault } from 'tosijs';
import { marked } from 'marked';
import { popFloat } from './pop-float.js';
import { localizeAt } from './locale-scope.js';
import { chainRadius } from './theme-chain.js';
import { setSanitizedHtml } from './sanitize-html.js';
const { span } = elements;
let tooltipFloat = null;
let showTimeout = null;
let currentTarget = null;
// Shown (or about to be) for the element with the focus, so the pointer moving about elsewhere leaves it.
let shownForFocus = false;
const TOOLTIP_CLASS = 'tosi-tooltip';
const tooltipStyleSpec = {
    [`.${TOOLTIP_CLASS}`]: {
        pointerEvents: 'none',
        padding: varDefault.tosiTooltipPadding('4px 10px'),
        borderRadius: varDefault.tosiTooltipRadius(chainRadius(1.2)),
        background: varDefault.tosiTooltipBg('#333'),
        color: varDefault.tosiTooltipColor('#fff'),
        fontSize: varDefault.tosiTooltipFontSize('13px'),
        lineHeight: '1.4',
        maxWidth: varDefault.tosiTooltipMaxWidth('280px'),
        whiteSpace: 'pre-line',
        boxShadow: varDefault.tosiTooltipShadow('0 2px 8px #0003'),
        position: 'relative',
    },
    [`.${TOOLTIP_CLASS} p`]: {
        margin: '0',
    },
    [`.${TOOLTIP_CLASS} code`]: {
        background: '#fff2',
        padding: '0 4px',
        borderRadius: chainRadius(0.6),
        fontSize: '0.9em',
    },
    [`.${TOOLTIP_CLASS} a`]: {
        color: 'inherit',
    },
    [`.${TOOLTIP_CLASS}::before`]: {
        content: '""',
        position: 'absolute',
        width: '8px',
        height: '8px',
        background: 'inherit',
        transform: 'rotate(45deg)',
    },
    [`.${TOOLTIP_CLASS}.tt-s::before`]: {
        top: '-4px',
        left: 'var(--tosi-tooltip-arrow)',
    },
    [`.${TOOLTIP_CLASS}.tt-n::before`]: {
        bottom: '-4px',
        left: 'var(--tosi-tooltip-arrow)',
    },
    [`.${TOOLTIP_CLASS}.tt-e::before`]: {
        left: '-4px',
        top: 'var(--tosi-tooltip-arrow)',
    },
    [`.${TOOLTIP_CLASS}.tt-w::before`]: {
        right: '-4px',
        top: 'var(--tosi-tooltip-arrow)',
    },
};
// Inject tooltip styles on first use (showTooltip / initTooltips) rather than at
// import, so importing this module has no side effect and it tree-shakes when
// unused. StyleSheet() dedupes by id; the flag avoids re-calling it.
let tooltipStylesInjected = false;
function ensureTooltipStyles() {
    if (tooltipStylesInjected)
        return;
    tooltipStylesInjected = true;
    StyleSheet('tosi-tooltip', tooltipStyleSpec);
}
function hideTooltip() {
    if (showTimeout !== null) {
        clearTimeout(showTimeout);
        showTimeout = null;
    }
    if (tooltipFloat !== null) {
        tooltipFloat.remove();
        tooltipFloat = null;
    }
    currentTarget = null;
    shownForFocus = false;
}
function arrowClass(position) {
    if (position.startsWith('s'))
        return 'tt-s';
    if (position.startsWith('n'))
        return 'tt-n';
    if (position.startsWith('e'))
        return 'tt-e';
    if (position.startsWith('w'))
        return 'tt-w';
    return 'tt-s';
}
function positionArrow(tooltipEl, target, position) {
    const targetRect = target.getBoundingClientRect();
    const tipRect = tooltipEl.getBoundingClientRect();
    const targetCx = targetRect.left + targetRect.width * 0.5;
    const targetCy = targetRect.top + targetRect.height * 0.5;
    let offset;
    if (position.startsWith('s') || position.startsWith('n')) {
        offset =
            Math.max(8, Math.min(tipRect.width - 8, targetCx - tipRect.left)) - 4;
    }
    else {
        offset =
            Math.max(8, Math.min(tipRect.height - 8, targetCy - tipRect.top)) - 4;
    }
    tooltipEl.style.setProperty('--tosi-tooltip-arrow', offset + 'px');
}
function renderText(text, useLocalize, target) {
    if (useLocalize) {
        text = localizeAt(target, text);
    }
    const el = span({ class: TOOLTIP_CLASS, role: 'tooltip' });
    /*
    A tooltip is usually a converted `title`, and a title often holds text the page did not write
    (a user or file name), so the markdown it renders is sanitized (#4342).
    */
    setSanitizedHtml(el, marked.parseInline(text));
    return el;
}
function showTooltip(target, text, useLocalize) {
    ensureTooltipStyles();
    hideTooltip();
    currentTarget = target;
    const { top, left, width } = target.getBoundingClientRect();
    const cx = left + width * 0.5;
    const h = window.innerHeight;
    const w = window.innerWidth;
    const position = ((top > h * 0.5 ? 'n' : 's') +
        (cx > w * 0.5 ? 'w' : 'e'));
    const content = renderText(text, useLocalize, target);
    content.classList.add(arrowClass(position));
    tooltipFloat = popFloat({
        content,
        target,
        position,
        remainOnScroll: 'remove',
        remainOnResize: 'remove',
    });
    requestAnimationFrame(() => {
        if (tooltipFloat && currentTarget) {
            positionArrow(content, target, position);
        }
    });
}
function findTooltipTarget(event) {
    for (const node of event.composedPath()) {
        if (node instanceof HTMLElement && node.dataset.tooltip) {
            return node;
        }
    }
    return null;
}
/*
The tooltip of the element that took the focus: its own, or its component's (the button inside a
`<tosi-select title="…">`). Not that of any ancestor, as for the pointer: a row's tooltip is not
about each button in it.
*/
function tooltipOfFocused(event) {
    for (const node of event.composedPath()) {
        if (!(node instanceof HTMLElement))
            continue;
        if (node.dataset.tooltip || node.title)
            return node;
        if (node.localName.includes('-'))
            return null;
    }
    return null;
}
// Roles, and the elements that have them, that are named by the text inside them.
const NAMED_BY_TEXT = 'button, a, summary, label, td, th, li, option, h1, h2, h3, h4, h5, h6, ' +
    '[role=button], [role=link], [role^=menuitem], [role=option], [role=tab], ' +
    '[role=checkbox], [role=radio], [role=switch], [role=gridcell], [role=row]';
const words = (text) => (text ?? '').replace(/\s+/g, ' ').trim();
/*
A `title` is an element's name when nothing else is, and its description otherwise. Taking the
attribute away to draw our own tooltip took that away too: an icon button had no name once the
pointer had been over it (#4363). So the words stay, where only a screen reader reads them.
*/
function keepTitle(node, text) {
    const named = node.hasAttribute('aria-label') ||
        (node.matches(NAMED_BY_TEXT) && words(node.textContent) !== '');
    // Plain boxes take no name, and a component passes its own on (a11y.ts).
    const plain = /^(DIV|SPAN|P)$/.test(node.tagName) && !node.hasAttribute('role');
    if (!named && !plain)
        node.setAttribute('aria-label', text);
    else if (!node.hasAttribute('aria-describedby'))
        node.setAttribute('aria-description', text);
}
/** Elements whose `aria-description` is their tooltip's, so it can be brought up to date. */
const described = new WeakSet();
function describe(element, text) {
    const own = described.has(element);
    if (!own &&
        (element.hasAttribute('aria-description') ||
            element.hasAttribute('aria-describedby')))
        return;
    const name = words(element.getAttribute('aria-label') || element.textContent);
    if (!text || text === name) {
        if (own)
            element.removeAttribute('aria-description');
        return;
    }
    described.add(element);
    element.setAttribute('aria-description', text);
}
let settings = null;
/**
 * Show tooltips on this page. Call it once; calling it again changes the options.
 */
export function initTooltips(options = {}) {
    ensureTooltipStyles();
    // It used to add another six listeners at each call, never to be removed (#4363).
    const listening = settings !== null;
    settings = { convertTitles: true, delay: 250, localize: false, ...options };
    if (listening)
        return;
    const convert = (node) => {
        if (!settings.convertTitles || !node.title || node.dataset.tooltip)
            return;
        const { title } = node;
        node.dataset.tooltip = title;
        node.removeAttribute('title');
        keepTitle(node, settings.localize ? localizeAt(node, title) : title);
    };
    const showSoon = (target, forFocus) => {
        const text = target.dataset.tooltip;
        if (!text)
            return;
        shownForFocus = forFocus;
        showTimeout = setTimeout(() => {
            showTooltip(target, text, settings.localize);
            shownForFocus = forFocus;
        }, settings.delay);
    };
    document.addEventListener('pointermove', (event) => {
        for (const node of event.composedPath()) {
            if (node instanceof HTMLElement && node.title && !node.dataset.tooltip) {
                convert(node);
                break;
            }
        }
        const target = findTooltipTarget(event);
        if (target === currentTarget || (!target && shownForFocus))
            return;
        hideTooltip();
        if (target)
            showSoon(target, false);
    });
    /*
    For the keyboard as for the pointer: a tooltip that only a mouse could show left out everyone
    who doesn't use one. Only when the keyboard moved the focus, so a click shows nothing new.
    */
    let byKeyboard = false;
    document.addEventListener('focusin', (event) => {
        const target = tooltipOfFocused(event);
        if (!target)
            return;
        convert(target);
        const text = target.dataset.tooltip;
        if (!text)
            return;
        const [control] = event.composedPath();
        if (control instanceof Element) {
            describe(control, words(renderText(text, settings.localize, target).textContent));
        }
        if (!byKeyboard)
            return;
        hideTooltip();
        showSoon(target, true);
    });
    document.addEventListener('focusout', () => {
        if (shownForFocus)
            hideTooltip();
    });
    document.addEventListener('pointerleave', hideTooltip);
    document.addEventListener('pointerdown', () => {
        byKeyboard = false;
        hideTooltip();
    });
    // Captured, so a key a component keeps to itself still counts.
    document.addEventListener('keydown', () => {
        byKeyboard = true;
        hideTooltip();
    }, true);
    window.addEventListener('scroll', hideTooltip, true);
}
