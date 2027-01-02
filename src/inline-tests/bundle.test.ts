import { afterAll, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import * as path from 'path'

const dir = realpathSync(mkdtempSync(path.join(tmpdir(), 'browser-script-')))
afterAll(() => rmSync(dir, { recursive: true }))

const write = (name: string, text: string) => {
  mkdirSync(path.dirname(path.join(dir, name)), { recursive: true })
  writeFileSync(path.join(dir, name), text)
}

test('what a component imports is in the script (1.22.0 re-review)', () => {
  write(
    'node_modules/a-package/package.json',
    '{ "name": "a-package", "version": "1.0.0", "exports": { "./browser": "./browser.js" } }'
  )
  write(
    'node_modules/a-package/browser.js',
    `export const made = () => 'the project’s own'`
  )
  write(
    'src/card.ts',
    [
      `import { made } from 'a-package/browser'`,
      `export const card = () => made()`,
      `if (import.meta.inlineTest) {`,
      `  const { browserTest, expect } = import.meta.inlineTest`,
      `  browserTest('a card', () => expect(card()).toBe(''))`,
      `}`,
    ].join('\n')
  )
  const made = Bun.spawnSync(
    [
      'bun',
      '-e',
      `const { browserTestScript } = await import(${JSON.stringify(path.join(import.meta.dir, 'bundle.ts'))})
       process.stdout.write(await browserTestScript(['src']))`,
    ],
    { cwd: dir }
  )
  if (made.exitCode) throw new Error(made.stderr.toString())
  const script = made.stdout.toString()
  expect(script).toContain('the project’s own')
  // Left out, an import of it is an error as the page loads the script, and no test runs.
  expect(script).not.toMatch(/(?:require|import)\w*\(['"]a-package\/browser/)
}, 30_000)
