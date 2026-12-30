import { withoutExports } from './without-exports.js';
export const AsyncFunction = (async () => {
    /* placeholder */
}).constructor;
/**
 * Thrown by `rewriteImports` when an example has a static import the environment
 * can't satisfy (a non-context package with no import-resolver). This is NOT a code
 * defect — the code is fine, the doc environment just doesn't provide the dependency
 * — so the build check treats it as a *warning* (the block is display-only) rather
 * than a fatal error, and can tell it apart from a real syntax/transpile error.
 */
export class UnsupportedImportError extends Error {
    statement;
    constructor(message, 
    /** The offending `import …` statement. */
    statement) {
        super(message);
        this.statement = statement;
        this.name = 'UnsupportedImportError';
    }
}
/**
 * Sanitize a context module key into a JS identifier used as the binding name in rewritten
 * imports and as the AsyncFunction parameter. Must be applied consistently on both sides —
 * e.g. `'tosijs-ui'` -> `tosijsui`, `'@babylonjs/core'` -> `babylonjscore`.
 *
 * THE ONE COPY. `test-harness.ts` carried its own `key.replace(/-/g, '')`, which stripped
 * hyphens and left slashes and `@` — so a perfectly ordinary specifier like
 * `'tosijs-3d/demo-utils'` became the parameter name `tosijs3d/demoutils` and every test in
 * that file died with V8's "Arg string terminates parameters early" (tosijs-ui#111/#112).
 * The examples on the same page rendered fine, because THEY used this function. Two copies of
 * one rule, and only one of them maintained.
 *
 * A context key is an import specifier — a string. Nothing about `'@scope/pkg'` suggests it
 * must also be a valid identifier, so this makes one rather than demanding one.
 */
export function contextVarName(key) {
    const stripped = key.replace(/[^a-zA-Z0-9_$]/g, '');
    /*
    A leading digit is still not an identifier, and `'3d-tools'` is a name someone will pick.
    Reserved words are the same problem wearing a different hat — `'class'`, `'new'`, `'import'`
    are all plausible package names. Prefixing is enough for both, and keeps the result readable
    in a stack trace, which a hash would not.
    */
    if (!stripped)
        return '_ctx';
    if (/^[0-9]/.test(stripped) || RESERVED.has(stripped))
        return `_${stripped}`;
    return stripped;
}
/*
Parameter names, not general JS: only words that cannot appear in a parameter list matter here.
`await` is included because a doc test body is async.
*/
const RESERVED = new Set(('break case catch class const continue debugger default delete do else enum export extends ' +
    'false finally for function if implements import in instanceof interface let new null ' +
    'package private protected public return static super switch this throw true try typeof ' +
    'var void while with yield await').split(' '));
/**
 * Turn context keys into a parameter list a Function constructor will accept.
 *
 * Sanitizing each key independently is not sufficient: `'tosijs-3d'` and `'tosijs/3d'` both
 * reduce to `tosijs3d`, and duplicate parameter names are a SyntaxError in a strict body — which
 * a doc test is.
 *
 * A collision THROWS, and deliberately does not quietly rename. `rewriteImports` derives its
 * binding from the same rule, so a suffixed parameter (`tosijs3d2`) would leave one of the two
 * modules bound to a name no rewritten import ever references — importing from it would return
 * undefined, at runtime, with nothing to read. Two specifiers that reduce to one identifier is a
 * genuine ambiguity in the configuration, and the only useful thing to do with an ambiguity is
 * name it. The message is the whole point: "Arg string terminates parameters early" is what this
 * replaces.
 */
export function contextParamNames(keys) {
    const byName = new Map();
    return keys.map((key) => {
        const name = contextVarName(key);
        const already = byName.get(name);
        if (already !== undefined) {
            throw new Error(`example context keys ${JSON.stringify(already)} and ${JSON.stringify(key)} both reduce to the identifier "${name}", so an import from one of them could not be ` +
                `told from the other. Rename one of the context keys.`);
        }
        byName.set(name, key);
        return name;
    });
}
/*
The parts of tosijs-ui that the page's bundle has all of, by name: `import { tosiQr } from
'tosijs-ui/qr'` is what an app writes, for what the root leaves out, and in an example it is the
page's own copy. Any other part (`tosijs-ui/qr-svg`) is a module like any other package's, and so is
any other package's subpath (`three/examples/…`). code-transform.test.ts compares this with the
bundle.
*/
const PAGE_PARTS = ('ab-test affix babylon-3d barcode bodymovin-player carousel checklist checklist-panel ' +
    'code-editor color-input crud css-value css-value-forms data-table dialog diff doc-browser ' +
    'editable-rect filter-builder float form gamepad hash-state header highlight-block icon-core ' +
    'icon-svg icons layout live-example localize make-sorter mapbox markdown-viewer match-shortcut ' +
    'menu month natural-compare notifications otp page-schematic palette password-strength ' +
    'pocket-bar pop-float qr rating rich-text router schema-form search-field segmented select ' +
    'side-nav size-break sizer splitter tab-selector tag tag-list theme theme-chain theme-data ' +
    'theme-editor theme-fonts theme-presets tooltip track-drag value-renderer via-tag').split(' ');
