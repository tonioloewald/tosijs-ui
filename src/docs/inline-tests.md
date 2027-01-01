# Inline tests

<!--{ "parent": "Helper Libraries", "description": "Tests and one-line examples beside the TypeScript they test, private functions included. bun test runs them, and none of it ships." }-->

A test can sit in the same file as the code it tests, where it can reach functions the file
doesn't export. `bun test` runs it, and it adds nothing to what you ship.

```typescript
/**
 * An IBAN in groups of four.
 *
 * @example formatIban('FI5810171000000122') // 'FI58 1017 1000 0001 22'
 */
export function formatIban(text: string): string {
  return groupsOfFour(compact(text))
}

if (import.meta.inlineTest) {
  const { test, expect } = import.meta.inlineTest

  test('spaces and case are ignored', () => {
    expect(compact('fi58 1017')).toBe('FI581017')
  })
}
```

It is ordinary TypeScript, with no plugin and no syntax of its own: `tsc` checks the tests with
the rest of the file.

## Setting it up

Two entries in `bunfig.toml`:

```toml
[define]
"import.meta.inlineTest" = "globalThis.__inlineTest"

[test]
preload = ["tosijs-ui/inline-tests"]
```

And one test file, such as `src/inline.test.ts`, which finds the rest:

```typescript
import { collectInlineTests } from 'tosijs-ui/inline-tests'

await collectInlineTests('src')
```

It takes one folder or a list, and looks in their `.ts` and `.tsx` files. If one of those needs a
page to load, put `"tosijs-ui/test-setup"` (happy-dom) first in `preload`.

If your `tsconfig.json` leaves test files out, it needs the guard's type:
`"types": ["bun", "tosijs-ui/inline-tests"]`.

Inline tests that can't run are a failure, never a silent pass. A missing setting, a guard inside
a function, or a folder with no tests in it all turn `bun test` red, with what to change.

## One-line examples

An `@example` in a doc comment runs as a test when it is on one line and ends in `//` and a
literal: a string, a number, `true`, `null`, or an array or object of those.

```typescript
/** @example cents(1.5) // 150 */
const cents = (euros: number): number => Math.round(euros * 100)
```

It is compared as `toEqual` does, and a promise is awaited first. Editors show the example when you
point at the function, so it documents the function and can't go out of date. It can follow a
sentence: `/** Euros in cents. @example cents(1.5) // 150 */`. Any other `@example` is left alone. A comment isn't something `tsc` checks, but [`buildSite`](/doc-site-system/#names-and-types)
does.

## Fixtures

What the tests of a file share is a `const` inside the guard. `beforeAll`, `beforeEach`,
`afterEach`, `afterAll` and `describe` are there too, and they apply to that file only.

**An import that only the tests use goes inside a test.** At the top of the file it would ship:

```typescript
test('the barcode has a check symbol', async () => {
  const { code128Symbols } = await import('tosijs-ui/barcode-svg')
  expect(code128Symbols('1234').length).toBeGreaterThan(3)
})
```

`bun test` warns about one that makes a bundle of its file bigger, with the size and the line to write
instead. Many cost nothing, and those it leaves alone. It looks at one file at a time, so if
another part of your app loads the module anyway, moving the import saves nothing.

Keep `await` inside the tests, not directly in the guard: there it breaks a bundle that isn't an ES
module.

## Keeping them out of what you ship

A site or library built with [`buildSite`](/doc-site-system/) needs nothing. If you call the
bundler yourself, it takes one line, with `minify` on:

```typescript
await Bun.build({
  entrypoints: ['src/main.ts'],
  minify: true,
  define: { 'import.meta.inlineTest': 'false' },
})
```

On the command line that is `--define import.meta.inlineTest=false --minify`. A build without it
still works, but carries the tests, so check the result:

```typescript
import { shipsInlineTests } from 'tosijs-ui/site'

if (shipsInlineTests(await Bun.file('dist/main.js').text()))
  throw new Error('the bundle has inline tests in it')
```

For a library that `tsc` writes, call `await stripInlineTests('dist')` from `tosijs-ui/site` afterwards.
It cuts the tests out and leaves their lines empty, so comments and source maps stay right. It
returns the places it had to leave, such as a guard inside a function.

If your package publishes its `src/` folder, the tests are in there.

## In a real browser

happy-dom has no layout, so everything there is 0 by 0. A test that measures something is a
`browserTest`:

```typescript
if (import.meta.inlineTest) {
  const { browserTest, expect } = import.meta.inlineTest

  browserTest('a card is as wide as its column', () => {
    const card = document.createElement('div')
    document.body.append(card)
    expect(card.getBoundingClientRect().width).toBeGreaterThan(0)
  })
}
```

`bun test` lists it as skipped. One Playwright test runs them all, in as many browsers as you have
set up:

```typescript
import { test } from '@playwright/test'
import { runBrowserTests } from 'tosijs-ui/inline-tests/browser'

test('inline tests', async ({ page }) => {
  await runBrowserTests(page, 'src')
})
```

It needs no server. The page starts empty, and the tests run one at a time. `expect` there is the
one [live examples](/component/) have, with fewer matchers than Bun's.
