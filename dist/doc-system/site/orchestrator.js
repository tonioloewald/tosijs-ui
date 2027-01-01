/*
Build orchestrator for the static doc-site system.

`buildSite(config)` runs the full pipeline:
  prebuild — config.prebuild() hook, extract docs, copy static assets
  build    — (optional library tsc), hydration bundle, llms.txt,
             static-site generation, burned-in theme stylesheet

NOTE: keep heavy/icon imports OUT of this module's static graph. generate-css
runs as a SEPARATE subprocess on purpose — importing the full tosijs module or
the icon system here would put src/icon-data.ts into `bun --watch`'s graph and
cause an endless rebuild loop.
*/
import { pageGlobalsHead, siteSwitchProblem } from './page-globals.js';
import { liveFenceLanguages, misconfigured, tjsNotice, } from './build-warnings.js';
import { TJS_VERSION } from '../../live-example/code-transform.js';
import { BUILT_IN_DIALECTS, normalizeDialectNames, registerLiveLanguage, } from '../example-policy.js';
import * as path from 'path';
/**
 * Declared dialects are live fences at build time too (#2463). Idempotent, so every place
 * that asks "is this fence live?" calls it first rather than depending on build order: the
 * misconfiguration checks run long before the page generator, which used to be the only caller.
 */
let codemirrorWarned = false;
export function registerSiteDialects(config) {
    for (const name of normalizeDialectNames(config.dialects)) {
        if (!BUILT_IN_DIALECTS.has(name))
            registerLiveLanguage(name);
    }
}
import { namedBooks, partitionByBook, DEFAULT_BOOK } from '../book-target.js';
import { EPUB_IMAGE_EXIT, attachCovers, listEpubVolumes, printCoverManifestUrl, VOLUME_MANIFEST, renderEpubDownloads, } from './epub-volumes.js';
import { buildSlugMap, pathForSlug } from '../routing.js';
import { missingBuildPeers, missingBuildPeersMessage } from './build-peers.js';
import { assetStampInputs, computeAssetStamp, isOffSite, missingStampInputWarning, } from './asset-stamp.js';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, unlinkSync, writeFileSync, } from 'fs';
import { createHash } from 'crypto';
import { tmpdir } from 'os';
import { $, spawn } from 'bun';
import { extractDocs } from './docs.js';
import { applyAltText } from './alt-text.js';
import { relocateSourcemaps } from './sourcemap-relocate.js';
import { bundleBuildArgs, bundleDeclarationArgs, extensionlessImports, } from './library-bundle.js';
import { checkExamples, formatExampleProblems, } from './check-examples.js';
import { ensureSections } from './sections.js';
import { configFingerprint, staleConfigMessage } from './config-fingerprint.js';
import { generateLlmsTxt, generateLlmsFullTxt, rootLlmsTxtIsOurs, } from './make-llms-txt.js';
import { lintMetadata, metadataReport } from './page-metadata.js';
import { sourceDates } from './page-dates.js';
import { deadLinksWarning, deadSiteLinks } from './site-links.js';
import { DEFAULT_DOC_IGNORES } from './docs.js';
import { importsFromOutside, NO_MACROS } from './bundle-safety.js';
import { NO_INLINE_TESTS } from './strip-inline-tests.js';
import { formatTypeProblems, projectTsc, typeCheckExamples, } from './type-check-examples.js';
import { writesOutsideOutputDir } from './host-preset.js';
import { generateSite } from './generate-site.js';
import { servedBundleProblem } from './restamp.js';
import { codemirrorCopies, duplicateCodemirrorWarning, tosijsUiDir, } from './codemirror-copies.js';
import { findOutputDirOverlap, resolveBundleDir } from './output-guard.js';
import { acquireBuildLock, currentHolder, describeHolder, } from './build-lock.js';
import { auditBuiltSite, formatAxeFindings } from './a11y-audit.js';
import { sourcemapWarning } from './sourcemap-check.js';
import { basePathDoubling, firebasePublicMismatch } from './host-preset.js';
import { preflight } from './preflight.js';
import { auditDependencies, reportAudit } from './audit-guard.js';
import { gatherBuildStamp, hashOutput, stampToWrite, } from './build-stamp.js';
import { tjsCompilerExternal, tjsEditorExternal, tjsEditorLeakedAsExternal, classicScriptSyntaxErrorInChild, } from './bundle-guard.js';
import { scriptJson } from '../script-json.js';
// Module specifiers contain regex metacharacters (`/`, `.`, `@`, …), so escape
// before interpolating into the require-shim detector below.
/** Give up on a hung ePub child rather than wedge the dev server's rebuild. */
const EPUB_TIMEOUT_MS = 120_000;
/*
The config fields `buildEpub` reads, which is what crosses to its child. A hand-written payload
here left out `liveExamples`, so on an `'opt-in'` site (the setting the docs recommend for books)
every js/html/css fence got a "Run this example live" link to an anchor the page doesn't have;
`epub.ts` recorded the bug as fixed because `bun book` calls `buildEpub` directly (#4376).
`epub-fields.test.ts` fails when `epub.ts` reads a field this list doesn't name.
*/
export const EPUB_CONFIG_FIELDS = [
    'accessibility', // figures and one <h1> per chapter, as on the site (#3521)
    'basePath',
    'baseUrl',
    'book',
    // the ePub's "run this example live" links count examples the way the page does, so it
    // must know the site's dialects and policy too (1.16.3 review F3, #4376)
    'dialects',
    'docsJson',
    'favicon',
    'lang',
    'liveExamples',
    'name',
    'outputDir',
    'projectLinks', // a link to a file of the repository goes to GitHub (#6377)
    'strict', // an image the book cannot bind fails a strict build (EPUB_IMAGE_EXIT)
];
function epubConfig(config) {
    const out = {};
    for (const field of EPUB_CONFIG_FIELDS)
        out[field] = config[field];
    return out;
}
/**
 * Run buildEpub() in a child process.
 *
 * buildEpub drives happy-dom (HTML→XHTML for every chapter) and @resvg/resvg-js
 * (cover raster) — both native, both retaining — and it runs on EVERY dev rebuild,
 * so in-process it strands memory in a watch process that lives for days. The child
 * hands it all back on exit. If it hangs we kill it, and if it fails we warn: the
 * ePub is a side artifact, so neither should block the page you're trying to look at.
 *
 * Only the data buildEpub reads is forwarded — SiteConfig also carries functions
 * (llmsTxt, libraryBuild, prebuild) that don't survive JSON.
 */
async function buildEpubInChild(config, opts) {
    // Resolve the sibling relative to THIS module so it works both in-repo (.ts)
    // and when shipped (compiled .js) — same trick as generate-css below.
    const cliTs = `${import.meta.dir}/epub-cli.ts`;
    const cli = existsSync(cliTs) ? cliTs : `${import.meta.dir}/epub-cli.js`;
    const payload = { config: epubConfig(config), opts };
    const payloadPath = path.join(tmpdir(), `tosijs-epub-${process.pid}.json`);
    await Bun.write(payloadPath, JSON.stringify(payload));
    const child = spawn(['bun', cli, payloadPath], {
        stdout: 'inherit',
        stderr: 'inherit',
    });
    const killer = setTimeout(() => {
        console.warn(`⚠️  epub build exceeded ${EPUB_TIMEOUT_MS / 1000}s — killing it. The site is\n` + `    fine; the .epub may be stale.`);
        child.kill();
    }, EPUB_TIMEOUT_MS);
    try {
        const code = await child.exited;
        if (code === EPUB_IMAGE_EXIT && config.strict) {
            misconfigured(true, '⚠️  epub: a local image could not be bound into the book (listed above).');
        }
        if (code !== 0) {
            console.warn(`⚠️  epub build failed (exit ${code}). The site is fine; the .epub may be stale.`);
        }
    }
    finally {
        clearTimeout(killer);
        try {
            unlinkSync(payloadPath);
        }
        catch {
            // already gone — fine
        }
    }
}
// Module specifiers contain regex metacharacters (`/`, `.`, `@`, …), so escape
// before interpolating into the require-shim detector below.
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/**
 * Write each baked example's module into `dir` and point its bake at it (#245). Named by a
 * hash of the module, so a page never imports a stale one from a cache, and two examples with
 * the same code share a file. The bake's `moduleSource` is dropped once written: docs.json
 * carries the URL, not the module twice.
 */
export function writeExampleModules(bakes, dir, 
// the URL `dir` is served at, like the same-origin tjs bundles' (`basePath`-prefixed)
url = `/${path.basename(dir)}/`) {
    const written = new Set();
    for (const docBakes of bakes.values())
        for (const bake of docBakes.values()) {
            if (bake.moduleSource === undefined)
                continue;
            const name = `${createHash('sha256')
                .update(bake.moduleSource)
                .digest('hex')
                .slice(0, 16)}.js`;
            if (!written.has(name)) {
                if (!written.size)
                    mkdirSync(dir, { recursive: true });
                writeFileSync(path.join(dir, name), bake.moduleSource);
                written.add(name);
            }
            bake.module = url + name;
            delete bake.moduleSource;
        }
    return written.size;
}
/**
 * Run checkExamples() in a child process.
 *
 * It compiles every executable block in the corpus with `new AsyncFunction` on every
 * rebuild, and JSC caches compiled code keyed by source text — so it retains, and
 * (because a rebuild only happens when a file CHANGED) the source is fresh every time
 * and nothing dedups. Measured at +7.1MB over 40 rebuilds with fresh sources, still
 * climbing. It also constructs a `Bun.Transpiler` for `ts` blocks (~40KB stranded per
 * construction). The child gives all of it back on exit. See check-examples-cli.ts.
 *
 * Falls back to in-process on any failure to *run* the child: a build must not break
 * because the health-conscious path is unavailable. A child that runs and reports
 * problems is not a failure — that is the whole point of it.
 */
async function checkExamplesInChild(docsJson, importPrefix, contextKeys = [], liveExamples = 'auto', overriddenDialects = [], modules = false) {
    /*
    Built once, for both paths. The in-process fallback below passed only `importPrefix` and
    `contextKeys`, so on that path an opt-in site failed its build over illustrative code (#4376).
    */
    const options = {
        ...(importPrefix ? { importPrefix } : {}),
        ...(contextKeys.length ? { contextKeys } : {}),
        liveExamples,
        overriddenDialects,
        modules,
    };
    const cliTs = `${import.meta.dir}/check-examples-cli.ts`;
    const cli = existsSync(cliTs)
        ? cliTs
        : `${import.meta.dir}/check-examples-cli.js`;
    try {
        const child = spawn(['bun', cli, docsJson, ...contextKeys], {
            stdout: 'pipe',
            stderr: 'pipe',
            // When the resolver's on, let the check accept non-context imports (they validate
            // as dynamic `<prefix><spec>` imports rather than throwing "unsupported").
            env: {
                ...process.env,
                ...(importPrefix ? { TOSI_IMPORT_PREFIX: importPrefix } : {}),
                // A fence that will never run must not fail a build (major M2).
                TOSI_LIVE_EXAMPLES: liveExamples,
                // Built-ins the site replaces: its transform runs them, not ours (#2463).
                TOSI_OVERRIDDEN_DIALECTS: overriddenDialects.join(','),
                // #245: bake every script example as a module too
                ...(modules ? { TOSI_EXAMPLE_MODULES: '1' } : {}),
            },
        });
        // Read both pipes while awaiting exit, so the result is complete when we report it.
        // NOT a deadlock guard: `Bun.spawn`'s 'pipe' buffers eagerly, so an unread pipe never
        // blocks the child (see drainChild). `node:child_process` would block; don't port this
        // assuming otherwise.
        const [out, err, code] = await Promise.all([
            new Response(child.stdout).text(),
            new Response(child.stderr).text(),
            child.exited,
        ]);
        if (err.trim())
            console.warn(err.trim());
        if (code !== 0)
            throw new Error(`check-examples exited ${code}`);
        // The child serializes bakes as [filename, [source, {dialect,js}][]][] (Maps
        // can't JSON-roundtrip); rebuild the nested Map here.
        const payload = JSON.parse(out);
        return {
            problems: payload.problems,
            warnings: payload.warnings ?? [],
            bakes: new Map(payload.bakes.map(([file, e]) => [file, new Map(e)])),
            // Reconstructed, or the field silently reads "nothing was skipped" on the path the
            // build actually uses — which is the whole point of having it.
            skipped: new Map(payload.skipped ?? []),
        };
    }
    catch (e) {
        console.warn(`⚠️  example check: could not run it in a child (${String(e)}) — ` +
            `falling back to in-process.`);
        const corpus = JSON.parse(await Bun.file(docsJson).text());
        return checkExamples(corpus, options);
    }
}
/**
 * Type-check the examples (#6016): a warning, or a failed build under `strict`. On a full build
 * only: it needs the library's own declarations, which a dev server's rebuild may not have made
 * yet, and takes a second or two.
 */