const specifierPattern = (key) => key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
    (key === 'tosijs-ui' ? `(?:/(?:${PAGE_PARTS.join('|')})(?:\\.js)?)?` : '');
/** What a `test` block is given beside `preview` and the context's modules. */
export const TEST_GLOBALS = [
    'expect',
    'test',
    'describe',
    'waitMs',
    'waitFor',
];
/*
The imports in a piece of code, found once for everything below that asks (#4350). Comments,
strings, and template literals come first in the pattern, so the word `import` inside one is text.
A regular expression literal with a lone quote in it can hide the rest of its line, and no more.

Not a parser: an example's imports are rewritten before its types are gone, whatever its dialect,
and most examples need nothing else parsed.
*/
const IMPORTS = new RegExp([
    /\/\/[^\n]*/,
    /\/\*[^]*?\*\//,
    /(?<![\w$.])import\s*(?:(?<clause>(?:[\w$\s,*]|\{[^}]*\})+?)\bfrom\s*)?(?<quote>['"])(?<from>[^'"\n]+)\k<quote>/,
    // Anything else that opens a line as one, for the error.
    /(?<=(?:^|\n)[ \t]*)import\s+['"{*\w][^\n]*/,
    /'(?:\\[^]|[^'\\\n])*'/,
    /"(?:\\[^]|[^"\\\n])*"/,
    /`(?:\\[^]|[^`\\])*`/,
]
    .map((part) => part.source)
    .join('|'), 'g');
function* importsIn(code) {
    for (const match of code.matchAll(IMPORTS)) {
        const { clause, from } = match.groups;
        if (from !== undefined || /^import\b/.test(match[0]))
            yield { text: match[0], at: match.index, clause, from };
    }
}
/** What an import binds. `{}` when that is only types, and null when it can't be read. */
function readClause(text) {
    const clause = text.replace(/\/\*[^]*?\*\/|\/\/[^\n]*/g, ' ').trim();
    // `import type X from`, and not `import type from` or `import type, { X } from`.
    if (/^type\b(?=\s*[\w$*{])/.test(clause))
        return {};
    const m = clause.match(/^(?:([\w$]+)\s*(?:,\s*|$))?(?:\*\s*as\s+([\w$]+)|\{([^}]*)\})?$/);
    if (!m)
        return null;
    const named = m[3]
        ?.split(',')
        .map((name) => name.trim())
        .filter((name) => name && !/^type\s+(?!as\b)/.test(name))
        .map((name) => name.replace(/^(\S+)\s+as\s+([\w$]+)$/, '$1: $2'))
        .join(', ');
    return { byDefault: m[1], namespace: m[2], named };
}
/**
 * The names a clause takes that `code` can't do without, `default` among them. (Not what is read from
 * `* as ns`.) In `import { popMenu, MenuItem }` the second is a type, which no page has, and nothing
 * there says so. Our types have a capital, and so have classes: a name with one counts where the code
 * makes it, extends it, calls it, or asks it for something (1.22.0 re-review).
 */
function namesNeeded({ byDefault, named }, code) {
    const taken = (named ?? '')
        .split(',')
        .map((name) => name.split(':').map((part) => part.trim()))
        .filter(([name]) => name);
    if (byDefault)
        taken.unshift(['default', byDefault]);
    let text;
    const isUsed = (name) => {
        text ??= code.replace(IMPORTS, ' ');
        const it = `(?<![\\w$.])${name.replaceAll('$', '\\$')}(?![\\w$])`;
        return new RegExp(`\\b(?:new|instanceof|class\\b[^{]*?\\bextends)\\s+${it}|${it}[ \\t]*(?:\\(|\\?\\.|\\.[\\w$])`).test(text);
    };
    return taken
        .filter(([name, local = name]) => {
        const says = name === 'default' ? local : name;
        return !/^[A-Z]/.test(says) || isUsed(local);
    })
        .map(([name]) => name);
}
/**
 * Which of a page's modules an import is from. The longest name first: a subpath the site provides
 * itself is that, and not part of its package.
 */
function moduleFinder(contextKeys) {
    const modules = [...contextKeys]
        .sort((a, b) => b.length - a.length)
        .map((key) => ({
        key,
        name: contextVarName(key),
        is: new RegExp(`^${specifierPattern(key)}$`),
    }));
    return (from) => from ? modules.find(({ is }) => is.test(from)) : undefined;
}
/** The import-resolver prefix, if the SW was registered on this page (runtime). */
function resolverPrefix() {
    return globalThis.__TOSI_IMPORT_RESOLVER?.prefix;
}
/**
 * Fail with a sentence, not a destructuring error, when an example imports a module the site
 * listed in its context but never supplied (#210 item 4).
 *
 * `bundleEntry` REPLACES tosijs-ui's bundle, and with it the `xinjs` / `xinjsui` globals the
 * doc system reads its default context from. The key is then present and its value
 * `undefined`, so `import { elements } from 'tosijs-ui'` became `const { elements } =
 * undefined` and the reader was told "Cannot destructure property 'elements' of 'tosijsui'"
 * about a line they did not write.
 *
 * And when it supplies tosijs-ui without a part that an example takes something from: that name
 * would be undefined, and say so wherever it was first used. (With the import resolver on, the part
 * is fetched: see rewriteImport.)
 */
export function assertContextProvided(code, context) {
    const moduleOf = moduleFinder(Object.keys(context));
    for (const { clause, from } of importsIn(code)) {
        const key = clause && moduleOf(from)?.key;
        if (!key)
            continue;
        if (context[key] == null)
            throw new Error(`This example imports from '${key}', but this site's bundle does not ` +
                `provide '${key}' to examples. A custom bundleEntry replaces the bundle ` +
                `that used to supply it. In the bundle entry, import the module and hand it to ` +
                `the doc system — for tosijs-ui: \`import * as tosijsUi from 'tosijs-ui'\` then ` +
                `\`globalThis.xinjsui = tosijsUi\` (or set <tosi-doc-system>'s \`context\`).`);
        if (from === key || resolverPrefix())
            continue;
        const missing = namesNeeded(readClause(clause) ?? {}, code).filter((name) => !(name in Object(context[key])));
        if (missing.length)
            throw new Error(`This example imports \`${missing.join('`, `')}\` from '${from}', which this page's ` +
                `bundle doesn't have. In the bundle entry, hand it to the examples with the rest: ` +
                `\`import * as part from '${from}'\` then ` +
                `\`globalThis.xinjsui = { ...tosijsUi, ...part }\`. Or turn on importResolver, ` +
                `which fetches it.`);
    }
}
/**
 * `rewriteImports` for code that is about to RUN against a context: checks first that every
 * module it imports was actually supplied (`assertContextProvided`). Tests, inline tjs tests
 * and `executeCode` go through this. The example itself pairs the two calls by hand in
 * execution.ts, because a pre-compiled example skips the rewrite but still needs the check.
 * The REPL deliberately uses plain `rewriteImports`: a REPL line is not a module.
 */
