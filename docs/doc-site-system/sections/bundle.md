From https://ui.tosijs.net/doc-site-system/#bundle

### Bundle

| field             | default     | purpose                                                                    |
| ----------------- | ----------- | -------------------------------------------------------------------------- |
| `bundleEntry`     | —           | your IIFE entrypoint; omit to use the fallback bundle                      |
| `kind`            | `'documentation'` | `'book'` makes each page a `Chapter` of a `Book` in the structured data, numbered in reading order, with `rel="prev/next"` links. Any other value fails the build |
| `liveExamples`    | `'auto'`    | `'auto'` — the five executable fence languages run; `'opt-in'` — nothing runs unless the fence asks with `:inline`/`:iframe`/`:ide`; `'no-code'` — only `html` and `css` run, for a host with a strict CSP. See "Marking a fence display-only" and "No-code examples". Any other value fails the build |
| `exampleModules`  | `false`     | write each script example to `_examples/<hash>.js` and run it by `import()`, for a strict CSP. See "Script examples under a strict CSP" |
| `exampleTabs`     | all         | the tabs an example's code panel shows: `'js'`, `'html'`, `'css'`, `'test'`, `'console'`, `'chat'`. Under `'no-code'` the default is `['html', 'css', 'chat']`. A fence overrides it with `{"tabs": [...]}` |
| `exampleConsole`  | `true`      | live examples get a Console tab: what the example logs, and a REPL in its scope. `false` turns it off site-wide (logs still reach devtools); one example opts out with `{"console": false}` |
| `dialects`        | —           | the live-example dialects your bundle registers with `registerDialect` (`['ajs']`, or a built-in you replace such as `['ts']`). Declared, the build treats them as live examples too (the static highlighter leaves them alone, and a replaced built-in is not checked or compiled), and the page reports a declared dialect nobody registered |
| `importResolver`  | `false`     | a live example may import any npm package, which the browser fetches from a CDN: jsDelivr, and esm.sh for React. Or `{ defaultCdn: 'esmsh', esmShPackages: ['react', 'react-dom'] }`. See the live-example page, "Importing an npm package" |
| `exampleView`     | `'preview'` | the view every example opens in: `'code'` puts the preview beside its code, `'console'` the console beside the code. A page overrides it with `exampleView` in its metadata, a fence with `{"view": …}`; `'preview'` opts out. Any other value fails the build |
| `bundleExternals` | —           | modules left external, e.g. `['jolt-physics']`                             |
| `scriptUrl`       | `/iife.js`  | bundle URL pages load (fallback + output name)                             |
| `bundleOutDir`    | `outputDir` | where the bundle is BUILT; set only when it is itself a published artifact |

The build prints the bundle's size, gzipped. With a `dist-sizes.json` in the project root
(`{ "version": "1.2.0", "gzip": { "iife.js": 518412 } }`, keyed by the bundle's file name),
it also prints the change since that baseline and the version it was recorded at. Re-record
it at each release, so the change reads release over release rather than since whenever.
