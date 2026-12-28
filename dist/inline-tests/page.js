/*
Runs `browserTest`s in a page. `bundle.ts` puts this first in the bundle, then every file that
has one, with that file's `import.meta.inlineTest` made into a call that names the file.
*/
import { expect } from '../live-example/test-harness.js';
const group = (name) => ({
    name,
    items: [],
    beforeAll: [],
    beforeEach: [],
    afterEach: [],
    afterAll: [],
});
const TIMEOUT = 5000;
// `test`, and all that hangs off it, does nothing here: `bun test` runs those.
const ignored = new Proxy(() => ignored, {
    get: (_, key) => typeof key === 'symbol' || key === 'then' ? undefined : ignored,
});
const files = new Map();
export function inlineTestOf(name) {
    const known = files.get(name);
    if (known)
        return known.api;
    const root = group(name);
    let current = root;
    const hook = (when) => (fn) => void current[when].push(fn);
    const api = {
        test: ignored,
        expect,
        browserTest: (test, fn) => void current.items.push({ name: test, fn }),
        describe(title, body) {
            const outer = current;
            current = group(title);
            outer.items.push(current);
            body();
            current = outer;
        },
        beforeAll: hook('beforeAll'),
        beforeEach: hook('beforeEach'),
        afterEach: hook('afterEach'),
        afterAll: hook('afterAll'),
    };
    files.set(name, { root, api });
    return api;
}
async function attempt(fns) {
    let timer;
    try {
        await Promise.race([
            (async () => {
                for (const fn of fns)
                    await fn();
            })(),
            new Promise((_, reject) => {
                timer = setTimeout(() => reject(new Error(`took more than ${TIMEOUT} ms`)), TIMEOUT);
            }),
        ]);
        return undefined;
    }
    catch (error) {
        return String(error?.message ?? error);
    }
    finally {
        clearTimeout(timer);
    }
}
/** One at a time: they share the page, its focus and its layout. */
export async function runGroups() {
    const results = [];
    const run = async ({ name, items, ...hooks }, above) => {
        const hasTests = (inside) => inside.items.some((item) => 'fn' in item || hasTests(item));
        if (!items.some((item) => 'fn' in item || hasTests(item)))
            return;
        const at = above.path ? `${above.path} > ${name}` : name;
        const before = [...above.before, ...hooks.beforeEach];
        const after = [...hooks.afterEach, ...above.after];
        const failedSetup = await attempt(hooks.beforeAll);
        if (failedSetup !== undefined)
            results.push({ name: `${at} > beforeAll`, error: failedSetup });
        for (const item of items) {
            if (!('fn' in item)) {
                await run(item, { path: at, before, after });
                continue;
            }
            const error = await attempt([...before, item.fn]);
            const failedCleanup = await attempt(after);
            results.push({
                name: `${at} > ${item.name}`,
                error: error ?? failedCleanup,
            });
        }
        const failedTeardown = await attempt(hooks.afterAll);
        if (failedTeardown !== undefined)
            results.push({ name: `${at} > afterAll`, error: failedTeardown });
    };
    for (const { root } of files.values())
        await run(root, { path: '', before: [], after: [] });
    return results;
}