export function rewriteContextImports(code, context) {
    assertContextProvided(code, context);
    return rewriteImports(code, Object.keys(context));
}
/**
 * An example's imports as `const`s, since it runs as the body of a function:
 *
 *   import { x, y as z } from 'tosijs'  →  const { x, y: z } = tosijs
 *   import * as B from '@babylonjs/core' →  const B = babylonjscore
 *   import Foo from 'my-lib'             →  const Foo = mylib
 *   import type { T } from 'tosijs'      →  nothing
 *   import { q } from 'tosijs-ui/qr'     →  const { q } = tosijsui, if the page has it there
 *
 * `import { x } from 'tosijs'.elements` keeps its accessor. With the import resolver on, a module
 * that isn't the page's own becomes `await import('<prefix>module')`, which its service worker
 * answers (import-resolver-plan.md); without it, such an import is an error that says so. Each keeps
 * its number of lines, so an error's line is the one the author wrote.
 */
export function rewriteImports(code, contextKeys, 
// The import-resolver prefix (e.g. '/lib/'). When set — or when the SW is registered
// on the page — non-context imports become dynamic imports the worker resolves.
// Omitted + no SW → a non-context import is unsupported.
importPrefix = resolverPrefix()) {
    const moduleOf = moduleFinder(contextKeys);
    let out = '';
    let kept = 0;
    for (const { text, at, clause, from } of importsIn(code)) {
        const own = moduleOf(from);
        const statement = rewriteImport(clause, from, own, importPrefix, code);
        if (statement === null)
            throw unsupportedImport(code, at, from, !!own, contextKeys, importPrefix);
        const lines = '\n'.repeat(text.split('\n').length - 1);
        out +=
            code.slice(kept, at) +
                (statement ? statement.replace(/^\w+/, `$&${lines}`) : lines);
        kept = at + text.length;
    }
    return out + code.slice(kept);
}
/** One import, on one line; '' for one that only names types, null for one nothing can do. */
function rewriteImport(clause, from, own, importPrefix, code) {
    if (from === undefined)
        return null;
    const binds = clause === undefined ? undefined : readClause(clause);
    if (binds === null)
        return null;
    // Types only: gone, wherever they are from.
    if (binds && !Object.values(binds).some((part) => part !== undefined))
        return '';
    if (own) {
        // The page's own copy is loaded, so an import for its side effects has had them.
        if (!binds)
            return '';
        const { byDefault, namespace, named } = binds;
        const { key, name: page } = own;
        const names = from === key ? [] : namesNeeded(binds, code);
        if (importPrefix && names.length) {
            // A site's own bundle may have only the root. The page knows, and not the build.
            const quoted = `'${importPrefix}${from}'`;
            const source = `${JSON.stringify(names)}.every((n) => n in ${page}) ? ${page} : await import(${quoted})`;
            const wanted = [byDefault && `default: ${byDefault}`, named];
            return `const { ${wanted.filter(Boolean).join(', ')} } = ${source}`;
        }
        // Under the name it already has, there is nothing to declare, and declaring it is an error.
        const bound = [byDefault, namespace, named && `{ ${named} }`]
            .filter((target) => target && target !== page)
            .map((target) => `${target} = ${page}`);
        return bound.length ? `const ${bound.join(', ')}` : '';
    }
    if (!importPrefix)
        return null;
    const url = /^(\.|\/|https?:)/.test(from) ? from : importPrefix + from;
    // Quoted apart from the `import`, or the shipped code reads as importing `${url}` itself.
    const quoted = `'${url}'`;
    const module = `await import(${quoted})`;
    if (!binds)
        return module;
    const { byDefault, namespace, named } = binds;
    if (namespace)
        return (`const ${namespace} = ${module}` +
            (byDefault ? `, ${byDefault} = ${namespace}.default` : ''));
    if (named === undefined)
        return `const ${byDefault} = (${module}).default`;
    const names = [byDefault && `default: ${byDefault}`, named];
    return `const { ${names.filter(Boolean).join(', ')} } = ${module}`;
}
/*
Name the token we choked on, not the grammar we accept (#141).

The old message listed the supported FORMS and the context keys — so a failing
`import { x } from "pkg"`, which is a listed package in the `{ named }` form, was
answered with a sentence that ruled out its own cause and pointed at three things that
were all fine. It cost the reporter ~40 minutes and sent them to rewrite a multiline
import that was never the problem.

The two causes are different and now say so: a specifier the context does not carry, vs
a clause shape the rewriter does not handle.
*/
function unsupportedImport(code, at, from, known, contextKeys, importPrefix) {
    const statement = code.slice(at).trimStart().split('\n')[0].trim();
    const detail = known || (from !== undefined && importPrefix)
        ? `\`${from}\` IS ${known ? 'in the example context' : 'one the import-resolver can fetch'}, ` +
            `so the import CLAUSE is what could not be rewritten — supported forms are ` +
            `\`{ named }\`, \`* as ns\`, \`default\`, and \`default, { named }\`.`
        : `${from ? `\`${from}\` is not` : 'that specifier is not'} in the example context (${contextKeys.join(', ')})` +
            (importPrefix
                ? `, and the import-resolver did not rewrite it.`
                : `. Enable importResolver to import other packages.`);
    return new UnsupportedImportError(`live example: unsupported import \`${statement}\` — ${detail}`, statement);
}
/**
 * Execute code as an async function with injected context
 */
