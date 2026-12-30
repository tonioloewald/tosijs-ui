/*
The icon renderer, with no icon data of its own: components import this and register the
icons they draw (see icon-store.ts). `icons.ts` is the public module, and adds the whole set.
*/
import { elements, svgElements, vars, varDefault, withAttributes, } from 'tosijs';
import { iconData, defineUserIcons, allIconsRegistered, loadAllIcons, registerIcons, } from './icon-store.js';
import { splitSuffixes, suffixNumber } from './icon-suffixes.js';
import { iconRules, spinRule, matchRule, drawable, suffixedIcon, } from './icon-rules.js';
export { iconRules } from './icon-rules.js';
export const defineIcons = (newIcons) => {
    const data = iconData;
    const isNew = Object.keys(newIcons).filter((name) => !data[name]);
    defineUserIcons(newIcons);
    /*
    A defined icon always wins over a composition rule that would produce the same name, but
    the author may not know the rule exists. Say so once, here, where the name was chosen, and
    only for a NEW name that reads as the rule's: `checkTestShadow`, not `checkbox` or `unlink`
    (a lowercase run is a word, not a prefix plus an icon, so icon packs stay quiet).
    Overriding a name that already existed, a built-in such as `unlock` or `checkCircle`
    included, is a deliberate choice of that name and never warns, so neither does defining a
    name a second time.
    */
    for (const name of isNew) {
        const readsAsRule = iconRules.some((rule) => {
            const matched = matchRule(rule, name);
            if (matched == null || !drawable(matched.baseName))
                return false;
            return (typeof rule.prefix !== 'string' ||
                name.includes(':') ||
                /[A-Z]/.test(name[rule.prefix.length]));
        });
        if (readsAsRule) {
            console.warn(`icon ${name} is also a composition rule's name; your definition wins`);
        }
    }
};
/** What a value is where no variable is set: `var(--a, var(--b, 2px))` is `2px`. */
const unthemed = (value) => {
    const inner = value.match(/^\s*var\(\s*--[^,)]+(?:,([^]*))?\)\s*$/);
    return inner ? unthemed(inner[1] ?? '') : value.trim();
};
// What an inline style can say about a drawing that an attribute can say as well.
const PAINT = [
    'fill',
    'fill-rule',
    'fill-opacity',
    'stroke',
    'stroke-width',
    'stroke-opacity',
    'stroke-linecap',
    'stroke-linejoin',
    'stroke-miterlimit',
    'stroke-dasharray',
    'opacity',
];
/** Turn an element's inline style into attributes, which mean the same with no page around. */
function bakeStyle(element) {
    for (const name of PAINT) {
        const value = unthemed(element.style.getPropertyValue(name));
        if (value)
            element.setAttribute(name, value);
    }
    element.removeAttribute('style');
}
export const svg2DataUrl = (icon, fill, stroke, strokeWidth) => {
    // Handle composite icons (span wrappers) by finding the inner SVG(s)
    const svgs = icon instanceof SVGElement
        ? [icon]
        : Array.from(icon.querySelectorAll('svg'));
    if (svgs.length > 1) {
        const name = icon.dataset?.icon || 'unknown';
        console.error(`svg2DataUrl: composite icon "${name}" cannot be serialized as a data URL, rendering base icon only`);
    }
    // A copy: the icon may be on the page.
    const svg = svgs[0].cloneNode(true);
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    /*
    Bake inline `style` into presentation ATTRIBUTES first, then let the explicit arguments
    overwrite them: a data-URL image is its own document, so `var(--tosi-icon-*)` resolves to
    nothing in it, and an argument set first would be clobbered (tosijs-ui#68).
  
    The root's too (#4365). An outline icon is drawn by the styles of its <svg>, and so are the
    suffixes (`star50o`, `chevronRight90r`). Dropping them left the browser's default, no stroke
    and a black fill: `check` was a black wedge, and `chevronDown` pointed right.
    */
    const { transform } = svg.style;
    bakeStyle(svg);
    for (const item of svg.querySelectorAll('[style]')) {
        bakeStyle(item);
    }
    if (transform) {
        // On a group whose box is the drawing's: the root's own box is the image's.
        const turned = svgElements.g(...svg.childNodes);
        turned.setAttribute('style', `transform-box:view-box;transform-origin:50% 50%;transform:${transform}`);
        svg.append(turned);
    }
    // About the page it was drawn for, not the picture.
    svg.removeAttribute('aria-hidden');
    for (const name of ['stroke-linecap', 'stroke-linejoin']) {
        if (!svg.hasAttribute(name))
            svg.setAttribute(name, 'round');
    }
    for (const path of svg.querySelectorAll('path, polygon, line, circle, rect, ellipse, polyline')) {
        if (fill !== undefined)
            path.setAttribute('fill', fill);
        if (stroke !== undefined)
            path.setAttribute('stroke', stroke);
        if (strokeWidth !== undefined)
            path.setAttribute('stroke-width', String(strokeWidth));
    }
    // Brackets too, which end a CSS url() and which encodeURIComponent leaves: `rotate(90deg)`, or
    // the `url(#…)` of an icon with a gradient, made the whole value invalid.
    const text = encodeURIComponent(svg.outerHTML).replace(/[()]/g, (bracket) => bracket === '(' ? '%28' : '%29');
    return `url(data:image/svg+xml;charset=UTF-8,${text})`;
};
// Appends _ to names ending in digits to prevent suffix ambiguity
const safeIconSuffix = (name) => /\d$/.test(name) ? name + '_' : name;
/*
The rule list and how names match it live in icon-rules.ts, shared with iconSvg. Spin
animates, so its renderer is installed here.

The rotation is a CSS animation on an HTML span, never on the svg (board #3508). WebKit runs
an animated transform on an SVG element on the main thread, whichever API starts it, so a
loader froze exactly while the page was busy: the one time a loader is on screen. It was also
started with `el.animate()`, which lives in script rather than in the markup, so a clone of
the icon (a list template, `cloneNode`) stood still.

The spinning element is a `<tosi-icon-spin>`, which on connecting adds one shared stylesheet
to whatever root it lands in. A document-level `@keyframes` does not reach an icon in a shadow
root in Chromium or Firefox (measured), and icons are drawn inside shadow-DOM components. A
`<style>` carried inside each icon did reach, but its CSS became part of the `textContent` of
every button holding a spinner, which is what `toHaveText` and caption matching read.

The suffix transform (`spin90Loader40s_30x`) moves to a span OUTSIDE the rotation, so the
icon still spins about its own centre, as it did when the rotation was appended to that
transform, instead of orbiting the offset. Both are `align-self: flex-start` so they stay the
svg's size: stretched by a taller flex container, the rotation's centre left the svg's and
the icon orbited.

Speed and direction are custom properties on the element, so the animation is a rule and
`prefers-reduced-motion` can stop it, as it stops the live-example spinner. The rules are in
`:where()`, so any rule of an adopter's that names `tosi-icon-spin` overrides them.
*/
const SPIN_CSS = '@keyframes tosi-icon-spin{to{transform:rotate(360deg)}}' +
    ':where(tosi-icon-spin){animation:tosi-icon-spin var(--tosi-icon-spin-duration) linear ' +
    'infinite var(--tosi-icon-spin-direction)}' +
    '@media (prefers-reduced-motion:reduce){:where(tosi-icon-spin){animation:none}}';
