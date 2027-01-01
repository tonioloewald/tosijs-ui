From https://ui.tosijs.net/component/#opening-with-the-code-showing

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
  `test` block and a `tjs` example's inline tests, and clicking it opens the tab with the
  detail. Change the expected text in the **DOM tests** tab to see it go red.
- **The tests always run**, on every site, whatever the page's tests switch says. Elsewhere
  that switch is off by default away from localhost; here the result is the reader's feedback.
  A `tjs` example with inline tests therefore loads its transpiler when it runs in an inline
  view; elsewhere it runs from the copy the build compiled, as a `ts` example does until somebody
  edits it.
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
- The generated JavaScript of a `tjs` or `ts` example is the read-only **JS** tab beside its
  source, in every view.
- In an ePub or in print an example is its code listing; the view option changes nothing
  there.

### A default view for a site or a page

A book whose small examples should all show their code says so once, not on every fence.
`exampleView: 'code'` in the site config sets it for every example, and `"exampleView": "code"`
in a page's metadata (or `exampleView: code` in its frontmatter) for one page. The nearest
setting wins: a fence's `view`, then the page's, then the site's. `"preview"` at any level opts
out of the one above it, so a big example on a code-first page takes `{"view": "preview"}`.
