#!/usr/bin/env bun
/*
Consume this package the way an adopter does, and check the things only that reveals.

WHY THIS EXISTS. Every lane we had ran **in this repo, from this repo, with one dev
server**. Four regressions shipped anyway, and each lived outside exactly that envelope:

  - the `tosijs-tunnel` / `tosijs-deploy` bins had no shebang, so `node_modules/.bin`
    shims fed TypeScript to the shell — invisible until someone INSTALLS the package
  - `/version.json`'s `generator` read `package.json` from the CWD, so it stamped the
    ADOPTER's version — invisible until you build from a FOREIGN cwd
  - `chokidar` was a top-level import of shipped code but a devDependency — invisible
    until a CONSUMER builds without it
  - the doc-site hydrate bundle was written under the library `dist/` and shipped to
    everyone — invisible until you read `npm pack` output

Two consumers found three of those within minutes of a release. More unit tests would
not have caught any of them: the gap was never depth, it was context. So this test packs
the real tarball, installs it into a scratch project, and pokes it from outside.

Slow (pack + install + build), so it is NOT part of `bun test`. Run it before a release:

    bun run test-consumer
*/

import { $ } from 'bun'
import {
  mkdtempSync,
  rmSync,
  existsSync,
  copyFileSync,
  readdirSync,
  readFileSync,
} from 'fs'
import { tmpdir } from 'os'
import * as path from 'path'

const failures: string[] = []
const checks: string[] = []

function check(name: string, ok: boolean, detail = '') {
  if (ok) {
    checks.push(`  ✅ ${name}`)
  } else {
    failures.push(`  ❌ ${name}${detail ? `\n       ${detail}` : ''}`)
  }
}

const repo = process.cwd()
const pkg = await Bun.file(`${repo}/package.json`).json()
const work = mkdtempSync(path.join(tmpdir(), 'tosijs-consumer-'))

