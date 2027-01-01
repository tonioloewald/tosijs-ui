From https://ui.tosijs.net/doc-site-system/#which-fence-languages-execute

### Which fence languages EXECUTE

**Six languages run. Everything else is display-only.** This catches people out because two
of the six do not look like code you are asking to be *run* (#146):

| fence | what happens |
|---|---|
| `js` `ts` `tjs` | executed as the example's script (the build compiles `ts` and `tjs`) |
| `html` | **rendered as the example's markup** |
| `css` | **injected as a `<style>` on the page** |
| `test` | executed as assertions, in its own scope |
| a registered dialect | executed as the example's script, by that dialect |
| anything else | display-only — highlighted, never run |

A site can add languages to the first row with `registerDialect` from `tosijs-ui/live-example`
(called in your `bundleEntry`, before the doc system starts), and any fence can pass JSON
options to its dialect: `` ```tjs {"runTests": "report"} ``. See the live-example page,
"Adding a dialect". **List them in the site config too**, `dialects: ['ajs']` (and any
built-in you replace, `dialects: ['ajs', 'tjs']`): the build can't see your page's
registrations, so this keeps the build-time highlighter off those fences, stops the build
checking and pre-transpiling a built-in you've replaced, and lets the page report a declared
dialect that nothing registered. Declared names stay registered for the life of the build process,
so after removing one from a running dev server's config, restart the server.

The two in bold turn ordinary API documentation into live bugs, and neither fails the build:

- A ` ```css ` fence showing *"here is how you'd style this in your app"* is applied to the
  whole page. A rule like `tosi-widget { background: white }` then fights the doc system's
  own theme and is a white slab in dark mode.
- A lone ` ```html ` fence showing *"the markup this compiles to"* renders as an example —
  typically unstyled, because the rules live in a component's shadow DOM and there is no
  component around it. It reads as a broken demo rather than an illustration.

#### Marking a fence display-only: `:static`

Add `:static` to the fence and it is highlighted, never run — **whatever its language**:

    ```html:static
    <tosi-widget></tosi-widget>
    ```

This is the thing to reach for. Before it existed the only escape was to lie about the
language — ` ```typescript ` for TS, ` ```xml ` for markup — which worked, and which this
document recommended, but costs you correct highlighting for the language you are actually
writing. tjs-lang made the argument that settled it (#155): a TJS colon example,
`function greet(name: 'Alice')`, is a **value**, and rendered with TypeScript's token model
`'Alice'` takes the *type* colour — so the page visually asserts the exact confusion the
document exists to correct. On the web that is cosmetic. In a printed book it is permanent.

So tag the fence with its real language and add `:static`. The old alternatives still work and
nothing has been removed; they are simply no longer the price of not running something.

#### Making display-only the DEFAULT: `liveExamples: 'opt-in'`

For a corpus that is mostly illustration — a book, a prose site, an API reference — invert it:

```typescript
export default defineSiteConfig({
  liveExamples: 'opt-in', // nothing runs unless the fence asks
})
```

Under `'opt-in'` a fence has to ask, with `:inline`, `:iframe` or `:ide`. The default is
`'auto'`, where the six languages above run and `:static` opts an individual fence out.

**If you build an ePub, set this deliberately.** The book's "▶ Run this example live" links
point at anchors on the web page, so the two only agree if they were built under the same
policy.

#### No-code examples: `liveExamples: 'no-code'`

A doc system shown inside a host app usually runs under that app's Content Security Policy,
and a policy without `'unsafe-eval'` cannot run a script example at all: compiling one is
exactly what it forbids. `'no-code'` is the mode for that host:

```typescript
export default defineSiteConfig({
  liveExamples: 'no-code', // html and css run; script and test fences are shown as code
})
```

- Only `html` and `css` fences run. `js`, `ts`, `tjs`, a registered dialect and `test` are
  highlighted as code, whatever their `:mode`, so the doc-test runner has nothing to run either.
- Nothing on a no-code example's path constructs a `Function` or calls `eval`: not the
  preview, not an edit, not a chat reply. There is no Console tab, since its REPL evaluates.
- The code panel shows the `html` and `css` tabs, and a Chat tab when the page registers one.
  `exampleTabs` chooses others site-wide; `{"tabs": ["html"]}` on a fence, for one example.

An example becomes live without code through three hooks your `bundleEntry` registers. They
are functions, so they cannot live in the site config:

```typescript:static
import { setExampleHooks } from 'tosijs-ui/live-example'

setExampleHooks({
  // the markup, parsed but inert, before it enters the preview: clean it in place
  sanitize(fragment, example) {
    for (const el of fragment.querySelectorAll('script, [onclick]')) el.remove()
  },
  // the preview, once the markup is in it; `signal` aborts on the next run
  hydrate(preview, signal, example) {
    bindDeclaratively(preview, appState, { signal })
  },
  // a panel for the Chat tab: it reads the source and applies replacements
  chat({ source, apply, signal }) {
    return myAssistantPanel({
      context: () => source(), // { html, css }
      onReply: (html) => apply({ html }), // runs like an edit: sanitize, insert, hydrate
      signal,
    })
  },
})
```

The hooks apply in every mode, not only `'no-code'`: a script example's markup is sanitized
and its preview hydrated after its script runs. A host that serves its own app's data to
examples binds it in `hydrate`; nothing the example's author writes needs to run.

#### Script examples under a strict CSP: `exampleModules: true`

A site that keeps its `js`/`ts`/`tjs` examples can still run them under `script-src 'self'`:

```typescript
export default defineSiteConfig({
  exampleModules: true,
})
```

The build already compiles every example to check it. With this it also writes each one to
`<outputDir>/_examples/<hash>.js`, and the page runs an example by `import()`-ing its module, which
`'self'` allows, instead of compiling its source. The module's lines are the example's own, so an
error still names its line.

What still compiles in the browser, and so still needs `'unsafe-eval'`:

- an example once a reader **edits** it. Under the policy it says so, and that reverting runs
  the published one;
- the Console tab's REPL (the example's logs still show there);
- `test` blocks, which are off on a deployed site;
- `:iframe` and `:ide` examples, whose code runs in the frame's own realm.

It needs `checkExamples` (the default), which is what produces the modules; turning that off
with this on is reported.

If you want the styles to be real *and* scoped, write them against the doc system's theme
variables (`--tosi-bg`, `--tosi-text`, …) rather than literal colours, and scope the selector
to your example's own markup.
