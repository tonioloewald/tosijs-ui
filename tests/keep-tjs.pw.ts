import { test, expect } from './fixtures'
import { execFileSync } from 'child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'fs'
import { tmpdir } from 'os'
import * as path from 'path'

/*
What Migrating tells a site to do that keeps `tjs` (1.22.0 review, B1), done as it says: the code is
taken from the page. It sent people to a bundle whose compiler the browser couldn't find, on a build
that had nothing to say about it. Since 1.23 tosijs-ui has no tjs-lang, so this is a stand-in for it
with the same names: a type is an example of the value, and a test is part of the source.

The site is in a folder of its own, with a bundle of its own, so this is also where a page has only the
root of tosijs-ui (M1).
*/

const REPO = path.resolve('.')
const ORIGIN = 'https://keeps-tjs.example.test'
let dir = ''

/** The `typescript` blocks of Migrating's 1.23.0 section, in order: the registration, and the entry. */
function recipe(): string[] {
  const page = readFileSync(path.join(REPO, 'src/docs/migrating.md'), 'utf8')
  const section = page.split(/^## /m).find((part) => part.startsWith('1.23.0'))!
  return [...section.matchAll(/^( *)```typescript\n([^]*?)^ *```/gm)].map(
    ([, indent, code]) => code.replaceAll(new RegExp(`^${indent}`, 'gm'), '')
  )
}

const example = (lang: string, code: string) =>
  '```' + `${lang}\n${code}\n` + '```\n'

test.beforeAll(async ({ browserName }) => {
  test.skip(browserName !== 'chromium', 'one build is enough to test a build')
  test.setTimeout(120_000)
  dir = realpathSync(mkdtempSync(path.join(tmpdir(), 'tosijs-keeps-tjs-')))
  mkdirSync(path.join(dir, 'node_modules'))
  symlinkSync(REPO, path.join(dir, 'node_modules/tosijs-ui'))
  for (const name of ['tosijs', 'marked', 'typescript'])
    symlinkSync(
      path.join(REPO, 'node_modules', name),
      path.join(dir, 'node_modules', name)
    )
  const tjsLang = path.join(dir, 'node_modules/tjs-lang')
  mkdirSync(tjsLang)
  writeFileSync(
    path.join(tjsLang, 'package.json'),
    '{ "name": "tjs-lang", "version": "0.0.0", "exports": { "./browser": "./browser.js", "./editors/codemirror": "./editor.js" } }'
  )
  writeFileSync(
    path.join(tjsLang, 'browser.js'),
    `export const testUtils = 'const check = (description, run) => { try { run(); return { description, passed: true } } catch (e) { return { description, passed: false, error: e.message } } }'
export const tjs = (source) => {
  const test = source.match(/^test '(.*)' { (.*) }$/m)
  const results = test && '[check(' + JSON.stringify(test[1]) + ', () => {' + test[2] + '})]'
  return {
    code: source.replace(/^test .*$/m, '').replace(/(\\w+): ('\\w+')/g, '$1 = $2'),
    testRunner: test ? '(() => { const results = ' + results + '; const failed = results.filter((r) => !r.passed).length; return { passed: results.length - failed, failed, results } })()' : undefined,
  }
}
`
  )
  writeFileSync(
    path.join(tjsLang, 'editor.js'),
    'export const tjsEditorExtension = () => []\nexport const ajsEditorExtension = () => []\n'
  )
  writeFileSync(path.join(dir, 'package.json'), '{"name":"keeps-tjs"}\n')
  writeFileSync(
    path.join(dir, 'README.md'),
    [
      '# Keeps tjs\n',
      example(
        'tjs',
        "function greet(name: 'World') {\n  return `Hello ${name}`\n}\ntest 'it greets' { expect(greet()).toBe('Hello World') }\npreview.append(greet('Ada'))"
      ),
      'As a module:\n',
      example(
        'tjs',
        "export function shout(text: 'x') {\n  return text.toUpperCase()\n}\npreview.append(shout('loud'))"
      ),
      'A part that this bundle hasn’t got:\n',
      example(
        'js',
        "import { tosiQr } from 'tosijs-ui/qr'\npreview.append(tosiQr({ value: 'x' }))"
      ),
      'And one that it has:\n',
      example(
        'js',
        "import { tosiRating } from 'tosijs-ui/rating'\npreview.append(tosiRating({ value: 3 }))"
      ),
      'And a type of one:\n',
      example(
        'ts',
        "import { popMenu, MenuItem } from 'tosijs-ui/menu'\nconst items: MenuItem[] = [{ caption: 'one' }]\npreview.append(`${typeof popMenu} ${items.length}`)"
      ),
    ].join('\n')
  )
  const [registration, entry, ...rest] = recipe()
  expect(registration).toContain("registerDialect('tjs'")
  expect(entry).toContain("import 'tosijs-ui/doc-browser'")
  expect(rest).toEqual([])
  writeFileSync(path.join(dir, 'site.ts'), `${entry}\n${registration}`)
  execFileSync(
    'bun',
    [
      '-e',
      `
      import { buildSite } from 'tosijs-ui/site'
      const built = await buildSite({
        name: 'Keeps tjs',
        docPaths: ['README.md'],
        docsJson: 'docs.json',
        outputDir: 'docs',
        baseUrl: '${ORIGIN}',
        bundleEntry: 'site.ts',
        dialects: ['tjs'],
        audit: false,
        epub: false,
        exampleTests: 'on',
      })
      process.exit(built === false ? 1 : 0)
      `,
    ],
    {
      cwd: dir,
      stdio: 'pipe',
      env: { ...process.env, DEV_SKIP_PREFLIGHT: '1' },
    }
  )
})

test.afterAll(() => {
  if (dir) rmSync(dir, { recursive: true, force: true })
})

test('a site that does what Migrating says keeps its tjs examples', async ({
  page,
}) => {
  await page.route(`${ORIGIN}/**`, (route) => {
    const { pathname } = new URL(route.request().url())
    let file = path.join(dir, 'docs', pathname)
    if (existsSync(file) && statSync(file).isDirectory())
      file = path.join(file, 'index.html')
    return existsSync(file)
      ? route.fulfill({ path: file })
      : route.fulfill({ status: 404, body: '' })
  })
  await page.goto(`${ORIGIN}/`)
  const examples = page.locator('tosi-example')
  await expect(examples).toHaveCount(5)

  await expect(examples.nth(0).locator('.preview')).toHaveText('Hello Ada')
  await expect(examples.nth(1).locator('.preview')).toHaveText('LOUD')
  // The tests in its source ran, with the helpers they came with.
  await expect
    .poll(() => examples.nth(0).evaluate((el: any) => el.inlineTests))
    .toEqual({
      passed: 1,
      failed: 0,
      results: [{ description: 'it greets', passed: true }],
    })

  await expect(examples.nth(2).locator('.preview-error')).toContainText(
    "`tosiQr` from 'tosijs-ui/qr', which this page's bundle doesn't have"
  )
  await expect(examples.nth(3).locator('.preview tosi-rating')).toBeVisible()
  await expect(examples.nth(4).locator('.preview')).toHaveText('function 1')
})
