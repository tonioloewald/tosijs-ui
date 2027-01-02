/*
A guard on the emitted hydration bundle, which looks at what was emitted and not at the config,
because this fails SILENTLY in the page: `import.meta` must not survive into an IIFE. It's a
SyntaxError in a classic <script>, so the whole bundle fails to evaluate and the page never
hydrates.

Build-time only. Never import from browser code.
*/
/**
 * Compile (without running) the bundle as a classic script body, and return the syntax
 * error if it isn't valid. `import.meta` is a SyntaxError outside a module, so this
 * catches the real failure.
 *
 * The naive `bundleJs.includes('import.meta')` this replaces false-positived on EVERY
 * build that bundled a JS parser: acorn's own error-message string literals contain
 * "import.meta", so the guard fired while the bundle was perfectly fine. A guard that cries wolf on every build trains everyone to ignore
 * the real hit.
 */
export function classicScriptSyntaxError(bundleJs) {
    try {
        new Function(bundleJs);
        return null;
    }
    catch (e) {
        return e instanceof SyntaxError ? e.message : null;
    }
}
/**
 * The same check, run in a CHILD process — this is what the build calls.
 *
 * Compiling the bundle strands memory in the parent: JSC caches the compiled code, so
 * `new Function()` over a 1.2MB bundle retains ~378KB *per call* even after a forced
 * GC. The build runs on every dev rebuild in a process that lives for days, so that is
 * exactly the shape of leak this release just fixed elsewhere — parsing to guard
 * against a leak while leaking would be a poor joke. The child hands it all back on
 * exit. (Cost: one ~30ms process. See oven-sh/bun#34053 for the family.)
 */
export async function classicScriptSyntaxErrorInChild(bundlePath) {
    const self = `${import.meta.dir}/bundle-guard.ts`;
    const cli = (await Bun.file(self).exists())
        ? self
        : `${import.meta.dir}/bundle-guard.js`;
    const child = Bun.spawn(['bun', cli, bundlePath], {
        stdout: 'ignore',
        stderr: 'pipe',
    });
    // ALWAYS drain stderr, not just on failure: an unconsumed pipe stays open and its
    // buffer is retained, which turns this guard into a per-rebuild leak of its own.
    const [code, message] = await Promise.all([
        child.exited,
        new Response(child.stderr).text(),
    ]);
    if (code === 0)
        return null;
    return message.trim() || 'the bundle does not parse as a classic <script>';
}
// CLI entry (the child above): `bun bundle-guard.ts <bundle.js>` — exits 1 with the
// syntax error on stderr, 0 if the bundle is a valid classic script.
if (import.meta.main) {
    const file = process.argv[2];
    if (!file) {
        console.error('bundle-guard: expected a bundle path');
        process.exit(1);
    }
    const error = classicScriptSyntaxError(await Bun.file(file).text());
    if (error) {
        console.error(error);
        process.exit(1);
    }
}
