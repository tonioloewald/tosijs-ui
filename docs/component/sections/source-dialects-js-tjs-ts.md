From https://ui.tosijs.net/component/#source-dialects-js-tjs-ts

## Source dialects: `js`, `tjs`, `ts`

The executable block's fence language picks how the source is compiled before it
runs:

- **`js`** — plain JavaScript, run as-is.
- **`ts`** — TypeScript. The build compiles it, so a reader's page runs JavaScript and loads no
  compiler. TypeScript itself is loaded when somebody edits the example or uses its console.
- **`tjs`** — [tjs-lang](https://www.npmjs.com/package/tjs-lang) source, lowered to
  JavaScript. **Built in only until 1.23**: after that a site brings it itself, as it would any
  other language. [What to do](/migrating/#1220).

```ts
import { elements } from 'tosijs'

interface Item {
  name: string
  count: number
}

const { ul, li } = elements
const items: Item[] = [
  { name: 'apples', count: 3 },
  { name: 'pears', count: 2 },
]
const line = ({ name, count }: Item): string => `${count} ${name}`

preview.append(ul(...items.map((item) => li(line(item)))))
```
```test
test('a ts example runs what the build compiled', () => {
  const lines = [...preview.querySelectorAll('li')].map((li) => li.textContent)
  expect(lines).toEqual(['3 apples', '2 pears'])
})
```

A `tjs` block — note the type annotation (which a plain `js` block couldn't run)
and the inline `test '…' { … }` unit test. Open the code panel: the source tab
is labeled **tjs**, with read-only **JS** (the compiled output) and **tjs tests**
(the inline-test results) tabs, alongside the **DOM tests** tab.

```tjs
import { div } from 'tosijs'.elements

function badge(label: string, n: number) {
  return `${label}: ${n}`
}

test 'badge formats label and number' {
  expect(badge('count', 42)).toBe('count: 42')
}

preview.append(div({ class: 'badge' }, badge('count', 42)))
```
```test
test('tjs example transpiled and ran', () => {
  const badge = preview.querySelector('.badge')
  expect(badge).not.toBe(null)
  expect(badge.textContent).toBe('count: 42')
})
```

The inline test above is tjs's native `test '…' { … }` syntax. In a *TypeScript*
example the equivalent is written inside a comment (so it survives `tsc`) — but
that comment form can't appear inside a doc comment like this one, since the
test's own closing delimiter would end the doc comment.
