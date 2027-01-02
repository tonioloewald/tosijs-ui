/*
What is wrong with how a page is laid out, for a test to run in it (#5464).

Some breakage throws nothing and fails no test, yet anyone who looks at the page sees it: icons
ten times their size, a header whose buttons sit on each other, a page that slides sideways on
a phone. The case that asked for this was tosijs writing an icon's `viewBox` as `view-box`.

It compares sizes and positions, never pixels, so it reads the same on every OS and with every
font. Measured before it was adopted, at two widths: over ten doc sites and four older versions
of this one it found one thing, and that was true (a page 3 pixels too wide for a phone).

It works in any runner that can run a function in a page, so it must stay self-contained: no
imports, and nothing from outside its own body.
*/
/**
 * What is wrong with this page's layout, one line for each thing; empty when nothing is, or when the
 * page isn't drawn yet, so wait for something it draws first.
 *
 *     expect(await page.evaluate(layoutProblems)).toEqual([])
 */
export function layoutProblems() {
    const problems = [];
    const round = (n) => Math.round(n * 10) / 10;
    const size = (box) => `${round(box.width)} x ${round(box.height)}`;
    const name = (el) => {
        const classes = [...el.classList].slice(0, 2).map((c) => `.${c}`);
        return `<${el.localName}${el.id ? `#${el.id}` : ''}${classes.join('')}>`;
    };
    // What an element is drawn in: its parent, or the component whose shadow DOM it is in.
    const around = (el) => el.parentElement ?? el.getRootNode().host ?? null;
    const where = (el) => {
        const path = [name(el)];
        for (let p = around(el); p && path.length < 4; p = around(p)) {
            path.unshift(name(p));
        }
        return path.join(' ');
    };
    const within = (el, selector) => {
        for (let p = around(el); p; p = around(p))
            if (p.matches(selector))
                return p;
        return null;
    };
    const all = [];
    const collect = (root) => {
        for (const el of root.querySelectorAll('*')) {
            all.push(el);
            if (el.shadowRoot)
                collect(el.shadowRoot);
        }
    };
    collect(document);
    // Drawings. An attribute in the wrong case is ignored without a word.
    const camel = ('attributeName baseFrequency calcMode clipPathUnits filterUnits gradientTransform ' +
        'gradientUnits keyPoints keySplines keyTimes lengthAdjust markerHeight markerUnits ' +
        'markerWidth maskContentUnits maskUnits numOctaves pathLength patternContentUnits ' +
        'patternTransform patternUnits preserveAspectRatio primitiveUnits refX refY repeatCount ' +
        'repeatDur spreadMethod startOffset stdDeviation textLength viewBox').split(' ');
    const meant = new Map(camel.map((c) => [c.replace(/[A-Z]/g, (u) => `-${u.toLowerCase()}`), c]));
    for (const el of all) {
        if (el.namespaceURI !== 'http://www.w3.org/2000/svg')
            continue;
        for (const attribute of el.getAttributeNames()) {
            const right = meant.get(attribute);
            if (right) {
                problems.push(`${where(el)} has \`${attribute}\`, not \`${right}\``);
            }
        }
        if (el.localName !== 'svg')
            continue;
        const box = el.getBoundingClientRect();
        if (!box.width || !box.height)
            continue;
        if (!el.hasAttribute('width') &&
            !el.hasAttribute('viewBox') &&
            Math.abs(box.width - 300) < 1 &&
            Math.abs(box.height - 150) < 1) {
            problems.push(`${where(el)} has no size, so it is drawn 300 x 150`);
        }
        const holder = within(el, 'tosi-icon, button, header, nav');
        const room = holder?.getBoundingClientRect();
        if (holder &&
            room &&
            (box.width > room.width + 1 || box.height > room.height + 1)) {
            problems.push(`${where(el)} is ${size(box)}, more than ${name(holder)} has (${size(room)})`);
        }
    }
    // Neither the page nor what you read on it is wider than its room. Too wide, the page slides
    // sideways and the reading column cuts off what doesn't fit. What may scroll has a scroller
    // of its own, and what is inside that doesn't count.
    const tooWide = (box, left, width) => all
        .filter((el) => {
        const { width: w, height, right } = el.getBoundingClientRect();
        if (!w || !height)
            return false;
        // Words run out of a box that fits, so they are measured too.
        const ends = [right];
        for (const node of el.childNodes) {
            if (node.nodeType !== Node.TEXT_NODE)
                continue;
            const words = document.createRange();
            words.selectNodeContents(node);
            ends.push(words.getBoundingClientRect().right);
        }
        if (Math.max(...ends) <= left + width + 1)
            return false;
        let p = around(el);
        for (; p && p !== box; p = around(p)) {
            if (getComputedStyle(p).overflowX !== 'visible')
                return false;
        }
        return p === box;
    })
        .slice(0, 3)
        .map(where)
        .join(', ');
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth + 1) {
        problems.push(`the page is ${root.scrollWidth} wide in a window of ${root.clientWidth}: ${tooWide(root, -scrollX, root.clientWidth)}`);
    }
    for (const column of document.querySelectorAll('.doc-content')) {
        if (column.scrollWidth <= column.clientWidth + 1)
            continue;
        problems.push(`what is in ${name(column)} is ${column.scrollWidth} wide, and cut off at ${column.clientWidth}: ${tooWide(column, column.getBoundingClientRect().left, column.clientWidth)}`);
    }
    // The header's controls: each has a size, is in it from side to side, and is off the others.
    // (Not from top to bottom: a link may be taller than its bar, to be easier to hit.)
    const header = document.querySelector('tosi-doc-system header');
    if (header) {
        const bar = header.getBoundingClientRect();
        const controls = [
            ...header.querySelectorAll('a, button, input, tosi-search-field'),
        ]
            .filter((el) => el.checkVisibility() &&
            !el.parentElement.closest('a, button, tosi-search-field'))
            .map((el) => ({ el, box: el.getBoundingClientRect() }));
        controls.forEach(({ el, box }, i) => {
            if (!box.width || !box.height) {
                problems.push(`${where(el)} has no size`);
            }
            else if (box.left < bar.left - 1 || box.right > bar.right + 1) {
                problems.push(`${where(el)} is partly outside the header`);
            }
            for (const other of controls.slice(i + 1)) {
                const x = Math.min(box.right, other.box.right) -
                    Math.max(box.left, other.box.left);
                const y = Math.min(box.bottom, other.box.bottom) -
                    Math.max(box.top, other.box.top);
                if (x > 1 && y > 1) {
                    problems.push(`${where(el)} and ${name(other.el)} overlap by ${round(x)} x ${round(y)}`);
                }
            }
        });
    }
    // Live examples keep to the column they are in.
    for (const example of document.querySelectorAll('tosi-example')) {
        const box = example.getBoundingClientRect();
        const column = example.parentElement.getBoundingClientRect();
        if (box.left < column.left - 1 || box.right > column.right + 1) {
            problems.push(`${where(example)} is ${size(box)}, wider than the column it is in (${size(column)})`);
        }
    }
    return problems;
}