export async function executeCode(code, context, transform) {
    const rewrittenCode = rewriteContextImports(code, context);
    const transformedCode = (await transform(rewrittenCode, {
        transforms: ['typescript'],
    })).code;
    const contextKeys = contextParamNames(Object.keys(context));
    const contextValues = Object.values(context);
    // @ts-expect-error AsyncFunction constructor typing
    const func = new AsyncFunction(...contextKeys, transformedCode);
    await func(...contextValues);
}
// tjs-lang/browser is a SELF-CONTAINED transpiler bundle (acorn/tosijs-schema
// inlined, zero bare imports), so it loads as a raw CDN file — no `+esm` rewrite
// needed. Only `tjs` examples load it.
//
// PINNED TO MATCH THE DEV DEP, and the two live in different files — this constant and
// package.json's exact `tjs-lang` entry. `code-transform.test.ts` asserts they agree, because
// a CDN version that drifts from the installed one is invisible until it isn't: the tests run
// against the local bundle and the published site runs against whatever this string says.
// Flagged by tjs-lang in tosijs-ui#135, alongside noticing we had sat on a deprecated 0.13.4.
export const TJS_VERSION = '0.14.15';
/*
The TypeScript compiler a `ts` example is compiled with in the browser. The build has compiled the
one the author wrote (check-examples.ts), so this is for one a reader has edited, and for the
console.

An exact version, the one this repo type-checks with (`typescript` devDep), so that "which compiler
ran in a reader's browser" has an answer. **Bump the two together** (within TypeScript 5 or 6: from
7 the package has no compiler to import). From esm.sh, which tjs-lang measured as the only CDN that
reliably serves typescript as a module: jsDelivr's `+esm` times out on its 10 MB of CommonJS.
*/
export const TYPESCRIPT_VERSION = '5.9.3';
export const TYPESCRIPT_URL = `https://esm.sh/typescript@${TYPESCRIPT_VERSION}`;
// Where to fetch a tjs-lang browser bundle from, in priority order:
//  1. SAME-ORIGIN — the doc-site build copies the bundles next to the iife and
//     sets `__TJS_LOCAL_BASE`, so the transpiler ships in lockstep with the page,
//     works offline, and is immune to CDN propagation lag. Preferred when present.
//  2. CDN chain (jsdelivr → unpkg → esm.sh) — for IIFE consumers who don't serve
//     it same-origin. A freshly-published version 404s on one CDN until it caches
//     it (minutes–hours) and any one can blip, so we try several. The module-cache
//     service worker caches all three hosts.
function bundleUrls(file) {
    const localBase = globalThis
        .__TJS_LOCAL_BASE;
    return [
        ...(typeof localBase === 'string' ? [`${localBase}${file}`] : []),
        `https://cdn.jsdelivr.net/npm/tjs-lang@${TJS_VERSION}/dist/${file}`,
        `https://unpkg.com/tjs-lang@${TJS_VERSION}/dist/${file}`,
        `https://esm.sh/tjs-lang@${TJS_VERSION}/dist/${file}`,
    ];
}
/** Try each URL in turn; return the first module that loads, else null. */
async function importFirstAvailable(urls) {
    for (const url of urls) {
        try {
            // variable specifier → bundlers leave it as a runtime import (external)
            const m = await import(/* webpackIgnore: true */ /* @vite-ignore */ url);
            if (m)
                return m;
        }
        catch {
            // try the next source
        }
    }
    return null;
}
async function loadTjs() {
    // Installed peer (ESM consumers / dev build) — static specifier so bundlers
    // resolve it to the local package.
    try {
        const m = (await import('tjs-lang/browser'));
        if (typeof m.tjs === 'function') {
            noteStripExports(m.stripExports);
            return m.tjs;
        }
    }
    catch {
        // not installed — try same-origin / CDN
    }
    const m = await importFirstAvailable(bundleUrls('tjs-browser.js'));
    if (m && typeof m.tjs === 'function') {
        noteStripExports(m.stripExports);
        return m.tjs;
    }
    return null;
}
let loadedStripExports;
function noteStripExports(candidate) {
    if (typeof candidate === 'function')
        loadedStripExports = candidate;
}
// A test's stand-in sits BESIDE what was loaded, never over it: tjs-lang loads once per
// process, so a stand-in that replaced it could not be undone.
let stripExportsOverride;
const currentStripExports = () => stripExportsOverride === undefined
    ? loadedStripExports
    : (stripExportsOverride ?? undefined);
