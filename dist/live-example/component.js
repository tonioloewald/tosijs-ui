/*#
# example

`<tosi-example>` makes it easy to insert interactive code examples in a web page. It
started life as a super lightweight, easier-to-embed implementation of
[b8rjs's fiddle component](https://b8rjs.com)—which I dearly missed—but now the student
is, by far, the master. And it's still super lightweight.

*You're probably looking at it right now.*

```js
// this code executes in an async function body
// it has preview (the preview div) as a local variable, and imports what else it uses
import { elements } from 'tosijs'
const { div } = elements
preview.append(div({class: 'example'}, 'fiddle de dee!'))
preview.append('Try editing some code and hitting refresh…')
```
```html
<h2>Example</h2>
```
```css
.preview {
  padding: 0 var(--spacing);
}

.example {
  animation: throb ease-in-out 1s infinite alternate;
}

@keyframes throb {
  from { color: blue }
  to { color: red }
}
```

## How examples run: one shared page (read this)

By default every example on a page runs **inline — in the page's own document and
JavaScript realm**, not in a sandbox. Each example gets its own `preview` element
(and its `css` is scoped to that preview), but they all share the one `tosijs`
module, so **`tosi()` state singletons are shared across every example on the page**.

This is a deliberate choice, and it buys two things:

1. It's a live demonstration of how clean tosi's isolation is — many independent
   components mount into one page and coexist without stepping on each other's DOM.
2. You can drive any demo from the console (or from another example) through the same
   global singleton — the state is right there, not walled off in a frame.

The trade-off is the gotcha to know about: **examples can see and clobber each
other's state.** Two examples that both do `tosi({ app: … })` bind to the *same*
`app` singleton (the tosi registry is keyed by the top-level name), so one overwrites
the other — and you get "impossible" bugs where an example misbehaves only when some
*other* example happens to be on the same page. Worth it, but plan for it:

- **Namespace your state.** Give each example a unique top-level key
  (`tosi({ ratingDemo: … })`, not a generic `tosi({ app: … })`).
- Prefer local variables and `preview`-scoped DOM over shared singletons when a demo
  doesn't need to be globally reachable.
- In `test` blocks, assert with **counts / deltas**, not presence/absence — other
  examples may have left their elements in the DOM.

For real isolation of the **DOM and CSS**, add the `iframe` attribute (below). Note
it does **not** isolate tosijs *state*: the `tosijs`/`tosijs-ui` handed to an iframe
example are still the host page's module instances, so `tosi()` singletons stay
shared. Namespacing is the fix for state; `iframe` is the fix for DOM/CSS bleed.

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

## The console

Each example has a **Console** tab beside its code (open the code panel with the `<>` button).
It shows what the example logged, and it is a REPL: type an expression and press Enter to
evaluate it in the example's scope, as in the browser's console. On a phone, where browsers
have no console at all, this is the console.

Each example gets its own `console`, injected the way `preview` is, so its output is never mixed
with another example's. Everything still reaches the browser's console too.

```js
const words = ['tosijs', 'signal', 'xinjs']
console.log('words:', words)
for (const word of words) console.log(word, word.length)
console.warn('xinjs is the old name')
preview.textContent = `${words.length} words logged`
```
```test
test('the console holds what the example logged', () => {
  const example = preview.closest('tosi-example')
  const lines = example.consoleOutput
  expect(lines.length).toBe(5)
  expect(lines[1].text).toBe('tosijs 6')
  expect(lines[4].level).toBe('warn')
})
test('and evaluates in its scope', async () => {
  const example = preview.closest('tosi-example')
  expect(await example.consoleEval('preview.textContent')).toBe('3 words logged')
  expect(await example.consoleEval('words.length')).toBe(3) // its own variables
})
```

An example that only logs still shows something. When a run finishes with nothing rendered
into its `preview`, the lines it logged appear where the preview would be:

```js
const total = [1, 2, 3].reduce((sum, n) => sum + n, 0)
console.log('1 + 2 + 3 =', total)
```

That is the same output as the Console tab, placed where a reader will see it without
opening the code panel. It steps aside as soon as the example renders anything, and it is
drawn in an element of its own, so `preview` stays empty for your code and tests. Turning the
console off (below) turns this off too. It applies to inline examples; an `:iframe`
example's output stays in its Console tab.

- It shows `log`, `info`, `warn`, `error`, `debug`, `dir` and `table`, plus the error that
  stopped the example, if one did. Strings print as written, data as JSON, errors as
  `Name: message`.
- **The REPL** runs inside the example's own scope: its top-level variables and functions,
  `preview`, its `console`, and the page's modules (`import { tosi } from 'tosijs'` works).
  Input gives its value, as in a browser console (`const n = 2; n * 21` shows 42), and
  `await` works. Enter evaluates and Shift+Enter adds a line; ↑ and ↓ step through what you've
  entered.
- **`$` and `$$`**, as in a browser console: `$('.thing')` is the first match and `$$('.thing')`
  an array of all of them, **within this example's preview** (`document.querySelector` still
  reaches the page). An example that declares its own `$`, or a page with jQuery, keeps it.
- In an `:iframe` example the REPL runs inside the iframe, as the example does: `window` and
  `document` are the iframe's.
- **Completion:** as you type a name, or after a dot, a list of suggestions appears above the
  prompt: the value's properties after a dot (prototype chain included), or what's in scope.
  Tap one, or use ↓/↑ and Enter; Tab takes the highlighted one (or the first), Escape closes it.
  Matching ignores case (a phone capitalises the first letter), and the example's own names
  come first.
- Your first input re-runs the example once, to give the REPL its scope (it costs nothing
  until you use it). Two differences from devtools: a `const` or `let` you declare lives only
  for that one input (use `var`, or one input, to keep a value), and input that uses `await`
  in statements, rather than as one expression, shows `undefined`.
- A re-run starts a clean console, and a log arriving late from the previous run (a timer it
  left behind) is not shown.
- It keeps 500 lines, then counts what it drops; devtools keeps everything.
- Turn it off for one example with the fence option `{"console": false}`, for a site with
  `exampleConsole: false` in its config, or for a page with `setExampleConsole(false)` from
  `tosijs-ui/live-example`.
- A `run` dialect gets the same console as `context.console`, so a VM can forward its output
  to it.
- **The REPL speaks the example's language.** A line you type goes through the same dialect
  transform as the example's code, with the same fence options, so in a `ts` example it may have
  types. A line the dialect rejects shows the dialect's error; it is not retried as JavaScript. A
  `run` dialect has no transform, so its lines are JavaScript.
  A transform may put setup statements in front of your line. When it returns that setup apart
  from the line (`prelude` and `body`, below), a line shows its own value, as in a browser
  console: a declaration shows `undefined` and an `await` line shows what it resolved to. An input
  the dialect changed then has a small **JS** button that shows the JavaScript the line became.
  Otherwise a line that is only a declaration shows a value left over from the setup, a line that
  needs both the setup and `await` shows `undefined`, and there is no JS button.

## Opening with the code showing

An example normally opens as its preview, and the `<>` button opens the code full-screen.
A page that is teaching wants the code and its effect in view together, in the page. Ask for
that with a fence option on the example's source block, written after the language:
`{"view": "code"}` puts the preview beside the code, and `{"view": "console"}` puts the
console beside the code, where the preview would be.

`"code"` is for "edit this and watch it change":

```js {"view": "code"}
import { elements } from 'tosijs'

const { button } = elements
let clicks = 0
preview.append(
  button('clicked 0 times', {
    onClick(event) {
      event.target.textContent = `clicked ${++clicks} times`
    },
  })
)
```
```test
test('the button starts at zero', () => {
  expect(preview.querySelector('button').textContent).toBe('clicked 0 times')
})
```

That example has a `test` block, and its result is the line under the preview. In an inline
view the tests are part of the lesson, so:

- **The result is on show.** One line under the preview (or the console) gives the count when
  everything passes and the first failure, in red, when something does not. It covers both the
  `test` block and any tests in the example's own source, and clicking it opens the tab with the
  detail. Change the expected text in the **DOM tests** tab to see it go red.
- **The tests always run**, on every site, whatever the page's tests switch says. Elsewhere
  that switch is off by default away from localhost; here the result is the reader's feedback.
- **Empty tabs are hidden.** A tab for `html`, `css` or `DOM tests` appears only when the
  example has that block, so an example that is one block of code shows one source tab. The
  full-screen code view (the `<>` button) still shows them all, which is where you add one.

`"console"` is for "type a line, see the answer", where the point is a value and not a
rendering. Try `total * 2` at the prompt:

```js {"view": "console"}
const total = [1, 2, 3].reduce((sum, n) => sum + n, 0)
console.log('total is', total)
```

- The editor is built when the example nears the viewport, so a long chapter of these costs
  what the reader scrolls past, not twenty editors at load.
- In a narrow column the two panes stack, and the example is twice its usual height.
- Closing the code (the `×` in the tab bar) returns the example to its preview, and puts the
  console back among the tabs.
- From code, `example.showInline('code' | 'console')` does the same thing.
- The code panel's tab bar carries the example's controls: **refresh** (editing does not
  re-run an example; this does, as do ⌘S and ⌘R), maximize, and the editor in a new window.
  There is no toolbar column beside the preview, so the preview and its code touch.
- The JavaScript of a `ts` example, or of one in a dialect of your own, is the read-only **JS** tab beside its
  source, in every view.
- In an ePub or in print an example is its code listing; the view option changes nothing
  there.

### A default view for a site or a page

A book whose small examples should all show their code says so once, not on every fence.
`exampleView: 'code'` in the site config sets it for every example, and `"exampleView": "code"`
in a page's metadata (or `exampleView: code` in its frontmatter) for one page. The nearest
setting wins: a fence's `view`, then the page's, then the site's. `"preview"` at any level opts
out of the one above it, so a big example on a code-first page takes `{"view": "preview"}`.

## Adding a dialect

`js` and `ts` are the built-in entries of a **dialect registry**, and a site can add
its own with `registerDialect` from `tosijs-ui/live-example`. A fence in a registered
language then becomes a live example like any other: it groups with `html`, `css` and
`test` blocks, honours `:static` and the site's example policy, and saves back to source.

A dialect gives exactly one of:

- **`transform(source, options)`** — returns `{ code }`, JavaScript the example then runs
  exactly as it runs a `js` block. Imports from the page's modules are already rewritten.
  Return `testRunner` beside `code` if your language has tests in its source: an expression that is
  evaluated after `code`, in its scope, and gives their results or a promise of them (the type is
  `InlineTestResults`). It has our `expect`, and brings anything else that it needs itself. They are
  shown in an **inline tests** tab and counted with the example's `test` block.
  Return `prelude` and `body` (both) if it can split `code` into its
  runtime setup and what the source became: the console needs that to show a line's own
  value, and shows `body` as the JavaScript for the line.
- **`run(source, context)`** — executes the source itself (a VM, a fuel budget, whatever
  capabilities your registration closes over). `context` carries the example's `preview`
  element, its `options`, the page's `context` modules, an `AbortSignal` that fires when the
  example re-runs, and `report(value)`. A non-`undefined` return value is reported too: it is
  shown below the preview. While a run is pending a spinner shows over the example (after a
  quarter-second, so a fast run never flashes it); a re-run replaces it. If your language treats
  errors as values (AJS does), a run that ENDS in one is a successful run: `report()` it, and
  throw only for a broken example.

A `ts` example, or one in a dialect of your own that you `transform`, may be written as a module:
`export` is removed before it runs (an example runs as a function body, where `export` is a syntax
error).

Optional `label` names the source tab and `editorMode` picks the code editor's language.
Optional `docs(source, options)` returns markdown for a **Docs** tab beside the code: the
place for documentation generated from the source. It
is called only when someone opens the code panel, and again as they edit.
Replacing a built-in is allowed: `registerDialect('ts', { transform })` runs `ts` examples
through a compiler of your own.

Register in your site's bundle entry, **before the doc system starts**: examples take their
dialect when they are created, and until then a fence in the new language is plain code.

```js:static
import { registerDialect } from 'tosijs-ui/live-example'

registerDialect('ajs', {
  label: 'AJS',
  run: async (source, { options, signal }) => myVm.run(source, { ...options, signal }),
})
```

**Options.** Any fence can carry a JSON object after its language —
`` ```ajs {"fuel": 1000} `` — which arrives as the dialect's `options`. Malformed JSON is
reported in the console with the example it belongs to, rather than silently ignored.
(CommonMark unescapes backslashes in a fence's info string, so avoid `\"` inside values.)

**On a `tosijs-ui/site` site, also list your dialects in the site config:**
`dialects: ['ajs']`, and any built-in you replace (`dialects: ['ajs', 'ts']`). The build runs
where your page's registrations don't, so this is how it learns them:

- the build-time highlighter leaves those fences alone, even when the name is also a grammar;
- a replaced built-in isn't checked or compiled by the build;
- on the page, a declared dialect that nothing registered is reported in the console by name.

Here a tiny `run` dialect is registered and an example is created in it. The example in the
`reverse` dialect is the one INSIDE this example's preview, so it has its own toolbar: open
its code with its `<>` button (not this example's) to see its **Docs** tab beside its source.

```js
import { registerDialect, liveExample } from 'tosijs-ui/live-example'

registerDialect('reverse', {
  label: 'Reverse',
  run: (source, { options }) =>
    (options.shout ? source.toUpperCase() : source).split('').reverse().join(''),
  docs: (source) => `## reverse\n\nReverses its source, so \`${source}\` becomes its mirror image.`,
})

const example = liveExample()
example.dialect = 'reverse'
example.options = { shout: true }
example.js = 'stressed'
preview.append(example)
await example.whenHydrated
await example.refresh()
```
```test
test('a run dialect runs its source and reports the result', () => {
  const results = [...preview.querySelectorAll('.dialect-result')]
  expect(results.length).toBe(1)
  expect(results[0].textContent).toBe('DESSERTS')
})
test('its docs appear in a Docs tab once the code panel is open', async () => {
  const example = preview.querySelector('tosi-example')
  example.showCode()
  // showCode() goes full-screen: close it again whatever happens, or (on localhost, where
  // tests run on the page itself) the reader is left with a full-screen nested example
  const close = () => example.closeCode()
  const docs = await new Promise((resolve) => {
    const started = Date.now()
    const check = () => {
      const found = example.querySelector('.example-docs')
      if (found?.textContent.includes('mirror image')) resolve(found)
      else if (Date.now() - started > 5000) resolve(null)
      else setTimeout(check, 50)
    }
    check()
  })
  close()
  expect(docs).not.toBe(null)
  expect(docs.getAttribute('name')).toBe('Docs')
  expect(docs.textContent).toContain('stressed')
})
```

## Importing an npm package

An example can import what the page has: `tosijs`, `tosijs-ui` and its parts, and whatever else the
site puts in the page's context. With `importResolver: true` in the site config it can import any
other package from npm too, which the browser fetches from a CDN:

```js:static
import confetti from 'canvas-confetti'
import { nanoid } from 'nanoid@5'

preview.append(nanoid())
confetti()
```

- A name can have a version or a path: `three@0.170`, `date-fns/format`. With no version you get the newest
  on the day somebody reads the page, and it runs in your page, so name one.
- They come from jsDelivr, and `react` and `react-dom` from esm.sh, which gives them one copy of React. A
  package that uses React brings a copy of its own unless you import it from there too: `esmsh/…`.
  Say otherwise for a site (`importResolver: { defaultCdn: 'esmsh' }`), or for one
  import, by putting the CDN's name first: `esmsh/preact`, `jsdelivr/…`, `unpkg/…`, `github/…`.
- The build checks that an example parses, and doesn't fetch what it imports.

## Execution modes

An example runs in one of three modes. Signal the mode on a code fence with
`` ```<lang>:<mode> `` — `` ```js:iframe ``, `` ```css:ide `` — on **any** block in the
group; the first mode in the group wins (contradictory modes across a group are an
authoring error: they log to the console and the first is used). Or set the `mode`
attribute directly.

- **`inline`** (default) — runs in the page, against the **library you're building**
  (your in-page working copy). [npm imports](#importing-an-npm-package) work beside it. Shares the page's DOM, CSS, and `tosi()` state.
- **`iframe`** — same working-copy library, but the preview gets its own document, CSS
  scope, and custom-element registry, so a demo's styles can't leak into (or be leaked
  on by) the rest of the page. It isolates **DOM and CSS, not state** — the injected
  `tosijs`/`tosijs-ui` are the host's own instances, so `tosi()` singletons stay shared;
  namespace your state to keep examples from stomping each other. (The boolean `iframe`
  attribute is a back-compat alias for `mode="iframe"`.)
- **`ide`** — reserved for a fully sandboxed mode (published dependencies in an isolated
  realm). **Today it runs exactly like `iframe`**, so don't choose it for isolation it does
  not yet provide.

*Fully-isolated examples (a separate module realm, so even `tosi()` state and
imported dependencies are sandboxed) are a possible future option. For **actual
examples** the shared-page default is usually the nicer behavior: it shows off tosi's
isolation and lets you poke demos through the live global state.*

## Test Blocks

Add \`\`\``test` code blocks to write inline tests that run against the preview:

```html
<button class="demo-btn">Click me</button>
```
```js
preview.querySelector('.demo-btn').onclick = () => {
  preview.querySelector('.demo-btn').textContent = 'Clicked!'
}
```
```test
test('button exists', () => {
  const btn = preview.querySelector('.demo-btn')
  expect(btn).toBeDefined()
  expect(btn.textContent).toBe('Click me')
})

test('slow test shows running state', async () => {
  await waitMs(500)
  expect(true).toBe(true)
})
```

Tests have access to:
- `preview` - the DOM element containing the rendered HTML
- `expect(value)` - Jest-like assertions (.toBe, .toEqual, .toBeTruthy, etc.)
- `test(name, fn)` - define a test case (can be async)
- `describe(name, fn)` - group tests
- `waitMs(ms)` - wait for a specified number of milliseconds
- `waitFor(selector, timeout?)` - wait for an element to appear (default 1s timeout)
- All context libraries (tosijs, tosijs-ui, etc.)

Don't call `history.back()` in a test: the frame it runs in shares the page's history, so it takes
the reader back.

### Tests run CONCURRENTLY — one `test()` per flow

Each `test()` body is invoked **as it is registered**, and async bodies are gathered with
`Promise.all`. So test 2's synchronous body runs while test 1 is sitting at its first
`await`, and tests in *other examples on the same page* overlap too.

This matters because splitting one flow across two `test()` blocks that share state is a
**latent race that can pass for months**. It passes whenever the first block's `await`
resolves on the next microtask with nothing pending, and fails the day some unrelated
activity makes that await wait out a real settling round — one that now includes the second
block's mutation. Nothing about the code changed; the timing did.

So: **steps that depend on each other belong in a single `test()`.**

```typescript
// WRONG — two blocks sharing state; they interleave
test('it hydrates', async () => { await updates(); expect(input.value).toBe('a') })
test('it responds to input', async () => { input.value = 'b'; await updates() })

// RIGHT — one flow, one test
test('it hydrates, then responds to input', async () => {
  await updates()
  expect(input.value).toBe('a')
  input.value = 'b'
  await updates()
  expect(state.value).toBe('b')
})
```

Two consequences worth knowing. Assertions about **counts** should be deltas rather than
absolutes, since another example may be adding elements while you look. And a test that
leaves global state behind can perturb a concurrent one — clean up inside the test that made
the mess.

### Async Tests

Tests can be async functions. Use `waitMs` for simple delays and `waitFor` to wait
for dynamically created elements:

```html
<button class="async-btn">Load Data</button>
<div class="result"></div>
```
```js
preview.querySelector('.async-btn').onclick = () => {
  setTimeout(() => {
    preview.querySelector('.result').innerHTML = '<span class="data">Loaded!</span>'
  }, 100)
}
// Auto-click to trigger the async behavior
preview.querySelector('.async-btn').click()
```
```test
test('waitFor finds dynamically created element', async () => {
  const data = await waitFor('.data')
  expect(data.textContent).toBe('Loaded!')
})

test('waitMs delays execution', async () => {
  const start = Date.now()
  await waitMs(50)
  expect(Date.now() - start).toBeGreaterThan(40)
})
```

### A test-only example shows its results

A ` ```test ` fence with nothing beside it has no preview to render. Rather than an empty box
— which reads as a broken example and hides the one thing the block is there to show — the
results become the example's body:

```test
test('a test-only example renders its own results', () => {
  expect(1 + 1).toBe(2)
})

test('…including several of them', () => {
  expect('tosijs-ui'.length).toBeGreaterThan(3)
})
```

Useful for documenting a pure function, an invariant, or a behaviour that has no visual
output. The example above is a real one — it runs on every build of this page.

## `context`

A `<tosi-example>` is given a `context` object which is the set of values available
in the javascript's execution context. The context always includes `preview`.

```
import * as tosijs from 'tosijs'
import * as tosijsui from 'tosijs-ui'

context = {
  tosijs,
  'tosijs-ui': tosijsui
}
```
*/
/*{ "parent": "Components", "headTitle": "<tosi-example> live code examples — tosijs-ui", "description": "<tosi-example> turns code blocks into live, editable examples with a preview, a console and inline tests, in JavaScript, TypeScript, HTML or CSS." }*/
import { elements, StyleSheet, tosi, vars, varDefault, withAttributes, } from 'tosijs';
import { codeEditor, CodeEditor } from '../code-editor.js';
import { tosiTabs } from '../tab-selector.js';
import { icons } from '../icons.js';
import { tosiAffix } from '../affix.js';
import { tosiSplitter } from '../splitter.js';
import { copyClickedLink } from '../doc-system/copy-link.js';
import { postNotification } from '../notifications.js';
import { popMenu } from '../menu.js';
import { prefersReducedMotion } from '../reduced-motion.js';
import { popFloat } from '../pop-float.js';
import { createExampleConsole, exampleConsoleEnabled, formatConsoleArgs, formatConsoleValue, } from './example-console.js';
import { dialectDocs, dialectTransform, getDialect, isBuiltInDialect, showDialectResult, } from './dialects.js';
import { loadTransform, prepareTransform, rewriteImports, contextVarName, contextParamNames, AsyncFunction, } from './code-transform.js';
import { STORAGE_KEY, createRemoteKey, RemoteSyncManager, openEditorWindow, randomId, } from './remote-sync.js';
import { executeInline, executeInIframe } from './execution.js';
import { insertExamples, examplePolicy, siteExampleTabs, siteExampleView, } from './insert-examples.js';
import { exampleHooks, sanitizeExampleHtml } from './example-hooks.js';
import { EXAMPLE_TABS, exampleTabsProblem, isExampleView, } from '../doc-system/example-policy.js';
import { rewriteExampleBlocksDetailed } from './save-to-source.js';
import { mayHaveSingleSourceDirective } from '../doc-system/book-target.js';
import { exampleEditKey, saveExampleEdit, loadExampleEdit, clearExampleEdit, hasExampleEdit, sourceFingerprint, } from './example-store.js';
import { liveExampleStyleSpec } from './styles.js';
import { expect, runTests } from './test-harness.js';
import { hasSourceEndpoint, sourceAccess, sourceWritable, LAN_REFUSAL_ADVICE, } from './source-access.js';
import { servedForDevelopment } from './dev-served.js';
import { storageGet, storageSet } from '../safe-storage.js';
const { a: anchor, div, tosiSlot, style, button, pre, span, label, input, textarea, } = elements;
/** Every string property name reachable from a value, prototype chain included. */
function propertyNamesOf(value) {
    if (value === null || value === undefined)
        return [];
    const names = [];
    for (let object = Object(value); object; object = Object.getPrototypeOf(object)) {
        try {
            names.push(...Object.getOwnPropertyNames(object));
        }
        catch {
            break; // a hostile proxy; what we have is enough
        }
    }
    return names.filter((name) => /^[A-Za-z_$][\w$]*$/.test(name));
}
/*
Names an example's source declares at any depth (good enough for completion, which only
offers candidates): `const`/`let`/`var`/`function`/`class` names, destructured names, and the
names an `import { a, b as c }` binds.
*/
function declaredNames(source) {
    const names = [];
    for (const m of source.matchAll(/(?:^|[^\w$.])(?:const|let|var|function\*?|class)\s+([A-Za-z_$][\w$]*)/g))
        names.push(m[1]);
    for (const m of source.matchAll(/(?:const|let|var|import)\s*\{([^}]*)\}/g))
        for (const part of m[1].split(',')) {
            const name = part
                .split(/\s+as\s+|:/)
                .pop()
                ?.trim()
                .split(/\s|=/)[0];
            if (name && /^[A-Za-z_$][\w$]*$/.test(name))
                names.push(name);
        }
    return names;
}
/*
The REPL's completion list floats in <body> (so the code panel can't clip it), outside the
example's style sheet, so its styles are a global sheet injected on first use. The variables
are the menu's, so a theme that restyles menus restyles this too.
*/
let completionStylesInjected = false;
function ensureCompletionStyles() {
    if (completionStylesInjected)
        return;
    completionStylesInjected = true;
    StyleSheet('tosi-example-completions', {
        '.tosi-example-completions': {
            overflow: 'hidden auto',
            overscrollBehavior: 'contain',
            maxHeight: `min(40vh, calc(${vars.maxHeight} - 8px))`,
            minWidth: '12em',
            borderRadius: vars.spacing50,
            background: varDefault.menuBg('#fafafa'),
            boxShadow: varDefault.menuShadow(`${vars.spacing13} ${vars.spacing50} ${vars.spacing} #0004`),
            fontFamily: 'var(--mono-font, monospace)',
            fontSize: '13px',
        },
        '.tosi-example-completions [role="option"]': {
            // a touch-sized row: these are meant to be tapped
            minHeight: varDefault.touchSize('44px'),
            display: 'flex',
            alignItems: 'center',
            padding: `0 ${vars.spacing}`,
            color: varDefault.menuItemColor('#222'),
            cursor: 'default',
        },
        '@media (hover: hover)': {
            '.tosi-example-completions [role="option"]:hover': {
                background: varDefault.menuItemHoverBg('#eee'),
            },
        },
        '.tosi-example-completions [role="option"][aria-selected="true"]': {
            background: varDefault.menuItemActiveBg('#aaa'),
        },
    });
}
// Test mode: controlled by localStorage, defaults to enabled where the dev server served the page
const TESTS_ENABLED_KEY = 'tosijs-ui-tests-enabled';
const isLocalhost = typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1');
function getStoredTestsEnabled() {
    // Read at import, so it must not throw: blocked storage stopped the doc site hydrating (#4351).
    const stored = storageGet(TESTS_ENABLED_KEY);
    if (stored !== null) {
        return stored === 'true';
    }
    // Default: on where a developer is looking (localhost, or the dev server via the tunnel)
    return servedForDevelopment();
}
// Test manager - observable state for test mode
export const { testManager } = tosi({
    testManager: {
        enabled: getStoredTestsEnabled(),
    },
});
// Set CSS variable on body for test visibility (CSS vars pierce shadow DOM)
function updateTestsEnabledClass() {
    document.body.classList.toggle('tests-enabled', testManager.enabled.value);
    document.body.style.setProperty('--tests-enabled', testManager.enabled.value ? '1' : '0');
}
if (typeof document !== 'undefined') {
    // Set initial state when DOM is ready
    if (document.body) {
        updateTestsEnabledClass();
    }
    else {
        document.addEventListener('DOMContentLoaded', updateTestsEnabledClass);
    }
}
/** Enable test mode (runs tests and shows indicators) */
export function enableTests() {
    storageSet(TESTS_ENABLED_KEY, 'true');
    testManager.enabled.value = true;
    updateTestsEnabledClass();
    // Re-run tests on all existing examples
    document.querySelectorAll('tosi-example').forEach((el) => {
        ;
        el.refresh();
    });
}
/**
 * How many examples on this page carry tests — regardless of whether tests are ENABLED.
 *
 * "Off" and "none exist" rendered identically: the widget is hidden when tests are
 * disabled, and they are disabled by default anywhere but localhost, so a page with
 * failing tests looked exactly like a page with no tests (tosijs-ui#113). That bites
 * hardest down the sanctioned remote-viewing path — `tosijs-tunnel` necessarily serves
 * from a non-localhost hostname — where a maintainer read a clean page as "the failure is
 * localhost-specific" and lost the thread.
 *
 * The `localStorage` override always existed, but you had to know the key, which means you
 * had to already suspect there was something to see. This is the number that lets the UI
 * say a runner exists here without turning it on.
 */