async function checkExampleTypes(config, docsJson) {
    const check = config.checkExamples;
    if (check === false || (typeof check === 'object' && check.types === false))
        return;
    const root = path.resolve('.');
    const tsc = projectTsc(root);
    if (!tsc) {
        console.log(`ℹ️  This project has no \`typescript\`, so the names and types in its examples weren't checked.`);
        return;
    }
    const { problems, unchecked, stopped } = await typeCheckExamples(JSON.parse(await Bun.file(docsJson).text()), {
        root,
        tsc,
        contextKeys: (typeof check === 'object' && check.contextKeys) || [],
        liveExamples: config.liveExamples,
        overriddenDialects: normalizeDialectNames(config.dialects),
    });
    if (unchecked.length)
        console.log(`ℹ️  ${unchecked.join('\n   ')}`);
    if (stopped)
        misconfigured(config.strict, `⚠️  The names and types in the examples weren't checked: tsc was started, and ${stopped}. ` +
            `(checkExamples: { types: false } turns this check off.)`);
    if (problems.length)
        misconfigured(config.strict, `⚠️  ${problems.length} mistake(s) in the examples. They may run on the page, and fail for ` +
            `whoever pastes them into a module:\n\n${formatTypeProblems(problems)}\n\n` +
            `   One that is wrong on purpose says so with \`// @ts-expect-error\` on the line above ` +
            `(checkExamples: { types: false } turns this check off).\n`);
}
/**
 * Whether this is a build of the whole project from the command line or CI, and not one of a dev
 * server's, which happens at every save.
 */
function isFullBuild(opts) {
    const holder = currentHolder('.');
    return (!opts.skipAudit &&
        !(holder?.pid === process.pid && holder.role === 'dev-server'));
}
/**
 * Gzip-size a file IN A CHILD. zlib's gzip is native and strands memory the JS heap
 * never sees; a child hands it all back on exit (same reasoning as the bundle/ePub
 * steps — see the Bun.build note). Returns the gzipped byte count, or 0 if it couldn't
 * measure — a size log must never fail a build.
 */
/*
Write `/version.json`, preserving the previous stamp when nothing else changed (#122).

The filesystem half of `stampToWrite` — the decision itself is pure and unit-tested. The
previous stamp is read from LAST_GOOD (the build moves the old output aside rather than
deleting it) rather than from the live output, which this build has already repopulated.

Never fatal: a stamp is diagnostic, and failing a completed build over one would be a worse
outcome than a slightly stale identity.
*/
async function finalizeStamp(publicDir, lastGoodDir, fresh) {
    const target = `${publicDir}/version.json`;
    try {
        const listFiles = async (d) => {
            const out = await $ `find ${d} -type f`.nothrow().quiet().text();
            return out
                .split('\n')
                .filter(Boolean)
                .map((p) => p.slice(d.length + 1));
        };
        const readBytes = async (p) => {
            try {
                return new Uint8Array(await Bun.file(p).arrayBuffer());
            }
            catch {
                return null;
            }
        };
        const contentHash = await hashOutput(publicDir, listFiles, readBytes);
        const previousJson = lastGoodDir
            ? await Bun.file(`${lastGoodDir}/version.json`)
                .text()
                .catch(() => null)
            : null;
        await Bun.write(target, stampToWrite(previousJson, fresh, contentHash));
    }
    catch {
        await Bun.write(target, JSON.stringify(fresh, null, 2) + '\n').catch(() => { });
    }
}
/*
Read a child's stdout+stderr to completion, concurrently.

Both, so a failure reports everything the child said; concurrently, so a long stderr does not
wait behind a long stdout. This is NOT the fill-the-buffer deadlock: `Bun.spawn`'s 'pipe'
drains the fd eagerly into a growable buffer, so an unread pipe never blocks the child
(measured on Bun 1.4.2: 100MB unread on each stream, exit in 87ms; tosijs-ui#240).
`node:child_process` with piped stdio DOES block there, so don't carry this pattern across
runtimes on the assumption that it is safe.
*/
async function drainChild(child) {
    const [out, err] = await Promise.all([
        child.stdout ? new Response(child.stdout).text() : Promise.resolve(''),
        child.stderr ? new Response(child.stderr).text() : Promise.resolve(''),
    ]);
    return [out, err].filter((s) => s.trim()).join('\n');
}
/*
The change in a bundle's gzip size since the committed baseline, `dist-sizes.json`
(`{ version, gzip: { [file]: bytes } }`, recorded at a release), or nothing without one. A
release that grows the bundle then says so on every build, and the baseline's version is in the
line, so a stale one is visible (practices/releasing.md "Track bundle size", #3866).
*/
function sizeDelta(file, bytes) {
    try {
        const baseline = JSON.parse(readFileSync('dist-sizes.json', 'utf8'));
        const before = baseline?.gzip?.[file];
        if (typeof before !== 'number')
            return '';
        const diff = (bytes - before) / 1024;
        return `, ${diff >= 0 ? '+' : ''}${diff.toFixed(1)}kb since ${baseline.version}`;
    }
    catch {
        return '';
    }
}
async function gzipSizeInChild(file) {
    try {
        const out = await $ `bun -e ${`const {gzipSync}=require('zlib');const b=await Bun.file(${JSON.stringify(file)}).arrayBuffer();process.stdout.write(String(gzipSync(Buffer.from(b)).length))`}`
            .quiet()
            .text();
        return Number(out.trim()) || 0;
    }
    catch {
        return 0;
    }
}
/**
 * Is this lock holder something we can hand work to?
 *
 * Exported so the test can import the SHIPPED predicate. The previous test retyped this
 * condition inside the test file and asserted on the copy, which passed forever and stayed
 * green when the real one was broadened — the 1.13.0 review caught it by mutation.
 *
 * Only a live dev server with a port that can safely reach a URL: a second `bun run build` is
 * not something to hand work to, and an out-of-range or non-integer port is a value that has
 * no business being interpolated (`https://localhost:1@evil/` parses to another host).
 */
export function canDelegateTo(holder) {
    return (holder.role === 'dev-server' &&
        Number.isInteger(holder.port) &&
        holder.port >= 1 &&
        holder.port <= 65535);
}
async function delegateBuild(holder, outputDir, fingerprint) {
    const port = holder.port;
    // `canDelegateTo` already validated this; re-assert so the URL below can never be fed junk.
    if (!Number.isInteger(port) || port < 1 || port > 65535)
        return null;
    console.log(`\n🔁 A dev server is building this tree — asking it to build instead of racing it.\n`);
    const here = path.resolve('./');
    try {
        const url = new URL(`https://localhost:${port}/__build`);
        // The server answers 409 if it builds a different root, rather than silently building
        // something else and reporting success for a tree nothing touched.
        url.searchParams.set('root', here);
        // And 409 if it was launched with a different site config, before building anything.
        url.searchParams.set('config', fingerprint);
        const res = await fetch(url, {
            method: 'POST',
            // Our own dev cert, and this never leaves loopback.
            tls: { rejectUnauthorized: false },
            /*
            Match the SERVER's idle timeout rather than a wish. This was 10 minutes, but `Bun.serve`
            idles connections out at 120s and the handler emits nothing until the build finishes —
            so the socket died at ~120s and a SUCCESSFUL build was reported as a failure telling the
            user to kill a dev server that was mid-rebuild.
            */
            signal: AbortSignal.timeout(115 * 1000),
        });
        if (res.status === 404)
            return null;
        if (res.status === 409) {
            const why = (await res.json().catch(() => ({})));
            console.error(`   ${why.detail ?? 'the dev server builds a different tree'}\n`);
            // A stale config is the whole answer; the lock-holder notice would only muddy it.
            if (why.config !== undefined && why.config !== fingerprint)
                return false;
            return null;
        }
        /*
        Believe the reply only if it is recognisably ours.
    
        A dev server predating this endpoint answers the POST with the SPA fallback — 200 and
        index.html — so `res.json()` rejected and every adopter's first build after upgrading
        printed "the dev server's build FAILED". Dev servers here live for days running the code
        they loaded, so that is the NORMAL upgrade path, not an edge case.
        */
        const contentType = res.headers.get('content-type') ?? '';
        if (!contentType.includes('application/json')) {
            console.error(`   the dev server on ${port} predates this endpoint — restart it to pick up this version.\n`);
            return null;
        }
        const body = (await res.json().catch(() => null));
        if (body === null || typeof body.ok !== 'boolean') {
            console.error(`   unrecognised reply from the dev server on ${port} — restart it.\n`);
            return null;
        }
        /*
        Prove the build was OURS before reporting it.
    
        The lock records a pid and a port; it cannot say the process still owns them. A planted
        lock plus any listener answering `{"ok":true}` made this print "rebuilt this tree" and exit
        0 with the output tree untouched — and stale locks from other projects are the ordinary
        state of a dev machine, including on the shared default port. `outputDir` is checked for
        the same reason: `buildSite` is a public export and the server builds the config it was
        LAUNCHED with, so a caller wanting a different tree would be told about a build it never got.
        */
        if (body.pid !== holder.pid || body.root !== here) {
            console.error(`   the server on ${port} is not the one this project's lock names ` +
                `(pid ${body.pid ?? '?'} building ${body.root ?? '?'}) — not trusting it.\n`);
            return null;
        }
        const wanted = path.resolve(outputDir);
        if (body.outputDir !== undefined && body.outputDir !== wanted) {
            console.error(`   the dev server writes ${body.outputDir}, this build wants ${wanted} — refusing.\n`);
            return null;
        }
        /*
        And that it built THIS config. The server builds the one it was launched with, so after an
        edit to the site config a delegated build wrote the old config's site and said so with a
        tick (#3772, tosijs-ui#241). A current server refuses that up front (409); this
        catches one that predates the check, which sends no fingerprint and so cannot be trusted
        with it.
        */
        const stale = staleConfigMessage(body.config, fingerprint, {
            port: port,
            pid: holder.pid,
        });
        if (stale) {
            console.error(stale);
            return false;
        }
        if (body.ok) {
            console.log('✅ dev server rebuilt this tree\n');
            return true;
        }
        console.error(`🛑 the dev server's build FAILED${body.detail ? `: ${body.detail}` : ''}\n`);
        return false;
    }
    catch (err) {
        const why = err.name === 'TimeoutError'
            ? 'it did not answer in time — the build may still be running'
            : err.message;
        console.error(`   could not reach the dev server on ${port} (${why})`);
        return null;
    }
}
/**
 * May `buildSite` wipe `dist/` on this run? Only if this run regenerates all of it.
 *
 * See the long note at the call site (tosijs-ui#130). Pure and exported so the rule is
 * testable without running a build — the bug it prevents is a `rm -rf` of somebody's
 * published package output, which is not something to discover empirically.
 */