/**
 * @internal For TESTS only: a function stands in for tjs-lang's `stripExports`, `null` acts
 * as a tjs-lang that has none, and `undefined` goes back to whatever was loaded.
 */
export function setStripExportsForTests(stand) {
    stripExportsOverride = stand;
}
let tjsDocsOnce;
export function loadTjsDocs() {
    return (tjsDocsOnce ??= (async () => {
        const sources = [
            () => import('tjs-lang/browser'),
            () => importFirstAvailable(bundleUrls('tjs-browser.js')),
        ];
        for (const load of sources) {
            try {
                const m = await load();
                if (m &&
                    typeof m.generateDocsMarkdown === 'function' &&
                    typeof m.tjs === 'function') {
                    return (source) => {
                        const { types } = m.tjs(source, {
                            dialect: 'tjs',
                            runTests: false,
                        });
                        // Nothing declared, nothing to document, so no Docs tab. The generator would
                        // answer with a sentence saying so, and most examples declare no function.
                        if (!types || Object.keys(types).length === 0)
                            return '';
                        return m.generateDocsMarkdown(source, types);
                    };
                }
            }
            catch {
                // try the next source
            }
        }
        return null;
    })());
}
let testApiOnce;
async function loadTjsTestApiImpl() {
    const sources = [
        () => import('tjs-lang/browser'),
        () => importFirstAvailable(bundleUrls('tjs-browser.js')),
    ];
    for (const load of sources) {
        try {
            const m = (await load());
            if (m &&
                typeof m.extractTests === 'function' &&
                typeof m.testUtils === 'string') {
                return { extractTests: m.extractTests, testUtils: m.testUtils };
            }
        }
        catch {
            // try next source
        }
    }
    return null;
}
/** Load the tjs inline-test API (memoized). null if tjs-lang is unavailable. */
export function loadTjsTestApi() {
    return (testApiOnce ??= loadTjsTestApiImpl());
}
let typeScriptOnce;
/** @internal For TESTS: a compiler in place of the one from the CDN. */
export function setTypeScriptForTests(stand) {
    typeScriptOnce = stand && Promise.resolve(stand);
}
const loadTypeScript = () => (typeScriptOnce ??= importFirstAvailable([TYPESCRIPT_URL]).then((m) => {
    const ts = m?.transpileModule ? m : m?.default;
    if (ts?.transpileModule)
        return ts;
    // Not remembered: the next edit may find the network back.
    typeScriptOnce = undefined;
    throw new Error(`TypeScript could not be loaded from ${TYPESCRIPT_URL}, so this example can't be compiled here.`);
}));
/** TypeScript's own answer: the types go, and nothing else changes. */
async function compileTypeScript(code) {
    const ts = await loadTypeScript();
    const { outputText, diagnostics = [] } = ts.transpileModule(code, {
        compilerOptions: {
            module: ts.ModuleKind.ESNext,
            target: ts.ScriptTarget.ESNext,
        },
        reportDiagnostics: true,
    });
    const [problem] = diagnostics;
    if (problem) {
        const { messageText, start = 0 } = problem;
        throw new SyntaxError(`${typeof messageText === 'string' ? messageText : messageText.messageText} ` +
            `(line ${code.slice(0, start).split('\n').length})`);
    }
    const js = await withoutExports(outputText);
    return { code: js, prelude: '', body: js };
}
// Load tjs once per page, not once per example. refresh() runs on every render
// (and renders fire repeatedly while tests run), so a per-call import + parse
// would re-pay tjs's cost each time and make every preview swap visibly lag —
// the engine load is memoized and transform output is cached by dialect+source.
let tjsOnce;
/**
 * Memoized transform output, keyed by dialect + full source text.
 *
 * BOUNDED, and it has to be. The key contains the whole source, so a *changed*
 * example is a new entry and the superseded one is never looked up again — the cache
 * only ever grows, one entry per version of every example ever transformed. On a page
 * you merely read, that is a handful of entries. But this module is also imported by
 * the doc-site BUILD (check-examples), and — more to the point — the doc system is an
 * *authoring* system: in an edit-in-place session, every keystroke-to-save produces a
 * fresh source string, so an unbounded map grows for as long as the page is open,
 * holding both the source and its transpiled output forever.
 *
 * A plain insertion-ordered eviction is enough here: re-transforming a cold example
 * costs a few ms, and the working set is "the examples on this page".
 */
