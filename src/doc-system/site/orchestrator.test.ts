import { test, expect, describe } from 'bun:test'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'fs'
import { tmpdir } from 'os'
import * as path from 'path'
import { shouldCleanDist } from './orchestrator.js'
import type { SiteConfig } from './site-config.js'

/*
#130: `buildSite` must not wipe a directory it does not wholly generate.

`dist/` is not a site artifact. For the repos this API exists to serve it is the PUBLISHED
PACKAGE OUTPUT — an input to `npm publish` — and the wipe ran on every `buildSite`, including
from `devServer` and including for projects configuring no library build at all.

Reported from tosijs: two bundles built only under `--build` (too slow for the dev loop) were
deleted by `bun start`, and by Playwright's `webServer` which runs it. A publish from that tree
ships `./debug` and `./safe` subpaths that throw ERR_MODULE_NOT_FOUND. Their release checklist
walks straight into it — build at step 3, browser tests at step 4, publish at step 8 — and it
reached a commit once already. Local gates could not catch it: they iterate the bundles the
current run BUILT, so a deleted bundle is invisible to all of them.

The doc `outputDir` wipe is fine and stays: that directory is wholly generated and announced.
*/
describe('shouldCleanDist (#130)', () => {
  test('libraryBundle owns dist (#169) — cleaned, unless a libraryBuild function overrides', () => {
    expect(
      shouldCleanDist({ libraryBundle: { entries: ['src/index.ts'] } })
    ).toBe(true)
    expect(
      shouldCleanDist({
        libraryBundle: { entries: [] },
        libraryBuild: () => {},
      })
    ).toBe(false)
  })

  test('a consumer-supplied libraryBuild owns dist — never cleaned', () => {
    expect(shouldCleanDist({ libraryBuild: () => {} })).toBe(false)
  })

  test('…even alongside the other flags, because the consumer function is the authority', () => {
    expect(shouldCleanDist({ libraryBuild: () => {}, emitLibrary: true })).toBe(
      false
    )
    expect(
      shouldCleanDist({
        libraryBuild: () => {},
        libraryTsconfig: 'tsconfig.lib.json',
      })
    ).toBe(false)
  })

  test('no library build configured — nothing here owns dist, so leave it alone', () => {
    expect(shouldCleanDist({})).toBe(false)
    expect(shouldCleanDist({ emitLibrary: false })).toBe(false)
  })

  test('tsc-based builds emit the complete set, so cleaning is safe and keeps renames from lingering', () => {
    expect(shouldCleanDist({ emitLibrary: true })).toBe(true)
    expect(shouldCleanDist({ libraryTsconfig: 'tsconfig.lib.json' })).toBe(true)
  })
})

/**
 * Build a one-page site in a project of its own; what the build said, and its page. With `tsc`, the
 * source of one, it is a full build, which checks the types in the examples.
 */
