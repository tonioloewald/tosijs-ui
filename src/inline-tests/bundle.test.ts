/*
The script a project's `browserTest`s are run by, made in a project that has a tjs-lang and whose own
code imports it. (One that hasn't is in bin/smoke-consumer.ts: this repo has one.)
*/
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

test('what a component imports from tjs-lang is in the script (1.22.0 re-review)', () => {
  write(
    'node_modules/tjs-lang/package.json',
    '{ "name": "tjs-lang", "version": "1.0.0", "exports": { "./browser": "./browser.js" } }'
  )
  write(
    'node_modules/tjs-lang/browser.js',
    `export const tjs = () => 'the project’s compiler'`
  )
  write(
    'src/card.ts',
    [
      `import { tjs } from 'tjs-lang/browser'`,
      `export const card = () => tjs()`,
      `if (import.meta.inlineTest) {`,
      `  const { browserTest, expect } = import.meta.inlineTest`,
      `  browserTest('a card', () => expect(card()).toBe(''))`,
      `  browserTest('one that is not there', () => import('tjs-lang/not-there'))`,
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
  expect(script).toContain('the project’s compiler')
  // Left out, an import of it is an error as the page loads the script, and no test runs.
  expect(script).not.toMatch(/(?:require|import)\w*\(['"]tjs-lang\/browser/)
  // And what can't be found is no reason not to have the rest.
  expect(script).toMatch(/import\(['"]tjs-lang\/not-there/)
}, 30_000)
