From https://ui.tosijs.net/doc-site-system/#example-checking

### Example checking

| field           | default | purpose                                                                                                   |
| --------------- | ------- | --------------------------------------------------------------------------------------------------------- |
| `checkExamples` | `true`  | transpile every executable example at build time, and check its names and types; `{ contextKeys: [...] }` extends the resolvable imports, `{ types: false }` leaves the names and types out |
| `checkBoxes`    | `true`  | on a full build, warn where code or an example uses a tosijs box as if it were its value (`if (app.flag)`); examples only while their types are checked |

Every ` ```js ` / ` ```ts ` / ` ```test ` block is compiled during the build, on
every page, so a syntax error or a bad import is caught once rather than when a reader opens
that page. Illustrative code mistakenly fenced as executable is the commonest catch.

**An unresolvable import warns; it does not fail the build.** The block is demoted to
display-only and the build stays green — which matters when you read the next paragraph.

Example imports resolve against the doc-system's example context, which is `tosijs` and
`tosijs-ui` by default. A library that documents **itself** imports its own package name, so
extend the context rather than turning the check off:

```typescript
checkExamples: { contextKeys: ['my-lib'] }   // ADDED to the defaults, not substituted
```

`checkExamples: false` disables it entirely. Worth knowing what that costs: with the guard
off, one adopter published a page teaching its own core contract with a hard `SyntaxError` in
the example, plus ten pages importing a symbol their barrel did not export.

#### Names and types

An example can run on the page and still fail for whoever pastes it into a module: it uses a
variable it never declared, or a name that only your site's bundle has. So a full build
(`bun run build`, not a dev server's rebuild) also runs your project's `tsc` over the examples,
and warns with the file and the line:

```
⚠️  2 mistake(s) in the examples. They may run on the page, and fail for whoever pastes them into a module:

  src/make-sorter.ts:45 (js) Cannot find name 'sortPicker'.
      | sortPicker = select(
  src/qr.ts:37 (js) Module '"tosijs-ui"' has no exported member 'tosiQr'.
      | import { tosiQr } from 'tosijs-ui'
```

Under [`strict`](#strict-builds-strict) they fail the build, and so does a `tsc` that is stopped before
it is done, or takes more than 5 minutes.

- **A `ts` example is checked in full**, as strictly as your `tsconfig.json` says.
- **A `js` example or a `test` is checked for names only**: undeclared ones, and imports that
  aren't exported. JavaScript has no way to say what `querySelector` returned, so its types aren't.
- **A one-line [`@example`](/inline-tests/)** is checked in its own file, if your `tsconfig.json`
  includes that.
- **One that is wrong on purpose** says so as TypeScript does, with `// @ts-expect-error` on the
  line above.
- **A global your pages have**, such as a map library from a `<script>`, is one you declare in a
  `.d.ts` file your `tsconfig.json` includes.
- `checkExamples: { types: false }` turns it off. Without `typescript` in the project the build
  says that nothing was checked.

**A tosijs box used as if it were its value** is a mistake `tsc` can't see: `if (app.flag)` is always
true, because a box is an object. If your project has tosijs 1.12 or newer, a full build looks for
them in the code your `tsconfig.json` includes, and in the examples, those you only show among
them. It says what to write instead:

```
⚠️  1 tosijs box(es) used as if they were values:

  src/app.ts:12 `app.flag` is a box, and a box is always truthy. Test its value: `app.flag.value`
```

It is a warning, under `strict` too, and `checkBoxes: false` turns it off. It can't look with
`typescript` 7, which has no API for it, and says so. [tosijs has the same check for
ESLint](https://tosijs.net/eslint/).

What the root of tosijs-ui leaves out is imported from its part, as in an app:
`import { tosiQr } from 'tosijs-ui/qr'`. On the page that is the copy the page already has: every
component, the icons, the themes, and the doc system. What isn't on it, such as `tosijs-ui/qr-svg` or
`tosijs-ui/codemirror`, is fetched if you have `importResolver` on, and is
an error that says so if you haven't.

With a `bundleEntry` of your own, the page has the parts you give it. For `tosijs-ui/qr`, say:

```typescript
import * as tosijsUi from 'tosijs-ui'
import * as qr from 'tosijs-ui/qr'

Object.assign(globalThis, { xinjsui: { ...tosijsUi, ...qr } })
```
