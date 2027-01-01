From https://ui.tosijs.net/doc-site-system/#how-fences-group-into-examples

### How fences GROUP into examples

**Adjacent fences form one `<tosi-example>`; any prose between them starts a new one.**

So this is one example with three tabs:

    ```html
    <tosi-widget></tosi-widget>
    ```
    ```js
    preview.querySelector('tosi-widget').value = 3
    ```
    ```test
    test('it renders', () => { … })
    ```

…and moving that `test` block under its own `## Testing` heading silently detaches it from
the demo it was written against. The tests still run; they just no longer run against that
example's DOM. A detached ` ```test ` block renders its **results** rather than an empty
editor, so a test-only example looks like what it is instead of looking broken — but it is
still not testing the demo you wrote it for.

One executable script block per example: `js`, `ts` and `tjs` are the same slot, so
consecutive ones discard all but the last (#139).
