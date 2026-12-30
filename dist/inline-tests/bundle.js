/*
Makes the script that runs a project's `browserTest`s. `browser.ts` calls this in a Bun process of
its own: it is itself called from Playwright, which is Node, and `Bun.build` never gives its
memory back.
*/
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync, } from 'fs';
import { tmpdir } from 'os';
import * as path from 'path';
import { guardIn, loaderOf, sourceFiles } from './files.js';
/** The script, for the files in these folders that have a `browserTest`. */
export async function browserTestScript(folders) {
    const root = realpathSync(process.cwd());
    const sources = folders.flatMap((folder) => sourceFiles(realpathSync(path.resolve(root, folder))));
    const files = [...new Set(sources)].filter((file) => /\bbrowserTest\b/.test(guardIn(file, readFileSync(file, 'utf8')) ?? ''));
    if (!files.length)
        throw new Error(`No browserTest in ${folders.join(', ')}.`);
    const work = mkdtempSync(path.join(realpathSync(tmpdir()), 'inline-tests-'));
    try {
        const page = JSON.stringify(path.join(import.meta.dir, 'page'));
        // The runner is there before any file that asks it for something.
        writeFileSync(path.join(work, 'runner.js'), `import { inlineTestOf } from ${page}\nglobalThis.__inlineTestOf = inlineTestOf\n`);
        writeFileSync(path.join(work, 'entry.js'), [
            `import './runner.js'`,
            ...files.map((file) => `import ${JSON.stringify(file)}`),
            `import { runGroups } from ${page}`,
            `globalThis.__browserTests = runGroups()`,
        ].join('\n'));
        const paths = files.map((file) => file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
        const built = await Bun.build({
            entrypoints: [path.join(work, 'entry.js')],
            target: 'browser',
            format: 'iife',
            // Every other file's guard.
            define: { 'import.meta.inlineTest': 'false' },
            plugins: [
                {
                    name: 'inline-tests',
                    setup(build) {
                        /*
                        What `expect` comes from can load it for a live example, and few projects have it (1.22.0
                        review, M2). Where one has, its own code may import it, so only what isn't there is left.
                        */
                        build.onResolve({ filter: /^tjs-lang\// }, ({ path: wanted, importer }) => {
                            try {
                                Bun.resolveSync(wanted, importer);
                            }
                            catch {
                                return { path: wanted, external: true };
                            }
                        });
                        build.onLoad({ filter: new RegExp(`^(?:${paths.join('|')})$`) }, ({ path: file }) => ({
                            contents: readFileSync(file, 'utf8').replaceAll('import.meta.inlineTest', `globalThis.__inlineTestOf(${JSON.stringify(path.relative(root, file))})`),
                            loader: loaderOf(file),
                        }));
                    },
                },
            ],
        });
        // A file that throws as it loads takes the rest with it, so that has to be what is reported.
        return (`try {\n${await built.outputs[0].text()}\n} catch (error) {\n` +
            `  globalThis.__browserTests = [{ name: 'loading the files', error: String(error) }]\n}\n`);
    }
    finally {
        rmSync(work, { recursive: true });
    }
}