export function shouldCleanDist(config) {
    // A consumer-supplied build owns the directory and may emit a subset. Never clean it,
    // even alongside the other flags — the consumer's function is the authority.
    if (config.libraryBuild)
        return false;
    return (config.emitLibrary === true ||
        Boolean(config.libraryTsconfig) ||
        Boolean(config.libraryBundle));
}
/*
Announce-once state for the "writes outside outputDir" warning.

Module-level, so a watch rebuild does not repeat it, and so it fires on the FIRST build
whether or not the dependency audit ran — it was gated on `!opts.skipAudit`, which means
"interactive", so it never appeared under `bun start`: the workflow the report came from.
*/
let announcedClobber = false;
/** The same, for "the project's own llms.txt was left alone" (#4791). */
let announcedOwnLlmsTxt = false;
/** The axe audit runs once per process: it is a release check, not an edit-loop one (#3521). */
let auditedAccessibility = false;
/** Section stubs are created on the first build in a process only (#3584). */
let sectionStubsDone = false;
/*
The metadata lint's last report. A watch rebuild repeats it only when it changed: the same
forty lines after every keystroke would bury whatever else the build has to say.
*/
let lastMetadataReport = '';
let lastTjsNotice = null;
/** The web fonts a saved theme names (`themeFile`); none when it is absent or has none. */
async function readThemeFonts(themeFile) {
    if (!themeFile)
        return [];
    const file = Bun.file(themeFile);
    if (!(await file.exists()))
        return [];
    // A file that does not parse fails the build in generate-css, which says so; not here too.
    const data = await file.json().catch(() => null);
    return Array.isArray(data?.fonts)
        ? data.fonts.filter((url) => typeof url === 'string')
        : [];
}
export async function buildSite(config, opts = {}) {
    // Look at the machine before adding load to it. Runs on every build, including each
    // watch rebuild, because the danger is not present at launch and then absent — it
    // accumulates across a long session, in OTHER processes this build knows nothing
    // about. One `ps` against a multi-second build is free, and it is the only point
    // where anything looks at all.
    //
    // Returns `false`; does NOT `process.exit`. This is a public export of
    // `tosijs-ui/site`, and an adopter's `await buildSite(cfg); await publishToS3()` must
    // not be killed from inside a health check they never asked for. `bin/dev.ts` already
    // treats a `false` as a failed build and exits — that is the app's call to make, not
    // the library's.
    if (!(await preflight({
        label: 'Build',
        devLimitMb: config.memoryLimitMb,
        mode: config.preflight,
    }))) {
        return false;
    }
    // A peer the build needs, checked before anything is deleted or written (#3600).
    const missingPeers = missingBuildPeers(import.meta.dir);
    if (missingPeers.length) {
        console.error(missingBuildPeersMessage(missingPeers));
        return false;
    }
    // Dependency-audit gate. Runs on the initial build only — the dev server runs its
    // own synchronous audit just before binding the port, and `opts.skipAudit` keeps
    // watch rebuilds off the network. Fails the build (before the destructive rm -rf)
    // on an ungated high+ advisory; fails open if the audit itself can't run.
    if (!opts.skipAudit) {
        const audit = await auditDependencies(config.audit);
        if (audit.mode !== 'off')
            reportAudit(audit, 'Build');
        if (!audit.ok && audit.mode === 'fail')
            return false;
    }
    /*
    One writer at a time. `buildSite` does `rm -rf <outputDir>` and repopulates it, so a
    standalone build racing a watching dev server means each deletes what the other is
    writing — which silently killed a dev server and left a half-populated site (#51).
  
    Re-entrant: the dev server holds this for its whole life and reaches here on every
    rebuild, so its own builds proceed. `opts.lock: false` is the escape hatch for a caller
    that manages ownership itself.
    */
    // Private temp directories this build made, removed when it ends however it ends.
    const scratchDirs = [];
    const lock = opts.lock === false
        ? { ok: true, release: () => { } }
        : acquireBuildLock('.', 'build');
    if (!lock.ok) {
        /*
        DELEGATE to a running dev server instead of refusing.
    
        The lock exists because two builders `rm -rf` one output tree. Refusing is correct as
        far as it goes, but the workflow it produced was "kill the server, build, forget to
        restart it" — which cost real cycles and, more than once, silently took a live tunnel
        offline. The dev server is already the thing that builds this tree, so asking it for
        one more build is strictly safer than a second process racing it, and it is what the
        caller wanted.
    
        Only a dev-server holder, and only when it answers on loopback. Anything else — a
        second `bun run build`, or a dev server that is gone but left a lock — falls through
        to the message, which is still the right answer there.
        */
        const holder = lock.holder;
        if (canDelegateTo(holder)) {
            const delegated = await delegateBuild(holder, config.outputDir ?? 'docs', configFingerprint(config));
            if (delegated && isFullBuild(opts))
                await checkExampleTypes(config, config.docsJson ?? 'demo/docs.json');
            if (delegated !== null)
                return delegated;
        }
        console.error(describeHolder(holder));
        return false;
    }
    try {
        const PROJECT_ROOT = './';
        const PUBLIC = path.resolve(PROJECT_ROOT, config.outputDir ?? 'docs');
        const DIST = path.resolve(PROJECT_ROOT, 'dist');
        // A misspelt switch falls back to its default without a word; refuse it before building.
        const switchProblem = siteSwitchProblem(config);
        if (switchProblem)
            throw new Error(switchProblem);
        /*
        Two copies of CodeMirror blank every <tosi-code>, and nothing else says so (#3248). Asked
        first, of the module resolver: it costs a couple of dozen resolutions, and a site built
        on that install is broken however the rest of the build goes.
        */
        {
            const doubled = duplicateCodemirrorWarning(codemirrorCopies(process.cwd(), tosijsUiDir(import.meta.dir)));
            /*
            Fatal under `strict` only where buildSite itself bundles the editor (`bundleEntry`).
            Without one the site ships tosijs-ui's prebuilt bundle, which the install cannot
            break, so the copies matter only to a bundle the project builds for itself, and
            `restampSite` is where that project gets a failing build. Otherwise said once per
            process: a watch rebuild has nothing new to add.
            */
            if (doubled) {
                if (config.bundleEntry && config.strict)
                    misconfigured(true, doubled);
                else if (!codemirrorWarned)
                    console.warn(doubled);
                codemirrorWarned = true;
            }
        }
        /*
      Where the hydration bundle is BUILT. Defaults to the site output, not to `dist` (#69).
    
      It used to be built into `dist` unconditionally — the same directory `emitLibrary` /
      `libraryTsconfig` use for the LIBRARY — and only the `.js` was copied across to the site.
      The sourcemap stayed behind, in a tree the project publishes to npm and commits to git,
      never served and never reachable by a consumer. In tosijs-3d that came to `iife.js.map` at
      65 MiB across 216 packed blobs — about 35% of the whole repo's packed blob store — for a
      file nothing could ever load, plus a `dist/iife.js` byte-identical to the served one.
    
      Building into the site output instead means the map lands NEXT TO the script it describes,
      where a browser can actually use it, and the library tree holds only library output. Set
      `bundleOutDir` when the bundle is itself a published artifact (this repo does: `dist/iife.js`
      is the CDN `<script>` target an npm consumer reaches through unpkg/jsdelivr).
      */
        const { dir: BUNDLE_DIR, copyToPublic: BUNDLE_NEEDS_COPY } = resolveBundleDir(config.bundleOutDir, PUBLIC, PROJECT_ROOT);
        // Intermediate corpus the build extracts to and re-reads. Default keeps the
        // legacy 'demo/docs.json' location, but we mkdir -p its directory so a project
        // without a demo/ folder doesn't fail with ENOENT on the very first write
        // (which would abort the whole build, every build, and leave the dev server
        // SPA-fallback serving index.html for /iife.js).
        const DOCS_JSON = config.docsJson ?? 'demo/docs.json';
        mkdirSync(path.dirname(path.resolve(PROJECT_ROOT, DOCS_JSON)), {
            recursive: true,
        });
        /*
        Say which EXISTING files outside `outputDir` this build is about to overwrite (#154).
    
        `outputDir` reads as a box the build stays inside and is not one. An adopter set it to a
        scratch directory specifically to evaluate the doc system without touching their repo,
        and lost their `llms.txt` and their playground's `docs.json` — the latter being the file
        that playground reads at runtime. Both were committed, so git restored them; without that
        they were gone.
    
        Announced once, on the initial build only — a watch rebuild repeats nothing, and this is
        information you need before the first write, not on every keystroke.
        */
        /*
        Only when `outputDir` has been MOVED off its default.
    
        That is the "I am containing this build" gesture, and it is exactly what the reporter did
        — `outputDir: '.b1-scratch'`, specifically to evaluate without touching their repo. A
        project on the default `docs/` has an ordinary setup where these writes are the point, and
        warning it every build would be noise of the kind that teaches people to stop reading
        warnings.
        */
        /*
        Announce ONCE, on the first build of this process — not `!opts.skipAudit`.
    
        `skipAudit` means "do not run the dependency audit", which `bun start` passes. So the
        warning never fired under the dev server: the exact workflow the report came from. Only
        `--build-only` and `--test` saw it (1.15.0 review).
        */
        /*
        Whether this build may write the root llms.txt (#4791). Decided here, while the previous
        build's served copy is still in place to compare with: a hand-written file is left alone on
        every outputDir, not only a moved one. A function `llmsTxt` is the config saying what the
        file is, so it is always written.
        */
        const readIfThere = (file) => existsSync(file) ? readFileSync(file, 'utf8') : null;
        const writesRootLlmsTxt = typeof config.llmsTxt === 'function' ||
            (config.llmsTxt !== false &&
                rootLlmsTxtIsOurs(readIfThere('llms.txt'), readIfThere(`${PUBLIC}/llms.txt`)));
        if (!announcedClobber && (config.outputDir ?? 'docs') !== 'docs') {
            announcedClobber = true;
            const clobbered = writesOutsideOutputDir({
                docsJson: DOCS_JSON,
                llmsTxt: writesRootLlmsTxt ? 'llms.txt' : null,
            }, PUBLIC, (f) => existsSync(path.resolve(PROJECT_ROOT, f)), (f) => path.resolve(PROJECT_ROOT, f));
            if (clobbered.length) {
                console.warn(`\n⚠️  This build writes outside outputDir ("${PUBLIC}") and will OVERWRITE:\n` +
                    clobbered.map((f) => `      ${f}`).join('\n') +
                    `\n   Set \`docsJson\` (and \`llmsTxt: false\`) if those are yours to keep.\n`);
            }
        }
        // ── prebuild ──────────────────────────────────────────────────────────────
        console.time('prebuild');
        // Project-specific codegen (version stamp, icon data, …) before anything else.
        await config.prebuild?.();
        // Guard before the destructive `rm -rf`: if a docPath overlaps the output dir,
        // wiping the output would delete the source docs we're about to extract.
        const docPaths = config.docPaths ?? ['src', 'README.md'];
        const overlap = findOutputDirOverlap(docPaths, config.outputDir ?? 'docs', PROJECT_ROOT);
        if (overlap) {
            throw new Error(`doc-site build: docPath "${overlap}" overlaps outputDir "${config.outputDir ?? 'docs'}". ` +
                'buildSite() runs `rm -rf <outputDir>` before extracting docs, so this would ' +
                'delete your source docs first (producing an empty site with no error). Move the ' +
                "source docs out of the output dir, or set a different outputDir (e.g. outputDir: 'site').");
        }
        /*
      PRESERVE THE LAST GOOD BUILD — here, not in the dev server.
    
      This wipe is why a failed build leaves nothing to serve. The protection used to live
      in devServer's watch branch, which meant `bun run build`, CI, `bun run test-browser`,
      any adopter calling buildSite(), AND bun start's own INITIAL build all went
      unprotected — and buildSite has plenty of failure paths after this line (a doc example
      that fails to compile throws further down). In interactive mode the server would then
      serve a wiped directory with buildStatus still reporting ok: the exact silent failure
      the feature advertises fixing.
    
      Moving it here covers every caller. Rename rather than copy: atomic, instant, and the
      output is a few MB anyway.
    
      Exit codes are CHECKED. The previous version was all `.nothrow().quiet()`, so a failed
      restore left the site gone while the log still said "still serving the last good
      build" — a fail-soft lie in a project whose rule is fail-hard. A stale spare is also
      removed first, or the `mv` NESTS (docs.last-good/docs) and a later restore resurrects
      a broken tree.
      */
        const LAST_GOOD = `${PUBLIC}.last-good`;
        const hadPrevious = existsSync(PUBLIC);
        if (hadPrevious) {
            const clear = await $ `rm -rf ${LAST_GOOD}`.nothrow().quiet();
            if (clear.exitCode !== 0) {
                throw new Error(`could not clear ${LAST_GOOD} — refusing to continue, because moving the ` +
                    `current build aside would nest inside it and corrupt the spare.`);
            }
            const stash = await $ `mv ${PUBLIC} ${LAST_GOOD}`.nothrow().quiet();
            if (stash.exitCode !== 0) {
                throw new Error(`could not move ${PUBLIC} aside (exit ${stash.exitCode})`);
            }
        }
        /** Put the previous build back. Returns false if it could NOT be restored. */
        const restoreLastGood = async () => {
            if (!hadPrevious)
                return false;
            await $ `rm -rf ${PUBLIC}`.nothrow().quiet();
            const back = await $ `mv ${LAST_GOOD} ${PUBLIC}`.nothrow().quiet();
            return back.exitCode === 0;
        };
        await $ `mkdir -p ${PUBLIC}`.text();
        /*
      TWO different questions, deliberately separate.
    
      `siteOk` — did the site output get generated? It alone decides whether the freshly
      built directory is kept or thrown away for the last-good spare.
    
      The RETURN VALUE — should a one-shot build exit zero? That additionally requires a
      clean library typecheck, so it is `siteOk && !libraryBuildFailed`.
    
      Conflating them (one flag, `!libraryBuildFailed`, also driving the restore) meant one
      unrelated type error anywhere in src/ deleted a perfectly good site and pinned the
      output to the last-good copy for the WHOLE editing session — the exact opposite of the
      contract stated below ("a watch rebuild should still refresh the pages/bundle while the
      developer fixes the type error"). It was also asymmetric: dist/ kept its red-tsc
      declarations while docs/ reverted.
      */
        let siteOk = false;
        try {
            const extract = () => extractDocs({
                paths: docPaths,
                // Skip the build's own output dir by path (not by the name 'docs', so a
                // source dir like src/docs is still scanned).
                /*
                Built-ins, the output dir, the default review exclusion, and the consumer's own.
      
                `reviews` is excluded BY DEFAULT (#153): a doc site that scans a directory
                containing review reports publishes them, silently, and the practices doc that
                tells you to write those reports is the same one that warns publishing them is the
                bad outcome. An explicit entry in `docPaths` still wins, because the basename
                test is SKIPPED for the roots. It did not originally, and this comment named
                basename matching as the reason it would work — which was exactly why it did not
                (review blocker B3). A default exclusion that does withhold files now prints the
                directory, the count, and how to publish them.
                */
                ignore: [
                    'node_modules',
                    'dist',
                    'build',
                    PUBLIC,
                    ...DEFAULT_DOC_IGNORES,
                    ...(config.ignoreDocPaths ?? []),
                ],
                output: DOCS_JSON,
                home: config.home,
            });
            extract();
            /*
          Fill `<!-- epub-downloads -->` and publish a manifest of the volumes this build makes.
      
          Substituted into the corpus HERE, before pages are generated, so the static page and
          the hydrated SPA render the same list and the client needs no new data source. The
          volume set is computed from the corpus itself, so it is known before the ePubs are
          built — the links and the files derive from one function and cannot disagree.
      
          Why this exists: the build produced a valid ePub and linked to nothing, so a reader had
          no route to it. A build that makes an artifact should be able to say where it is
          (tosijs-ui#46).
          */
            const publishVolumeLinks = async () => {
                if (!config.epub)
                    return;
                const corpus = JSON.parse(await Bun.file(DOCS_JSON).text());
                const volumes = listEpubVolumes(corpus, config);
                if (!volumes.length)
                    return;
                let touched = 0;
                for (const doc of corpus) {
                    const filled = renderEpubDownloads(doc.text ?? '', volumes);
                    if (filled !== doc.text) {
                        doc.text = filled;
                        touched++;
                    }
                    // The book's variant is a second copy of the text (conditional text, #217).
                    if (typeof doc.bookText === 'string') {
                        const book = renderEpubDownloads(doc.bookText, volumes);
                        if (book !== doc.bookText) {
                            doc.bookText = book;
                            touched++;
                        }
                    }
                }
                if (touched)
                    await Bun.write(DOCS_JSON, JSON.stringify(corpus, null, 2));
                // A stable, machine-readable list so a consumer can link the books without
                // re-deriving the filename — the "documented helper" half of #46.
                await Bun.write(`${PUBLIC}/${VOLUME_MANIFEST}`, JSON.stringify(volumes, null, 2));
            };
            // Auto-create missing section docs, then fill their TOC blocks in the corpus.
            ensureSections({
                docsJsonPath: DOCS_JSON,
                sectionsDir: config.sectionsDir ?? 'src/docs',
                reExtract: extract,
                docPaths,
                // Stubs on the first build in a process only, never a watch rebuild (#3584).
                createStubs: !sectionStubsDone,
            });
            sectionStubsDone = true;
            // Fail fast on any live example that can't build — a real syntax/import error,
            // or illustrative code mistakenly tagged executable (`js`/`ts`/…) instead of
            // display-only `typescript`. Runs on the whole corpus, so it catches breakage
            // on pages the browser test never navigates to.
            // Build-time transpiled JS for `tjs` examples, per doc filename (each keyed by
            // source text) — computed by the example check (it transpiles anyway) and used by
            // generateSite to embed hidden scripts AND attach per-doc bakes to docs.json, so
            // pages RUN without the tjs transpiler on both first paint and SPA nav. Empty when
            // checkExamples is disabled; the runtime then transpiles on demand. See
            // self-contained-examples-plan.md.
            // If the import-resolver is on, the example check accepts non-context imports.
            const resolverPrefix = config.importResolver
                ? ((config.importResolver === true
                    ? undefined
                    : config.importResolver.prefix) ?? '/lib/')
                : undefined;
            let exampleBakes;
            if (config.exampleModules && config.checkExamples === false)
                misconfigured(config.strict, '⚠️  exampleModules: true needs checkExamples, which compiles the examples into ' +
                    'modules; with checkExamples: false no module is written and every script example ' +
                    'compiles in the browser, which the CSP this option exists for will refuse.');
            if (config.checkExamples !== false) {
                const { problems, warnings, bakes } = await checkExamplesInChild(DOCS_JSON, resolverPrefix, typeof config.checkExamples === 'object'
                    ? (config.checkExamples.contextKeys ?? [])
                    : [], config.liveExamples ?? 'auto', normalizeDialectNames(config.dialects).filter((name) => BUILT_IN_DIALECTS.has(name)), !!config.exampleModules);
                exampleBakes = bakes;
                if (config.exampleModules) {
                    const bp = config.basePath;
                    writeExampleModules(bakes, `${PUBLIC}/_examples`, !bp || bp === '/'
                        ? '/_examples/'
                        : bp.replace(/\/$/, '') + '/_examples/');
                }
                // Unsupported imports don't fail the build — the code isn't broken, it just
                // can't run in the doc environment (almost always illustrative code that
                // should be tagged `typescript`). Warn loudly, treat the block as display-only,
                // and keep going. Only real syntax/transpile errors below are fatal.
                if (warnings.length) {
                    console.warn(`⚠️  doc-site build: ${warnings.length} live example block(s) can't run ` +
                        `here and were left as display-only:\n\n` +
                        formatExampleProblems(warnings) +
                        `\n\nSix fence languages EXECUTE — \`js\`, \`ts\`, \`tjs\`, \`html\`, \`css\`, ` +
                        `\`test\`. Anything else is display-only, so retag these (\`typescript\` for TS, ` +
                        `\`xml\` for markup) to silence this, or enable \`importResolver\` to import ` +
                        `other packages.\n`);
                }
                if (problems.length) {
                    throw new Error(`doc-site build: ${problems.length} live example(s) failed to build:\n\n` +
                        formatExampleProblems(problems) +
                        `\n\nFix the code, or — if a block is illustrative and not meant to run —` +
                        ` tag it with a display-only language like \`typescript\` instead of` +
                        ` \`js\`/\`ts\`. (Disable all checking with checkExamples: false.)`);
                }
            }
            // Copy static-asset dirs into the web root.
            const staticDirs = config.staticDirs ??
                (existsSync('demo/static') ? ['demo/static'] : ['static']);
            for (const dir of staticDirs) {
                if (existsSync(dir))
                    await $ `cp -R ${dir}/. ${PUBLIC}`.text();
            }
            /*
            Clean `dist/` only when THIS run regenerates all of it (tosijs-ui#130).
      
            This used to be unconditional, on every `buildSite` — including from `devServer`, and
            including for projects that configure no library build at all. `dist/` is not a site
            artifact: for the repos this API exists to serve, it is the **published package
            output**, an input to `npm publish`. Wiping it destroys build products the current run
            does not rebuild.
      
            What it cost, reported from tosijs: two bundles (`module.debug.js`, `module.safe.js`,
            exposed as the `./debug` and `./safe` subpath exports) are produced only under
            `--build`, because they need a 53-file transpile too slow for the dev loop. So
            `bun start` — or Playwright's `webServer`, which runs it — wiped `dist/` and rebuilt
            only five of seven. A publish from that tree ships two subpaths that throw
            `ERR_MODULE_NOT_FOUND`, and their release checklist walks straight into it: build at
            step 3, browser tests at step 4, publish at step 8. It reached a commit once already.
      
            Nothing local could catch it: size and smoke gates iterate the bundles the current run
            BUILT, so a bundle that was deleted rather than skipped is invisible to both.
      
            The doc `outputDir` wipe is fine and stays — that directory is wholly generated and the
            build announces it. `dist/` is different, so the rule is now "clean only what you
            wholly generate":
      
              - `emitLibrary` / `libraryTsconfig` — tsc emits the complete set, so a clean is safe
                and keeps stale artifacts from surviving a rename.
              - `libraryBuild` (a consumer function) — NOT cleaned. The consumer owns the
                directory and may legitimately emit a subset, which is exactly the reported case.
              - nothing configured — NOT cleaned. Nothing here owns it.
      
            `emitLibrary` used to run `tsc --incremental`, whose `.tsbuildinfo` lived in `dist/`; wiping
            it every run meant incremental compilation never once did anything. It no longer runs
            incrementally at all — see the tsc call below for why moving the cache is not the fix.
            */
            if (shouldCleanDist(config)) {
                await $ `rm -rf ${DIST}`.text();
            }
            await $ `mkdir -p ${DIST}`.text();
            console.timeEnd('prebuild');
            // ── build ───────────────────────────────────────────────────────────────
            console.time('build');
            // Optionally also build the library (ESM + type declarations) — for repos
            // whose single build publishes both an npm package and its doc site.
            //
            // These paths emit SHIPPABLE `dist/*.d.ts`. A failed `tsc` must fail the build:
            // `tsc` still writes declarations when it errors (unless `noEmitOnError`), so a
            // swallowed failure publishes declarations that don't match the source. This bit
            // tosijs 1.7.0-beta.1 — a real type error rode into the release because the branch
            // caught the failure and logged a success-sounding line (tosijs-ui#22). We surface
            // it loudly and mark the build failed (so a one-shot `--build` exits non-zero), but
            // do NOT abort the rest: a watch rebuild should still refresh the pages/bundle while
            // the developer fixes the type error — the loud message + non-zero one-shot exit are
            // what matter.
            let libraryBuildFailed = false;
            if (config.libraryBuild) {
                // Full override — the consumer owns emitting dist/*.js + *.d.ts for ALL
                // sources (e.g. tsc for `.ts` + `tjs convert`/`generateDTS` for native `.tjs`
                // that tsc can't compile). See BUILD-TJS-HOOK.md. Throws propagate (one-shot
                // crashes non-zero; watch's rebuild wrapper logs it) — already fails hard.
                await config.libraryBuild({
                    dist: DIST,
                    root: path.resolve(PROJECT_ROOT),
                    tsconfig: config.libraryTsconfig,
                });
            }
            else if (config.libraryBundle) {
                // The bundled library build (#169): child processes only, never Bun.build() here.
                const pkg = JSON.parse(readFileSync(path.resolve(PROJECT_ROOT, 'package.json'), 'utf8'));
                for (const [what, argv] of [
                    ['bun build', bundleBuildArgs(config.libraryBundle, pkg, DIST)],
                    [
                        'tsc --emitDeclarationOnly',
                        bundleDeclarationArgs(config.libraryBundle, DIST),
                    ],
                ]) {
                    const child = spawn([...argv], { stdout: 'pipe', stderr: 'pipe' });
                    const output = await drainChild(child);
                    if ((await child.exited) !== 0) {
                        console.error(output);
                        console.error(`❌ libraryBundle: ${what} FAILED — dist/ is incomplete. Build marked failed.` +
                            (/Script not found "tsc"/.test(output)
                                ? ' TypeScript is not installed in this project: `bun add -d typescript`.'
                                : ''));
                        libraryBuildFailed = true;
                        break;
                    }
                }
                if (!libraryBuildFailed) {
                    const bad = extensionlessImports(DIST);
                    if (bad.length) {
                        console.error(`❌ libraryBundle: dist/ has relative imports without a file extension, which Node cannot load:\n  ${bad.join('\n  ')}`);
                        libraryBuildFailed = true;
                    }
                }
            }
            else if (config.libraryTsconfig) {
                // Consumer-controlled library build (handles root noEmit, removeComments,
                // outDir, etc.). tsc output is left visible so the errors are readable.
                const r = await $ `bun tsc -p ${config.libraryTsconfig}`.nothrow();
                if (r.exitCode !== 0) {
                    console.error(`❌ tsc -p ${config.libraryTsconfig} FAILED (exit ${r.exitCode}) — ` +
                        `published declarations may be stale or contain type errors. Build marked failed.`);
                    libraryBuildFailed = true;
                }
            }
            else if (config.emitLibrary) {
                /*
                NOT --incremental. Its .tsbuildinfo lived in dist/, so it shipped in every adopter's
                tarball (and ours), and it differs between a first and a second build — which the publish
                workflow's "shipped files reproduce" check rightly rejects. Moving the cache elsewhere is
                WORSE: dist/ is wiped every build (above), and tsc trusts the cache, sees nothing changed,
                and emits nothing — measured, the second build deleted 883 files from dist/. Since dist/
                is always clean, incremental compilation could never help here anyway.
                */
                const r = await $ `bun tsc --declaration --outDir dist`.nothrow();
                if (r.exitCode !== 0) {
                    console.error(`❌ tsc --declaration FAILED (exit ${r.exitCode}) — emitted dist/*.d.ts may ` +
                        `be stale or contain type errors. Build marked failed.`);
                    libraryBuildFailed = true;
                }
            }
            // tsc copies inline tests into dist/ with everything else (#5963). libraryBundle's define drops them.
            if (!libraryBuildFailed &&
                !config.libraryBuild &&
                !config.libraryBundle &&
                (config.libraryTsconfig || config.emitLibrary)) {
                const stripTs = `${import.meta.dir}/strip-inline-tests.ts`;
                const child = spawn([
                    'bun',
                    existsSync(stripTs) ? stripTs : stripTs.replace(/ts$/, 'js'),
                    DIST,
                ], { stdout: 'pipe', stderr: 'pipe' });
                const output = await drainChild(child);
                if ((await child.exited) !== 0) {
                    console.error(output);
                    libraryBuildFailed = true;
                }
            }
            /*
            A bare tsc copies bundler-style specifiers into dist/ unchanged, and Node cannot load the
            result (#169). Say so loudly on those two paths. Not a failure: it would break working
            builds for consumers who only ever bundle, on a patch upgrade. libraryBundle fails on it.
            */
            if (!libraryBuildFailed &&
                !config.libraryBuild &&
                !config.libraryBundle &&
                (config.libraryTsconfig || config.emitLibrary) &&
                existsSync(DIST)) {
                const bad = extensionlessImports(DIST);
                if (bad.length) {
                    console.warn(`⚠️  The .js files tsc just emitted into dist/ have ${bad.length} relative import(s) without a ` +
                        `file extension — Node rejects them (ERR_MODULE_NOT_FOUND), even though Bun and bundlers ` +
                        `resolve them. Use \`libraryBundle\` instead of ${config.libraryTsconfig ? 'libraryTsconfig' : 'emitLibrary'} (tosijs-ui#169). First: ${bad[0]}\n` +
                        // A project that publishes bundles it builds afterwards sees this about files
                        // it then replaces, and went looking for them in its final dist/ (board #3248).
                        `   If a later step replaces these files with bundles, they are not what you publish: ` +
                        (config.libraryTsconfig
                            ? `set "emitDeclarationOnly": true in ${config.libraryTsconfig} so tsc emits only the .d.ts files.`
                            : `use \`libraryTsconfig\` with "emitDeclarationOnly": true so tsc emits only the .d.ts files.`));
                }
            }
            // After the library, whose declarations its own examples are checked against.
            if (!libraryBuildFailed && isFullBuild(opts))
                await checkExampleTypes(config, DOCS_JSON);
            // The hydration bundle. If bundleEntry is set we build it (IIFE), else pages
            // load config.scriptUrl (default /iife.js) — a prebuilt/CDN bundle the
            // consumer supplies (e.g. via staticDirs or an absolute URL).
            const scriptUrl = config.scriptUrl ?? '/iife.js';
            const scriptName = scriptUrl.replace(/^\//, '');
            // Set once the ESM+splitting hydration bundle is emitted (bundleEntry projects);
            // when set, pages load IT as a `<script type="module">` instead of the classic IIFE,
            // so CodeMirror rides a lazy chunk instead of every page.
            let hydrateName;
            if (config.bundleEntry) {
                // tjs-lang's TRANSPILER (browser bundles) is dynamically import()'d at
                // runtime (same-origin `/tjs/` copy, else CDN), so keep it out of the bundle, unless
                // the site brings the dialect itself (tjsCompilerExternal).
                //
                // `tjs-lang/editors/codemirror` (the CodeMirror language + autocomplete) is
                // different: it MUST share the editor's CodeMirror instance, so it has to be
                // bundled IN — a separately loaded copy carries its own `@codemirror/state`
                // and silently no-ops. So we do NOT externalize it *when tjs-lang is
                // installed*. But tjs-lang is an OPTIONAL peer; if it's absent, bundling would
                // fail to resolve, so we externalize it in that case (the runtime import then
                // no-ops to plain TS highlighting — graceful degradation).
                //
                // NB: bare `'tjs-lang'` must NOT appear here. Externals are PREFIX matches, so
                // it would silently externalize tjs-lang/editors/codemirror along with it.
                // Probe ONCE. Both the `external` list and the post-build guard below must agree
                // on whether tjs-lang resolved; two independent probes could in principle disagree
                // and misfire the guard.
                //
                // This probe is NOT redundant with tjs-lang#16 (which made tjs-lang declare
                // `@codemirror/*` as optional peerDeps — its own dependency hygiene, and what keeps
                // the hoisted CodeMirror copy single). This asks a DIFFERENT question: is tjs-lang
                // ITSELF installed? It's an OPTIONAL peer of tosijs-ui, and bundling
                // `tjs-lang/editors/codemirror` when it's absent is a hard build failure
                // ("Could not resolve"). Verified 2026-07-20 — do not "simplify" this away.
                const tjsEditorExternals = tjsEditorExternal(PROJECT_ROOT);
                const tjsEditorIsBundled = tjsEditorExternals.length === 0;
                const externals = [
                    ...tjsCompilerExternal(PROJECT_ROOT, config.dialects),
                    ...tjsEditorExternals,
                    ...(config.bundleExternals ?? []),
                ];
                // What each bundle was made of, for `importsFromOutside`; not in the served output.
                const BUNDLE_META = path.resolve(PROJECT_ROOT, 'node_modules/.cache', `tosijs-bundle-${process.pid}.json`);
                mkdirSync(path.dirname(BUNDLE_META), { recursive: true });
                const reachesOutside = () => {
                    const meta = JSON.parse(readFileSync(BUNDLE_META, 'utf8'));
                    rmSync(BUNDLE_META, { force: true });
                    if (!config.editableSources)
                        return false;
                    const outside = importsFromOutside(meta, PROJECT_ROOT);
                    if (!outside.length)
                        return false;
                    console.error(`🛑 The page bundle would serve files from outside this project:\n` +
                        outside.map((line) => `     ${line}`).join('\n') +
                        `\n   With \`editableSources\` on, a browser session can write that import, so it is\n` +
                        `   refused. Move the file into the project, or import it from a package.`);
                    return true;
                };
                // UPSTREAM STATUS (2026-07-13): confirmed by Bun and a fix is in flight —
                // oven-sh/bun#34054, still OPEN/unmerged, so no released Bun has it. Root cause
                // is not a malloc leak (LSAN sees ~5KB unreachable): the memory is freed but
                // mimalloc never purges it back to the OS. Revisit going back in-process only
                // once that lands in a version we require — and even then the child is ~30ms and
                // immune to the whole class, so the bar for reverting is "measurably worth it",
                // not "the bug is fixed". The Bun.Transpiler half (see check-examples.ts) is not
                // covered by that PR at all.
                //
                // Bundle in a CHILD PROCESS, not via Bun.build().
                //
                // Bun.build() never gives back the bundler's native arena: measured at ~9MB
                // of RSS per call and rising, monotonic, with no plateau (40 sequential
                // builds of one real entry = +367MB, still climbing ~5MB/build at the end),
                // while the JS heap stays flat — so it is invisible to Bun.gc() and to any
                // heap profiler. devServer() calls this once per rebuild in a process that
                // lives for DAYS, so it compounds: a ~2-day watch session reached 136GB RSS
                // and took the machine down with it. Filed as oven-sh/bun#34053.
                //
                // The CLI does identical work in a child whose memory the OS reclaims on
                // exit: the same 15 bundles leave the parent +0.5MB instead of +192MB.
                // Keep these flags in sync with the Bun.build() options they replace.
                const bundle = spawn([
                    'bun',
                    'build',
                    NO_MACROS,
                    NO_INLINE_TESTS,
                    `--metafile=${BUNDLE_META}`,
                    config.bundleEntry,
                    '--outdir',
                    BUNDLE_DIR,
                    '--sourcemap=linked',
                    '--format=iife',
                    '--minify',
                    '--entry-naming',
                    scriptName,
                    ...externals.flatMap((ext) => ['--external', ext]),
                ], 
                /*
                CAPTURED, not inherited — `bun build` lists every chunk and every sourcemap, which
                was 18 of a 37-line build. Build output has a budget (~20 lines): spam trains
                people and agents to stop reading it, which is exactly what lets a real failure
                through. The sizes that matter are summarised a few lines below; the listing is
                not information, it is the same information again, longer.
      
                Replayed in full on FAILURE, where it is the only thing you want.
                */
                { stdout: 'pipe', stderr: 'pipe' });
                const bundleOut = await drainChild(bundle);
                if ((await bundle.exited) !== 0) {
                    console.error(bundleOut);
                    console.error('bundle build failed');
                    return false;
                }
                if (reachesOutside()) {
                    // It was built where it is served from, with the file in it.
                    for (const file of [scriptName, `${scriptName}.map`])
                        rmSync(path.join(BUNDLE_DIR, file), { force: true });
                    return false;
                }
                // Only a copy when the bundle was deliberately built elsewhere; by default it is
                // already in the site output and copying it onto itself would truncate the file.
                if (BUNDLE_NEEDS_COPY) {
                    await $ `cp ${BUNDLE_DIR}/${scriptName} ${PUBLIC}`.text();
                    // …and its sourcemap. The bundle ends `//# sourceMappingURL=<name>.map`, so
                    // copying only the `.js` leaves every consumer following the CDN quick-start
                    // with a 404 in devtools. Best-effort — a missing map must not fail a build.
                    const map = `${BUNDLE_DIR}/${scriptName}.map`;
                    if (existsSync(map))
                        await $ `cp ${map} ${PUBLIC}`.nothrow().quiet();
                }
                const bundleFile = await Bun.file(`${BUNDLE_DIR}/${scriptName}`).arrayBuffer();
                const bundleJs = Buffer.from(bundleFile).toString('utf8');
                const mapWarning = sourcemapWarning(bundleJs, PUBLIC, existsSync);
                if (mapWarning)
                    console.warn(mapWarning);
                // Warn only when an external actually compiled to a synchronous require()
                // shim, which throws at module-eval ("Dynamic require of … is not
                // supported"). That only happens for a *static* `import x from 'ext'`. A
                // *dynamic* `import('ext')` is preserved as native `import("ext")` and
                // resolves via the page's importmap — the recommended pattern, so it must
                // stay silent. The config alone can't tell the two apart; the emitted
                // bundle can, so we inspect the actual output.
                if (config.bundleExternals && config.bundleExternals.length > 0) {
                    const broken = config.bundleExternals.filter((ext) => new RegExp(`(?:__require|\\brequire)\\(\\s*["'\`]${escapeRegExp(ext)}["'\`]`).test(bundleJs));
                    if (broken.length > 0) {
                        console.warn(`⚠️  bundleExternals compiled to a synchronous require() shim that throws at runtime (${broken.join(', ')}). Reference these via a dynamic import() (kept async by the bundler)\n` +
                            `    or an importmap, not a static import.`);
                    }
                }
                // The IIFE must parse as a classic <script>. `import.meta` is the usual way it
                // doesn't (a branch the bundler couldn't eliminate) — and it's a SyntaxError, so
                // the whole bundle fails to evaluate and the page never hydrates. Compile it
                // (without running it) rather than grepping: the substring also occurs inside
                // string literals — acorn's error messages contain it — which made the old grep
                // fire on every build while the bundle was fine.
                const syntaxError = await classicScriptSyntaxErrorInChild(`${BUNDLE_DIR}/${scriptName}`);
                if (syntaxError) {
                    console.error(`⚠️  ${scriptName} does not parse as a classic <script>: ${syntaxError}\n` +
                        `    The page will not hydrate. If a dependency pulled in \`import.meta\`, mark it\n` +
                        `    external (+ importmap) or choose a browser-only entry point.`);
                    return false;
                }
                // tjs-lang's CodeMirror extension MUST be bundled, not externalized — a separate
                // copy carries its own @codemirror/state and silently no-ops (tjs highlighting and
                // autocomplete just stop working, with no error anywhere). If it was externalized,
                // the bundler leaves its specifier behind. Failing the build is the only way this
                // gets noticed; every test lane stays green when it regresses.
                if (tjsEditorIsBundled && tjsEditorLeakedAsExternal(bundleJs)) {
                    console.error(`⚠️  ${scriptName} externalized tjs-lang's CodeMirror extension instead of bundling it.\n` +
                        `    It must share the editor's single CodeMirror instance; a separately loaded copy\n` +
                        `    silently no-ops. Check the bundle's \`external\` list — entries are PREFIX matches,\n` +
                        `    so a bare 'tjs-lang' externalizes tjs-lang/editors/codemirror along with it.`);
                    return false;
                }
                // Gzip in a CHILD, not in-process.
                //
                // This runs on every rebuild, over a 1.2MB bundle, to print ONE size line — and
                // zlib's gzip is native, so it strands memory the JS heap never sees, in the
                // process that lives for days. Measured at ~81KB per rebuild and still creeping at
                // 40: the last native call left in the parent's hot path. The child gives it all
                // back on exit, for a few ms on a step that already took seconds.
                //
                // Deliberately zlib-in-a-child rather than the `gzip` CLI: the two disagree by
                // ~1.6% (378.6kb vs 384.9kb here), and this number is quoted in the docs and
                // tracked across releases. Moving the work must not silently move the measurement.
                const bytes = await gzipSizeInChild(`${BUNDLE_DIR}/${scriptName}`);
                const gzipKb = bytes > 0
                    ? ` (${(bytes / 1024).toFixed(1)}kb gzip${sizeDelta(scriptName, bytes)})`
                    : '';
                console.log(`${scriptName}: ${(bundleFile.byteLength / 1024).toFixed(1)}kb${gzipKb}`);
                // ── ESM hydration bundle (the doc pages load THIS, not the IIFE above) ──────
                //
                // The IIFE can't code-split, so `<tosi-code>`'s lazy `import('./code-editor-cm')`
                // is flattened into it — CodeMirror + lezer + acorn (~265KB gz) ride every page
                // whether or not it has an editor. Bun DOES code-split ESM, so we emit a second
                // bundle as `--format=esm --splitting`: the entry gzips to roughly the pre-editor
                // size and CodeMirror becomes a lazy chunk pulled only when an editor mounts.
                //
                // The tjs CM extension MUST share the editor's single `@codemirror/state` (a
                // separately-loaded copy no-ops) — which is why it's bundled, not external. Splitting
                // PRESERVES the sharing: it and `code-editor-cm` both statically import the same
                // shared CodeMirror chunk. The IIFE (dist/${scriptName}) stays for the CDN <script>
                // path; only the served pages move to the module.
                /*
              The hydrate bundle is DOC-SITE output, so it must not live under the LIBRARY dist.
        
              It used to build into `${DIST}/hydrate`, get copied into the site output, and then
              just… stay there — nothing references it, but `files: ['/dist']` shipped it to
              every consumer. For a project whose site bundles something heavy the effect is
              brutal: one adopter's package went from 0.62MB/398 files to 10.2MB/2888 files
              (tosijs-ui#31), and they only caught it by reading `npm pack` output before
              publishing. tosijs-ui was shipping 5.2MB of its own.
        
              Build it in a temp dir instead. The only consumer is the copy into PUBLIC on the
              next line, so nothing needs it to persist — and a temp dir cannot be swept into a
              published tarball by a broad `files` entry.
        
              Not the OS temp dir, though. `bun build` writes each sourcemap `sources` entry relative
              to the OUTPUT dir, so from /tmp every path climbed to `/` and back down into the builder's
              home — `../../../../../../Users/<name>/<project>/node_modules/…`. That published the
              build machine's layout in every chunk map, and made docs/ differ between any two
              machines, which failed the publish workflow's rebuild check (#178). Under the project's
              own node_modules/.cache the paths are project-relative, so identical everywhere, and it
              is equally out of reach of a `files` entry.
              */
                const HYDRATE_DIR = path.resolve(PROJECT_ROOT, 'node_modules/.cache', `tosijs-hydrate-${process.pid}`);
                mkdirSync(path.dirname(HYDRATE_DIR), { recursive: true });
                await $ `rm -rf ${HYDRATE_DIR}`.text().catch(() => { });
                const esm = spawn([
                    'bun',
                    'build',
                    NO_MACROS,
                    NO_INLINE_TESTS,
                    `--metafile=${BUNDLE_META}`,
                    config.bundleEntry,
                    '--outdir',
                    HYDRATE_DIR,
                    '--sourcemap=linked',
                    '--format=esm',
                    '--splitting',
                    '--minify',
                    /*
                  The entry's FILENAME carries the content hash (#191). It used to be a fixed
                  `hydrate.js` loaded as `hydrate.js?v=<hash>`, while code-split chunks import the entry
                  back by its plain name (`from "../hydrate.js"`). Different URLs, so the browser made
                  TWO module instances of the entry in one page: everything in it evaluated twice, and a
                  module patching a prototype in a shared chunk (Babylon's engine) threw on the second
                  pass. With the hash in the name, the page and every chunk name the same URL, and a
                  rebuild still busts caches.
                  */
                    '--entry-naming',
                    'hydrate-[hash].[ext]',
                    /*
                  Code-split chunks go in a SUBDIRECTORY, not the web root.
        
                  `--splitting` emits one hashed chunk per dynamic import, and they landed flat
                  beside `index.html`. For a corpus that pulls something large — Babylon's glTF
                  extensions, shader chunks, audio engines — that is thousands of files in the root:
                  tosijs-3d reported **2,473 hashed chunks** among 2,604 files (tosijs-ui#64).
        
                  Three costs, and the second is the dangerous one. `ls docs` stops being usable.
                  Any dependency bump rewrites every hash, so a Babylon upgrade becomes a
                  multi-thousand-file commit — which makes the standing "don't commit docs/ from a
                  feature push" hazard far worse, because a stray `git add -A` now moves thousands
                  of files and the diff is unreviewable. (They took their doc site down exactly that
                  way.) And a genuinely stale or missing artifact is invisible among the lookalikes.
                  */
                    '--chunk-naming',
                    '_chunks/[name]-[hash].[ext]',
                    '--asset-naming',
                    '_assets/[name]-[hash].[ext]',
                    ...externals.flatMap((ext) => ['--external', ext]),
                ], 
                // Captured for the same reason as the iife bundle above; replayed on failure.
                { stdout: 'pipe', stderr: 'pipe' });
                const esmOut = await drainChild(esm);
                if ((await esm.exited) !== 0) {
                    console.error(esmOut);
                    console.error('ESM hydration bundle build failed');
                    return false;
                }
                if (reachesOutside()) {
                    rmSync(HYDRATE_DIR, { recursive: true, force: true });
                    return false;
                }
                // Copy the whole ESM output (entry + hashed chunks) to the served root — the entry
                // imports its chunks by RELATIVE path, so they must sit right beside it.
                await $ `cp -R ${HYDRATE_DIR}/. ${PUBLIC}/`.text();
                // The copy moved every map; re-point their sources from where they now sit (#178).
                relocateSourcemaps(HYDRATE_DIR, PUBLIC);
                hydrateName = readdirSync(HYDRATE_DIR).find((f) => /^hydrate-[a-z0-9]+\.js$/.test(f));
                if (!hydrateName) {
                    throw new Error(`the hydration bundle built, but no hydrate-<hash>.js entry is in ${HYDRATE_DIR}`);
                }
                /*
                `bundleEntry` REPLACES our bundle rather than extending it, and an entry that forgets
                the doc system yields a site of inert prerendered markup — no header, no nav, no
                examples, and no error anywhere (#145). The build is the only place that can see it,
                so it says so here rather than leaving it to be discovered in a browser.
        
                Reads the ENTRY plus its chunks, since `--splitting` can move the registration into a
                chunk. Warns rather than fails by default: a deliberately headless embedding is a
                legitimate, if unusual, thing to build. A project that is never headless sets
                `strict: true` and the build fails instead (board #2543).
                */
                {
                    /*
                    Only worth mentioning `live-example` when the corpus actually has executable
                    fences — a prose/book site legitimately has none, and a warning it cannot act on
                    is how a warning becomes something people filter.
                    */
                    let docsHaveExamples = false;
                    try {
                        const corpus = JSON.parse(await Bun.file(DOCS_JSON).text());
                        // THE shared rule, under the site's own policy — not a regex of this block's own.
                        // That is what this was until the 1.16.7 review: it called a bare `js` fence live
                        // on an opt-in site and missed `js:iframe`, `html` and `css` everywhere, which
                        // stopped being cosmetic the moment `strict` made it decide a build.
                        registerSiteDialects(config);
                        docsHaveExamples =
                            liveFenceLanguages(corpus, config.liveExamples).size > 0;
                    }
                    catch {
                        // corpus unreadable — the doc-system warning below still stands on its own
                    }
                    let bundled = '';
                    for (const f of await Array.fromAsync(new Bun.Glob('**/*.js').scan({ cwd: PUBLIC, absolute: true }))) {
                        bundled += await Bun.file(f).text();
                    }
                    // ONE wording and one rule, shared with restampSite (restamp.ts).
                    const problem = servedBundleProblem(bundled, String(config.bundleEntry), docsHaveExamples, String(config.bundleEntry));
                    if (problem)
                        misconfigured(config.strict, problem);
                }
                // Report the always-loaded weight (entry, not the lazy editor chunks) so a
                // regression that pulls CodeMirror back into the entry is visible.
                {
                    const entryBytes = await gzipSizeInChild(`${HYDRATE_DIR}/${hydrateName}`);
                    await $ `rm -rf ${HYDRATE_DIR}`.nothrow().quiet();
                    if (entryBytes > 0)
                        console.log(`${hydrateName} (module, editor lazy): ${(entryBytes / 1024).toFixed(1)}kb gzip entry`);
                }
            }
            else if (!isOffSite(scriptUrl)) {
                // No custom bundleEntry (the normal case for a pure-docs / book site) and a
                // local scriptUrl: pages still load it to hydrate. Nothing emits it, so it
                // 404s and the site never hydrates. Ship tosijs-ui's own published iife.js
                // (version-matched, offline) so a no-code adopter works out of the box.
                try {
                    const iife = Bun.resolveSync('tosijs-ui/iife', PROJECT_ROOT);
                    await $ `cp ${iife} ${PUBLIC}/${scriptName}`.text();
                    if (existsSync(`${iife}.map`)) {
                        await $ `cp ${iife}.map ${PUBLIC}/${scriptName}.map`.text();
                    }
                    console.log(`hydration bundle: tosijs-ui/iife.js → /${scriptName}`);
                }
                catch {
                    console.warn(`⚠️  No bundleEntry set and tosijs-ui's iife.js couldn't be resolved — pages\n` +
                        `    will 404 on /${scriptName} and won't hydrate. Install tosijs-ui, set\n` +
                        `    bundleEntry, or supply ${scriptName} via staticDirs / an absolute scriptUrl.`);
                }
            }
            /*
            Fill the download marker and write the volume manifest before anything reads the corpus
            to publish it: the pages (so the static HTML and the SPA agree) and llms-full.txt, which
            used to be written first and carried the raw marker (#5461). PUBLIC exists by now.
            */
            await publishVolumeLinks();
            if (config.llmsTxt !== false) {
                // Drive llms.txt from the extracted corpus (every doc, by rendered URL) — not
                // a re-scan of src/*.ts — so it works regardless of doc source (.md, etc.)
                // and whether the project emits a dist/ library.
                const corpus = JSON.parse(await Bun.file(DOCS_JSON).text());
                const llmsMeta = {
                    name: config.name,
                    description: config.description,
                    baseUrl: config.baseUrl,
                    basePath: config.basePath,
                    projectLinks: config.projectLinks,
                    markdownPages: config.markdownPages,
                    liveExamples: config.liveExamples,
                };
                if (typeof config.llmsTxt === 'function') {
                    await Bun.write('llms.txt', config.llmsTxt(corpus));
                }
                else if (writesRootLlmsTxt) {
                    generateLlmsTxt('llms.txt', llmsMeta, corpus);
                }
                if (writesRootLlmsTxt) {
                    // Also place it at the served web root so {baseUrl}/llms.txt resolves (the
                    // root copy stays for the npm package's `files`).
                    await $ `cp llms.txt ${PUBLIC}/llms.txt`.text();
                }
                else {
                    // The project's own: left as it is. The site serves the generated index, so the
                    // next build still tells the two apart.
                    generateLlmsTxt(`${PUBLIC}/llms.txt`, llmsMeta, corpus);
                    if (!announcedOwnLlmsTxt) {
                        announcedOwnLlmsTxt = true;
                        console.warn(`llms.txt at the project root was not written by this build, so it is left as it is; ` +
                            `the site serves the generated index.\n` +
                            `   Delete it to have the build write it, or set llmsTxt: () => readFileSync('llms.txt', 'utf8') to serve yours.`);
                    }
                }
                // The whole corpus in one file (#3564): served only, never written beside the package.
                generateLlmsFullTxt(`${PUBLIC}/llms-full.txt`, {
                    name: config.name,
                    description: config.description,
                    baseUrl: config.baseUrl,
                    basePath: config.basePath,
                }, corpus);
            }
            // Serve the tjs-lang browser bundles SAME-ORIGIN so live examples never depend
            // on a third-party CDN's propagation timing — a freshly-published tjs-lang
            // version 404s on a CDN until it caches it (minutes–hours), which would break
            // every example. We ship the exact bundles the build resolved, and a global
            // tells the loader to prefer them (it falls back to the CDN chain if absent).
            // Optional: skipped if tjs-lang isn't installed.
            let tjsHead = '';
            // Only RESOLUTION is allowed to fail quietly here. A copy that fails is a broken build
            // and throws; it used to share this `catch`, and would have been reported as "could not
            // be resolved … install tjs-lang".
            let tjsBundle = null;
            try {
                tjsBundle = Bun.resolveSync('tjs-lang/browser', PROJECT_ROOT);
            }
            catch {
                // tjs-lang absent, or present without its browser bundles — reported below
            }
            if (tjsBundle) {
                await $ `mkdir -p ${PUBLIC}/tjs`.text();
                await $ `cp ${tjsBundle} ${PUBLIC}/tjs/tjs-browser.js`.text();
                const bp = config.basePath;
                const base = !bp || bp === '/' ? '/tjs/' : bp.replace(/\/$/, '') + '/tjs/';
                tjsHead = `<script>globalThis.__TJS_LOCAL_BASE=${scriptJson(base)}</script>`;
                console.log(`tjs-lang bundles served same-origin at ${base}`);
            }
            else {
                /*
                The copy was skipped, and that used to be the end of it (#210 item 6).
        
                With no `tjs` examples that is the right amount of noise: nothing needs the
                bundles. With them, every such example now loads tjs-lang from a CDN at the version
                tosijs-ui pins — not the one this project has, or is. tjs-lang's own site ran its
                examples against a released tjs-lang instead of the one being documented, from a
                worktree with no `dist/`, and nothing said so.
                */
                let needed = false;
                try {
                    const corpus = JSON.parse(await Bun.file(DOCS_JSON).text());
                    registerSiteDialects(config);
                    needed = liveFenceLanguages(corpus, config.liveExamples).has('tjs');
                }
                catch {
                    // corpus unreadable — the build fails on that elsewhere, with a better message
                }
                if (needed) {
                    misconfigured(config.strict, `\n⚠️  This corpus has live \`tjs\` examples, but \`tjs-lang/browser\` could not be resolved from\n` +
                        `    ${PROJECT_ROOT}, so no same-origin copy was written to /tjs/.\n` +
                        `    Those examples will load tjs-lang ${TJS_VERSION} from a CDN at run time,\n` +
                        `    not the version this project has installed (or is).\n\n` +
                        `    Install tjs-lang, or build its browser bundles before the site build.\n`);
                }
            }
            // The site config's client-side switches (example policy, example console), stamped as
            // globals in <head> — only when they differ from the default. See page-globals.ts.
            const globalsHead = pageGlobalsHead(config);
            // Optional (tjs-lang 0.11+): the import-resolver service worker. Lets live examples
            // import real npm packages from anywhere — bare specifiers the doc-system doesn't
            // inject become `/<prefix>/<spec>` requests the worker resolves + caches. GATED behind
            // `config.importResolver` (OFF by default; 1.7.0 ships without it). Copies the worker
            // to the public root and hands the client a config global to register it from (see the
            // doc-system client's registration). See import-resolver-plan.md.
            let importResolverHead = '';
            if (config.importResolver) {
                try {
                    const resolver = config.importResolver === true ? {} : config.importResolver;
                    const worker = Bun.resolveSync('tjs-lang/import-resolver/worker', PROJECT_ROOT);
                    await $ `cp ${worker} ${PUBLIC}/import-resolver-worker.js`.text();
                    const bp = config.basePath;
                    const root = !bp || bp === '/' ? '' : bp.replace(/\/$/, '');
                    const clientConfig = {
                        prefix: resolver.prefix ?? '/lib/',
                        workerUrl: `${root}/import-resolver-worker.js`,
                        // Don't reload a reader's page on first install — the SW takes control on the
                        // next navigation, and nothing needs it before an example imports from /lib/.
                        reloadOnFirstInstall: false,
                    };
                    if (resolver.defaultCdn)
                        clientConfig.defaultCdn = resolver.defaultCdn;
                    if (resolver.esmShPackages)
                        clientConfig.esmShPackages = resolver.esmShPackages;
                    importResolverHead = `<script>globalThis.__TOSI_IMPORT_RESOLVER=${scriptJson(clientConfig)}</script>`;
                    console.log(`import-resolver worker at ${root}/import-resolver-worker.js (prefix ${clientConfig.prefix})`);
                }
                catch (e) {
                    console.warn(`import-resolver: could not set it up (${String(e)}) — skipping`);
                }
            }
            // Generate the static, pre-rendered doc site (one /slug/index.html per doc).
            // Runs after the static-asset copy so the generated index.html (README) wins,
            // and after the bundle copy so every page's <script src> resolves.
            // Build identity at /version.json — "what am I looking at?" for any deployed copy.
            // Deterministic (commit-derived, no wall clock) so a committed outputDir doesn't
            // churn on every build. See build-stamp.ts.
            const buildStamp = await gatherBuildStamp({
                // Read package.json rather than importing the generated src/version.ts —
                // that import put a generated file in `bun --watch`'s module graph while
                // prebuild rewrote it every build, i.e. a rebuild loop (899 restarts in
                // ~40s). But resolve it from THIS MODULE, not the cwd: cwd is the ADOPTER's
                // repo, so a cwd-relative read stamped THEIR version as the generator —
                // the one field whose job is answering "which tosijs-ui built this?"
                // (tosijs-ui#37, and caught for real by the consumer smoke test).
                //
                // That import put a GENERATED file into bin/dev.ts's module graph, and
                // `bun --watch` restarts the process when any graph file changes — while
                // prebuild rewrites version.ts on every build. Result: build → rewrite →
                // restart → build, forever. Observed at 899 restarts in ~40 seconds, and it
                // makes `bun start` (the documented dev command) completely unusable.
                //
                // Never import generated source from the build. Read the data instead.
                // Resolved from THIS module, never the cwd — see the note above.
                generator: await Bun.file(`${import.meta.dir}/../../../package.json`)
                    .json()
                    .then((p) => p.version ?? 'unknown')
                    .catch(() => 'unknown'),
                site: config.name,
            });
            /*
            One stamp, two uses: `/version.json` answers "what am I looking at?", and the same value
            busts asset caches as `?v=`. Derived once so they cannot disagree — a page claiming one
            build while loading another's bundle is the exact confusion this is meant to end.
      
            Commit-derived, so a rebuild at the same commit produces byte-identical output and a
            committed `docs/` does not churn. Falls back to the generator version when git is
            unavailable (a consumer may not be in a repo at all), which still busts on upgrade.
            */
            /*
            Stamp from the PROJECT'S VERSION, not its commit.
      
            A commit-derived stamp re-stamps every generated page on every commit, and `docs/` is
            committed here and in the sibling projects — so a 68-file diff appeared on each build,
            and it did not terminate: the test lanes build too, so commit → build → dirty → commit.
            That is the same non-terminating loop this repo already documents for release
            annotations, and it is worse than the staleness it was added to fix.
      
            A version changes once per release, which is the granularity a published site actually
            changes at, and it leaves a rebuild byte-identical between releases.
      
            The tradeoff, stated rather than discovered later: two builds of the SAME version with
            different code carry the same stamp, so a mid-version redeploy can still serve a cached
            bundle. That is no worse than having no stamp at all, which was the previous state, and
            it closes the case that actually bit — a cached bundle surviving across releases.
      
            Read from the CONSUMER's cwd, deliberately: this must be the version of the site being
            built, not tosijs-ui's. (`generator` is read from this module's own package.json for the
            opposite reason — see the note below.) Falls back to the generator version, then the
            commit, so a project without a version still gets something that moves.
            */
            /*
            The stylesheet is generated HERE, before the asset stamp is computed (review major M3).
      
            It used to run ~80 lines later, after `generateSite` had already consumed the stamp —
            and the hash loop silently `continue`s on a missing file, so `doc-system.css` was NAMED
            in `stampInputs` and never actually hashed. Reproduced: the `?v=` on every page equalled
            sha256(hydrate.js + iife.js) exactly. A `theme`-only change (passed to generate-css as
            argv, never entering a bundle) therefore deployed new CSS under an UNCHANGED URL, and
            returning visitors kept the old stylesheet — a regression against the version stamp,
            which at least moved on every release, and notable because #151 was reported by someone
            editing CSS that was already being served.
            */
            const genCssTs = `${import.meta.dir}/generate-css.ts`;
            const genCss = existsSync(genCssTs)
                ? genCssTs
                : `${import.meta.dir}/generate-css.js`;
            // generate-css imports the consumer's library to burn the theme; when that graph
            // reaches non-`.ts` sources (e.g. `.tjs`), `--preload` a module that registers the
            // Bun loader plugin so those modules evaluate. (See BUILD-TJS-HOOK.md.)
            const themeArg = JSON.stringify(config.theme || {});
            const themeFileArg = config.themeFile ?? '';
            const presetsArg = config.themePresets ? 'presets' : '';
            await (config.generateCssPreload
                ? $ `bun --preload ${config.generateCssPreload} ${genCss} ${PUBLIC}/doc-system.css ${themeArg} ${themeFileArg} ${presetsArg}`
                : $ `bun ${genCss} ${PUBLIC}/doc-system.css ${themeArg} ${themeFileArg} ${presetsArg}`).text();
            /*
            In DEV the stamp must move on every build; in a RELEASE it must be stable (#151).
      
            The version alone is right for a published site — every visitor with a cached bundle
            gets the new one when you ship, and nobody re-downloads on an unchanged rebuild. It is
            catastrophic in development: `package.json` does not change while you work, so
            `hydrate.js?v=0.2.0` is byte-identical across every rebuild and the browser keeps
            executing the bundle it cached hours ago. Through edits. Through reloads.
      
            The failure looks exactly like "my change had no effect", which is what makes it
            expensive — the reporter spent a long session measuring computed styles and editing CSS
            that was already correct and already being served. `curl` showed the new bundle; the
            page was running the old one.
      
            So: a content hash, always — it moves precisely when the output does, and not when it
            doesn't. (This said "the version in a release build" until the 1.15.0 review pointed out
            that the branch below had already been deleted, twenty lines further down, leaving two
            contradictory accounts on one screen.)
            */
            const releaseStamp = (await Bun.file(`${process.cwd()}/package.json`)
                .json()
                .then((p) => p.version)
                .catch(() => undefined)) ??
                buildStamp.generator ??
                buildStamp.commit;
            /*
            Hash the ASSETS the stamp guards, not the output dir: this runs BEFORE pages are
            written, so hashing the directory would hash the previous build. The bundle and the
            stylesheet exist by now, and they are exactly what a stale cache serves.
            */
            const stampInputs = assetStampInputs(PUBLIC, scriptUrl, hydrateName);
            /*
            Always a CONTENT HASH — the `opts.lock ? version : hash` branch is gone (major M3).
      
            No shipped caller passed `lock: true` (`bin/dev.ts`, `dev-server.ts` and
            `smoke-consumer.ts` all pass `skipAudit` or nothing), so "release builds keep the
            version" never happened — and `lock` means "acquire the build lock", so an adopter
            passing it for its documented purpose would have silently flipped stamping mode.
      
            A hash is what a stamp is FOR: it moves exactly when the bytes move, which a version
            does not (dev) and over-does (a release with identical output). `releaseStamp` survives
            only as the fallback when there is nothing to hash yet.
            */
            /*
            `computeAssetStamp` lives in its own module and is unit-tested (review F11). This used
            to be inline, and it `continue`d silently past a missing input — which is how
            `doc-system.css` sat NAMED in the list and unhashed for the life of the feature. The
            fix was to move one statement earlier with nothing asserting the ordering, so the same
            reorder could undo it invisibly.
            */
            const stampResult = await computeAssetStamp(stampInputs, `${releaseStamp}-${buildStamp.commit ?? 'dev'}`);
            if (stampResult.missing.length) {
                console.warn(missingStampInputWarning(stampResult.missing));
            }
            const assetStamp = stampResult.stamp;
            /*
            `docs.json` gets its OWN stamp, keyed to its own bytes.
      
            The version stamp is right for the bundles — it moves once per release, which is when
            they change. The corpus does not work that way: it changes whenever anyone edits a doc,
            including many times within one version, and a preview host redeployed mid-version is
            the normal way this project looks at its own site. A version-keyed corpus URL would be
            stale for exactly that workflow.
      
            Cheap, and available here because the file is already being read.
            */
            const docsJsonText = await Bun.file(DOCS_JSON).text();
            let docs = JSON.parse(docsJsonText);
            /*
            Generated alt text (#3521) goes into the corpus the build renders from, never a source
            file. The stamp hashes the patched corpus, so a changed answer reaches readers who have
            the old `docs.json` cached; the ePub child reads a patched copy, written below.
            */
            let altTextCorpus = '';
            if (config.altText && !config.accessibility) {
                misconfigured(config.strict, `\n⚠️  altText is set but accessibility is not, so it is never called. Set\n` +
                    `    accessibility: 'wcag22-aa' to use it.\n`);
            }
            else if (config.altText) {
                const patched = await applyAltText(docs, config.altText);
                docs = patched.docs;
                console.log(`♿ altText: ${patched.supplied} of ${patched.asked} image(s) given alt text`);
                if (patched.supplied) {
                    // A private directory (it can hold hidden docs), removed when the build ends (#3862).
                    const corpusDir = mkdtempSync(path.join(tmpdir(), 'tosijs-alt-corpus-'));
                    scratchDirs.push(corpusDir);
                    altTextCorpus = path.join(corpusDir, 'docs.json');
                    await Bun.write(altTextCorpus, JSON.stringify(docs));
                }
            }
            const docsStamp = new Bun.CryptoHasher('sha256')
                .update(altTextCorpus ? JSON.stringify(docs) : docsJsonText)
                .digest('hex')
                .slice(0, 12);
            // Declared dialects are live fences at build time too, so the static highlighter
            // leaves their source alone (#2463). Idempotent: a watch rebuild re-adds the same names.
            registerSiteDialects(config);
            // Titles and descriptions a search result or an llms.txt reader would see (#3563).
            const indexed = docs.filter((d) => !d.hidden && !d.noindex);
            const metadata = metadataReport(lintMetadata(docs, {
                projectName: config.name,
                description: config.description,
            }), indexed.length);
            if (metadata && (config.strict || metadata !== lastMetadataReport))
                misconfigured(config.strict, metadata);
            lastMetadataReport = metadata;
            // Not a misconfiguration, so not a failure under `strict`: they still run.
            const tjs = tjsNotice(docs, config.liveExamples, config.dialects);
            if (tjs && tjs !== lastTjsNotice)
                console.warn(tjs);
            lastTjsNotice = tjs;
            const pageCount = await generateSite({
                liveExamples: config.liveExamples,
                docs,
                llmsTxt: config.llmsTxt !== false,
                aliases: config.aliases,
                themeFile: config.themeFile,
                themePresets: config.themePresets,
                theme: config.theme,
                themeFonts: await readThemeFonts(config.themeFile),
                searchPlaceholder: config.searchPlaceholder,
                accessibility: config.accessibility,
                outputDir: PUBLIC,
                projectName: config.name,
                bookVolumes: printCoverManifestUrl(config),
                ebooks: config.epub
                    ? listEpubVolumes(docs, config).map(({ title, url }) => ({
                        title,
                        url,
                    }))
                    : [],
                strict: config.strict,
                description: config.description,
                baseUrl: config.baseUrl,
                lang: config.lang,
                projectLinks: config.projectLinks,
                logo: config.logo,
                navbarLinks: config.navbarLinks,
                localizedStrings: config.localizedStrings,
                favicon: config.favicon,
                ogImage: config.ogImage,
                kind: config.kind,
                author: typeof config.epub === 'object' ? config.epub.author : undefined,
                // Only a site with a baseUrl writes a sitemap or structured data to put them in.
                modified: config.baseUrl
                    ? sourceDates(docs.map((d) => d.path), process.cwd())
                    : undefined,
                // When set, pages load this as a `<script type="module">` (editor lazy-split)
                // instead of the classic IIFE. See the ESM hydration bundle above.
                hydrateUrl: hydrateName ? `/${hydrateName}` : undefined,
                bakes: exampleBakes,
                headExtra: [config.headExtra, tjsHead, globalsHead, importResolverHead]
                    .filter(Boolean)
                    .join('') || undefined,
                scriptUrl: config.scriptUrl,
                basePath: config.basePath,
                assetStamp,
                docsStamp,
                markdownPages: config.markdownPages,
            });
            // Burn the theme into a static stylesheet (separate subprocess — see
            // generate-css.ts). Resolve the sibling relative to THIS module so it works
            // both in-repo (.ts) and when shipped (compiled .js).
            console.log(`generated ${pageCount} static pages`);
            // Whatever the host: it was only looked at for one with a firebase.json, and the site it was
            // reported from is on GitHub Pages (#4375).
            const doubled = basePathDoubling(config);
            if (doubled)
                console.warn(`\n⚠️  ${doubled}\n`);
            // ── host preset files ──
            // Idempotent, and an explicit static file (copied from staticDirs) always wins.
            /*
            `.nojekyll` whenever pages have markdown copies, not only under the github-pages preset.
      
            GitHub Pages runs Jekyll unless this file exists, and Jekyll renders `guide/index.md` to
            `guide/index.html` — the path of the real page. A site deployed there WITHOUT the preset
            would have its pages contested by their own markdown. The file is empty and means nothing
            to any other host, so writing it is cheaper than explaining the collision.
            */
            if (config.host === 'github-pages' || config.markdownPages !== false) {
                await Bun.write(`${PUBLIC}/.nojekyll`, '');
            }
            if (config.host === 'github-pages') {
                const domain = config.domain ??
                    (config.baseUrl ? new URL(config.baseUrl).hostname : undefined);
                if (domain && !existsSync(`${PUBLIC}/CNAME`)) {
                    await Bun.write(`${PUBLIC}/CNAME`, `${domain}\n`);
                }
            }
            else if (config.host === 'firebase' && existsSync('firebase.json')) {
                /*
                An EXISTING firebase.json is not ours to rewrite — but it is worth reading (#134).
                If `hosting.public` names a different directory than we just built into, `buildSite`
                writes one place and `firebase deploy` publishes another, both succeed, and the site
                serves whatever was in that directory last.
                */
                const mismatch = firebasePublicMismatch(await Bun.file('firebase.json')
                    .text()
                    .catch(() => ''), config.outputDir ?? 'docs');
                if (mismatch) {
                    console.warn(`\n⚠️  firebase.json serves ${mismatch.declared
                        .map((d) => `"${d}"`)
                        .join(' / ')}, but this build wrote "${mismatch.built}".\n` +
                        `   \`firebase deploy\` will publish the other directory — whatever was left in\n` +
                        `   it — and both commands will succeed. Point \`hosting.public\` at\n` +
                        `   "${mismatch.built}", or set \`outputDir\` to match.\n`);
                }
            }
            else if (config.host === 'firebase' && !existsSync('firebase.json')) {
                await Bun.write('firebase.json', JSON.stringify({
                    hosting: {
                        public: config.outputDir ?? 'docs',
                        ignore: ['firebase.json', '**/.*', '**/node_modules/**'],
                        cleanUrls: true,
                    },
                }, null, 2) + '\n');
            }
            // Emit the ePub into the output dir on every build, so it stays in sync with
            // the corpus and survives the `rm -rf <outputDir>` at the top of the NEXT build
            // (otherwise a dev rebuild would silently drop it). Cheap (~0.4s).
            /*
            The accessibility mode's release checks (the axe audit, Ace on the ePub, #3521/#3522):
            the first full build in a process, never under a dev server, and not when
            TOSIJS_A11Y_AUDIT=off asks a build to skip them while the mode stays on (#3585).
            */
            const a11yChecksOff = process.env.TOSIJS_A11Y_AUDIT?.toLowerCase() === 'off';
            const accessibilityRelease = !!config.accessibility &&
                isFullBuild(opts) &&
                !a11yChecksOff &&
                !auditedAccessibility;
            if (config.accessibility && a11yChecksOff && !auditedAccessibility) {
                auditedAccessibility = true;
                console.log('♿ TOSIJS_A11Y_AUDIT=off: no axe audit and no Ace check on this build, so the ePub claims no conformance');
            }
            if (config.epub) {
                const epubOpts = typeof config.epub === 'object' ? config.epub : {};
                /*
              One volume per `book` name, plus the default.
        
              A corpus can declare `book: "appendices"` on a section and get a second .epub
              without a second config; `book: "none"` keeps a doc on the site and out of every
              volume. Each runs in its own child process — the ePub build strands native memory
              (happy-dom + resvg), which is exactly why it was moved out-of-process, and that
              reasoning applies per volume rather than per build.
              */
                const corpus = JSON.parse(await Bun.file(config.docsJson ?? 'demo/docs.json')
                    .text()
                    .catch(() => '[]'));
                /*
              Only build the default volume if anything is actually in it.
        
              A book corpus where EVERY doc names a volume — the two-volumes-from-one-corpus case
              this release is for — has an empty default bucket. Building it unconditionally threw
              on every build and every watch rebuild, with no opt-out, so the headline feature
              broke the moment you used it thoroughly. An explicitly requested `bookTarget` that
              matches nothing is still a hard error: that one is a typo, not a shape.
              */
                const slugs = buildSlugMap(corpus);
                const partitioned = partitionByBook(corpus, slugs);
                const volumes = [
                    ...(partitioned.get(DEFAULT_BOOK)?.length ? [undefined] : []),
                    ...namedBooks(corpus, slugs),
                ];
                if (!volumes.length) {
                    console.warn(`⚠️  epub: no documents in any volume — skipping. (Every doc is hidden or \`book: "none"\`.)`);
                }
                for (const bookTarget of volumes) {
                    await buildEpubInChild(altTextCorpus ? { ...config, docsJson: altTextCorpus } : config, {
                        // `modified` is NOT set here. `buildEpub` defaults and validates it, so every
                        // path — this one, `bun book`, and any adopter calling the public export —
                        // gets the same behaviour. A second assembly here is what made them differ.
                        ...epubOpts,
                        bookTarget,
                        verifyAccessibility: accessibilityRelease,
                    });
                }
                // Now the covers exist (or do not), say so in the manifest: a `coverUrl` there
                // names a file this build wrote. Print reads the default volume's from here.
                const manifest = `${PUBLIC}/${VOLUME_MANIFEST}`;
                if (existsSync(manifest)) {
                    await Bun.write(manifest, JSON.stringify(attachCovers(JSON.parse(await Bun.file(manifest).text()), readdirSync(PUBLIC), config.basePath), null, 2));
                }
            }
            /*
            The axe audit (#3521): the first full build in a process, never under a dev server, and
            never a pass it did not earn. See a11y-audit.ts.
            */
            if (accessibilityRelease) {
                auditedAccessibility = true;
                const corpus = JSON.parse(await Bun.file(`${PUBLIC}/docs.json`).text());
                const slugs = buildSlugMap(corpus);
                const pages = corpus
                    .filter((doc) => !doc.hidden)
                    .map((doc) => pathForSlug(slugs[doc.filename]));
                console.log(`♿ axe: auditing ${pages.length} page(s) …`);
                const audit = await auditBuiltSite({
                    outputDir: PUBLIC,
                    basePath: config.basePath,
                    pages,
                });
                if (!audit.ran) {
                    console.warn(`\n⚠️  Accessibility: the axe audit did not run, so this build makes no claim\n` +
                        `    about what it would find. ${audit.reason}\n`);
                }
                else {
                    // A page the audit could not check fully is said, never counted as clean.
                    if (audit.unsettled.length)
                        console.warn(`\n⚠️  Accessibility: ${audit.unsettled.length} page(s) were not fully checked, so ` +
                            `this build makes no claim about them. A page that is still loading should mark ` +
                            `itself aria-busy="true"; the audit waits up to 30s for it:\n` +
                            audit.unsettled
                                .map((u) => `    ${u.page}  ${u.reason}`)
                                .join('\n') +
                            '\n');
                    const checked = pages.length - audit.unsettled.length;
                    if (audit.violations.length)
                        misconfigured(config.strict, `\n⚠️  Accessibility: axe found ${audit.violations.length} WCAG 2.2 AA failure(s) in the built pages:\n` +
                            `${formatAxeFindings(audit.violations)}\n`);
                    else
                        console.log(`♿ axe: no WCAG 2.2 AA failures in ${checked} fully checked page(s)` +
                            (audit.unsettled.length
                                ? ` (${audit.unsettled.length} not fully checked, above)`
                                : ''));
                }
            }
            // The links of the finished site (#6377). Said, and not a failure under `strict` yet: a path
            // that only the host serves is a dead link to this, and a patch doesn't break such a site.
            if (isFullBuild(opts)) {
                const links = deadLinksWarning(await deadSiteLinks(PUBLIC, config.basePath));
                if (links)
                    console.warn(links);
            }
            console.timeEnd('build');
            // A failed library typecheck (above) marks the whole build failed so a one-shot
            // `--build` exits non-zero and never publishes declarations from a red tsc.
            /*
            Build identity at /version.json — "what am I looking at?" for any deployed copy.
      
            LAST, because the decision needs every other output file to exist: if nothing else
            changed, the previous stamp is preserved verbatim so a committed `docs/` stops going
            dirty on every build (tosijs-ui#122 — see build-stamp.ts for the loop it broke).
      
            The previous build is still on disk as LAST_GOOD (moved aside, not deleted, and
            dropped only once this build succeeds), so the comparison costs no extra bookkeeping.
            */
            await finalizeStamp(PUBLIC, hadPrevious ? LAST_GOOD : null, buildStamp);
            // Reaching here means the site generated. The typecheck only gates the exit code.
            siteOk = true;
            return !libraryBuildFailed;
        }
        finally {
            /*
          Success drops the spare; failure puts it back.
      
          In `finally` so it covers BOTH shapes of failure — a thrown error and a plain
          `return false` — because buildSite reports some failures each way and a caller
          that only handled one would still be left with a wiped output directory.
          */
            if (siteOk) {
                if (hadPrevious)
                    await $ `rm -rf ${LAST_GOOD}`.nothrow().quiet();
            }
            else if (hadPrevious) {
                const restored = await restoreLastGood();
                console.error(restored
                    ? `\n🛑 Build failed — restored the previous build at ${PUBLIC}.\n`
                    : `\n🛑 Build failed AND the previous build could not be restored.\n` +
                        `   Look for it at ${LAST_GOOD}.\n`);
            }
        }
    }
    finally {
        // Release even on a thrown/early exit — a lock outliving its build would refuse the
        // NEXT build until someone found a file in the temp dir they do not know exists.
        lock.release();
        for (const dir of scratchDirs)
            rmSync(dir, { recursive: true, force: true });
    }
}