const spinStyled = new WeakSet();
let spinSheet;
function addSpinStyles(root) {
    if (spinStyled.has(root))
        return;
    // A document or a shadow root; a detached subtree's root is neither and gets styled on
    // connecting.
    const isDocument = root.nodeType === Node.DOCUMENT_NODE;
    if (!isDocument && !root.host)
        return;
    const target = root;
    spinStyled.add(root);
    try {
        if (!spinSheet) {
            spinSheet = new CSSStyleSheet();
            spinSheet.replaceSync(SPIN_CSS);
        }
        target.adoptedStyleSheets = [...target.adoptedStyleSheets, spinSheet];
    }
    catch {
        // No constructable stylesheets (Safari before 16.4): a <style> in the root, not the icon.
        const style = document.createElement('style');
        style.textContent = SPIN_CSS;
        (isDocument ? target.head : target).append(style);
    }
}
class TosiIconSpin extends HTMLElement {
    connectedCallback() {
        addSpinStyles(this.getRootNode());
    }
}
if (globalThis.customElements && !customElements.get('tosi-icon-spin')) {
    customElements.define('tosi-icon-spin', TosiIconSpin);
}
const spinBox = { display: 'inline-flex', alignSelf: 'flex-start' };
spinRule.apply = (baseName, match, parts) => {
    const dps = match[1].replace('_', '-');
    const duration = 360 / Math.abs(parseFloat(dps));
    const direction = dps.startsWith('-') ? 'reverse' : 'normal';
    // Resolve baseName with suffixes intact — they apply to the icon
    const icon = resolveIcon(baseName, []);
    const { transform, transformOrigin } = icon.style;
    icon.style.transform = '';
    icon.style.transformOrigin = '';
    let spun = document.createElement('tosi-icon-spin');
    Object.assign(spun.style, spinBox);
    spun.style.setProperty('--tosi-icon-spin-duration', `${duration}s`);
    spun.style.setProperty('--tosi-icon-spin-direction', direction);
    spun.append(icon);
    if (transform) {
        spun = elements.span({ style: { ...spinBox, transform, transformOrigin } }, spun);
    }
    return wrapIcon(baseName, parts, spun);
};
/*
An icon is a picture beside a caption, or in a control that has a name of its own, so a screen
reader passes over it. Unnamed, Chrome and Safari announce it as "image" (a rating read out ten
of them). Give it an `aria-label` (or a `title`) where it says something nothing else does.
*/
function describeIcon(icon) {
    const name = icon.getAttribute('aria-label') || icon.getAttribute('title');
    if (name || icon.hasAttribute('aria-labelledby')) {
        if (name && !icon.hasAttribute('aria-label'))
            icon.setAttribute('aria-label', name);
        if (!icon.hasAttribute('role'))
            icon.setAttribute('role', 'img');
    }
    else if (!icon.hasAttribute('role') && !icon.querySelector('title')) {
        icon.setAttribute('aria-hidden', 'true');
    }
}
let iconIdCounter = 0;
// The theme's icon variables, then <tosi-icon>'s private ones (see SvgIcon), then the default.
const iconSize = varDefault.tosiIconSize(varDefault.tosiIconHostSize('16px'));
const iconStrokeWidth = varDefault.tosiIconStrokeWidth(varDefault.tosiIconHostStrokeWidth('2px'));
const iconStrokeLinecap = varDefault.tosiIconStrokeLinecap(varDefault.tosiIconHostStrokeLinecap('round'));
const iconStrokeLinejoin = varDefault.tosiIconStrokeLinejoin(varDefault.tosiIconHostStrokeLinejoin('round'));
const iconFill = (fallback) => varDefault.tosiIconFill(varDefault.tosiIconHostFill(fallback));
/*
An icon's own styles are defaults: a property the caller's props already set is left alone.
They used to be assigned over the caller's, so `icons.star({ style: { fill: 'currentColor' } })`
stayed an outline without a word (#4736).
*/
function styleDefault({ style }, property, value) {
    if (!style.getPropertyValue(property))
        style.setProperty(property, value);
}
/** What is drawn for a name nobody registered: `square`, where that is a drawing. */
const placeholder = (parts) => {
    const { square } = iconData;
    return makeIcon(square?.startsWith('<')
        ? square
        : '<svg class="stroked" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/></svg>', parts);
};
function makeIcon(spec, parts) {
    const div = elements.div();
    div.innerHTML = spec;
    const sourceSvg = div.querySelector('svg');
    // Uniquify IDs (clipPath, mask, gradient, etc.) to prevent collisions
    const idEls = sourceSvg.querySelectorAll('[id]');
    if (idEls.length > 0) {
        const idMap = new Map();
        for (const el of idEls) {
            const oldId = el.id;
            const newId = `tosi_svg_id_${++iconIdCounter}`;
            idMap.set(oldId, newId);
            el.id = newId;
        }
        // Update all url(#...) and href references
        const html = sourceSvg.innerHTML;
        let updated = html;
        for (const [oldId, newId] of idMap) {
            const escaped = oldId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            updated = updated
                .replace(new RegExp(`url\\(#${escaped}\\)`, 'g'), `url(#${newId})`)
                .replace(new RegExp(`href="#${escaped}"`, 'g'), `href="#${newId}"`);
        }
        if (updated !== html) {
            sourceSvg.innerHTML = updated;
        }
    }
    const classes = new Set(sourceSvg.classList);
    classes.add('tosi-icon');
    const svg = svgElements.svg({ viewBox: sourceSvg.getAttribute('viewBox') }, ...parts, ...sourceSvg.children);
    // Added to the caller's: a `class` among the parts took the place of these (#4365).
    svg.classList.add(...classes);
    const style = (property, value) => styleDefault(svg, property, value);
    /*
    Each reads the theme's --tosi-icon-* variable, then the private --tosi-icon-host-* one that
    <tosi-icon> sets from the pre-1.6 names, then the default (#5673).
    */
    style('stroke-width', iconStrokeWidth);
    // Round ends and corners, as <tosi-icon> and the feather/lucide geometry assume.
    style('stroke-linecap', iconStrokeLinecap);
    style('stroke-linejoin', iconStrokeLinejoin);
    if (classes.has('stroked') && classes.has('filled')) {
        /*
        An outline in the ink over a knockout in the colour behind it, as tosijs-3d draws them.
        `filled` alone used to win here, which removed every stroke. A path that should stay
        open carries its own `fill="none"` from the generator (tosijs-ui#249).
        */
        style('stroke', varDefault.tosiIconStroke('currentColor'));
        style('fill', varDefault.tosiIconKnockout(varDefault.tosiBg('#fafafa')));
    }
    else if (classes.has('filled')) {
        style('stroke', 'none');
        style('fill', 'currentColor');
    }
    else if (classes.has('stroked')) {
        style('stroke', varDefault.tosiIconStroke('currentColor'));
        // Honor an explicit fill (default none) so a stroked icon can also be
        // filled — the modern single-icon model (e.g. a star that's outlined when
        // empty and solid when active).
        style('fill', iconFill('none'));
    }
    else {
        style('stroke', varDefault.tosiIconStroke('currentColor'));
        // An icon with neither class fills with the ink, except inside <tosi-icon>, whose
        // host fill is none.
        style('fill', iconFill('currentColor'));
    }
    style('height', iconSize);
    describeIcon(svg);
    return svg;
}
/** Wrap icon elements in a composite container (for custom function rules) */
export function wrapIcon(prop, parts, ...children) {
    // The caller's attributes, as makeIcon takes them; what they put IN an icon has no place here.
    const props = parts.filter((part) => part && typeof part === 'object' && !('nodeType' in part));
    const wrapper = elements.span({ dataIcon: prop }, ...props, ...children);
    wrapper.classList.add('tosi-icon-composite');
    styleDefault(wrapper, 'display', 'inline-flex');
    styleDefault(wrapper, 'position', 'relative');
    styleDefault(wrapper, 'pointer-events', 'none');
    describeIcon(wrapper);
    return wrapper;
}
function composeIcon(prop, parts) {
    for (const rule of iconRules) {
        const matched = matchRule(rule, prop);
        // Only apply if baseName draws (an icon, or another rule: `un:check:square`), and the
        // rule shortened the name: a prefix that matched nothing is not applying to anything.
        if (!matched ||
            matched.baseName.length >= prop.length ||
            !drawable(matched.baseName))
            continue;
        const result = rule.apply(safeIconSuffix(matched.baseName), matched.match, parts);
        if (typeof result === 'string')
            return resolveIcon(result, parts);
        if (result)
            return result;
    }
    return null;
}
// Redirect names being resolved right now, so a redirect cycle ends instead of recursing.
const expanding = new Set();
// The suffix grammar lives in icon-suffixes.ts, shared with iconSvg.
function parseStyleSuffixes(name) {
    const split = splitSuffixes(name);
    if (!split)
        return null;
    const { baseName } = split;
    const data = iconData;
    // Accept if baseName is in iconData, or matches a composition rule prefix
    if (!data[baseName]) {
        if (!iconRules.some((rule) => matchRule(rule, baseName)))
            return null;
    }
    const style = {};
    const suffixes = split.tokens;
    const transforms = [];
    for (const s of suffixes) {
        const code = s[s.length - 1];
        if (code === 'F' || code === 'S') {
            const raw = s.slice(1, -1);
            const isHex = /^[0-9a-fA-F]{3,8}$/.test(raw);
            const value = isHex ? '#' + raw : vars[raw];
            if (code === 'F') {
                style.fill = value;
            }
            else {
                style.stroke = value;
            }
        }
        else if (code === 'W') {
            style.strokeWidth = s.slice(0, -1);
        }
        else {
            const val = suffixNumber(s);
            switch (code) {
                case 'o':
                    style.opacity = String(val / 100);
                    break;
                case 's':
                    transforms.push(`scale(${val / 100})`);
                    break;
                case 'x':
                    transforms.push(`translateX(${val}%)`);
                    break;
                case 'y':
                    transforms.push(`translateY(${val}%)`);
                    break;
                case 'r':
                    transforms.push(`rotate(${val}deg)`);
                    break;
                case 'f':
                    transforms.push(val === 0 ? 'scaleX(-1)' : 'scaleY(-1)');
                    break;
            }
        }
    }
    if (transforms.length > 0) {
        style.transform = transforms.join(' ');
        style.transformOrigin = '50% 50%';
    }
    return { baseName, style };
}
/** Resolve an icon name through the full pipeline (redirects, suffixes, rules, stacking) */
export function resolveIcon(prop, parts) {
    if (prop.endsWith('_'))
        prop = prop.slice(0, -1);
    const data = iconData;
    // Direct match or redirect chain
    let name = prop;
    const seen = new Set();
    for (let spec = data[name]; spec; spec = data[name]) {
        if (spec.startsWith('<'))
            return makeIcon(spec, parts);
        seen.add(name);
        name = spec;
        if (seen.has(name)) {
            console.warn(`icon ${prop} redirects in a cycle`);
            return placeholder(parts);
        }
    }
    if (name !== prop) {
        /*
        A redirect's target goes through the WHOLE pipeline, stacking included. Handling rules
        and suffixes here and leaving `$` to the checks below tested `prop`, which has no `$`, so
        every named composite drew the placeholder (#224). `expanding` stops a redirect that
        names itself (`a: 'a$b'`) from recursing forever.
        */
        if (!expanding.has(prop)) {
            expanding.add(prop);
            try {
                const icon = resolveIcon(name, parts);
                // A named composite answers to its name, not to the composition it stands for.
                if (icon.classList.contains('tosi-icon-composite')) {
                    ;
                    icon.dataset.icon = prop;
                }
                return icon;
            }
            finally {
                expanding.delete(prop);
            }
        }
        console.warn(`icon ${prop} redirects in a cycle`);
        return placeholder(parts);
    }
    // Stack: foo$bar$baz → baz on bottom, bar on top, foo on top
    if (prop.includes('$')) {
        const segments = prop.split('$');
        // Last segment is the base (sets the size), rest are overlays
        const base = resolveIcon(segments[segments.length - 1], []);
        const overlays = segments
            .slice(0, -1)
            .reverse()
            .map((layer) => {
            const icon = resolveIcon(layer, []);
            Object.assign(icon.style, {
                position: 'absolute',
                inset: '0',
                width: '100%',
                height: '100%',
            });
            return icon;
        });
        return wrapIcon(prop, parts, base, ...overlays);
    }
    // Suffixes on a registered icon win over a rule (suffixedIcon, #3295). A rule still
    // applies when its suffixes are on an icon only the rule makes (`spin90Loader50o`).
    const parsed = parseStyleSuffixes(prop);
    if (!suffixedIcon(prop)) {
        const composed = composeIcon(prop, parts);
        if (composed)
            return composed;
    }
    if (parsed) {
        const icon = resolveIcon(parsed.baseName, parts);
        Object.assign(icon.style, parsed.style);
        return icon;
    }
    // Not registered here: it may be a built-in this page has not loaded yet.
    if (prop && !allIconsRegistered())
        return lateIcon(prop, parts);
    if (prop) {
        // Inside a redirect, also name what the caller asked for: a typo in a defineIcons
        // target is otherwise reported under a name that appears nowhere in their code.
        const via = expanding.size > 0 ? ` (requested as ${[...expanding].join(' → ')})` : '';
        console.warn(`icon ${prop} does not exist${via}`);
    }
    return placeholder(parts);
}
/*
A name that is not registered yet draws an empty icon of the same size, then the whole set
loads and the real icon takes its place. Resolving again after the load gives the usual
answer, so a name that does not exist still warns and still draws the placeholder square.
An icon that has left the document by then has nowhere to go and stays empty.
*/
function lateIcon(prop, parts) {
    const pending = makeIcon('<svg class="tosi-icon-pending" viewBox="0 0 24 24"></svg>', []);
    loadAllIcons().then(() => pending.replaceWith(resolveIcon(prop, parts)));
    return pending;
}
/*
The creator behind each generated `tosijs-ui/icons/<name>` module. It registers the icon when
the module loads, which an ES module does once however many importers it has, so two
components drawing the same icon share one copy and one registration, and a bundler drops
every icon nobody imports. A redirect's module imports its target's, so `chevronDown` brings
`chevronRight` with it and no importer has to know.
*/
export function iconCreator(name, spec) {
    registerIcons({ [name]: spec });
    return ((...parts) => resolveIcon(name, parts));
}
export const icons = new Proxy(iconData, {
    get(target, prop) {
        return (...parts) => resolveIcon(prop, parts);
    },
});
export class SvgIcon extends withAttributes({
    icon: '',
    size: 0,
    fill: '',
    stroke: '',
    // 0 is the theme's width (--tosi-icon-stroke-width). It was 1 and never applied (#4736).
    strokeWidth: 0,
}) {
    static preferredTagName = 'tosi-icon';
    /*
    The element reads the theme's --tosi-icon-* variables and never declares them: a declaration
    here beat a size or stroke set on :root or an ancestor (#5673). The pre-1.6 names
    (--xin-icon-*, --icon-*) worked only inside <tosi-icon>, so they still do, through private
    --tosi-icon-host-* variables its icons read after the theme's.
    */
    static lightStyleSpec = {
        ':host': {
            _tosiIconHostSize: varDefault.xinIconSize('16px'),
            _tosiIconHostStrokeWidth: varDefault.xinIconStrokeWidth(varDefault.iconStrokeWidth('2px')),
            _tosiIconHostStrokeLinejoin: varDefault.iconStrokeLinejoin('round'),
            _tosiIconHostStrokeLinecap: varDefault.iconStrokeLinecap('round'),
            _tosiIconHostFill: varDefault.xinIconFill(varDefault.iconFill('none')),
            display: 'inline-flex',
            verticalAlign: 'text-bottom',
            stroke: 'currentColor',
            strokeWidth: iconStrokeWidth,
            strokeLinejoin: iconStrokeLinejoin,
            strokeLinecap: iconStrokeLinecap,
            fill: iconFill('none'),
            height: iconSize,
        },
        ':host svg, :host .tosi-icon-composite': {
            height: iconSize,
        },
    };
    render() {
        super.render();
        this.textContent = '';
        const style = {};
        if (this.size) {
            style.height = this.size + 'px';
            this.style.setProperty('--tosi-icon-size', `${this.size}px`);
            // Legacy alias
            this.style.setProperty('--xin-icon-size', `${this.size}px`);
        }
        if (this.stroke)
            style.stroke = this.stroke;
        if (this.strokeWidth)
            style.strokeWidth = String(this.strokeWidth);
        if (this.fill) {
            style.fill = this.fill;
        }
        // A named <tosi-icon> is a picture with that name; the drawing in it says nothing.
        const name = this.getAttribute('aria-label') || this.title;
        if (name && !this.hasAttribute('role'))
            this.setAttribute('role', 'img');
        this.append(icons[this.icon]({ style }));
    }
}
export const svgIcon = SvgIcon.elementCreator();