const RESULT_CACHE_MAX = 256;
/**
 * What an example keeps of a tjs-lang transpile, with `export` removed when tjs-lang can
 * do that (see `noteStripExports`).
 *
 * Keeps tjs-lang's `testRunner` beside the code when it returns one (#210 item 1). It is one
 * property read on a transpile that already happened, and it is the only runner built from
 * the test bodies as tjs-lang REWROTE them; `extractTests` builds its own from raw text.
 * Keeps `prelude` and `body` when it returns both (#216), for the console.
 */
export function shapeTjsOutput(out, 
// `null` is "this tjs-lang cannot"; leaving it out asks the loaded one.
stripExports = currentStripExports()) {
    // Parse only what could hold one: most examples have no `export` at all.
    const strip = (code) => stripExports && /\bexport\b/.test(code) ? stripExports(code) : code;
    const result = { code: strip(out.code) };
    if (typeof out.testRunner === 'string')
        result.testRunner = out.testRunner;
    if (typeof out.prelude === 'string' && typeof out.body === 'string') {
        result.prelude = out.prelude;
        result.body = strip(out.body);
    }
    return result;
}
const resultCache = new Map();
const cacheResult = (key, result) => {
    if (resultCache.size >= RESULT_CACHE_MAX) {
        // Map preserves insertion order, so the first key is the oldest.
        const oldest = resultCache.keys().next().value;
        if (oldest !== undefined)
            resultCache.delete(oldest);
    }
    resultCache.set(key, result);
};
let warnedNoTjs = false;
/**
 * Load a live-example transform for a given source dialect.
 *
 * - `js`  → as it is.
 * - `ts`  → TypeScript, which takes the types off. Loaded lazily, only here.
 * - `tjs` → `tjs(code, { dialect: 'tjs' })` of tjs-lang, the full tjs lowering (structural
 *           `==`, type guards, runtime instrumentation).
 *
 * The dialect is baked into the returned closure, so callers just pass code.
 *
 * Degraded mode: if tjs-lang can't be loaded, a `tjs` example runs as the JavaScript it may be.
 */