export function pageTestCount() {
    if (typeof document === 'undefined')
        return 0;
    return Array.from(document.querySelectorAll('tosi-example')).filter((el) => !!el.test).length;
}
/** Disable test mode */
export function disableTests() {
    storageSet(TESTS_ENABLED_KEY, 'false');
    testManager.enabled.value = false;
    updateTestsEnabledClass();
}
export class LiveExample extends withAttributes({
    persistToDom: false,
    iframe: false,
    // Execution mode: 'inline' (default — runs in the page against your working
    // library), 'iframe' (DOM/CSS isolation, still your working library), or 'ide'
    // (fully sandboxed, real published deps — the standalone-app mode). Set from a
    // `<lang>:<mode>` fence by insert-examples; `iframe` boolean is a back-compat alias.
    mode: '',
    // Where this example can be linked to. The doc browser sets it; with one, the toolbar and
    // the example menu offer "copy link".
    permalink: '',
}) {
    static preferredTagName = 'tosi-example';
    static lightStyleSpec = liveExampleStyleSpec;
    /** Resolved execution mode — `mode` attribute wins; `iframe` boolean is the alias. */
    get effectiveMode() {
        const m = this.mode;
        if (m === 'iframe' || m === 'ide' || m === 'inline')
            return m;
        if (m)
            console.warn(`<tosi-example>: unknown mode "${m}" — running inline`);
        // STRICT boolean: only an explicit `true` means iframe. `iframe` is a
        // presence-only boolean attribute aliasing mode; a loose `this.iframe ?` would
        // treat a stray non-boolean value ('', 'false', an attribute string) as truthy
        // and silently force EVERY example into an iframe. Default is inline.
        return this.iframe === true ? 'iframe' : 'inline';
    }
    prefix = 'lx';
    storageKey = STORAGE_KEY;
    context = {};
    uuid = randomId();
    remoteId = '';
    remoteSync;
    undoInterval;
    testResults;
    pendingValues = {};
    pendingShowDefaultTab = false;
    beforeUnloadHandler;
    // The code-editor panel (the 4 <tosi-code> editors + toolbar) is built LAZILY on
    // first showCode, NOT in content() — so a reader who never opens a panel never
    // pulls the CodeMirror chunk. Until then, values live in `pendingValues` (the same
    // cache used pre-hydration) and the preview runs from them. See
    // self-contained-examples-plan.md slice 3.
    editorsBuilt = false;
    static insertExamples(element, context = {}, sourceFile) {
        insertExamples(element, context, liveExample, LiveExample.tagName, sourceFile);
    }
    get activeTab() {
        if (!this.editorsBuilt)
            return undefined;
        const { editors } = this.parts;
        return [...editors.children].find((elt) => elt.getAttribute('hidden') === null);
    }
    // Hydration state is the base class's `this.hydrated`, as of tosijs 1.6.9. This file
    // used to hand-roll it as `try { return this.parts.js !== undefined } catch { false }`
    // — the one probe you must never write, since reading `parts` before hydration bound
    // the proxy to the light-DOM element permanently (it survived only by accident of
    // being light-DOM, where the root never flips). 1.6.9 invalidates the proxy at hydrate
    // and exposes `hydrated`/`whenHydrated`, so the hand-roll is gone. (tosijs#13.)
    getEditorValue(which) {
        // Until the editors are built (a reader who never opens a panel, or pre-
        // hydration) the string cache is the source of truth.
        if (!this.editorsBuilt)
            return this.pendingValues[which] ?? '';
        return this.parts[which].value;
    }
    setEditorValue(which, code) {
        if (!this.editorsBuilt) {
            this.pendingValues[which] = code;
            return;
        }
        const editor = this.parts[which];
        editor.value = code;
    }
    flushPendingValues() {
        for (const [which, code] of Object.entries(this.pendingValues)) {
            const editor = this.parts[which];
            if (editor)
                editor.value = code;
        }
        this.pendingValues = {};
        if (this.pendingShowDefaultTab) {
            this.pendingShowDefaultTab = false;
            this.showDefaultTab();
        }
    }
    get css() {
        return this.getEditorValue('css');
    }
    set css(code) {
        this.setEditorValue('css', code);
    }
    get html() {
        return this.getEditorValue('html');
    }
    set html(code) {
        this.setEditorValue('html', code);
    }
    get js() {
        return this.getEditorValue('js');
    }
    set js(code) {
        this.setEditorValue('js', code);
    }
    get test() {
        return this.getEditorValue('test');
    }
    set test(code) {
        this.setEditorValue('test', code);
    }
    get remoteKey() {
        return createRemoteKey(this.prefix, this.uuid, this.remoteId);
    }
    // The source block's dialect: `js`, `ts`, or any name a site registered with
    // `registerDialect` (dialects.ts). Set by insert-examples from the fenced-block language;
    // persisted as an attribute so it survives a re-render. `js` is the default and keeps the
    // original pass-through behavior.
    get dialect() {
        return this.getAttribute('data-dialect') || 'js';
    }
    set dialect(value) {
        this.setAttribute('data-dialect', value);
    }
    // The fence's JSON options (```ts {"view": "code"}), handed to the dialect's `transform`
    // or `run` (#184). Set by insert-examples; an attribute, like `dialect`, so it survives a
    // re-render. Malformed JSON never reaches here — the fence parser reports it.
    get options() {
        const raw = this.getAttribute('data-options');
        if (!raw)
            return {};
        try {
            return JSON.parse(raw);
        }
        catch {
            return {};
        }
    }
    set options(value) {
        if (Object.keys(value).length === 0)
            this.removeAttribute('data-options');
        else
            this.setAttribute('data-options', JSON.stringify(value));
    }
    // Stops a `run` dialect's previous run when the example re-runs or leaves the page.
    runAbort;
    /**
     * How long a compile, or a `run` dialect's run, must take before the spinner appears, in ms. A
     * faster one never shows it, so a quick example doesn't flash.
     */
    static runningDelayMs = 250;
    /*
    A slow run (a network call, an LLM) is an empty box until it resolves, which reads as broken
    (tjs-lang, #184), and an edit that waits for its compiler looked as if nothing had happened
    (#6466). So show a spinner, until what this returns is called or a newer run takes over.
    */
    showRunningSoon(run) {
        const soon = setTimeout(() => {
            if (run.signal.aborted || !this.hydrated)
                return;
            const running = this.parts.running;
            running.classList.toggle('still', prefersReducedMotion());
            running.hidden = false;
        }, LiveExample.runningDelayMs);
        return () => {
            clearTimeout(soon);
            // only if no newer run has taken over the spinner
            if (this.runAbort === run && this.hydrated)
                this.parts.running.hidden = true;
        };
    }
    // Somebody is in the code or the console, so what they write will want compiling.
    prepareToCompile = () => {
        if (isBuiltInDialect(this.dialect))
            prepareTransform(this.dialect.toLowerCase());
    };
    // ── The Console tab ─────────────────────────────────────────────────────────
    // What the current run logged, kept whether or not the code panel is open (the tab renders
    // it when built), and a REPL evaluated in the example's scope. Lines are capped: an example
    // that logs in a loop must not grow the page without bound. Past the cap one line counts
    // what was dropped; devtools still has them all.
    static CONSOLE_LINES = 500;
    consoleBuffer = [];
    consoleDroppedCount = 0;
    consoleView;
    consoleLinesEl;
    consoleInputEl;
    consoleHistory = [];
    consoleHistoryIndex = 0;
    consoleScrollQueued = false;
    // the REPL's completion list (see updateCompletions); it floats in <body>, above the prompt
    static completionLists = 0;
    completionListId = `tosi-example-completions-${++LiveExample.completionLists}`;
    completionList = div({
        id: this.completionListId,
        role: 'listbox',
        class: 'tosi-example-completions',
        // keep focus (and a phone's keyboard) in the field when a suggestion is tapped
        onMousedown: (event) => event.preventDefault(),
        onClick: (event) => {
            const option = event.target.closest('[role="option"]');
            if (option)
                this.applyCompletion(Number(option.getAttribute('data-index')));
        },
    });
    /**
     * What the current run logged, as `{ level, text }` lines (and REPL input/results), ending
     * with a `dropped` line when the cap was reached, so a reader of this sees the truncation.
     */
    get consoleOutput() {
        return this.consoleDroppedCount === 0
            ? [...this.consoleBuffer]
            : [...this.consoleBuffer, { level: 'dropped', text: this.droppedText() }];
    }
    droppedText() {
        return `… ${this.consoleDroppedCount} more (see the browser console)`;
    }
    // Not in the pop-out editor window: it never runs the example, so its console would be
    // empty and its REPL would evaluate against the pop-out's own document (1.16.4 review).
    // Never under no-code: its REPL evaluates by constructing a function (#246).
    get consoleEnabled() {
        return (exampleConsoleEnabled() &&
            this.options.console !== false &&
            this.remoteId === '' &&
            examplePolicy() !== 'no-code' &&
            this.tabAllowed('console'));
    }
    /*
    The tabs this example's code panel may show (#246): the fence's `{"tabs": [...]}`, else the
    site's `exampleTabs`, else all of them, or html, css and chat under no-code. A hidden tab's
    block still runs; it just can't be edited.
    */
    get allowedTabs() {
        const own = this.options.tabs;
        if (own !== undefined) {
            const problem = exampleTabsProblem(own);
            if (!problem)
                return new Set(own);
            // reported once per example, like a malformed fence option (insert-examples)
            if (!this.reportedTabsProblem) {
                this.reportedTabsProblem = true;
                console.error(`${this.getAttribute('data-source-file') ?? 'doc'}: example ${this.id}: ${problem}`);
            }
        }
        const site = siteExampleTabs();
        if (site)
            return new Set(site);
        return new Set(examplePolicy() === 'no-code' ? ['html', 'css', 'chat'] : EXAMPLE_TABS);
    }
    reportedTabsProblem = false;
    tabAllowed(tab) {
        return this.allowedTabs.has(tab);
    }
    // A fresh console per run. A log arriving from a PREVIOUS run (a timer or listener it left
    // behind) still reaches devtools but not the tab, which belongs to the current run.
    consoleForRun() {
        if (!this.consoleEnabled)
            return undefined;
        const signal = this.runAbort?.signal;
        return createExampleConsole((entry) => {
            if (signal?.aborted)
                return;
            // formatted only if the line is kept: past the cap, a logging loop costs a counter bump
            this.addConsoleLine(entry.level, () => formatConsoleArgs(entry.args));
        });
    }
    clearConsole() {
        this.consoleBuffer = [];
        this.consoleDroppedCount = 0;
        this.consoleLinesEl?.replaceChildren();
    }
    /*
    An example whose whole output is `console.log` or inline tests used to be an empty box.
  
    The Console tab holds the lines, but a reader does not open a code panel to find out whether
    an example did anything — tjs-lang's first example, hello-tjs, read as broken on its own site
    (#210 item 3). So when a run has SETTLED with nothing rendered into its preview, the lines it
    logged (and its inline-test summary, when there is one) are shown where the preview would
    be. An example that does render is untouched, and so is the Console tab.
  
    The lines go in an element of their own, never into `preview`: example code and `test`
    blocks own that element, and several assert on what is in it.
    */
    runSettled = false;
    outputQueued = false;
    outputWatch;
    static OUTPUT_LINES = 50;
    previewIsEmpty() {
        const preview = this.parts.example.querySelector(':scope > .preview');
        // Inline previews only: an iframe's emptiness is its own document's business.
        return (!!preview &&
            preview.childElementCount === 0 &&
            (preview.textContent ?? '').trim() === '');
    }
    queueOutputRefresh() {
        if (!this.runSettled || this.outputQueued)
            return;
        this.outputQueued = true;
        queueMicrotask(() => {
            this.outputQueued = false;
            this.refreshOutput();
        });
    }
    refreshOutput() {
        if (!this.hydrated)
            return;
        const out = this.parts.output;
        // What a reader would see printed: not what was typed into the REPL, nor its echoes.
        const lines = this.consoleEnabled
            ? this.consoleBuffer.filter((line) => line.level !== 'input' && line.level !== 'result')
            : [];
        const tests = this.inlineTests?.results ?? [];
        const show = this.runSettled &&
            !this.isTestOnly &&
            (lines.length > 0 || tests.length > 0) &&
            this.previewIsEmpty();
        this.classList.toggle('-output-only', show);
        out.hidden = !show;
        this.outputWatch?.disconnect();
        this.outputWatch = undefined;
        if (!show) {
            out.replaceChildren();
            return;
        }
        const shown = lines.slice(-LiveExample.OUTPUT_LINES);
        const failed = tests.filter((t) => !t.passed);
        out.replaceChildren(...(lines.length > shown.length
            ? [
                div({ class: 'console-line console-dropped' }, `… ${lines.length - shown.length} earlier lines in the Console tab`),
            ]
            : []), ...shown.map((line) => this.consoleLineElement(line)), ...(tests.length
            ? [
                div({ class: failed.length ? 'test-fail' : 'test-pass' }, `${tests.length - failed.length}/${tests.length} inline tests passed`),
                ...failed.map((t) => div({ class: 'test-fail' }, `✗ ${t.description}${t.error ? ` — ${t.error}` : ''}`)),
            ]
            : []));
        // The moment the example renders something after all (a fetch resolved), step aside.
        const preview = this.parts.example.querySelector(':scope > .preview');
        if (preview) {
            this.outputWatch = new MutationObserver(() => this.refreshOutput());
            this.outputWatch.observe(preview, {
                childList: true,
                characterData: true,
                subtree: true,
            });
        }
    }
    addConsoleLine(level, text, js) {
        if (this.consoleBuffer.length >= LiveExample.CONSOLE_LINES) {
            this.consoleDroppedCount += 1;
            this.renderConsoleDropped();
            return;
        }
        const line = {
            level,
            text: typeof text === 'function' ? text() : text,
            ...(js === undefined ? {} : { js }),
        };
        this.consoleBuffer.push(line);
        this.queueOutputRefresh();
        if (this.consoleLinesEl) {
            this.consoleLinesEl.append(this.consoleLineElement(line));
            this.scrollConsole();
        }
    }
    // A text node, never markup: logged `<img onerror=…>` is shown, not run.
    consoleLineElement(line) {
        if (line.js === undefined)
            return div({ class: `console-line console-${line.level}` }, line.text);
        // A line the dialect changed: a toggle shows the JavaScript it became (#216).
        return div({ class: `console-line console-${line.level}` }, line.text, button({
            class: 'console-js-toggle',
            type: 'button',
            ariaExpanded: 'false',
            title: 'Show the JavaScript this line became',
            onClick: this.toggleConsoleJs,
        }, 'JS'), pre({ class: 'console-js', hidden: true }, line.js));
    }
    toggleConsoleJs = (event) => {
        const toggle = event.target.closest('.console-js-toggle');
        const shown = toggle?.parentElement?.querySelector('.console-js');
        if (!toggle || !shown)
            return;
        const open = shown.toggleAttribute('hidden') === false;
        toggle.setAttribute('aria-expanded', String(open));
    };
    consoleDroppedEl;
    renderConsoleDropped() {
        const lines = this.consoleLinesEl;
        if (!lines || this.consoleDroppedCount === 0)
            return;
        if (!this.consoleDroppedEl || !lines.contains(this.consoleDroppedEl)) {
            this.consoleDroppedEl = div({ class: 'console-line console-dropped' });
            lines.append(this.consoleDroppedEl);
        }
        this.consoleDroppedEl.textContent = this.droppedText();
    }
    // To the newest line once per burst, not once per line (reading scrollHeight forces layout).
    scrollConsole() {
        if (this.consoleScrollQueued)
            return;
        this.consoleScrollQueued = true;
        queueMicrotask(() => {
            this.consoleScrollQueued = false;
            if (this.consoleLinesEl)
                this.consoleLinesEl.scrollTop = this.consoleLinesEl.scrollHeight;
        });
    }
    buildConsoleView() {
        this.consoleLinesEl = div({ class: 'console-lines', role: 'log' });
        // A textarea, one line tall until it needs more: Enter evaluates, Shift+Enter adds a line
        // (as in browser consoles), and it grows with its content up to a few lines.
        this.consoleInputEl = textarea({
            class: 'console-field',
            rows: 1,
            spellcheck: false,
            // a code field: no capitalising the first letter, no "correcting" names (iOS does both)
            autocapitalize: 'off',
            autocorrect: 'off',
            autocomplete: 'off',
            ariaLabel: 'Evaluate in this example',
            placeholder: 'evaluate in this example (Shift+Enter for a new line)',
            onKeydown: this.consoleKeydown,
            onInput: this.consoleInput,
            onBlur: this.consoleBlur,
            role: 'combobox',
            ariaAutocomplete: 'list',
            ariaExpanded: 'false',
            ariaControls: this.completionListId,
        });
        this.consoleLinesEl.append(...this.consoleBuffer.map((line) => this.consoleLineElement(line)));
        this.renderConsoleDropped();
        this.consoleView = div({ name: 'Console', class: 'example-console' }, this.consoleLinesEl, div({ class: 'console-prompt' }, span('›'), this.consoleInputEl));
        return this.consoleView;
    }
    static CONSOLE_INPUT_MAX_ROWS = 8;
    sizeConsoleInput = () => {
        const field = this.consoleInputEl;
        if (!field)
            return;
        field.rows = Math.min(LiveExample.CONSOLE_INPUT_MAX_ROWS, Math.max(1, field.value.split('\n').length));
    };
    consoleKeydown = (event) => {
        const field = event.target;
        // While the completion list is open, the arrows move through it and Enter/Tab insert;
        // Tab is only taken when there is a list, so a keyboard user can always Tab out.
        if (this.completionsOpen) {
            const count = this.completionOptions.length;
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                const step = event.key === 'ArrowDown' ? 1 : -1;
                this.setActiveCompletion(Math.max(-1, Math.min(count - 1, this.activeCompletion + step)));
                return;
            }
            if (event.key === 'Tab' && !event.shiftKey) {
                event.preventDefault();
                this.applyCompletion(Math.max(0, this.activeCompletion));
                return;
            }
            if (event.key === 'Enter' &&
                !event.shiftKey &&
                this.activeCompletion >= 0) {
                event.preventDefault();
                this.applyCompletion(this.activeCompletion);
                return;
            }
            if (event.key === 'Escape') {
                event.preventDefault();
                this.closeCompletions();
                return;
            }
        }
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            this.closeCompletions();
            if (field.value.trim() === '')
                return;
            const source = field.value;
            field.value = '';
            this.sizeConsoleInput();
            void this.consoleEval(source);
        }
        else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            const history = this.consoleHistory;
            if (history.length === 0)
                return;
            // Inside multi-line input the arrows move the caret; history only from the first line
            // (up) or the last line (down), as in browser consoles.
            const before = field.value.slice(0, field.selectionStart);
            const after = field.value.slice(field.selectionEnd);
            if (event.key === 'ArrowUp' && before.includes('\n'))
                return;
            if (event.key === 'ArrowDown' && after.includes('\n'))
                return;
            event.preventDefault();
            const step = event.key === 'ArrowUp' ? -1 : 1;
            this.consoleHistoryIndex = Math.max(0, Math.min(history.length, this.consoleHistoryIndex + step));
            field.value = history[this.consoleHistoryIndex] ?? '';
            this.sizeConsoleInput();
        }
    };
    /**
     * Evaluate `source` inside the example's own scope, like a browser console: its top-level
     * variables and functions, `preview`, its console, and the page's modules (`import { x }
     * from 'tosijs'` works). Input gives its completion value; `await` works. The first call
     * re-runs the example once, to give the REPL that scope. A `run` dialect (whose source is
     * not JavaScript) gets `preview`, the modules and the console only. The input and its result
     * go into the Console tab.
     */
    consoleEval = async (source) => {
        this.consoleHistory.push(source);
        this.consoleHistoryIndex = this.consoleHistory.length;
        // First use: re-run the example once WITH the scope hook (it is off until now, see
        // refresh()), so this input — and every later one — sees the example's own variables.
        await this.ensureReplScope();
        const line = await this.replLine(source);
        this.addConsoleLine('input', source, line.shown);
        if (line.error !== undefined) {
            this.addConsoleLine('error', formatConsoleValue(line.error));
            return undefined;
        }
        const { prelude, body } = line;
        if (this.replEvaluate)
            return this.evalInExample(this.replEvaluate, prelude, body);
        // one scope, keyed by the identifier each value is bound to
        const scope = new Map();
        for (const [name, helper] of Object.entries(this.replHelpers()))
            scope.set(name, helper);
        scope.set('preview', this.currentPreview());
        for (const [key, value] of Object.entries(this.context))
            scope.set(contextVarName(key), value);
        const replConsole = this.consoleForRun();
        if (replConsole)
            scope.set('console', replConsole);
        const names = [...scope.keys()];
        let fn;
        try {
            // @ts-expect-error AsyncFunction constructor typing
            fn = new AsyncFunction(...names, `${prelude}\nreturn (${body}\n)`);
        }
        catch {
            try {
                // @ts-expect-error AsyncFunction constructor typing
                fn = new AsyncFunction(...names, `${prelude}\n${body}`);
            }
            catch (error) {
                this.addConsoleLine('error', formatConsoleValue(error));
                return undefined;
            }
        }
        try {
            const result = await fn(...scope.values());
            this.addConsoleLine('result', formatConsoleValue(result));
            return result;
        }
        catch (error) {
            this.addConsoleLine('error', formatConsoleValue(error));
            return undefined;
        }
    };
    /*
    Evaluate inside the example's own scope (execution's REPL hook: a direct eval in the
    example's function). Plain input returns its completion value, as a browser console does.
    `await` needs an async function, which eval's own code is not, so input that awaits is
    wrapped in an async arrow (expression first, then as statements); the arrow still closes
    over the example's scope.
    */
    replEvaluate;
    replHelpers() {
        return {
            $: (selector) => this.currentPreview()?.querySelector(selector) ?? null,
            $$: (selector) => [
                ...(this.currentPreview()?.querySelectorAll(selector) ?? []),
            ],
        };
    }
    // Set by the first REPL input; from then on each run installs the scope hook.
    replWanted = false;
    // ── REPL autocomplete (Tab) ────────────────────────────────────────────────
    /**
     * What could complete the text before the caret: after a dot, the properties of the value
     * the path before it evaluates to (in the example's scope); otherwise the names in scope —
     * `preview`, `console`, the page's modules, what the example declares, and globals.
     * `start` is where the partial name begins.
     */
    consoleCompletions = async (text) => {
        const match = text.match(/((?:[A-Za-z_$][\w$]*\s*\.\s*)*)([A-Za-z_$][\w$]*)?$/);
        const partial = match?.[2] ?? '';
        const path = (match?.[1] ?? '').replace(/\s/g, '').replace(/\.$/, '');
        const start = text.length - partial.length;
        let names;
        // the example's own names (and preview, console, modules) rank above globals
        let local = new Set();
        if (path) {
            if (!this.replEvaluate)
                await this.ensureReplScope();
            let target;
            try {
                target = this.replEvaluate ? await this.replEvaluate(path) : undefined;
            }
            catch {
                return { start, options: [] };
            }
            names = propertyNamesOf(target);
        }
        else {
            if (partial === '')
                return { start, options: [] }; // not every global at once
            local = new Set(this.localNames());
            names = [...local, ...Object.getOwnPropertyNames(globalThis)];
        }
        /*
        Case-insensitive: a phone capitalises the first letter you type (`Wor`), and what you meant
        is still `words`. Picking a suggestion replaces the partial name, so the case comes out
        right. Ranked: the example's own names first (so `Wor` offers `words` before the global
        `Worker`), then exact-case matches, then alphabetical.
        */
        const lower = partial.toLowerCase();
        const rank = (name) => (local.has(name) ? 0 : 2) + (name.startsWith(partial) ? 0 : 1);
        const options = [...new Set(names)]
            .filter((name) => name !== partial && name.toLowerCase().startsWith(lower))
            .sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0));
        return { start, options };
    };
    // What the example itself brings into scope (globals are added separately, ranked lower).
    localNames() {
        return [
            'preview',
            'console',
            '$',
            '$$',
            ...Object.keys(this.context).map(contextVarName),
            ...declaredNames(this.js),
        ];
    }
    // The run that installs the REPL's scope hook. The first use starts it (a completion is a use),
    // and every other waits for it: Enter in that time evaluated without the example's variables.
    replReady = null;
    async ensureReplScope() {
        if (!this.consoleEnabled || getDialect(this.dialect)?.run)
            return;
        // Its code has run, so the scope is there. Only the tests may still be running, and one of them
        // may be what is asking: it would wait for itself.
        if (this.replWanted && this.runSettled)
            return;
        this.replWanted = true;
        await (this.replReady ??= this.refresh());
    }
    // The completion list: a touchable listbox floated above the prompt, updated as you type.
    static COMPLETIONS_SHOWN = 50;
    completionOptions = [];
    completionStart = 0;
    activeCompletion = -1;
    completionFloat;
    completionRequest = 0;
    completionTimer;
    get completionsOpen() {
        return this.completionFloat?.isConnected === true;
    }
    consoleInput = () => {
        this.sizeConsoleInput();
        clearTimeout(this.completionTimer);
        this.completionTimer = setTimeout(() => void this.updateCompletions(), 80);
    };
    consoleBlur = () => {
        this.closeCompletions();
    };
    /** Recompute the completion list for the text before the caret, and show or close it. */
    updateCompletions = async () => {
        const field = this.consoleInputEl;
        if (!field || field.selectionStart !== field.selectionEnd)
            return;
        const before = field.value.slice(0, field.selectionStart);
        const request = ++this.completionRequest;
        if (!/[\w$.]$/.test(before))
            return this.closeCompletions();
        const { start, options } = await this.consoleCompletions(before);
        if (request !== this.completionRequest)
            return; // typed again meanwhile
        if (options.length === 0)
            return this.closeCompletions();
        this.completionStart = start;
        this.completionOptions = options.slice(0, LiveExample.COMPLETIONS_SHOWN);
        this.activeCompletion = -1;
        this.completionList.replaceChildren(...this.completionOptions.map((name, index) => div({
            id: `${this.completionListId}-${index}`,
            role: 'option',
            ariaSelected: 'false',
            dataIndex: String(index),
        }, name)));
        if (!this.completionsOpen) {
            ensureCompletionStyles();
            const float = popFloat({
                content: this.completionList,
                target: field,
                // above the prompt (which sits at the panel's bottom), from its left edge
                position: 'ne',
                remainOnScroll: 'remove',
                remainOnResize: 'remove',
            });
            this.completionFloat = float;
            // A scroll or a resize takes it away without us: the prompt has to hear that it is closed.
            float.whenRemoved = () => {
                if (this.completionFloat === float)
                    this.closeCompletions();
            };
        }
        field.setAttribute('aria-expanded', 'true');
        field.removeAttribute('aria-activedescendant');
    };
    setActiveCompletion(index) {
        this.activeCompletion = index;
        const options = [...this.completionList.children];
        options.forEach((option, i) => option.setAttribute('aria-selected', String(i === index)));
        const current = options[index];
        if (current) {
            this.consoleInputEl?.setAttribute('aria-activedescendant', current.id);
            current.scrollIntoView({ block: 'nearest' });
        }
        else {
            this.consoleInputEl?.removeAttribute('aria-activedescendant');
        }
    }
    applyCompletion = (index) => {
        const field = this.consoleInputEl;
        const name = this.completionOptions[index];
        if (!field || name === undefined)
            return;
        const caret = field.selectionStart;
        field.value =
            field.value.slice(0, this.completionStart) +
                name +
                field.value.slice(caret);
        const end = this.completionStart + name.length;
        field.setSelectionRange(end, end);
        this.closeCompletions();
        field.focus();
    };
    closeCompletions() {
        clearTimeout(this.completionTimer);
        this.completionRequest += 1; // anything still computing is now stale
        this.completionFloat?.remove();
        this.completionFloat = undefined;
        this.activeCompletion = -1;
        this.consoleInputEl?.setAttribute('aria-expanded', 'false');
        this.consoleInputEl?.removeAttribute('aria-activedescendant');
    }
    /*
    The JavaScript a REPL line evaluates as: the line through the example's own dialect, the
    same transform its code went through (#216).
  
    It was evaluated as plain JavaScript whatever the example was written in, so syntax the
    dialect adds did not parse, and what it means by an operator was not what the line did. A `run` dialect has no
    transform (it executes its source itself), so its lines stay JavaScript.
  
    A line the dialect rejects is reported in the console and NOT retried as JavaScript:
    falling back would answer with the other language's semantics and say nothing.
  
    A dialect's output is its runtime setup followed by what the line became. Evaluated as one
    piece, a declaration's "value" was the setup's last assignment (it printed a function) and
    an `await` line, which needs an expression wrapper, had no value at all. So when the
    transform returns the two apart (`prelude`, `body`) they are kept
    apart here: the setup runs first, and the line is evaluated for its own value. A transform
    that returns only `code` behaves as before.
  
    `shown` is the JavaScript to offer beside the input: the line's own translation, when the
    dialect changed it. Not offered for the whole `code` of a transform that cannot separate
    its setup: that would bury the line under the runtime.
  
    Returns `error` in place of throwing, so the caller prints it under the input. Plain
    `rewriteImports`, not the checking one: a REPL line is not a module, and an error thrown
    there would land outside the `try` that prints errors to the console.
    */
    async replLine(source) {
        let prelude = '';
        let body = source;
        let shown;
        if (!(this.dialect === 'js' && isBuiltInDialect('js'))) {
            try {
                // `repl: true` tells a registered dialect this is one console line, not the example.
                const transform = await dialectTransform(this.dialect, {
                    ...this.options,
                    repl: true,
                });
                if (transform) {
                    const out = await transform(source);
                    if (typeof out.prelude === 'string' && typeof out.body === 'string') {
                        prelude = out.prelude;
                        body = out.body;
                        if (body.trim() !== source.trim())
                            shown = body.trim();
                    }
                    else {
                        body = out.code;
                    }
                }
            }
            catch (error) {
                return { prelude: '', body: '', error };
            }
        }
        return {
            prelude,
            body: rewriteImports(body, Object.keys(this.context)),
            ...(shown === undefined ? {} : { shown }),
        };
    }
    async evalInExample(evaluate, prelude, body) {
        /*
        `$` and `$$`, as in a browser console, unless something named `$` is already in scope (the
        example's own, or a page's jQuery), or the line declares it: then that wins. They query THIS example's preview: in
        the REPL the example is "the document", and an :iframe example's document isn't the page.
        */
        const helpers = this.replHelpers();
        const declared = declaredNames(body);
        const prefix = evaluate('typeof $') === 'undefined'
            ? ['$', '$$']
                .filter((name) => !declared.includes(name))
                .map((name) => `var ${name} = __tosiHelpers.${name};`)
                .join('')
            : '';
        /*
        The setup goes in the same eval as the line (its `const`s are local to one eval). Without
        an `await` the result is eval's completion value, and a declaration has none, so the
        value left behind would be the setup's: `void 0` after it makes that `undefined`.
        */
        const setup = prelude ? `${prelude}\n` : '';
        const attempts = /\bawait\b/.test(setup + body)
            ? [
                `${prefix}(async () => {${setup}return (${body}\n)})()`,
                `${prefix}(async () => {${setup}${body}\n})()`,
            ]
            : [prefix + (setup ? `${setup}void 0;\n` : '') + body];
        for (let i = 0; i < attempts.length; i++) {
            try {
                const result = await evaluate(attempts[i], helpers);
                this.addConsoleLine('result', formatConsoleValue(result));
                return result;
            }
            catch (error) {
                const syntax = error?.name === 'SyntaxError';
                if (syntax && i < attempts.length - 1)
                    continue;
                this.addConsoleLine('error', formatConsoleValue(error));
                return undefined;
            }
        }
        return undefined;
    }
    // The element the example renders into (inline), or the iframe's.
    currentPreview() {
        const { example } = this.parts;
        const inline = example.querySelector(':scope > .preview');
        if (inline)
            return inline;
        const frame = example.querySelector('iframe.preview-iframe');
        return (frame?.contentDocument?.querySelector('.preview') ?? null);
    }
    // Build-time transpiled JS for the source block, set by insert-examples from the
    // page's baked `<script type="application/tosi-transpiled">` (see
    // self-contained-examples-plan.md): refresh() runs it, and loads no compiler. Runtime data only
    // (not reflected to an attribute).
    compiledJs;
    // The source `compiledJs` was transpiled FROM. refresh() runs the bake only while it
    // still matches `this.js`, so the moment the user edits the example the (now stale)
    // original bake is dropped and the edit transpiles on demand. Re-paired to the edited
    // source when a saved local edit carries its own bake (slice 4).
    compiledJsSource;
    /*
    The example's module, under `SiteConfig.exampleModules` (#245): a same-origin URL the page
    imports instead of compiling, for a host whose CSP forbids compiling. Paired with the source
    it was built from, and never re-paired (unlike `compiledJs`): the module is the PUBLISHED
    example, so an edit, or a restored local edit, takes the compiling path.
    */
    compiledModule;
    compiledModuleSource;
    // ── Read-only product tabs ────────────────────────────────────────────────
    // The source of an example that isn't `js` is editable; the JavaScript it compiles to is
    // shown read-only in an extra "JS" tab. The tab is added lazily (examples show
    // every named editor as a tab, so a static child would pollute plain-`js`
    // examples) the first time the code panel opens. `js` examples get nothing.
    jsOutEditor;
    productTabsReady = false;
    lastGeneratedJs = '';
    // The tests in the source itself, of a dialect that has such a thing and gives a runner for them
    // (`TransformResult.testRunner`). Not the `test` block, which tests what the example shows.
    inlineTestsView;
    inlineTests;
    async runInlineTests(compiled, aborted) {
        this.inlineTests = undefined;
        if (compiled?.testRunner !== undefined) {
            let results;
            try {
                // The source runs again, to declare what is tested, and may show something: not in the
                // example's own preview.
                const scope = { preview: div(), expect, ...this.context };
                // @ts-expect-error AsyncFunction constructor typing
                const run = new AsyncFunction(...contextParamNames(Object.keys(scope)), `${compiled.code}\nreturn ${compiled.testRunner}`);
                results = await run(...Object.values(scope));
            }
            catch (error) {
                results = {
                    passed: 0,
                    failed: 1,
                    results: [
                        {
                            description: 'inline tests failed to run',
                            passed: false,
                            error: String(error),
                        },
                    ],
                };
            }
            if (aborted())
                return;
            this.inlineTests = results;
        }
        this.renderInlineTests();
    }
    renderInlineTests() {
        this.queueOutputRefresh();
        this.updateTestStatus();
        const results = this.inlineTests?.results ?? [];
        /*
        The tab is made when its results arrive, if the panel was set up first. An inline view
        opens (and sets up its tabs) as it nears the viewport, which on a deployed site is while
        the first run is still waiting for its compiler, so the status line reported a failure whose
        tab did not exist.
        */
        if (!this.inlineTestsView &&
            results.length > 0 &&
            this.productTabsReady &&
            this.jsOutEditor) {
            // A new tab shifts the ones after it; keep the reader on the one they were reading.
            const { editors } = this.parts;
            const active = this.activeTab;
            this.inlineTestsView = div({
                name: 'inline tests',
                class: 'inline-test-results',
            });
            this.jsOutEditor.after(this.inlineTestsView);
            editors.setupTabs();
            const index = active ? editors.bodies.indexOf(active) : -1;
            if (index > -1)
                editors.value = index;
            editors.queueRender();
        }
        this.inlineTestsView?.replaceChildren(div({ class: 'inline-test-summary' }, results.length > 0
            ? `${this.inlineTests.passed}/${results.length} passed`
            : 'No inline tests.'), ...results.map((r) => div({ class: r.passed ? 'test-pass' : 'test-fail' }, `${r.passed ? '✓' : '✗'} ${r.description}`, r.error ? span({ class: 'inline-test-error' }, ` — ${r.error}`) : '')));
    }
    ensureProductTabs() {
        if (this.productTabsReady ||
            // plain js has no product tabs, unless the site replaced it (its `docs` gets a tab)
            (this.dialect === 'js' && isBuiltInDialect('js')) ||
            // they belong to the source tab, which `tabs` may leave out (#246)
            !this.tabAllowed('js') ||
            !this.hydrated ||
            !this.editorsBuilt // the editors it relabels don't exist yet
        )
            return;
        this.productTabsReady = true;
        const { editors } = this.parts;
        // Relabel the source tab from "js" to the actual dialect (the `part` stays
        // `js`, so everything referencing this.parts.js / this.js is unaffected), and
        // put the source editor in the dialect's mode.
        const spec = getDialect(this.dialect);
        this.parts.js.setAttribute('name', spec?.label ?? this.dialect);
        this.parts.js.mode = spec?.editorMode ?? this.dialect;
        // A `run` dialect executes its source itself: there is no generated JavaScript to show.
        if (spec?.run) {
            editors.setupTabs();
            void this.updateDocs();
            return;
        }
        this.jsOutEditor = codeEditor({
            name: 'JS',
            mode: 'javascript',
            disabled: true,
        });
        editors.append(this.jsOutEditor);
        editors.setupTabs();
        this.jsOutEditor.value = this.lastGeneratedJs;
        this.renderInlineTests();
        void this.updateDocs();
    }
    // ── The Docs tab (#184 part 3) ──────────────────────────────────────────────
    // The dialect's generated documentation (its `docs` hook). Fetched only once the code panel is open, and again as the source changes. The tab
    // exists only while there are docs to show.
    docsView;
    docsRequest = 0;
    updateDocs = async () => {
        if (!this.productTabsReady)
            return;
        const request = ++this.docsRequest;
        let markdown;
        try {
            markdown = await dialectDocs(this.dialect, this.js, this.options);
        }
        catch (error) {
            markdown = `Docs could not be generated: ${error.message}`;
        }
        if (request !== this.docsRequest)
            return; // a newer edit asked again; it wins
        const { editors } = this.parts;
        if (!markdown.trim()) {
            if (this.docsView) {
                this.docsView.remove();
                this.docsView = undefined;
                editors.setupTabs();
            }
            return;
        }
        if (!this.docsView) {
            this.docsView = div({ name: 'Docs', class: 'example-docs' });
            editors.append(this.docsView);
            editors.setupTabs();
        }
        // <tosi-md> sanitizes by default: docs come from the example's source, so they render as
        // documentation, never as markup that runs. Imported here, on first use, so an app that
        // imports tosijs-ui/live-example without docs doesn't carry marked and the sanitizer.
        const { tosiMd } = await import('../markdown-viewer.js');
        if (request !== this.docsRequest || !this.docsView)
            return;
        this.docsView.replaceChildren(tosiMd({ value: markdown }));
    };
    updateUndo = () => {
        // The undo/redo buttons live in the lazy editor panel; only touch them once it's
        // built. The edited-indicator and test-results visibility work without editors
        // (they read the cached values / test state), so they always run.
        if (this.editorsBuilt) {
            const { activeTab } = this;
            const { undo, redo } = this.parts;
            if (activeTab instanceof CodeEditor) {
                undo.disabled = !activeTab.canUndo();
                redo.disabled = !activeTab.canRedo();
            }
            else {
                undo.disabled = true;
                redo.disabled = true;
            }
        }
        this.updateEditedIndicator();
        this.updateTestResultsVisibility();
    };
    /**
     * Does this example consist ONLY of tests?
     *
     * A ` ```test ` fence with no `js`/`html`/`css` beside it has nothing to render, so the
     * preview was an empty box — which reads as a broken example rather than as a passing test
     * suite, and hid the one thing the block was there to show. For these, the results ARE the
     * content.
     */
    get isTestOnly() {
        const blank = (v) => !v || v.trim() === '';
        return (!blank(this.test) && blank(this.js) && blank(this.html) && blank(this.css));
    }
    updateTestResultsVisibility() {
        const { testResults: resultsEl } = this.parts;
        const results = this.testResults;
        // The "DOM tests" tab's editor is this.parts.test (the part stays `test`
        // even though the tab label changed). No tab is active until the panel exists.
        const isTestTabActive = this.editorsBuilt && this.activeTab === this.parts.test;
        const hasFailed = results && results.failed > 0;
        /*
        A test-only example ALWAYS shows its results — they are its only output. Otherwise:
        results when the test tab is active, or when something failed.
        */
        resultsEl.hidden =
            !results ||
                results.tests.length === 0 ||
                (!this.isTestOnly && !isTestTabActive && !hasFailed);
        // Lets the stylesheet present the results as the example's body rather than as an
        // annotation under an empty preview.
        this.classList.toggle('-test-only', this.isTestOnly);
    }
    /*
    One line of test status, where a reader sees it without a click (#219).
  
    A page that teaches ends each example in a test: change the code, watch it go red, make it
    pass. In the inline views that result was in the last of seven tabs, cut off at the pane's
    width. So both kinds of test (the `test` fence's DOM tests and a dialect's inline tests) report
    here, under the preview: the count when everything passes, the first failure when not.
    Shown only in the inline views (the stylesheet decides); elsewhere the toolbar colour and
    the results panel already do this job.
    */
    updateTestStatus() {
        if (!this.hydrated)
            return;
        const strip = this.parts.testStatus;
        const all = [
            ...(this.testResults?.tests ?? []).map((t) => ({
                name: t.name,
                passed: t.passed,
                error: t.error,
            })),
            ...(this.inlineTests?.results ?? []).map((t) => ({
                name: t.description,
                passed: t.passed,
                error: t.error,
            })),
        ];
        const failed = all.filter((t) => !t.passed);
        strip.hidden = all.length === 0;
        this.classList.toggle('-has-test-status', all.length > 0);
        strip.classList.toggle('test-fail', failed.length > 0);
        strip.classList.toggle('test-pass', all.length > 0 && failed.length === 0);
        if (all.length === 0) {
            strip.textContent = '';
            return;
        }
        const text = failed.length === 0
            ? `✓ ${all.length}/${all.length} ${all.length === 1 ? 'test' : 'tests'} passed`
            : `✗ ${failed[0].name}${failed[0].error ? ` — ${failed[0].error}` : ''}` +
                (all.length > 1 ? ` (${failed.length} of ${all.length} failed)` : '');
        strip.textContent = text;
        strip.title = text; // the line is clipped to the pane; the tooltip has all of it
    }
    // The status line leads to the detail: the tab holding the results it summarises.
    showTestsTab = () => {
        if (!this.editorsBuilt)
            return;
        const { editors } = this.parts;
        const inlineFailed = (this.inlineTests?.failed ?? 0) > 0;
        const domHasTests = (this.testResults?.tests.length ?? 0) > 0;
        const body = this.inlineTestsView && (inlineFailed || !domHasTests)
            ? this.inlineTestsView
            : this.parts.test;
        const index = editors.bodies.indexOf(body);
        if (index > -1)
            editors.value = index;
    };
    /*
    In the inline views, a source tab with nothing in it is hidden (#219).
  
    An example that is one `js` block showed `html`, `css` and `DOM tests` tabs too: three
    unexplained words in front of a beginner, in a pane a few hundred pixels wide. The full
    code view (`showCode`) keeps every tab, since that is where you go to add one.
  
    `<tosi-tabs>` makes a tab of every child with a `name`, so a hidden tab is a body without
    one. The `part` is untouched, so `this.parts.html` and friends still resolve.
    */
    /*
    A tab the site or the fence left out of `tabs` (#246) is hidden the same way, in every view.
    The source tab's label is the dialect's (ensureProductTabs), so a hidden tab keeps its label in
    `data-tab-name` to get it back.
    */
    syncSourceTabs() {
        if (!this.editorsBuilt)
            return;
        const inline = this.classList.contains('-inline-code') &&
            !this.classList.contains('-maximize');
        const { editors, js, html, css, test } = this.parts;
        const active = this.activeTab;
        let changed = false;
        for (const [editor, tab, value] of [
            [js, 'js', this.js],
            [html, 'html', this.html],
            [css, 'css', this.css],
            [test, 'test', this.test],
        ]) {
            const empty = (value ?? '').trim() === '';
            // The source tab is never hidden as empty: an inline view of a script example shows it.
            const hide = !this.tabAllowed(tab) || (tab !== 'js' && inline && empty);
            if (hide === !editor.hasAttribute('name'))
                continue;
            if (hide) {
                editor.setAttribute('data-tab-name', editor.getAttribute('name'));
                editor.removeAttribute('name');
                editor.hidden = true;
            }
            else {
                editor.setAttribute('name', editor.getAttribute('data-tab-name'));
                editor.removeAttribute('data-tab-name');
            }
            changed = true;
        }
        if (!changed)
            return;
        editors.setupTabs();
        const index = active ? editors.bodies.indexOf(active) : -1;
        editors.value = index > -1 ? index : 0;
        editors.queueRender();
    }
    /*
    The view an example opens in (#252): its fence's `view`, else the nearest container's
    `data-example-view` (the doc browser stamps a page's `exampleView` there), else the site's
    (`SiteConfig.exampleView`). `"preview"` at any level opts out of a default above it.
    */
    get initialView() {
        for (const value of [
            this.options.view,
            this.closest('[data-example-view]')?.getAttribute('data-example-view'),
            siteExampleView(),
        ]) {
            if (isExampleView(value))
                return value;
        }
        return 'preview';
    }
    /** Does this example open (or sit) in an inline view? Its tests are then part of the page. */
    get teaches() {
        return (this.initialView !== 'preview' || this.classList.contains('-inline-code'));
    }
    undo = () => {
        const { activeTab } = this;
        if (activeTab instanceof CodeEditor) {
            activeTab.undo();
        }
    };
    redo = () => {
        const { activeTab } = this;
        if (activeTab instanceof CodeEditor) {
            activeTab.redo();
        }
    };
    get isMaximized() {
        return this.classList.contains('-maximize');
    }
    flipLayout = () => {
        this.classList.toggle('-vertical');
    };
    // Persist this example's edits back to the source file's fenced blocks, located
    // by the source↔doc map (data-source-file + data-example-ordinal). Dev only —
    // writes via the /__docstore/source endpoint; the watcher then rebuilds.
    saveToSource = async () => {
        const sourceFile = this.getAttribute('data-source-file');
        const ordinalAttr = this.getAttribute('data-example-ordinal');
        if (!sourceFile || ordinalAttr === null) {
            window.alert('No source mapping for this example.');
            return;
        }
        let content;
        try {
            const response = await fetch(`/__docstore/source?file=${encodeURIComponent(sourceFile)}`);
            // 401/403 is "you need an invite link", NOT "this is a deployed site".
            // Conflating them sent people looking for a dev-mode problem that wasn't there.
            if (response.status === 401 || response.status === 403) {
                window.alert('This workspace needs an invite link before you can save.\n\n' +
                    'Run `tosijs-tunnel --link` on the machine hosting it and open the link once.');
                return;
            }
            if (!response.ok)
                throw new Error(String(response.status));
            content = await response.text();
        }
        catch {
            window.alert('Source endpoint unavailable — saving to source works in dev only.');
            return;
        }
        /*
        A page assembled from insets or conditional text does not have the source's examples in
        the source's order: an inset brings another file's examples with it, and an `only` block
        removes some. The ordinal would index a different block here than it did on the page, so
        refuse rather than write the edit somewhere it was not made.
        */
        if (mayHaveSingleSourceDirective(content)) {
            window.alert(`${sourceFile} uses insets or conditional text, so an example on this page ` +
                `cannot be matched to a block in that file.\n\n` +
                `Edit the source instead: an inset example lives in the file it is inset from.`);
            return;
        }
        /*
        Pass the SAME policy `insert-examples` used to assign this ordinal. The ordinal is a
        shared coordinate system between the two modules; if they disagree about which fences
        are live examples, it indexes a different group here and the edit lands in the wrong
        block — silently, because a group exists at that index.
        */
        const result = rewriteExampleBlocksDetailed(content, Number(ordinalAttr), {
            js: this.js,
            html: this.html,
            css: this.css,
            test: this.test,
        }, examplePolicy(), sourceFile);
        /*
        Why there is nothing to write, from the rewrite's own reading of the file (#5452). This
        re-lexed the raw text to guess, and a CRLF file, which the rewrite reads as LF, then read
        as unwritable whenever there was nothing to save.
        */
        if (result.status === 'not-found') {
            window.alert(`Couldn't locate this example in ${sourceFile}: it's example ` +
                `#${Number(ordinalAttr) + 1} on the page, but the file has only ` +
                `${result.groups} example group(s). The page↔source ordinals disagree — likely ` +
                `multiple docs in one file, or indented fences. (File a report with the source ` +
                `structure.)`);
            return;
        }
        if (result.status === 'unwritable') {
            window.alert(`This example can't be saved to ${sourceFile}: one of its blocks sits inside a ` +
                `blockquote or a list, has no closing fence, or the file mixes line endings, so ` +
                `there is no single place to write it. Edit the source instead.`);
            return;
        }
        if (result.status === 'unchanged') {
            window.alert('No changes to save.');
            return;
        }
        const updated = result.content;
        try {
            const response = await fetch('/__docstore/source', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ file: sourceFile, content: updated }),
            });
            if (response.status === 401 || response.status === 403) {
                window.alert('This workspace needs an invite link before it can save.\n\n' +
                    'Run `tosijs-tunnel --link` on the machine hosting it, open the link once, ' +
                    'then try again. Your edit is still here.\n\n' +
                    LAN_REFUSAL_ADVICE);
                return;
            }
            if (!response.ok) {
                /*
                Surface the SERVER'S reason, not just "Save failed."
        
                The endpoint answers 501 with "editableSources is not enabled in this doc-site
                config" — an actionable sentence — and this threw it away for a generic
                failure, so the user could not tell an unconfigured server from a broken one
                and their edit appeared to vanish (tosijs-ui#34). Read the body.
                */
                const reason = await response.text().catch(() => '');
                window.alert(`Could not save to ${sourceFile}.\n\n` +
                    (reason.trim() || `The server answered ${response.status}.`) +
                    `\n\nYour edit is still in the editor.`);
                return;
            }
            window.alert(`Saved to ${sourceFile}`);
        }
        catch (e) {
            window.alert(`Save failed: ${e instanceof Error ? e.message : String(e)}\n\n` +
                'Your edit is still in the editor.');
        }
    };
    handleTestsToggle = (event) => {
        if (event.target.checked)
            enableTests();
        else
            disableTests();
    };
    // The maximize icon + title toggle purely in CSS (.hide-if-maximized /
    // .show-if-maximized); only the run-tests checkbox needs a JS sync so its state
    // is correct on first paint and after the global flag changes. (Its greyed /
    // monochrome look keys off the --tests-enabled CSS var, which is global.)
    updateExampleWidgets = () => {
        if (!this.hydrated)
            return;
        if (this.parts.testsCheckbox)
            this.parts.testsCheckbox.checked = testManager.enabled.value;
    };
    handleShortcuts = (event) => {
        if (event.metaKey || event.ctrlKey) {
            let block = false;
            switch (event.key) {
                case 's':
                case 'r':
                    this.doRefresh();
                    block = true;
                    break;
                case '/':
                    this.flipLayout();
                    break;
                case 'c':
                    if (event.shiftKey) {
                        this.copy();
                        block = true;
                    }
                    break;
            }
            if (block) {
                event.preventDefault();
                event.stopPropagation();
            }
        }
    };
    content = () => [
        /*
        The example and its toolbar: an affix, so the toolbar is a column BESIDE the preview and
        never covers what the example draws (it used to be a pocket bar over the top-right
        corner, on top of whatever the example put there). When the column is taller than the
        preview, and when the example is maximized, it moves inside, along the bottom
        (syncToolbarPlace).
        */
        tosiAffix({ part: 'example', position: 'en', fallback: 's inside' }, style({ part: 'style' }), 
        // Focusable: a long list of results scrolls, and the keyboard must be able to scroll it.
        pre({ part: 'testResults', hidden: true, tabindex: 0 }), 
        /*
        ORDERED BY REACH, top to bottom: maximize, which you reach for repeatedly while
        reading, sits at the top; tests, which you toggle once, last. The tests check carries
        the test status (green, red, pulsing amber).
        */
        div({ part: 'exampleWidgets', slot: 'fixture' }, button({ title: 'toggle preview size', onClick: this.toggleMaximize }, 
        // Both icons render; the existing .hide-if-maximized / .show-if-maximized
        // CSS shows the right one for the current state — no JS icon swap.
        icons.maximize({ class: 'hide-if-maximized' }), icons.minimize({ class: 'show-if-maximized' })), button({ title: 'view/edit code', onClick: this.showCode }, icons.edit2()), button({
            title: 'view/edit code in a new window',
            onClick: this.openEditorWindow,
        }, icons.edit()), anchor({
            part: 'permalink',
            title: 'copy link',
            hidden: true,
            onClick: copyClickedLink,
        }, icons.link()), label({ class: 'tests-toggle', title: 'run tests' }, input({
            type: 'checkbox',
            part: 'testsCheckbox',
            onChange: this.handleTestsToggle,
        }), icons.check())), 
        // Shown while a compile or a `run` dialect's run is pending (showRunningSoon).
        div({
            part: 'running',
            role: 'status',
            ariaLabel: 'Running',
            hidden: true,
        }), 
        // What the run logged, shown in place of a preview that rendered nothing (refreshOutput).
        div({ part: 'output', role: 'log', hidden: true }), 
        // One line of test status, shown in the inline views (updateTestStatus).
        div({
            part: 'testStatus',
            role: 'status',
            hidden: true,
            onClick: this.showTestsTab,
        })),
        // Divides the example and the code; shown only while the code is (styles.ts).
        tosiSplitter({ part: 'splitter', ariaLabel: 'Resize the preview' }),
        // Empty until first showCode. buildEditorPanel() fills it lazily so a reader
        // who never opens a panel never constructs a <tosi-code> (and never pulls the
        // CodeMirror chunk). See ensureEditors().
        div({
            class: 'code-editors',
            part: 'codeEditors',
            onKeydown: this.handleShortcuts,
            onFocusin: this.prepareToCompile,
            hidden: true,
        }),
        tosiSlot({ part: 'sources', hidden: true }),
    ];
    // The editor panel (4 <tosi-code> editors + toolbar). Built on demand by
    // ensureEditors(), NOT in content() — constructing a <tosi-code> is what imports
    // the CodeMirror chunk, so keeping it out of the reader's mount path is the whole
    // point of slice 3. The `part` names match what content() used, so every
    // this.parts.{js,html,css,test,editors,undo,redo} reference resolves once built.
    buildEditorPanel() {
        return tosiTabs({
            part: 'editors',
            onChange: this.updateUndo,
        }, codeEditor({ name: 'js', mode: 'javascript', part: 'js' }), codeEditor({ name: 'html', mode: 'html', part: 'html' }), codeEditor({ name: 'css', mode: 'css', part: 'css' }), 
        // The `test` block tests the rendered preview (DOM), so its tab is
        // labeled "DOM tests" to distinguish it from a dialect's inline tests. The
        // `part`/`name` stay `test`; only the displayed label differs.
        codeEditor({ name: 'DOM tests', mode: 'javascript', part: 'test' }), 
        // the Console tab (logs + REPL), unless the site or the fence turned the console off
        ...(this.consoleEnabled ? [this.buildConsoleView()] : []), 
        // the host's chat panel (#246), when the page registered one and the tabs allow it
        ...this.buildChatView(), div({ slot: 'after-tabs', class: 'row' }, button({
            title: 'undo',
            part: 'undo',
            class: 'transparent',
            onClick: this.undo,
        }, icons.cornerUpLeft()), button({
            title: 'redo',
            part: 'redo',
            class: 'transparent',
            onClick: this.redo,
        }, icons.cornerUpRight()), 
        /*
        In an inline view these two replace the toolbar column beside the preview (#252): the
        column split the preview from its code, and its "view/edit code" was already open.
        */
        button({
            title: 'toggle preview size',
            class: 'transparent inline-only',
            onClick: this.toggleMaximize,
        }, icons.maximize()), button({
            title: 'view/edit code in a new window',
            class: 'transparent inline-only',
            onClick: this.openEditorWindow,
        }, icons.edit()), 
        // Editing does not re-run an example; this does (#252). Also in the menu, and ⌘S / ⌘R.
        button({
            title: 'refresh',
            part: 'refresh',
            class: 'transparent',
            onClick: this.doRefresh,
        }, icons.refreshCw()), button({
            title: 'example menu — refresh, flip, undo, copy, save/revert edits',
            class: 'transparent source-menu',
            onClick: this.sourceMenu,
        }, icons.moreVertical()), button({
            title: 'close code',
            class: 'transparent',
            onClick: this.closeCode,
        }, icons.x())));
    }
    /*
    The Chat tab (#246). The host builds the panel; the example hands it the source and takes
    replacements, which run like an edit (sanitize → insert → hydrate). Built with the code panel,
    so a reader who never opens one never constructs a chat.
    */
    chatAbort;
    buildChatView() {
        const { chat } = exampleHooks();
        if (!chat || !this.tabAllowed('chat') || this.remoteId !== '')
            return [];
        this.chatAbort = new AbortController();
        const panel = chat({
            example: this,
            signal: this.chatAbort.signal,
            source: () => ({ html: this.html, css: this.css }),
            apply: async ({ html, css }) => {
                if (html !== undefined)
                    this.html = html;
                if (css !== undefined)
                    this.css = css;
                this.updateUndo();
                await this.refresh();
            },
        });
        panel.setAttribute('name', 'Chat');
        panel.classList.add('example-chat');
        return [panel];
    }
    // Build the editor panel the first time a code panel is opened, flush the cached
    // values into the now-real editors, and wire the read-only JS tab. Idempotent.
    ensureEditors() {
        if (this.editorsBuilt || !this.hydrated)
            return;
        this.parts.codeEditors.append(this.buildEditorPanel());
        this.editorsBuilt = true;
        // pendingValues → the real editors, then pick the default tab and product tabs.
        this.flushPendingValues();
        this.ensureProductTabs();
        this.syncSourceTabs();
        this.showDefaultTab();
        this.updateUndo();
    }
    connectedCallback() {
        super.connectedCallback();
        // super.connectedCallback() ran hydrate(), so `this.hydrated` is now true and
        // `parts` is safe to touch. The editor panel is NOT built here — values stay in
        // `pendingValues` and are flushed into the editors when ensureEditors() builds
        // them (first showCode). The preview runs from `pendingValues` meanwhile.
        const { sources } = this.parts;
        this.initFromElements([...sources.children]);
        // Off localhost, ask now whether Save to source may be offered, so the menu has the
        // answer by the time it opens. Only a dev server with a source endpoint is asked.
        const sourceFile = this.getAttribute('data-source-file');
        if (!isLocalhost && sourceFile && hasSourceEndpoint()) {
            void sourceAccess(sourceFile);
        }
        // Set up remote sync
        this.remoteSync = new RemoteSyncManager(this.storageKey, this.remoteKey, (payload) => {
            if (payload.close) {
                if (this.remoteId !== '') {
                    // Remote editor window — close the popup
                    window.close();
                }
                else {
                    // Original window — restore from maximized state
                    this.classList.remove('-maximize');
                    this.parts.codeEditors.hidden = true;
                }
                return;
            }
            this.css = payload.css;
            this.html = payload.html;
            this.js = payload.js;
            if (payload.test)
                this.test = payload.test;
            // Adopt the main window's pristine snapshot (once) so this pop-out can
            // compute "has edits", diff View changes, and enable the Save actions.
            if (this.remoteId !== '' && payload.original && !this.originalCode) {
                this.originalCode = { ...payload.original };
            }
            this.refresh();
        });
        this.remoteSync.startListening();
        // Stochastic undo-state polling — jittered base interval avoids
        // synchronizing when many examples are on the same page.
        const jitter = Math.random() * 100;
        this.undoInterval = setInterval(() => {
            if (!document.hidden)
                this.updateUndo();
        }, 250 + jitter);
        // Send close signal when the tab/window closes — disconnectedCallback
        // does not fire reliably during page unload.
        this.beforeUnloadHandler = () => this.remoteSync?.sendClose();
        addEventListener('beforeunload', this.beforeUnloadHandler);
        // Reflect tests-enabled on the toolbar's tests check. The
        // run-tests icon greys globally via the --tests-enabled CSS var (maintained on
        // <body>), so no per-instance observer is needed to keep examples in sync.
        this.updateExampleWidgets();
        this.toolbarWatch = new MutationObserver(this.syncToolbarPlace);
        this.toolbarWatch.observe(this, {
            attributes: true,
            attributeFilter: ['class'],
        });
        this.syncToolbarPlace();
    }
    disconnectedCallback() {
        super.disconnectedCallback();
        this.toolbarWatch?.disconnect();
        this.toolbarWatch = undefined;
        this.runAbort?.abort();
        this.chatAbort?.abort();
        this.remoteSync?.sendClose();
        this.remoteSync?.stopListening();
        this.initialViewWatch?.disconnect();
        this.initialViewWatch = undefined;
        if (this.undoInterval) {
            clearInterval(this.undoInterval);
            this.undoInterval = undefined;
        }
        if (this.beforeUnloadHandler) {
            removeEventListener('beforeunload', this.beforeUnloadHandler);
            this.beforeUnloadHandler = undefined;
        }
    }
    exampleMarkdown() {
        const block = (lang, code) => code !== '' ? '```' + lang + '\n' + code.trim() + '\n```\n' : '';
        return (block(this.dialect, this.js) +
            block('html', this.html) +
            block('css', this.css) +
            block('test', this.test));
    }
    copy = () => {
        navigator.clipboard.writeText(this.exampleMarkdown());
    };
    downloadExample = () => {
        const src = this.getAttribute('data-source-file') || 'example';
        const ord = this.getAttribute('data-example-ordinal');
        const name = (src.split('/').pop() || 'example').replace(/\.\w+$/, '') +
            (ord !== null ? `-example-${ord}` : '') +
            '.md';
        const url = URL.createObjectURL(new Blob([this.exampleMarkdown()], { type: 'text/markdown' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    // ── Local edit scratchpad (per-browser; keyed by the source↔doc map) ───────
    // The original source blocks, snapshotted at mount so "revert" can restore
    // them after a locally-saved edit.
    originalCode = null;
    localEditKey() {
        const src = this.getAttribute('data-source-file');
        const ord = this.getAttribute('data-example-ordinal');
        return src && ord !== null ? exampleEditKey(src, ord) : '';
    }
    applyEdit(edit) {
        if (edit.js !== undefined)
            this.js = edit.js;
        if (edit.html !== undefined)
            this.html = edit.html;
        if (edit.css !== undefined)
            this.css = edit.css;
        if (edit.test !== undefined)
            this.test = edit.test;
        // If the saved edit carried its own bake, re-pair it to the edited source so a
        // reader reload runs the edit without the transpiler. Otherwise leave compiledJs
        // as-is; the source→bake mismatch makes refresh() transpile on demand (correct).
        if (edit.compiledJs !== undefined && edit.js !== undefined) {
            this.compiledJs = edit.compiledJs;
            this.compiledJsSource = edit.js;
        }
    }
    // "Has edits" = current code differs from the snapshotted original (trailing
    // whitespace ignored, since editors normalize it). Drives Save/Revert enabled
    // state and the local-edit indicator.
    hasLocalEdits() {
        if (!this.originalCode)
            return false;
        const o = this.originalCode;
        const t = (s) => (s ?? '').replace(/\s+$/, '');
        return (t(this.js) !== t(o.js) ||
            t(this.html) !== t(o.html) ||
            t(this.css) !== t(o.css) ||
            t(this.test) !== t(o.test));
    }
    updateEditedIndicator() {
        this.classList.toggle('-locally-edited', this.hasLocalEdits());
    }
    canUndo() {
        const t = this.activeTab;
        return t instanceof CodeEditor && t.canUndo();
    }
    canRedo() {
        const t = this.activeTab;
        return t instanceof CodeEditor && t.canRedo();
    }
    saveLocalEdit = () => {
        const key = this.localEditKey();
        if (!key) {
            window.alert('This example has no source mapping to key a local save.');
            return;
        }
        saveExampleEdit(key, {
            js: this.js,
            html: this.html,
            css: this.css,
            test: this.test,
            // Keep the transpiled code alongside the source so a restored edit runs without
            // reloading the transpiler. refresh() keeps compiledJs paired with the current
            // source, so persist it only when it still matches (never a stale value). `js`
            // needs no transpiler.
            compiledJs: this.dialect !== 'js' && this.compiledJsSource === this.js
                ? this.compiledJs
                : undefined,
            base: this.originalCode
                ? sourceFingerprint(this.originalCode)
                : undefined,
        });
        this.updateEditedIndicator();
        // A local save is a per-browser scratchpad, not a file write — say so, or it
        // reads as a no-op ("I saved but the file didn't change"). "Save to source"
        // (editableSources, where the dev server admits the page) is the one that writes the file.
        postNotification({
            type: 'success',
            message: 'Saved to this browser only — use “Save to source” to write the file.',
        });
    };
    revertLocalEdit = () => {
        const key = this.localEditKey();
        if (key)
            clearExampleEdit(key);
        if (this.originalCode)
            this.applyEdit(this.originalCode);
        // Reverting leaves nothing to diff — drop out of the diff view if we're in it.
        if (this.viewingChanges)
            this.viewChanges();
        this.updateEditedIndicator();
        this.refresh();
    };
    // Called once by insert-examples after the source blocks + map attrs are set:
    // snapshot the original, then restore any saved local edit on top.
    snapshotAndRestoreLocalEdit = () => {
        // this.js/html/css/test are guarded (return '' before hydration). Do NOT
        // touch this.parts.* directly here — that throws "elementRef does not exist"
        // when the example isn't hydrated yet, which breaks the whole doc render.
        // Editor diff baselines are applied later, in viewChanges().
        this.originalCode = {
            js: this.js,
            html: this.html,
            css: this.css,
            test: this.test,
        };
        const key = this.localEditKey();
        if (!key || !hasExampleEdit(key))
            return;
        const edit = loadExampleEdit(key);
        if (!edit)
            return;
        const where = key.slice(key.indexOf(':') + 1);
        /*
        Made against a source that has since changed: run the source, and keep the edit where it
        is (the next save replaces it) rather than discard someone's work unasked (#3276).
        */
        if (edit.base && edit.base !== sourceFingerprint(this.originalCode)) {
            console.warn(`live example ${where}: an edit saved in this browser was made against an older version of this example, so the example runs its source. The edit is kept in localStorage under "${key}".`);
            return;
        }
        this.applyEdit(edit);
        this.updateEditedIndicator();
        // Say so: nothing on the page distinguishes a saved edit from the source it replaced.
        if (this.hasLocalEdits())
            console.warn(`live example ${where} is running an edit saved in this browser, not the page's source. Revert it from the example's ⋮ menu.`);
        this.refresh();
    };
    // Toggle a per-tab diff (current vs original source) across the example's
    // editors. Each editor diffs its own single text — no need to combine the
    // html/css/js/test split — so switching tabs shows that tab's changes.
    viewingChanges = false;
    viewChanges = () => {
        if (!this.hydrated)
            return;
        this.ensureEditors(); // diffing reaches into this.parts[tab] — build them first
        this.viewingChanges = !this.viewingChanges;
        if (this.viewingChanges)
            this.showCode();
        const originals = this.originalCode ?? {};
        for (const tab of ['js', 'html', 'css', 'test']) {
            // Set the diff baseline (the source) right before showing the diff, now
            // that the editors are hydrated.
            this.parts[tab].original = originals[tab] ?? '';
            /*
            Viewing changes is also how you UNDO some of them.
      
            Revert has always been all-or-nothing, which is the wrong shape for the common case:
            you tried four things, three worked. Each change now carries keep/revert buttons,
            defaulting to KEEP, so doing nothing here leaves your edit exactly as it was and the
            feature costs nothing to ignore. The editors apply the choices when the diff closes.
      
            "Source" and "Yours" rather than the component's own original/modified, which is
            accurate but says nothing about which side is the file and which side is you.
            */
            this.parts[tab].diffResolvable = true;
            this.parts[tab].diffOriginalLabel = 'Source';
            this.parts[tab].diffModifiedLabel = 'Yours';
            this.parts[tab].showDiff(this.viewingChanges);
        }
        // Closing the diff may have partially reverted the code, so the edited
        // indicator and the running example both need to catch up.
        if (!this.viewingChanges) {
            this.updateEditedIndicator();
            this.refresh();
        }
    };
    // The example's overflow menu. Stable item set — actions stay put and toggle
    // enabled (Save/Revert key off whether there are edits); items are only hidden
    // when they could NEVER apply here (local save needs a source-map key; save to
    // source additionally needs the dev server). Shortcuts are display-only; the
    // keys are routed by handleShortcuts / the editor, not the menu.
    // Refresh means different things in the two modes: the page-embedded example
    // re-runs itself; the pop-out editor window (refresh() is a no-op there) pushes
    // its code to the main window so IT re-runs.
    doRefresh = () => {
        if (this.remoteId !== '') {
            this.refreshRemote();
        }
        else {
            void this.refresh();
        }
    };
    sourceMenu = (event) => {
        const key = this.localEditKey();
        // Off localhost, Save to source follows the dev server's answer (asked on connect).
        const sourceFile = this.getAttribute('data-source-file');
        const hasEdits = () => this.hasLocalEdits();
        // View changes / Revert need the source snapshot, which only the page-embedded
        // example has — the pop-out editor window has no originalCode to compare to.
        const hasSnapshot = this.originalCode != null;
        popMenu({
            target: event.target.closest('button'),
            width: 'auto',
            menuItems: [
                {
                    icon: 'refreshCw',
                    caption: 'Refresh',
                    shortcut: '⌘R',
                    action: this.doRefresh,
                },
                {
                    icon: 'columns',
                    caption: 'Flip layout',
                    shortcut: '⌘/',
                    action: this.flipLayout,
                },
                {
                    icon: 'cornerUpLeft',
                    caption: 'Undo',
                    shortcut: '⌘Z',
                    action: this.undo,
                    enabled: () => this.canUndo(),
                },
                {
                    icon: 'cornerUpRight',
                    caption: 'Redo',
                    shortcut: '⌘⇧Z',
                    action: this.redo,
                    enabled: () => this.canRedo(),
                },
                null,
                {
                    icon: 'copy',
                    caption: 'Copy as markdown',
                    shortcut: '⌘⇧C',
                    action: this.copy,
                },
                // The toolbar's link, which the inline views hide: one way to copy and to go there.
                ...(this.permalink
                    ? [
                        {
                            icon: 'link',
                            caption: 'Copy link',
                            action: () => this.parts.permalink.click(),
                        },
                    ]
                    : []),
                { icon: 'download', caption: 'Download', action: this.downloadExample },
                null,
                ...(hasSnapshot
                    ? [
                        this.viewingChanges
                            ? {
                                icon: 'edit',
                                caption: 'Back to editing',
                                action: this.viewChanges,
                            }
                            : {
                                icon: 'code',
                                caption: 'View changes',
                                action: this.viewChanges,
                                enabled: hasEdits,
                            },
                    ]
                    : []),
                ...(key
                    ? [
                        {
                            icon: 'save',
                            caption: 'Save changes (local)',
                            action: this.saveLocalEdit,
                            enabled: hasEdits,
                        },
                    ]
                    : []),
                ...(key &&
                    (isLocalhost || (sourceFile != null && sourceWritable(sourceFile)))
                    ? [
                        {
                            icon: 'upload',
                            caption: 'Save to source',
                            action: () => {
                                void this.saveToSource();
                            },
                            enabled: hasEdits,
                        },
                    ]
                    : []),
                ...(hasSnapshot
                    ? [
                        {
                            icon: 'rotateCcw',
                            caption: 'Revert to original',
                            action: this.revertLocalEdit,
                            enabled: hasEdits,
                        },
                    ]
                    : []),
            ],
        });
    };
    /*
    Maximized, the toolbar goes inside along the bottom: the example fills the screen and there
    is no room beside it worth taking. Every path that maximizes sets the class, so the class is
    what is watched (connectedCallback).
    */
    toolbarWatch;
    syncToolbarPlace = () => {
        if (!this.hydrated)
            return;
        const example = this.parts.example;
        const inside = this.classList.contains('-maximize');
        const position = inside ? 's' : 'en';
        const { wanted } = example;
        if (wanted.position !== position)
            example.position = position;
        if (wanted.inside !== inside)
            example.inside = inside;
    };
    toggleMaximize = () => {
        this.classList.toggle('-maximize');
        this.syncSourceTabs();
    };
    showCode = () => {
        this.ensureEditors(); // first open builds the CodeMirror panel (and pulls the chunk)
        this.classList.add('-maximize');
        this.classList.toggle('-vertical', this.offsetHeight > this.offsetWidth);
        this.parts.codeEditors.hidden = false;
        this.ensureProductTabs();
        this.syncSourceTabs();
    };
    /*
    Open the code beside the example, in the page, without going full-screen (#216).
  
    `showCode()` maximizes, which is right for someone who decided to work on an example and
    wrong for a page that is teaching: a tutorial wants the code and its effect in view together
    as you scroll past. Two arrangements:
  
      'code'     the preview beside the code: edit this, watch it change
      'console'  the console beside the code, where the preview would be: type a line, see
                 the answer. For examples whose point is a value, not a rendering.
  
    A fence asks for one with `{"view": "code"}` or `{"view": "console"}` in its options. The
    editor is then built when the example nears the viewport, not at load: a chapter can hold
    twenty of these, and each one constructs a CodeMirror.
    */
    showInline = (view = 'code') => {
        if (!this.hydrated || this.remoteId !== '')
            return;
        this.ensureEditors();
        this.classList.remove('-maximize');
        this.classList.add('-inline-code');
        // Side by side needs room for two columns; below that, stack them.
        this.classList.toggle('-vertical', this.offsetWidth > 0 && this.offsetWidth < LiveExample.INLINE_STACK_WIDTH);
        this.parts.codeEditors.hidden = false;
        this.ensureProductTabs();
        if (view === 'console')
            this.dockConsole();
        this.syncSourceTabs();
    };
    static INLINE_STACK_WIDTH = 560;
    // The console view lives in the tab strip, or docked over the preview (`view: console`).
    consoleDocked = false;
    dockConsole() {
        if (this.consoleDocked || !this.consoleView)
            return;
        this.parts.example.append(this.consoleView);
        this.consoleDocked = true;
        this.classList.add('-console-docked');
        this.parts.editors.setupTabs();
        this.showDefaultTab();
    }
    undockConsole() {
        if (!this.consoleDocked || !this.consoleView)
            return;
        // back where buildEditorPanel() put it: after the four source editors
        this.parts.test.after(this.consoleView);
        this.consoleDocked = false;
        this.classList.remove('-console-docked');
        this.parts.editors.setupTabs();
    }
    initialViewApplied = false;
    initialViewWatch;
    // Called from refresh(), so it sees options whether they were set before or after mount.
    applyInitialView() {
        if (this.initialViewApplied || !this.hydrated || this.remoteId !== '')
            return;
        const view = this.initialView;
        if (view === 'preview')
            return;
        this.initialViewApplied = true;
        if (typeof IntersectionObserver === 'undefined') {
            this.showInline(view);
            return;
        }
        this.initialViewWatch = new IntersectionObserver((entries) => {
            if (!entries.some((entry) => entry.isIntersecting))
                return;
            this.initialViewWatch?.disconnect();
            this.initialViewWatch = undefined;
            this.showInline(view);
        }, 
        // a screen ahead, so the editor is there by the time the reader is
        { rootMargin: '100% 0px' });
        this.initialViewWatch.observe(this);
    }
    closeCode = () => {
        this.classList.remove('-inline-code');
        this.undockConsole();
        this.syncSourceTabs();
        if (this.remoteId !== '') {
            // Remote editor window — send close signal to original, then close popup
            this.remoteSync?.sendClose();
            window.close();
        }
        else {
            // Original window — restore and close any remote editor
            this.remoteSync?.sendClose();
            this.classList.remove('-maximize');
            this.parts.codeEditors.hidden = true;
        }
    };
    openEditorWindow = () => {
        const { css, html, js, test } = this;
        openEditorWindow(this.prefix, this.uuid, this.storageKey, this.remoteKey, { css, html, js, test }, {
            // Give the pop-out the same source↔doc key + pristine snapshot the main
            // window has, so it offers the full menu (Save local / Save to source /
            // View changes) instead of a reduced one.
            sourceFile: this.getAttribute('data-source-file'),
            ordinal: this.getAttribute('data-example-ordinal'),
            original: this.originalCode ?? undefined,
        });
        // The pop-out window owns editing now — maximize the preview AND close the
        // inline code view here (it stays open otherwise if it was already showing).
        this.classList.add('-maximize');
        this.parts.codeEditors.hidden = true;
    };
    refreshRemote = () => {
        this.remoteSync?.send({
            css: this.css,
            html: this.html,
            js: this.js,
            test: this.test,
        });
    };
    updateSources = () => {
        if (this.persistToDom) {
            const { sources } = this.parts;
            sources.innerText = '';
            for (const language of ['js', 'css', 'html', 'test']) {
                if (this[language]) {
                    sources.append(pre({
                        class: `language-${language}`,
                        // As initFromElements reads them: html is markup, and code is text (`a < b`).
                        [language === 'html' ? 'innerHTML' : 'textContent']: this[language],
                    }));
                }
            }
        }
    };
    refresh = async () => {
        if (this.remoteId !== '')
            return;
        this.applyInitialView();
        // A `run` dialect (registerDialect) executes the source itself, so it has no transform and
        // no bake: the example sets up its HTML and CSS as usual, then hands the source over.
        const runner = getDialect(this.dialect)?.run;
        this.runAbort?.abort();
        const runAbort = (this.runAbort = new AbortController());
        const aborted = () => runAbort.signal.aborted;
        if (this.hydrated)
            this.parts.running.hidden = true;
        this.runSettled = false;
        this.refreshOutput();
        this.clearConsole();
        const exampleConsole = this.consoleForRun();
        /*
        The published example's module (`exampleModules`, #245), imported instead of compiled, for a
        page whose CSP forbids compiling. Only while the source is still the one it was built from,
        for a built-in dialect (the build doesn't know another),
        and inline: an iframe example's code runs in the frame's realm, which an import from this
        page cannot give it. It wins over tests being on, since compiling is what it avoids.
        */
        const module = !runner &&
            isBuiltInDialect(this.dialect) &&
            this.effectiveMode === 'inline' &&
            this.compiledModule !== undefined &&
            this.compiledModuleSource === this.js
            ? this.compiledModule
            : undefined;
        /*
        What the build compiled, for as long as it is this source: a reader's page then loads no
        compiler. An edit is compiled here, and remembered as if the build had, below. Only for a
        built-in dialect: one the site registered may be given tests to run, and its own compiler.
        */
        const bake = !runner &&
            isBuiltInDialect(this.dialect) &&
            (this.dialect !== 'js' || module) &&
            this.compiledJsSource === this.js
            ? this.compiledJs
            : undefined;
        const compiles = this.dialect !== 'js' && !runner && (bake !== undefined || !module);
        const compiledNow = compiles && bake === undefined
            ? this.showRunningSoon(runAbort)
            : undefined;
        let transform;
        if (bake === undefined && !runner && !module) {
            try {
                transform = await dialectTransform(this.dialect, this.options);
            }
            catch (error) {
                compiledNow?.();
                throw error;
            }
        }
        const { example, style: styleEl, exampleWidgets } = this.parts;
        // Compile it, for the read-only JS tab, the source's own tests, and the run below.
        let compiled;
        if (compiles) {
            const { js } = this;
            try {
                compiled =
                    bake === undefined
                        ? await transform(rewriteImports(js, Object.keys(this.context)))
                        : { code: bake };
                // A newer run has the preview now, and this one's code is not what it shows.
                if (aborted())
                    return;
                this.lastGeneratedJs = compiled.code;
            }
            catch (error) {
                if (aborted())
                    return;
                // The run below meets it too, and reports it.
                this.lastGeneratedJs = `// transpile error:\n// ${error.message}`;
            }
            finally {
                compiledNow?.();
            }
            if (this.jsOutEditor)
                this.jsOutEditor.value = this.lastGeneratedJs;
            if (compiled && bake === undefined) {
                // Remembered AS the bake, with the source it came from: a later refresh of the same source
                // needn't compile it again, and saveLocalEdit can keep it.
                this.compiledJs = compiled.code;
                this.compiledJsSource = js;
            }
            await this.runInlineTests(compiled, aborted);
            if (aborted())
                return;
        }
        const compiledJs = runner ? '' : (compiled?.code ?? bake);
        let preview;
        let executionError;
        const onError = (error) => {
            executionError = error;
            // the error that stopped the example belongs in its console, as in devtools
            if (this.consoleEnabled)
                this.addConsoleLine('error', formatConsoleValue(error));
        };
        // The REPL's door into this run's scope; a superseded run's evaluator is dropped. Only
        // once someone has used the REPL: the hook is a direct eval, which slows the whole example
        // and keeps its scope alive, so readers who never open the console never pay for it.
        this.replEvaluate = undefined;
        const onRepl = 
        // a module cannot take the REPL's hook, which is a direct `eval`
        this.replWanted && this.consoleEnabled && !runner && !module
            ? (evaluate) => {
                if (!runAbort.signal.aborted)
                    this.replEvaluate = evaluate;
            }
            : undefined;
        // 'iframe' and (for now) 'ide' both run in an isolated iframe. 'ide' — the fully
        // sandboxed real-published-deps mode — is a recognized flag; its distinct
        // real-module execution is a follow-up (import-resolver-plan.md), so it
        // currently uses the iframe path.
        const mode = this.effectiveMode;
        // The page's sanitizer sees the markup before the preview does (#246); edits included.
        const html = sanitizeExampleHtml(this.html, this);
        if (mode === 'iframe' || mode === 'ide') {
            preview = await executeInIframe({
                html,
                css: this.css,
                js: this.js,
                context: this.context,
                transform,
                compiledJs,
                exampleElement: example,
                widgetsElement: exampleWidgets,
                onError,
                onRepl,
                console: exampleConsole,
            });
        }
        else {
            preview = await executeInline({
                html,
                css: this.css,
                js: this.js,
                context: this.context,
                transform,
                compiledJs,
                module,
                exampleElement: example,
                styleElement: styleEl,
                widgetsElement: exampleWidgets,
                onError,
                onRepl,
                console: exampleConsole,
            });
        }
        if (runner && preview) {
            const target = preview;
            const ran = this.showRunningSoon(runAbort);
            try {
                const result = await runner(this.js, {
                    preview: target,
                    options: this.options,
                    signal: runAbort.signal,
                    context: this.context,
                    console: exampleConsole ?? globalThis.console,
                    report: (value) => showDialectResult(target, value),
                });
                if (result !== undefined && !runAbort.signal.aborted)
                    showDialectResult(target, result);
            }
            catch (error) {
                // A run superseded by a newer one is not a failure of the newer one.
                if (!runAbort.signal.aborted)
                    onError(error);
            }
            finally {
                ran();
            }
        }
        /*
        The page's hydrator binds the preview (#246), after the markup and any script: it is how a
        no-code example becomes live. Aborted with the run, so a re-run drops the old bindings.
        */
        const { hydrate } = exampleHooks();
        if (hydrate && preview && !runAbort.signal.aborted) {
            try {
                await hydrate(preview, runAbort.signal, this);
            }
            catch (error) {
                if (!runAbort.signal.aborted) {
                    console.error(error);
                    onError(error);
                }
            }
        }
        // The run has settled: if it rendered nothing, show what it logged (refreshOutput).
        if (this.runAbort === runAbort) {
            this.runSettled = true;
            this.refreshOutput();
        }
        if (this.persistToDom) {
            this.updateSources();
        }
        // the Docs tab follows the source, for every dialect (a no-op until the panel is open)
        void this.updateDocs();
        /*
        A run that a newer one has replaced stops here. Its preview is no longer in the page, so
        a test block that waits for something to render waited forever, and the example stayed
        marked as running its tests: the page then never finished. It happened whenever a re-run
        (turning tests on, an edit) arrived while the first run was still awaiting a fetch.
        */
        if (runAbort.signal.aborted)
            return;
        // Run tests when there are any — but a build/exec failure is a test failure
        // in its own right, so surface it even when the example defines no `test`
        // blocks (and even if the failure was hard enough to produce no preview).
        /*
        A TEST-ONLY example always runs its tests: its results are its body, so with tests off (the
        default anywhere but localhost) it rendered an empty box on every deployed site. For every
        other example the page-wide toggle still decides, because there the results are an overlay.
        Likewise an example in an inline view (#219): its status line is the reader's feedback.
        */
        if ((this.test || executionError) &&
            (testManager.enabled.value || this.isTestOnly || this.teaches)) {
            // Let queued renders (rAF) settle before running tests
            await new Promise((resolve) => requestAnimationFrame(resolve));
            if (runAbort.signal.aborted)
                return;
            this.classList.add('-has-tests', '-test-running');
            this.classList.remove('-test-passed', '-test-failed');
            // `test` blocks are conventional JS/TS regardless of the example's dialect,
            // so they're transpiled as plain js — never through the dialect.
            const testTransform = await loadTransform('js');
            // Only run `test` blocks if the example actually produced a preview to
            // assert against; a failed build has nothing to test but still fails below.
            const results = this.test && preview
                ? await runTests(this.test, preview, this.context, testTransform)
                : { passed: 0, failed: 0, tests: [] };
            /*
            Replaced while its tests ran: the newer run owns the example's results and its state.
            This run's tests finished against a preview no longer in the page, so writing them
            here put a failure over the newer run's pass (or cleared "running" while it still was).
            */
            if (runAbort.signal.aborted)
                return;
            this.testResults = results;
            if (executionError) {
                this.testResults.failed += 1;
                this.testResults.tests.unshift({
                    name: 'example loads without error',
                    passed: false,
                    error: String(executionError),
                });
            }
            this.classList.remove('-test-running');
            this.displayTestResults();
        }
        else {
            this.testResults = undefined;
            this.updateTestStatus();
            this.classList.remove('-has-tests', '-test-running', '-test-passed', '-test-failed');
        }
    };
    displayTestResults() {
        const { testResults: resultsEl, exampleWidgets } = this.parts;
        const results = this.testResults;
        this.updateTestStatus();
        if (!results || results.tests.length === 0) {
            resultsEl.hidden = true;
            this.classList.remove('-test-passed', '-test-failed');
            if (exampleWidgets)
                exampleWidgets.title = 'no tests';
            return;
        }
        resultsEl.innerHTML = '';
        const summary = div({ style: { marginBottom: '8px', fontWeight: 'bold' } }, `${results.passed}/${results.tests.length} tests passed`);
        resultsEl.append(summary);
        for (const test of results.tests) {
            const icon = test.passed ? '✓' : '✗';
            const cls = test.passed ? 'test-pass' : 'test-fail';
            const testEl = div({ class: cls }, span(icon + ' '), test.name, test.error
                ? span({ style: { opacity: '0.7' } }, ` - ${test.error}`)
                : '');
            resultsEl.append(testEl);
        }
        this.classList.toggle('-test-passed', results.failed === 0);
        this.classList.toggle('-test-failed', results.failed > 0);
        // The `<>` handle colour shows pass/fail; its tooltip carries the detail.
        if (exampleWidgets)
            exampleWidgets.title =
                results.failed === 0
                    ? `${results.passed} tests passed`
                    : `${results.failed}/${results.tests.length} tests failed`;
        // Update visibility based on tab and failure status
        this.updateTestResultsVisibility();
        // Dispatch event for doc-browser to track results
        this.dispatchEvent(new CustomEvent('testcomplete', {
            bubbles: true,
            detail: {
                results,
                element: this,
            },
        }));
    }
    initFromElements(blocks) {
        for (const element of blocks) {
            element.hidden = true;
            /*
            Code is TEXT: read through innerHTML, `a < b` came back as `a &lt; b`. Only html is read
            as markup, as the language-class branch below already did (#4351).
            */
            const firstLine = (element.textContent ?? '').split('\n')[0];
            const [mode, ...lines] = (firstLine === 'html' ? element.innerHTML : (element.textContent ?? '')).split('\n');
            if (['js', 'html', 'css', 'test'].includes(mode)) {
                // The smallest indent, numerically: a string sort put 12 before 4.
                const indents = lines
                    .filter((line) => line.trim() !== '')
                    .map((line) => line.match(/^\s*/)[0].length);
                const minIndex = indents.length ? Math.min(...indents) : 0;
                const source = (minIndex > 0 ? lines.map((line) => line.substring(minIndex)) : lines).join('\n');
                this.setEditorValue(mode, source);
            }
            else {
                const language = ['js', 'html', 'css', 'test'].find((lang) => element.matches(`.language-${lang}`));
                if (language) {
                    this.setEditorValue(language, language === 'html' ? element.innerHTML : element.innerText);
                }
            }
        }
    }
    showDefaultTab() {
        // No tab strip until the panel is built; remember to pick the tab then.
        if (!this.hydrated || !this.editorsBuilt) {
            this.pendingShowDefaultTab = true;
            return;
        }
        // By body, not by position: an inline view hides the empty source tabs (syncSourceTabs).
        // The first block with something in it whose tab is shown (`tabs` may hide one, #246).
        const { editors, js, html, css, test } = this.parts;
        const index = [
            [js, this.js],
            [html, this.html],
            [css, this.css],
            [test, this.test],
        ]
            .filter(([, value]) => value !== '')
            .map(([body]) => editors.bodies.indexOf(body))
            .find((i) => i > -1);
        if (index !== undefined)
            editors.value = index;
    }
    render() {
        super.render();
        this.updateExampleWidgets();
        this.parts.permalink.hidden = !this.permalink;
        if (this.permalink)
            this.parts.permalink.href = this.permalink;
        if (this.remoteId !== '') {
            const data = storageGet(this.storageKey);
            let payload = null;
            try {
                payload = data === null ? null : JSON.parse(data);
            }
            catch {
                console.error(`live example: the pop-out's stored payload is not JSON`);
            }
            if (payload !== null) {
                if (this.remoteKey !== payload.remoteKey)
                    return;
                this.css = payload.css;
                this.html = payload.html;
                this.js = payload.js;
                if (payload.test)
                    this.test = payload.test;
                // The pop-out editor window IS the editor — build the panel and flush the
                // values above into it (they went to pendingValues since it wasn't built yet).
                this.ensureEditors();
                this.parts.example.hidden = true;
                this.parts.codeEditors.hidden = false;
                this.classList.add('-maximize');
                this.updateUndo();
            }
        }
        else {
            this.refresh();
        }
    }
}
export const liveExample = LiveExample.elementCreator();
// Auto-initialize remote editor window
const params = new URL(window.location.href).searchParams;
const remoteId = params.get('lx');
if (remoteId) {
    document.title += ' [code editor]';
    document.body.textContent = '';
    const example = liveExample({ remoteId });
    // Carry the source↔doc key through so the pop-out's Save local / Save to source
    // menu items appear and work (the pristine snapshot arrives via the payload).
    const sourceFile = params.get('sf');
    const ordinal = params.get('ord');
    if (sourceFile && ordinal !== null) {
        example.setAttribute('data-source-file', sourceFile);
        example.setAttribute('data-example-ordinal', ordinal);
    }
    document.body.append(example);
}