function build(
  config: Partial<SiteConfig>,
  text = 'A page.\n',
  tsc?: string,
  dist?: Record<string, string>
): { said: string; page: string; dist: string[] } {
  const dir = mkdtempSync(path.join(tmpdir(), 'tosi-build-'))
  try {
    mkdirSync(path.join(dir, 'src'))
    writeFileSync(path.join(dir, 'package.json'), '{ "version": "1.0.0" }')
    writeFileSync(path.join(dir, 'src/index.md'), `# Hello\n\n${text}`)
    const ours = path.resolve(import.meta.dir, '../../../node_modules')
    const theirs = path.join(dir, 'node_modules')
    if (tsc === undefined) symlinkSync(ours, theirs)
    else {
      mkdirSync(path.join(theirs, 'typescript'), { recursive: true })
      for (const name of readdirSync(ours))
        if (!name.startsWith('.') && name !== 'typescript')
          symlinkSync(path.join(ours, name), path.join(theirs, name))
      writeFileSync(
        path.join(theirs, 'typescript/package.json'),
        '{ "name": "typescript", "bin": { "tsc": "tsc.js" } }'
      )
      writeFileSync(path.join(theirs, 'typescript/tsc.js'), tsc)
      mkdirSync(path.join(theirs, '.bin'))
      symlinkSync('../typescript/tsc.js', path.join(theirs, '.bin/tsc'))
      chmodSync(path.join(theirs, 'typescript/tsc.js'), 0o755)
    }
    if (dist) mkdirSync(path.join(dir, 'dist'))
    for (const [name, source] of Object.entries(dist ?? {}))
      writeFileSync(path.join(dir, 'dist', name), source)
    const script = `
      const { buildSite } = await import(${JSON.stringify(
        path.join(import.meta.dir, 'orchestrator.ts')
      )})
      await buildSite(${JSON.stringify({
        name: 'one-page',
        docPaths: ['src'],
        outputDir: 'docs',
        docsJson: 'docs.json',
        audit: false,
        ...config,
      })}, { skipAudit: ${tsc === undefined} })
      process.exit(0)`
    const run = Bun.spawnSync(['bun', '-e', script], { cwd: dir })
    const said = run.stdout.toString() + run.stderr.toString()
    if (run.exitCode !== 0) throw new Error(said)
    return {
      said,
      page: readFileSync(path.join(dir, 'docs/index.html'), 'utf8'),
      dist: existsSync(path.join(dir, 'dist'))
        ? readdirSync(path.join(dir, 'dist'))
        : [],
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test('a script from a CDN is not an asset this build forgot (#4375)', () => {
  // It was looked for in the output folder, so every build of such a site warned.
  for (const scriptUrl of [
    'https://cdn.example/npm/tosijs-ui/dist/iife.js',
    '//cdn.example/iife.js',
  ]) {
    const { said, page } = build({ scriptUrl })
    expect(page).toContain(`src="${scriptUrl}"`)
    expect(said).not.toContain('asset stamp')
  }
}, 60000)

test('a path in both baseUrl and basePath is said on any host (#4375)', () => {
  const twice = {
    baseUrl: 'https://someone.github.io/project',
    basePath: '/project/',
  }
  for (const host of [undefined, 'github-pages', 'firebase'] as const) {
    expect(build({ ...twice, host }).said).toContain(
      'baseUrl and basePath both carry a path'
    )
  }
  const { said } = build({ ...twice, baseUrl: 'https://someone.github.io' })
  expect(said).not.toContain('both carry a path')
}, 60000)

test('a strict build fails on tjs examples that no longer run (1.23 review)', () => {
  // It passed, and the `test` after such an example failed in front of the reader.
  const page = `<!--{ "headTitle": "An example that used to run", "description": "${'x'.repeat(80)}" }-->

\`\`\`tjs
let a = 1
\`\`\`
`
  expect(build({}, page).said).toContain("which don't run: index.md")
  expect(() => build({ strict: true }, page)).toThrow(
    /which don't run[^⚠]*This fails the build/
  )
  expect(build({ dialects: ['tjs'] }, page).said).not.toContain("don't run")
}, 60000)

test('a library that fails to build leaves dist/ as it was (#4045)', () => {
  // It kept what tsc wrote before it failed, without the bundles, and that was committed.
  const tsc = (code: number) => `#!/usr/bin/env bun
    if (process.argv.includes('--declaration'))
      require('fs').writeFileSync('dist/half.js', '')
    process.exit(${code})`
  const before = { 'bundle.js': '' }
  const library = { emitLibrary: true }

  const failed = build(library, undefined, tsc(1), before)
  expect(failed.said).toContain('Build marked failed')
  expect(failed.said).toContain('dist/ is as it was before this build')
  expect(failed.dist).toEqual(['bundle.js'])
  expect(build(library, undefined, tsc(1)).dist).toEqual([])
  expect(build(library, undefined, tsc(0), before).dist).toEqual(['half.js'])
}, 60000)

test('a strict build fails when its tsc never got to the end (1.22.0 re-review)', () => {
  // It said that nothing was checked, and passed.
  const page = '```js\npicker = 1\n```\n'
  const killed = `process.kill(process.pid, 'SIGKILL')`
  expect(build({}, page, killed).said).toContain(
    "in the examples weren't checked: tsc was started, and it was stopped"
  )
  expect(() => build({ strict: true }, page, killed)).toThrow(
    // In one message: this page has another problem that `strict` minds.
    /weren't checked[^⚠]*This fails the build/
  )
  // One that ends well has nothing to say.
  expect(build({}, page, '').said).not.toContain("weren't checked")
}, 60000)