/**
 * Is a REAL transform available for this dialect, or would `loadTransform` degrade?
 *
 * `loadTransform` falls back to identity when tjs-lang cannot be resolved, which is right at
 * RUNTIME — an example that will not transpile should still render as something. It is wrong
 * for a build-time CHECK: identity means the block is then parsed as raw JavaScript, so valid
 * TJS produces a confident syntax error attributed to the author's document.
 *
 * That is what happened (tosijs-ui#154): ~30 "errors" in correct TJS, each advising the
 * author to fix code that was already right, with the one line explaining the degradation
 * printed far away. Callers that DIAGNOSE must ask this first and skip what they cannot
 * actually check.
 */
export async function transformAvailable(dialect) {
    // The build compiles `ts` with Bun, which is there.
    if (dialect !== 'tjs')
        return true;
    return Boolean(await (tjsOnce ??= loadTjs()));
}
export async function loadTransform(dialect = 'js') {
    // `js` needs no transpiler. tjs's `js` dialect leaves vanilla JS untouched, and
    // the build check guarantees js/`test` blocks ARE vanilla JS (a TS-typed one
    // fails `new AsyncFunction` at build). So identity is behaviorally exact — and it
    // keeps the tjs bundle off the first-paint path for the common all-`js`-examples
    // page. `tjs`/`ts` still load it. See self-contained-examples-plan.md.
    if (dialect === 'js')
        return (code) => ({ code });
    const remembered = (transform) => async (code, options) => {
        const key = `${dialect}\0${code}`;
        const known = resultCache.get(key);
        if (known)
            return known;
        const result = await transform(code, options);
        cacheResult(key, result);
        return result;
    };
    if (dialect === 'ts')
        return remembered(compileTypeScript);
    const tjs = await (tjsOnce ??= loadTjs());
    if (!tjs && !warnedNoTjs) {
        warnedNoTjs = true;
        console.warn('tjs-lang not available — `tjs` examples run as raw JavaScript. ' +
            'Install with: npm install tjs-lang');
    }
    // runTests:false — examples must not run tjs inline tests at transpile time
    // (the default throws on failure, which would break the example render).
    return remembered((code) => tjs
        ? shapeTjsOutput(tjs(code, { dialect: 'tjs', runTests: false }))
        : { code });
}