try {
  /*
  SMOKE_TARBALL tests a tarball that already exists instead of packing this tree. The publish
  workflow points it at the tarball DOWNLOADED FROM THE REGISTRY, so the smoke test runs against
  what adopters actually install, not a local stand-in for it (#178).
  */
  const given = process.env.SMOKE_TARBALL
  let tarball: string
  if (given) {
    console.log(`\n📦 testing the given tarball ${given} …`)
    tarball = path.join(work, path.basename(given))
    copyFileSync(path.resolve(repo, given), tarball)
    check('the given tarball exists', existsSync(tarball))
  } else {
    console.log(`\n📦 packing ${pkg.name}@${pkg.version} …`)
    const packed = await $`npm pack --pack-destination ${work}`
      .cwd(repo)
      .quiet()
    tarball = path.join(
      work,
      packed.stdout.toString().trim().split('\n').pop()!
    )
    check('npm pack produced a tarball', existsSync(tarball))
  }

  // ── tarball contents ──────────────────────────────────────────────────────
  const listing = (await $`tar -tzf ${tarball}`.quiet().text()).split('\n')
  check(
    'doc-site hydrate bundle is NOT shipped',
    !listing.some((f) => f.includes('dist/hydrate/')),
    'dist/hydrate is site output; shipping it once took an adopter from 0.62MB to 10.2MB'
  )
  // A size ceiling catches the NEXT dist/hydrate, whatever it gets called. 5.2MB of
  // hydrate bundle shipped to every consumer behind an exact-path guard that would not
  // have seen it under a different name.
  /*
  Nothing in the tarball that git never saw.

  `files` includes `/dist` wholesale, and when `files` is present npm consults NEITHER
  .gitignore NOR .npmignore for the paths it selects. So a gitignored file sitting in dist/
  ships, and being gitignored makes it LESS visible rather than more — every check that reads
  the repo is blind to it by construction.

  Verified the hard way: an `.npmignore` naming the file was added first and changed nothing,
  which is why this is a test rather than a config line. There is no declarative fix; the
  packed listing is the only place the truth exists.

  1.14.2 shipped a zero-byte `dist/.metadata_never_index` (a macOS Spotlight marker). Harmless
  itself — but the same path carries a stray debug dump or a scratch `.env` just as readily,
  and `reviews-1.11-pass2.md` flagged the identical file in `bin/dist/` two releases earlier,
  so it recurs. Found by diffing the published tarball against the tag, which is the only
  check that reads the ARTIFACT rather than the repo.
  */
  const strays = listing.filter((f) =>
    /(^|\/)(\.DS_Store|\.metadata_never_index|\.env(\..*)?|npm-debug\.log.*)$/.test(
      f
    )
  )
  check(
    'no local cruft in the tarball (.DS_Store, Spotlight markers, .env, debug logs)',
    strays.length === 0,
    strays.join(', ')
  )

  /*
  The ceiling is a tripwire for an ACCIDENT (5.2MB of hydrate bundle), not a budget for the
  library. It was 3MB until 1.16.14, when ordinary growth crossed it: 2.99MB at 1.16.12,
  3.01MB with the schema-form's sections and proposals. Raised to 3.5MB, which still fails
  on anything shaped like the accident. When it trips again, look at what grew first: half
  the tarball is `dist/iife.js.map`, and `CHANGELOG.md` is 0.39MB unpacked.

  Tripped again at 1.18.0 (3.42MB → 3.54MB): the theme editor, theme data and <tosi-css-value>,
  their share of the iife and its map (+197kB unpacked of the +435kB), and no stray file.
  Ordinary growth again, so raised to 4MB, still well under the 5.2MB accident.

  And at 1.22.4 (3.997MB → 4.005MB): the checklist's one item at a time, +7kB, and no stray
  file. A small step this time, since 1.23 takes the built-in tjs out. What weighs is
  `iife.js.map`, 1.7MB of the 4 (#6341).
  */
  const bytes = Bun.file(tarball).size
  check(
    `tarball is under 4.25MB (is ${(bytes / 1e6).toFixed(2)}MB, ${
      listing.length
    } files)`,
    bytes < 4_250_000
  )
  for (const bin of Object.values(pkg.bin ?? {}) as string[]) {
    check(
      `bin is in the tarball: ${bin}`,
      listing.some((f) => f.endsWith(bin))
    )
  }

  // ── a consumer project ────────────────────────────────────────────────────
  const proj = path.join(work, 'consumer')
  await $`mkdir -p ${proj}/src`.quiet()
  // A DIFFERENT version on purpose: if `generator` reports this, the build read the
  // consumer's package.json instead of tosijs-ui's.
  await Bun.write(
    `${proj}/package.json`,
    JSON.stringify(
      { name: 'consumer-smoke', version: '9.9.9-consumer', private: true },
      null,
      2
    )
  )
  // A NON-8787 port, and deliberately NO tunnel.localPort: the bin must derive the same
  // default the dev server does. It used to fall back to a hard-coded 8788, which agreed
  // with the server only on tosijs-ui itself — every other adopter got a server on one
  // port and a tunnel probing another (tosijs-ui#39, hit by tosijs on its first run).
  await Bun.write(
    `${proj}/site.config.ts`,
    `import { defineSiteConfig } from 'tosijs-ui/site'\n` +
      `export default defineSiteConfig({\n` +
      `  name: 'consumer-smoke',\n` +
      `  docPaths: ['src'],\n` +
      // Exercises the hydration-bundle path with NO `bundleOutDir` — the default an
      // adopter gets. Without this the bundle step never ran here at all (#69).
      `  bundleEntry: './src/entry.ts',\n` +
      // A self-documenting library: the example imports the project's OWN package name,
      // which is not in the default tosijs/tosijs-ui context. Without contextKeys reaching
      // the checker the build fails — and that plumbing is invisible to unit tests (#71).
      `  checkExamples: { contextKeys: ['tosijs', 'tosijs-ui', 'consumer-smoke'] },\n` +
      `  libraryBundle: { entries: ['src/lib.ts'], tsconfig: 'tsconfig.lib.json' },\n` +
      `  port: 8018,\n` +
      `  preview: { host: 'nobody@example.invalid', tunnel: {} },\n` +
      `})\n`
  )
  await Bun.write(
    `${proj}/src/index.md`,
    `# Consumer Smoke\n\nHello.\n\n` +
      '```js\n' +
      `import { hello } from 'consumer-smoke'\n` +
      `preview.textContent = hello\n` +
      '```\n\nAnd one that only works on the page:\n\n```js\n' +
      `forgotten = tosijsui\n` +
      '```\n'
  )
  /*
  The entry IMPORTS the library. It used to be a bare `export const`, so the bundle step
  proved the pipeline ran and nothing whatever about what the package pulls in — which is how
  a runtime `import('tosijs-schema')` for a package declared in no dependency field reached a
  release. A build that never resolves our imports cannot fail on them.
  */
  await Bun.write(
    `${proj}/src/entry.ts`,
    `import { tosiTable } from 'tosijs-ui'\n` +
      `import { tosiSchemaForm } from 'tosijs-ui/schema-form'\n` +
      `export const hello = 'hi'\n` +
      `export const used = [tosiTable, tosiSchemaForm].length\n`
  )
  /*
  A library in bundler style — `export * from './model'`, no extension — built by
  `libraryBundle` (#169). A bare tsc copies that specifier into dist/ and Node cannot load it;
  the bundle must, and this is the only lane that drives it through the INSTALLED buildSite.
  */
  await Bun.write(`${proj}/src/lib.ts`, `export * from './model'\n`)
  await Bun.write(`${proj}/src/model.ts`, `export const answer: number = 42\n`)
  await Bun.write(
    `${proj}/tsconfig.lib.json`,
    JSON.stringify({
      compilerOptions: {
        target: 'es2022',
        module: 'esnext',
        moduleResolution: 'bundler',
        strict: true,
        rootDir: 'src',
        skipLibCheck: true,
      },
      files: ['src/lib.ts', 'src/model.ts'],
    })
  )
  await Bun.write(
    `${proj}/build.ts`,
    `import { buildSite } from 'tosijs-ui/site'\n` +
      `import config from './site.config'\n` +
      `process.exit((await buildSite(config)) ? 0 : 1)\n`
  )

  console.log('📥 installing the tarball …')
  // marked + happy-dom are documented build-time peers. chokidar is deliberately NOT
  // installed: a plain build must not need a file watcher (#32). typescript, because this
  // consumer is a library: libraryBundle's declaration pass runs its tsc, as any TS library has.
  const install = await $`bun add ${tarball} marked happy-dom typescript`
    .cwd(proj)
    .nothrow()
    .quiet()
  check(
    'tarball installs',
    install.exitCode === 0,
    install.stderr.toString().slice(0, 300)
  )

  /*
  TYPECHECK the installed package with `skipLibCheck: false` and the optional peers ABSENT.

  This is the check that would have caught the `tosijs-schema` regression, and none of the
  other lanes could: `import type { X } from 'an-optional-peer'` is erased from emitted JS but
  NOT from emitted `.d.ts`, so it becomes a hard requirement for every consumer's `tsc` while
  every in-repo lane stays green — the peer is installed here.

  Declaring the peer optional does NOT fix it; TypeScript has no notion of an optional peer.
  The fix is to not import the type at all (`src/schema-form/json-schema.ts`).
  */
  await Bun.write(
    `${proj}/tsconfig.json`,
    JSON.stringify(
      {
        compilerOptions: {
          module: 'esnext',
          moduleResolution: 'bundler',
          target: 'es2022',
          strict: true,
          noEmit: true,
          // The point of the check: a consumer who has NOT opted out of checking our types.
          skipLibCheck: false,
        },
        include: ['src'],
      },
      null,
      2
    )
  )
  const typecheck = await $`bun x tsc@5.9 --noEmit`.cwd(proj).nothrow().quiet()
  check(
    'an installed consumer typechecks with skipLibCheck:false and no optional peers',
    typecheck.exitCode === 0,
    (typecheck.stdout.toString() + typecheck.stderr.toString()).slice(0, 400)
  )

  /*
  Inline tests in a project that doesn't build with `buildSite` (#5963): the preload, the define
  and the collector from the INSTALLED package, and the guard's type from tsconfig's `types`.
  @types/bun goes in here, after the typecheck above, which is of a project without it.
  */
  const inline = `${proj}/inline`
  await Bun.write(
    `${inline}/bunfig.toml`,
    `[define]\n"import.meta.inlineTest" = "globalThis.__inlineTest"\n\n` +
      `[test]\npreload = ["tosijs-ui/inline-tests"]\n`
  )
  await Bun.write(
    `${inline}/src/inline.test.ts`,
    `import { collectInlineTests } from 'tosijs-ui/inline-tests'\nawait collectInlineTests()\n`
  )
  await Bun.write(
    `${inline}/src/vat.ts`,
    `import { marked } from 'marked'\n` +
      `/** @example half(3) // 1.5 */\n` +
      `const half = (n: number): number => n / 2\n` +
      `export const vat = (net: number): number => half(net * 0.51)\n` +
      `if (import.meta.inlineTest) {\n` +
      `  const { test, expect } = import.meta.inlineTest\n` +
      `  test('vat', () => expect(vat(1000)).toBe(255))\n` +
      `  test('marked', () => expect(marked.parse('a')).toContain('a'))\n` +
      `}\n`
  )
  await Bun.write(
    `${inline}/tsconfig.json`,
    JSON.stringify({
      compilerOptions: {
        module: 'esnext',
        moduleResolution: 'bundler',
        target: 'es2022',
        strict: true,
        noEmit: true,
        skipLibCheck: true,
        types: ['bun', 'tosijs-ui/inline-tests'],
      },
      files: ['src/vat.ts'],
    })
  )
  await $`bun add -d @types/bun`.cwd(proj).nothrow().quiet()
  const inlineRun = await $`bun test`.cwd(inline).nothrow().quiet()
  const inlineSaid = inlineRun.stdout.toString() + inlineRun.stderr.toString()
  check(
    "an installed consumer's inline tests run under plain `bun test`",
    inlineRun.exitCode === 0 && /^\s*3 pass/m.test(inlineSaid),
    inlineSaid.slice(0, 400)
  )
  check(
    '`bun test` says what an import only the inline tests use adds to a bundle',
    /only its inline tests use 'marked', and it adds \d+ kB/.test(inlineSaid),
    inlineSaid.slice(0, 400)
  )
  /*
  The script that Playwright runs a project's `browserTest`s with, made here, where there is no
  tjs-lang: it couldn't be (1.22.0 review, M2), and in our own repo there always is.
  */
  await Bun.write(
    `${inline}/browser/card.ts`,
    `export const card = () => document.createElement('div')\n` +
      `if (import.meta.inlineTest) {\n` +
      `  const { browserTest, expect } = import.meta.inlineTest\n` +
      `  browserTest('a card', () => expect(card().tagName).toBe('DIV'))\n` +
      `}\n`
  )
  const browserScript =
    await $`bun -e ${`const { browserTestScript } = await import('tosijs-ui/inline-tests/bundle')
      const script = await browserTestScript(['browser'])
      console.log(script.includes('a card') && !script.includes('import.meta') ? 'MADE' : script.slice(0, 300))`}`
      .cwd(inline)
      .nothrow()
      .quiet()
  check(
    'a consumer without tjs-lang gets the script for its `browserTest`s',
    browserScript.exitCode === 0 &&
      browserScript.stdout.toString().trim() === 'MADE',
    (browserScript.stdout.toString() + browserScript.stderr.toString()).slice(
      0,
      400
    )
  )
  const inlineTypes = await $`bun x tsc@5.9 --noEmit`
    .cwd(inline)
    .nothrow()
    .quiet()
  check(
    'the guard has its type from `"types": ["tosijs-ui/inline-tests"]`',
    inlineTypes.exitCode === 0,
    inlineTypes.stdout.toString().slice(0, 400)
  )

  // ── the bins, through the .bin shims ──────────────────────────────────────
  //
  // NEVER invoke an unknown bin just to see its exit code. The first version of this
  // loop ran `${shim} --status` for ALL of them — and `tosijs-dev-certs` ignores argv
  // and runs `mkcert -install`, which writes a root CA into the system and NSS trust
  // stores (sudo-prompting inside a .quiet() call), while `tosijs-make-icons` runs the
  // real generator against the scratch project. A test that mutates the machine it runs
  // on is worse than the regression it was written to catch.
  //
  // The regression this must catch is a MISSING SHEBANG (the .bin shim feeds the file
  // to the shell, which then chokes on TypeScript). That is a property of the first two
  // bytes, so read them — no execution required, and it works for every bin including
  // the destructive ones.
  /*
  `tosijs-caddy-install` is NOT run here, and the reasoning that put it here was wrong.

  The comment used to say it "exits before it spawns ssh when no host is configured, which
  is the state of a throwaway project" — but the scratch config forty lines above sets
  `preview.host`, so a host IS configured. `--status` is not a flag the bin parses, so it was
  ignored and the bin proceeded to `ssh <host> bash -s`, whose remote script opens with an
  unconditional `cat > /etc/caddy/Caddyfile.tpl` — before the `--go` check. With
  `PREVIEW_HOST` set (which this release documents as the recommended way to supply it, and
  which Bun auto-loads from `.env`), a MANDATORY release lane would write to /etc on the
  maintainer's real preview box.

  The regression this loop exists for is a missing shebang, and that is read from the first
  two bytes below — no execution required. So bins that reach the network do not need to run
  at all, and the env is scrubbed besides.
  */
  const SAFE_TO_RUN = new Set(['tosijs-tunnel', 'tosijs-deploy'])
  for (const [name, rel] of Object.entries(pkg.bin ?? {}) as [
    string,
    string,
  ][]) {
    const shim = path.join(proj, 'node_modules', '.bin', name)
    if (!existsSync(shim)) {
      check(`bin shim exists: ${name}`, false)
      continue
    }
    const target = path.join(proj, 'node_modules', pkg.name, rel)
    const firstLine = (
      await Bun.file(target)
        .text()
        .catch(() => '')
    ).split('\n')[0]
    check(
      `bin starts with a shebang: ${name}`,
      firstLine.startsWith('#!'),
      `first line was ${JSON.stringify(
        firstLine.slice(0, 60)
      )} — the .bin shim will ` + `hand this to the shell`
    )
    // Only the read-only bins are actually executed. Both exit non-zero without a
    // config, which is fine: we are looking for shell-level "cannot execute" noise.
    if (!SAFE_TO_RUN.has(name)) continue
    // Scrub the ambient preview host. `tosijs-deploy --status` reaches the configured host
    // (an rsync --dry-run), so an exported PREVIEW_HOST would point a release lane at a real
    // server. The scratch config's `nobody@example.invalid` does not resolve, which is the
    // point.
    const scrubbed = { ...process.env }
    delete scrubbed.PREVIEW_HOST
    delete scrubbed.PREVIEW_SSH
    const run = await $`${shim} --status`
      .cwd(proj)
      .env(scrubbed)
      .nothrow()
      .quiet()
    const err = run.stderr.toString()
    check(
      `bin runs via node_modules/.bin: ${name}`,
      !/syntax error|cannot execute|Exec format/i.test(err),
      err.slice(0, 200)
    )
  }

  /*
  The Caddy template has to reach the adopter, at the path the bin looks for it.

  `tosijs-caddy-install` resolves `../deploy/Caddyfile` relative to its own file, so a
  packaging change that drops `/deploy` from `files` breaks host bootstrap for every adopter
  while every in-repo lane stays green — the repo has the file either way. It also has to
  still CONTAIN its placeholders: bake real values in and the install-time guard that refuses
  to publish a public repo's invite token goes quiet.
  */
  const caddyTemplate = path.join(
    proj,
    'node_modules',
    pkg.name,
    'deploy',
    'Caddyfile'
  )
  const templateText = await Bun.file(caddyTemplate)
    .text()
    .catch(() => '')
  check(
    'the Caddy template ships where tosijs-caddy-install looks for it',
    templateText.length > 0,
    `missing ${caddyTemplate} — check "files" includes /deploy`
  )
  check(
    'the shipped Caddy template still has its placeholders',
    [
      '{{ACME_EMAIL}}',
      '{{PREVIEW_DOMAIN}}',
      '__PREVIEW_TOKEN__',
      '__PREVIEW_EDIT_TOKEN__',
    ].every((p) => templateText.includes(p)),
    'a placeholder was baked out — the install-time refusal guard would go quiet'
  )
  /*
  The shipped template names `__GATE_PAGE__`, which the installer fills from
  deploy/gate-page.html beside it. Without the page, `tosijs-caddy-install` refuses to run.
  */
  const gatePage = path.join(path.dirname(caddyTemplate), 'gate-page.html')
  const gatePageText = await Bun.file(gatePage)
    .text()
    .catch(() => '')
  check(
    'the gate page ships beside the Caddy template',
    templateText.includes('__GATE_PAGE__') &&
      /^<!doctype html>/i.test(gatePageText),
    `missing ${gatePage} — check "files" includes /deploy`
  )

  // ── the tunnel bin agrees with the server about ports ─────────────────────
  const tunnelShim = path.join(proj, 'node_modules', '.bin', 'tosijs-tunnel')
  if (existsSync(tunnelShim)) {
    const st = await $`${tunnelShim} --status`.cwd(proj).nothrow().quiet()
    const said = st.stdout.toString() + st.stderr.toString()
    // Must POSITIVELY name 8019. An `||` fallback here would pass vacuously — the bin
    // printed only "tunnel down" until --status was made to report its ports.
    check(
      'tosijs-tunnel derives localPort from the config port (8019, not 8788)',
      /127\.0\.0\.1:8019\b/.test(said),
      `expected the bin to target 8019 for a project on port 8018; it said:\n       ${said
        .trim()
        .slice(0, 300)}`
    )
    // No dev server runs here, so the listener check (#4604) must say it would refuse. Also
    // proves the bin resolves dist/doc-system/site/tunnel-listener.js from an install.
    check(
      'tosijs-tunnel --status says it would refuse with no dev server of its own',
      /would refuse to open: .*(not running|preview\.tunnel)/.test(said),
      `expected a refusal reason; it said:\n       ${said.trim().slice(0, 300)}`
    )
    // Not a command, so no shim names it: the dev server runs it by its path in the package.
    const auto = path.join(proj, 'node_modules', pkg.name, 'bin/tunnel-auto.ts')
    const ran = await $`bun ${auto}`.cwd(proj).nothrow().quiet()
    check(
      'the process that keeps a dev server’s own tunnel open ships, with all it imports',
      ran.stderr.toString().startsWith('This is part of the dev server'),
      ran.stderr.toString().trim().slice(0, 300)
    )
  }

  // ── module resolution under NODE, not just bun ────────────────────────────
  //
  // The blind spot this lane was built to close, one layer down. It packed, installed and
  // built the tarball — all with bun — so `dist/`'s extensionless relative imports
  // (`from './site-config'`) went unnoticed for at least two releases. Bun resolves them;
  // Node ESM does not, and requires the extension. A Node consumer got
  // `Cannot find module` on entry points that have nothing to do with bun.
  //
  // Resolution is what is asserted here, deliberately — NOT that the modules run. The
  // component library needs a DOM and the site builder needs bun; both are honest runtime
  // requirements. A `Cannot find module` is a packaging bug, and that is the difference
  // this distinguishes.
  const nodeResolves = async (entry: string) => {
    const probe = `import('${entry}').then(()=>console.log('OK')).catch(e=>console.log(e.message))`
    const r = await $`node -e ${probe}`.cwd(proj).nothrow().quiet()
    const said = r.stdout.toString() + r.stderr.toString()
    return !/Cannot find module|Cannot find package '\.\/|ERR_MODULE_NOT_FOUND/.test(
      said
    )
  }
  /*
  The named subpaths, plus two the `./*` wildcard has to get right on its own:
  `tosijs-ui/schema-form` where a same-named DIRECTORY also exists in `dist/`, and a file
  inside that directory. Both resolve through the wildcard, and neither is covered by the
  named export map — so a change to that map, or to the build's output layout, breaks them
  silently and only for someone who has installed the package.
  */
  for (const entry of [
    'tosijs-ui',
    'tosijs-ui/site',
    'tosijs-ui/icon-svg',
    'tosijs-ui/schema-form',
    'tosijs-ui/schema-form/fields',
    'tosijs-ui/schema-form/fields.js',
    'tosijs-ui/hash-state',
    'tosijs-ui/crud',
    'tosijs-ui/highlight-block',
    // Test checklists outside the doc site (#4182): a named export into a nested file.
    'tosijs-ui/checklist',
    'tosijs-ui/checklist-client',
    'tosijs-ui/checklist-panel',
    // Where the theme editor lives now that the root no longer exports it (1.19.0).
    'tosijs-ui/theme-editor',
    // Nested, through the wildcard: what an editor imports to save data (#3365).
    'tosijs-ui/doc-system/data-client',
    // One icon as a function, and as a string (#3885): `tosijs-ui/icons` is a named export
    // AND a directory, so these resolve only through the wildcard.
    'tosijs-ui/icons/chevronDown',
    'tosijs-ui/icons/data/chevronDown',
  ]) {
    check(
      `node resolves ${entry} (no missing-module error)`,
      await nodeResolves(entry)
    )
  }
  /*
  And what must NOT resolve: the dev server's internals, which the `./*` wildcard used to make
  importable (#4390, 1.20.0). `tosijs-ui/site` is the API; this is its security boundary.
  */
  {
    const probe = `import('tosijs-ui/doc-system/site/dev-auth').then(()=>console.log('RESOLVED')).catch(e=>console.log(e.code||e.message))`
    const r = await $`node -e ${probe}`.cwd(proj).nothrow().quiet()
    const said = r.stdout.toString() + r.stderr.toString()
    check(
      'node refuses tosijs-ui/doc-system/site/dev-auth (not exported)',
      /ERR_PACKAGE_PATH_NOT_EXPORTED/.test(said),
      said.slice(0, 200)
    )
  }
  // The DOM-free entry must actually RUN under node — it exists precisely for build
  // scripts and server-rendered templates. Call it, through a transformed redirect and a
  // throw, since both go through a second module (icon-suffixes) that must also ship.
  const iconScript = [
    "import('tosijs-ui/icon-svg').then(m=>{",
    "if(!m.iconSvg('chevronDown').includes('rotate(90)'))throw new Error('no rotation');",
    "let threw=false;try{m.iconSvg('spin90Loader')}catch(e){threw=e.message.includes('icons.spin90Loader()')}",
    "if(!threw)throw new Error('no throw');",
    "if(m.iconSvg('nonsense')!==undefined)throw new Error('unknown name');",
    "return import('tosijs-ui/icons/data/chevronDown')}).then(d=>{",
    "if(d.chevronDown!=='chevronRight90r')throw new Error('per-icon data module');",
    "console.log('OK')})",
  ].join('')
  const iconRun = await $`node -e ${iconScript}`.cwd(proj).nothrow().quiet()
  check(
    'tosijs-ui/icon-svg actually runs under node (markup, a transform, a throw)',
    iconRun.stdout.toString().includes('OK'),
    iconRun.stderr.toString().slice(0, 200)
  )

  /*
  Reading the build lock has to work from OUTSIDE the package (#117).

  Resolving `tosijs-ui/site` is not the same as reaching what is in it: the reporter got
  `currentHolder is undefined` from a clean import, and the deep path
  (`tosijs-ui/dist/doc-system/site/build-lock.js`) is blocked by the exports map — so a
  consumer's `stop` command had no supported route to the answer. Asserting the NAMED export
  from an installed tarball is the only lane that sees this; every in-repo import resolves
  through the source tree and would pass regardless.

  Run under BUN, not node: `tosijs-ui/site` imports `bun` at module load, so node cannot
  import it at all — which is why the checks above only assert that it RESOLVES. That is also
  the runtime a consumer's `stop` script actually uses.
  */
  const lockRead =
    await $`bun -e ${"import('tosijs-ui/site').then(m=>{for(const n of ['currentHolder','describeHolder','checklistHandler','checklistDirFor'])if(typeof m[n]!=='function')throw new Error('missing '+n);console.log('OK')})"}`
      .cwd(proj)
      .nothrow()
      .quiet()
  check(
    'tosijs-ui/site exposes the build-lock reader and the checklist handler',
    lockRead.stdout.toString().includes('OK'),
    lockRead.stderr.toString().slice(0, 200)
  )

  // The data endpoint's client runs under node (it needs only `fetch`), and the site entry
  // carries the editableData allow-list a consumer's config is checked against (#3365).
  const dataClient =
    await $`node -e ${"import('tosijs-ui/doc-system/data-client').then(m=>{for(const n of ['listData','readData','saveData','dataHistory','DataStoreError'])if(typeof m[n]!=='function')throw new Error('missing '+n);console.log('OK')})"}`
      .cwd(proj)
      .nothrow()
      .quiet()
  check(
    'tosijs-ui/doc-system/data-client exports its four calls and DataStoreError',
    dataClient.stdout.toString().includes('OK'),
    dataClient.stderr.toString().slice(0, 200)
  )
  // The checklist client imports without a DOM, for a client that draws the list itself
  // (tosijs-3d, in a scene or a headset: #4194).
  const checklistClient =
    await $`node -e ${"import('tosijs-ui/checklist-client').then(m=>{for(const n of ['fetchChecklist','sendChecklistAnswer','hasChecklistEndpoint','setChecklistEndpoint','checklistSections'])if(typeof m[n]!=='function')throw new Error('missing '+n);if(m.checklistSections({title:'t',items:['a']})[0].items[0].id!=='s1-1')throw new Error('wrong id');console.log('OK')})"}`
      .cwd(proj)
      .nothrow()
      .quiet()
  check(
    'tosijs-ui/checklist-client imports without a DOM and exports the client',
    checklistClient.stdout.toString().includes('OK'),
    checklistClient.stderr.toString().slice(0, 200)
  )
  // localize's DOM-free half, for code that only translates (#4904: `tosijs-ui/localize`
  // threw `HTMLElement is not defined` under bun and node). Also holds #4900 and #4903.
  const localizeCore =
    await $`node -e ${"import('tosijs-ui/localize-core').then(m=>{m.initLocalization('en-US\\tde\\nEnglish\\tGerman\\nEnglish\\tDeutsch\\n-\\t-\\n45 minutes\\t45 Minuten');m.setLocale('de-AT');const s=m.localize('45 minutes');if(s!=='45 Minuten')throw new Error('got '+s);console.log('OK')})"}`
      .cwd(proj)
      .nothrow()
      .quiet()
  check(
    'tosijs-ui/localize-core imports without a DOM and translates',
    localizeCore.stdout.toString().includes('OK'),
    localizeCore.stderr.toString().slice(0, 200)
  )
  const dataExtensions =
    await $`bun -e ${"import('tosijs-ui/site').then(m=>{if(!Array.isArray(m.DATA_EXTENSIONS)||!m.DATA_EXTENSIONS.includes('.json'))throw new Error('no DATA_EXTENSIONS');console.log('OK')})"}`
      .cwd(proj)
      .nothrow()
      .quiet()
  check(
    'tosijs-ui/site exports DATA_EXTENSIONS',
    dataExtensions.stdout.toString().includes('OK'),
    dataExtensions.stderr.toString().slice(0, 200)
  )

  // ── the manifest's own consistency ────────────────────────────────────────
  //
  // A peer floor the library is not itself developed against is a contract nobody tests.
  // This drifted historically — a `tosijs` devDep pinned BELOW the declared peer range —
  // and the only signal was an adopter's install warning (#57). Cheap to assert, and the
  // tarball is the right place: it is the manifest consumers actually resolve against.
  const manifest = await Bun.file(
    path.join(proj, 'node_modules', pkg.name, 'package.json')
  ).json()
  for (const [dep, range] of Object.entries(
    (manifest.peerDependencies ?? {}) as Record<string, string>
  )) {
    const dev = (manifest.devDependencies ?? {})[dep]
    if (!dev) continue // not developed against it at all — nothing to check
    check(
      `devDependency ${dep}@${dev} satisfies its own peer range "${range}"`,
      Bun.semver.satisfies(dev.replace(/^[\^~]/, ''), range),
      `the library declares a floor it does not build against`
    )
  }

  /*
  Every NAMED subpath must carry `types`, `import` AND `default`.

  `./highlight-block` shipped with only `types` + `import` while all ten siblings had three
  (1.15.0 review). An exact key beats the `./*` wildcard, and a subpath whose conditions do
  not match errors with ERR_PACKAGE_PATH_NOT_EXPORTED rather than falling through — so a
  resolver under `['require','default']` (Jest's default, a CJS-targeting webpack/rollup
  build, Vite SSR externalisation) hard-failed on that one subpath while `tosijs-ui/diff`
  beside it resolved. Structural, because the next new subpath will be written by copying a
  neighbour and the neighbour might be the wrong one.
  */
  {
    const incomplete = Object.entries(
      (manifest.exports ?? {}) as Record<string, unknown>
    )
      .filter(([k, v]) => !k.includes('*') && v && typeof v === 'object')
      .filter(([, v]) => {
        const c = v as Record<string, unknown>
        return !('types' in c && 'import' in c && 'default' in c)
      })
      .map(([k]) => k)
    check(
      'every named subpath export carries types + import + default',
      incomplete.length === 0,
      incomplete.join(', ') || undefined
    )
  }

  /*
  Every bare specifier SHIPPED code imports must be DECLARED (tosijs-ui, 1.15.0).

  `prismjs` shipped as a devDependency while `dist/doc-system/highlight.js` imported it.
  An adopter's build would resolve it only by hoisting luck; without it, `highlightHtml`
  caught, returned the HTML unchanged, and their doc site had no syntax highlighting at
  all — on the page, in the ePub and in print — with nothing saying why. Identical in shape
  to the `chokidar` regression this repo already records, and to `#61`'s thesis.

  The existing peer check above cannot catch this: it verifies declared peers have a
  matching devDep, which says nothing about an import nobody declared. `release-doctor` has
  a check for exactly this and it regexes the MINIFIED iife, so it reported `,6:PO+` as a
  package name and missed the real one in the same run (practices#11).

  Reads the ESM output instead, where specifiers survive intact.
  */
  {
    const { builtinModules } = await import('module')
    const declared = new Set([
      ...Object.keys(manifest.dependencies ?? {}),
      ...Object.keys(manifest.peerDependencies ?? {}),
      ...Object.keys(manifest.optionalDependencies ?? {}),
      // Node builtins are importable bare (`fs`, not just `node:fs`), and `bun` is the
      // runtime's own module. Neither is a package anyone can declare.
      ...builtinModules,
      'bun',
    ])
    const distDir = path.join(proj, 'node_modules', pkg.name, 'dist')
    const undeclared = new Map<string, string>()
    const glob = new Bun.Glob('**/*.js')
    for await (const rel of glob.scan({ cwd: distDir })) {
      // The iife bundles everything and is minified — specifiers do not survive it.
      if (rel === 'iife.js' || rel.endsWith('.min.js')) continue
      /*
      Strip comments first. `dist/` is compiled TS, not minified, so the `/*# … *\/` doc
      blocks survive — and they are full of prose like "import { x } from 'mylib'" as
      EXAMPLES. A naive scan reported `mylib`, `no such group` and `https:` as undeclared
      packages, which is the same false-positive failure that makes release-doctor's version
      of this check unusable.
      */
      const code = (await Bun.file(path.join(distDir, rel)).text())
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:])\/\/[^\n]*/g, '$1')
      for (const m of code.matchAll(
        /(?:^|[\s;}])import\s*\(\s*['"]([^'"]+)['"]|(?:^|[\s;}])(?:import|export)\b[^;'"]*\sfrom\s*['"]([^'"]+)['"]/gm
      )) {
        const spec = m[1] ?? m[2]
        if (!spec) continue
        if (
          spec.startsWith('.') ||
          spec.startsWith('/') ||
          spec.startsWith('node:')
        )
          continue
        // `pkg/sub` resolves through `pkg`; scoped names keep two segments.
        const root = spec.startsWith('@')
          ? spec.split('/').slice(0, 2).join('/')
          : spec.split('/')[0]
        if (declared.has(root) || root === pkg.name) continue
        if (!undeclared.has(root)) undeclared.set(root, rel)
      }
    }
    check(
      'every bare import in shipped dist/ is a declared dependency or peer',
      undeclared.size === 0,
      [...undeclared]
        .map(([spec, where]) => `${spec} (dist/${where})`)
        .join(', ') || undefined
    )
  }

  /*
  A hand-written llms.txt at the root, on the default outputDir (#4791): the build replaced an
  adopter's own orientation file with the generated index, without a word. It must stay as it
  is, and the site still serves an index.
  */
  const ownLlmsTxt = '# consumer-smoke\n\nRead AGENTS.md first.\n'
  await Bun.write(`${proj}/llms.txt`, ownLlmsTxt)

  // ── a build, from the consumer's cwd ──────────────────────────────────────
  console.log('🔨 building as the consumer …')
  const build = await $`bun build.ts`.cwd(proj).nothrow().quiet()
  check(
    'a plain build succeeds without chokidar installed',
    build.exitCode === 0,
    (build.stderr.toString() || build.stdout.toString()).slice(0, 400)
  )
  {
    const root = readFileSync(path.join(proj, 'llms.txt'), 'utf8')
    const served = path.join(proj, 'docs', 'llms.txt')
    check(
      'a hand-written root llms.txt is left as it is (#4791)',
      root === ownLlmsTxt,
      root.slice(0, 200)
    )
    check(
      '…the site serves the generated index, and the build says why',
      existsSync(served) &&
        readFileSync(served, 'utf8').includes(
          '<!-- generated by tosijs-ui/site'
        ) &&
        (build.stdout.toString() + build.stderr.toString()).includes(
          'not written by this build'
        )
    )
  }

  /*
  `restampSite` through the INSTALLED package. This project has a `bundleEntry`, so the
  right answer is the refusal that says so: that proves the export exists, that the module
  loads from `node_modules`, and that it read the site the build just wrote.
  */
  const restamp =
    await $`bun -e ${"import('tosijs-ui/site').then(async (m)=>{const c=(await import('./site.config.ts')).default;try{await m.restampSite(c);console.log('NO-REFUSAL')}catch(e){console.log(e.message)}})"}`
      .cwd(proj)
      .nothrow()
      .quiet()
  check(
    'restampSite is exported and recognises a bundleEntry site',
    restamp.exitCode === 0 &&
      restamp.stdout.toString().includes('hydrates from the bundle'),
    (restamp.stderr.toString() || restamp.stdout.toString()).slice(0, 300)
  )

  /*
  `contextKeys` must actually REACH the example checker.

  The scratch project documents itself — its example imports `consumer-smoke`, its own
  package name — which is not in the default tosijs/tosijs-ui context. An unresolvable
  import does not fail the build; it WARNS and demotes the block to display-only. So the
  signal is the warning, not the exit code, and asserting on the exit code alone detected
  nothing when the plumbing was deliberately broken (#71).
  */
  const buildOut = build.stdout.toString() + build.stderr.toString()
  check(
    'checkExamples.contextKeys reaches the checker (self-import still runnable)',
    !/display-only/.test(buildOut),
    buildOut.slice(-500)
  )

  /*
  The examples' names, checked with the project's own typescript (#6016). A warning, so that
  upgrading breaks nobody's build, unless the site config says `strict`.
  */
  check(
    'a mistake in an example is a warning, with its file and line',
    /src\/index\.md:13 \(js\) Cannot find name 'forgotten'/.test(buildOut),
    buildOut.slice(-800)
  )
  {
    const strict =
      await $`bun -e ${"const { buildSite } = await import('tosijs-ui/site'); const config = (await import('./site.config.ts')).default; await buildSite({ ...config, strict: true, outputDir: 'strict-docs' })"}`
        .cwd(proj)
        .nothrow()
        .quiet()
    const said = strict.stdout.toString() + strict.stderr.toString()
    check(
      '…and fails the build under `strict`',
      strict.exitCode !== 0 &&
        /SiteMisconfiguredError[\s\S]*'forgotten'/.test(said),
      said.slice(-600)
    )
  }

  /*
  The hydration bundle must land in the SITE output, and the library tree must stay clean.

  It used to be built into `dist` unconditionally with only the `.js` copied out, so an
  adopter's `dist/` accumulated an `iife.js` identical to the served one plus a sourcemap
  nothing could ever load — 65 MiB across 216 packed blobs in one repo, about 35% of its
  packed blob store, committed and published forever (#69). This project has no
  `bundleOutDir`, so it must get the default.
  */
  {
    const node =
      await $`node -e ${"import('./dist/lib.js').then(m => console.log('answer=' + m.answer))"}`
        .cwd(proj)
        .nothrow()
        .quiet()
    check(
      'libraryBundle builds a dist/ that NODE can import (#169)',
      node.stdout.toString().includes('answer=42'),
      (node.stdout.toString() + node.stderr.toString()).slice(0, 300)
    )
    check(
      'libraryBundle emits declarations',
      existsSync(path.join(proj, 'dist', 'lib.d.ts'))
    )
  }
  /*
  `tosijs-ui/test-setup` as an adopter uses it (#170): a bunfig preload by package specifier,
  and a unit test that needs a DOM and a real component. It replaces the hand-copied
  test-setup.ts files that had drifted three ways across repos.
  */
  {
    await Bun.write(
      `${proj}/bunfig.toml`,
      `[test]\npreload = ["tosijs-ui/test-setup"]\nroot = "./unit"\n`
    )
    await Bun.write(
      `${proj}/unit/dom.test.ts`,
      `import { test, expect } from 'bun:test'\n` +
        `import { tosiTag } from 'tosijs-ui/tag-list'\n` +
        `test('the preload gives a DOM that runs a tosijs-ui component', () => {\n` +
        `  const tag = tosiTag({ caption: 'hi' })\n` +
        `  document.body.append(tag)\n` +
        `  expect(tag.caption).toBe('hi')\n` +
        `  expect(customElements.get('tosi-tag')).toBeDefined()\n` +
        `})\n`
    )
    const unit = await $`bun test`.cwd(proj).nothrow().quiet()
    check(
      'tosijs-ui/test-setup works as a bunfig preload (#170)',
      unit.exitCode === 0,
      (unit.stdout.toString() + unit.stderr.toString()).slice(-400)
    )
  }
  check(
    'the hydration bundle lands in the site output',
    existsSync(path.join(proj, 'docs', 'iife.js'))
  )
  check(
    'its sourcemap lands beside it, where a browser can load it',
    existsSync(path.join(proj, 'docs', 'iife.js.map'))
  )
  check(
    'nothing from the site build leaks into the library tree (dist/)',
    !existsSync(path.join(proj, 'dist', 'iife.js')) &&
      !existsSync(path.join(proj, 'dist', 'iife.js.map')),
    'site output in dist/ — the #69 regression'
  )

  const versionJson = `${proj}/docs/version.json`
  if (existsSync(versionJson)) {
    const stamp = await Bun.file(versionJson).json()
    check(
      'version.json generator is tosijs-ui, not the consumer',
      stamp.generator === pkg.version,
      `got ${JSON.stringify(stamp.generator)}, expected ${JSON.stringify(
        pkg.version
      )}`
    )
    check(
      'version.json names the consumer site',
      stamp.site === 'consumer-smoke'
    )
  } else {
    check('build emitted docs/version.json', false)
  }

  /*
  The accessibility mode through the INSTALLED buildSite (#3521). The `altText` hook is a
  function in the site config, its answers are written into the corpus in this process and
  handed to the ePub child as a patched copy, and none of that is visible to a unit test:
  only a real build shows the alt text reaching the page, `docs.json` and the book while the
  source stays as written.
  */
  console.log('♿ building with the accessibility mode …')
  const a11y = `${proj}/a11y`
  // a 1x1 PNG, so the ePub has a real image to bind
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
    'base64'
  )
  await Bun.write(`${a11y}/pages/key.png`, png)
  await Bun.write(`${a11y}/pages/fill.png`, png)
  const lighting =
    '## Three lights\n\n![](key.png)\n\n*The key light.*\n\n![](fill.png)\n'
  await Bun.write(`${a11y}/pages/lighting.md`, lighting)
  // A page that lists the books, for the llms-full.txt check below (#5461).
  await Bun.write(
    `${a11y}/pages/downloads.md`,
    '# Downloads\n\n<!-- epub-downloads -->\n'
  )
  await Bun.write(
    `${a11y}/package.json`,
    JSON.stringify({ name: 'a11y-smoke', version: '1.0.0', private: true })
  )
  await Bun.write(
    `${a11y}/build.ts`,
    `import { buildSite, defineSiteConfig } from 'tosijs-ui/site'\n` +
      `const config = defineSiteConfig({\n` +
      `  name: 'a11y-smoke',\n` +
      `  docPaths: ['pages'],\n` +
      `  outputDir: 'out',\n` +
      `  audit: false,\n` +
      `  epub: true,\n` +
      `  accessibility: 'wcag22-aa',\n` +
      `  altText: ({ src }) => src === 'fill.png' ? 'The fill light, from the right' : undefined,\n` +
      `})\n` +
      `process.exit((await buildSite(config)) ? 0 : 1)\n`
  )
  /*
  Hermetic: no directory holding an `ace` stays on PATH, so the checks below ("no Ace is
  installed") hold on a machine that has DAISY Ace globally, as the docs recommend (#3864).
  */
  const pathWithoutAce = (process.env.PATH ?? '')
    .split(path.delimiter)
    .filter((dir) => dir && !existsSync(path.join(dir, 'ace')))
    .join(path.delimiter)
  const a11yBuild = await $`bun build.ts`
    .cwd(a11y)
    .env({ ...process.env, PATH: pathWithoutAce })
    .nothrow()
    .quiet()
  const a11yOut = a11yBuild.stdout.toString() + a11yBuild.stderr.toString()
  check(
    'an accessibility-mode build succeeds',
    a11yBuild.exitCode === 0,
    a11yOut.slice(-400)
  )
  const lightingPage = existsSync(`${a11y}/out/lighting/index.html`)
    ? await Bun.file(`${a11y}/out/lighting/index.html`).text()
    : ''
  check(
    'the page has its title as <h1> and a figure with its caption',
    // its title comes from its first heading, which is promoted rather than repeated
    lightingPage.includes('<h1 id="three-lights">Three lights</h1>') &&
      !lightingPage.includes('<h2 id="three-lights">') &&
      lightingPage.includes('<figcaption>The key light.</figcaption>')
  )
  check(
    'altText answers reach the page and docs.json, and the build says so',
    lightingPage.includes('alt="The fill light, from the right"') &&
      existsSync(`${a11y}/out/docs.json`) &&
      (await Bun.file(`${a11y}/out/docs.json`).text()).includes(
        'The fill light, from the right'
      ) &&
      a11yOut.includes('altText: 1 of 1 image(s)'),
    a11yOut.slice(-400)
  )
  // No playwright or axe-core here, as in most adopters' projects: the build must say the
  // audit did not run, never print a pass it did not earn.
  check(
    'without playwright the axe audit says it did not run',
    a11yOut.includes('the axe audit did not run') &&
      !a11yOut.includes('no WCAG 2.2 AA failures'),
    a11yOut.slice(-400)
  )
  const llmsFull = existsSync(`${a11y}/out/llms-full.txt`)
    ? await Bun.file(`${a11y}/out/llms-full.txt`).text()
    : ''
  check(
    'llms-full.txt carries the book links, not the raw download marker (#5461)',
    llmsFull.includes('.epub') && !llmsFull.includes('<!-- epub-downloads -->'),
    llmsFull ? '' : 'no llms-full.txt was written'
  )
  check(
    'altText never writes a source file',
    (await Bun.file(`${a11y}/pages/lighting.md`).text()) === lighting
  )
  const epubFile = existsSync(`${a11y}/out`)
    ? readdirSync(`${a11y}/out`).find((f) => f.endsWith('.epub'))
    : undefined
  const chapters = epubFile
    ? (
        await $`unzip -p ${`${a11y}/out/${epubFile}`} '*.xhtml'`
          .nothrow()
          .quiet()
      ).stdout.toString()
    : ''
  check(
    'the ePub carries the figure and the altText answer',
    chapters.includes('<figcaption>The key light.</figcaption>') &&
      chapters.includes('alt="The fill light, from the right"'),
    epubFile ? '' : 'no .epub was built'
  )
  const opf = epubFile
    ? (
        await $`unzip -p ${`${a11y}/out/${epubFile}`} OEBPS/package.opf`
          .nothrow()
          .quiet()
      ).stdout.toString()
    : ''
  const nav = epubFile
    ? (
        await $`unzip -p ${`${a11y}/out/${epubFile}`} OEBPS/nav.xhtml`
          .nothrow()
          .quiet()
      ).stdout.toString()
    : ''
  // Every image is described (a caption, and the altText answer), and no Ace is installed.
  check(
    'the ePub declares its accessibility, and claims no conformance nothing verified',
    opf.includes('schema:accessibilityFeature">alternativeText<') &&
      opf.includes('schema:accessModeSufficient">textual<') &&
      !opf.includes('dcterms:conformsTo') &&
      a11yOut.includes('no conformance claimed') &&
      nav.includes('epub:type="landmarks"'),
    opf.slice(0, 400)
  )
} finally {
  rmSync(work, { recursive: true, force: true })
}

console.log('')
for (const line of checks) console.log(line)
for (const line of failures) console.log(line)
console.log('')
if (failures.length) {
  console.error(`🛑 consumer smoke test: ${failures.length} failure(s)\n`)
  process.exit(1)
}
console.log(`✅ consumer smoke test: ${checks.length} checks passed\n`)
