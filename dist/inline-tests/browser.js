/*
Runs a project's `browserTest`s in a real page (#5963), from a Playwright test:

    import { test } from '@playwright/test'
    import { runBrowserTests } from 'tosijs-ui/inline-tests/browser'

    test('inline tests', ({ page }) => runBrowserTests(page, 'src'))
*/
import { execFileSync } from 'child_process';
// Answered by the route below, so there is no server. localhost, because browsers trust it as
// they do https: localStorage, crypto and the clipboard work.
const PAGE = 'http://localhost/inline-tests';
/**
 * The script that runs every `browserTest` in these folders. The bundler is found by the package's
 * name, not by where this file is: Playwright loads it as CommonJS, which has no `import.meta`.
 */
const scriptFor = (folders) => execFileSync('bun', [
    '-e',
    `import { browserTestScript } from 'tosijs-ui/inline-tests/bundle'\n` +
        `process.stdout.write(await browserTestScript(${JSON.stringify(folders)}))`,
], 
// What goes wrong in there is in the error this throws, so it needn't be printed too.
{ encoding: 'utf8', maxBuffer: 2 ** 28, stdio: ['ignore', 'pipe', 'pipe'] });
/**
 * Run every `browserTest` in these folders (default `src`) in the page, one at a time. Throws if
 * one fails, or if there are none; otherwise returns what ran.
 */
export async function runBrowserTests(page, folders = 'src') {
    const script = scriptFor([folders].flat());
    await page.route(PAGE, (route) => route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><html lang="en"><meta charset="utf-8"><title>Inline tests</title><body></body></html>',
    }));
    await page.goto(PAGE);
    await page.addScriptTag({ content: script });
    const results = await page.evaluate('globalThis.__browserTests');
    const failed = results.filter(({ error }) => error !== undefined);
    if (failed.length)
        throw new Error(`${failed.length} of ${results.length} inline tests failed:\n` +
            failed.map(({ name, error }) => `  ${name}\n    ${error}`).join('\n'));
    return results;
}
