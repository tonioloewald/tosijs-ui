From https://ui.tosijs.net/component/#source-dialects-js-and-ts

## Source dialects: `js` and `ts`

The executable block's fence language picks how the source is compiled before it
runs:

- **`js`** — plain JavaScript, run as-is.
- **`ts`** — TypeScript. The build compiles it, so a reader's page runs JavaScript and loads no
  compiler. One is loaded when somebody starts to edit the example or uses its console: a small one, and
  TypeScript itself for code that it can't take.

Any other language is one that the site brings itself: [Adding a dialect](#adding-a-dialect).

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
