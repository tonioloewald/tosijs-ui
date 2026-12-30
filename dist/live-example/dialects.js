/*
The dialect registry (#184): the ONE list of languages an example's source block can be
written in, and how each one becomes a running example.

`js`, `tjs` and `ts` are built-in entries, not special cases beside a hook. A site adds its own
(tjs-lang's AJS, say) with `registerDialect`, in its bundle entry, before the doc system
starts; a fence in that language then becomes a live example like any other.

A dialect either TRANSFORMS (source → JavaScript that the example then runs as usual) or RUNS
(it executes the source itself — a VM, a fuel budget, capabilities it closes over). tosijs-ui
never depends on what a `run` dialect uses: the site's registration closes over it.
*/
import { elements } from 'tosijs';
import { BUILT_IN_DIALECTS, registerLiveLanguage, } from '../doc-system/example-policy.js';
import { loadTjsDocs, loadTransform } from './code-transform.js';
import { withoutExports } from './without-exports.js';
// Empty specs: the built-ins' behaviour lives in `loadTransform`, and the tab label and editor
// mode default to the name, which is what `tjs`/`ts` examples have always had.
const BUILT_IN = Object.fromEntries([...BUILT_IN_DIALECTS].map((name) => [name, {}]));
const registry = new Map(Object.entries(BUILT_IN));
/**
 * Add a dialect, or replace a built-in one (`registerDialect('tjs', { transform })` runs tjs
 * examples through the site's own tjs-lang build instead of the pinned copy).
 *
 * Call it before the doc system starts: examples take their dialect when they are created,
 * and a fence in an unregistered language is shown as plain code.
 */
export function registerDialect(name, spec) {
    if (!spec.transform === !spec.run) {
        throw new Error(`registerDialect('${name}'): give exactly one of \`transform\` or \`run\``);
    }
    registerLiveLanguage(name);
    registry.set(name.toLowerCase(), spec);
}
/** The registered spec for a dialect, or `undefined`. */
export function getDialect(name) {
    return registry.get(name.toLowerCase());
}
/** Is this dialect's `js`/`tjs`/`ts` built-in still in place (not replaced by the site)? */
export function isBuiltInDialect(name) {
    const key = name.toLowerCase();
    return BUILT_IN[key] !== undefined && registry.get(key) === BUILT_IN[key];
}
/**
 * The transform an example in `name` runs its source through, or `undefined` for a `run`
 * dialect (which executes the source itself). An unknown name runs as plain JavaScript —
 * the same thing an unregistered language's example did before there was a registry.
 */
export async function dialectTransform(name, options = {}) {
    const spec = getDialect(name);
    if (spec === undefined)
        return loadTransform('js');
    if (isBuiltInDialect(name)) {
        if (name.toLowerCase() === 'tjs')
            noticeTjs();
        return loadTransform(name.toLowerCase());
    }
    if (spec.run)
        return undefined;
    const transform = spec.transform;
    // An example is the body of a function, where `export` is an error: a compiler that keeps the one
    // its source had needs no more than this.
    return async (code) => {
        const result = await transform(code, options);
        const { code: js, body } = result;
        return {
            ...result,
            code: await withoutExports(js),
            ...(typeof body === 'string' && { body: await withoutExports(body) }),
        };
    };
}
let noticedTjs = false;
/** The page's half of the notice; a build says it too (`tjsNotice` in build-warnings.ts). */
function noticeTjs() {
    if (noticedTjs)
        return;
    noticedTjs = true;
    console.warn('The built-in `tjs` dialect goes in tosijs-ui 1.23. Register your own with registerDialect: ' +
        'https://ui.tosijs.net/migrating/#1220');
}
const { pre } = elements;
/**
 * Show a `run` dialect's result below the example's preview: a string as written, anything
 * else as JSON (falling back to `String()` for what JSON cannot represent).
 */
export function showDialectResult(preview, value) {
    let text;
    if (typeof value === 'string') {
        text = value;
    }
    else {
        try {
            text = JSON.stringify(value, null, 2) ?? String(value);
        }
        catch {
            text = String(value);
        }
    }
    preview.append(pre({ class: 'dialect-result' }, text));
}
/**
 * @internal Not supported API: it discards a site's own overrides of the built-ins.
 *
 * Put the built-ins back — for TESTS only. The registry is module state, and Bun shares
 * module state across every test file in a process, so a test that overrides `tjs` must undo
 * it or every later file inherits the override.
 */
export function resetBuiltInDialectsForTests() {
    for (const [name, spec] of Object.entries(BUILT_IN))
        registry.set(name, spec);
}
/**
 * The Docs-tab markdown for a source in `name`: the dialect's own `docs`, or for the built-in
 * `tjs`, tjs-lang's generated docs when its browser bundle provides them. '' for none.
 */
export async function dialectDocs(name, source, options = {}) {
    const spec = getDialect(name);
    if (spec?.docs)
        return (await spec.docs(source, options)) ?? '';
    if (name === 'tjs' && isBuiltInDialect('tjs')) {
        const generate = await loadTjsDocs();
        return generate ? generate(source) : '';
    }
    return '';
}
