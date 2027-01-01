From https://ui.tosijs.net/data-table/#scroll-stability

## Scroll Stability

Sorting, filtering, or toggling `visibleGroupedRowIds` re-renders the table — and the reader
stays where they were. The table anchors on the **topmost visible row**, not on `scrollTop`,
and puts that row back at the same offset afterwards.

The distinction matters as soon as the row count changes. Expand a group above the viewport
and the same `scrollTop` shows entirely different rows, because everything below the
insertion has moved down; the same *row* at the same offset is what "where I was" actually
means. Sorting is the clearest case — the intent is "reorder what I am looking at", and
jumping to row 0 is close to the opposite.

If the anchor row is gone after the re-render — filtered away, or a wholly new dataset — the
table starts at the top, because there is nothing left to be faithful to.

Set **`preserveScroll = false`** to always start at the top, which is the right answer when a
render means "here is a different dataset" rather than "here is the same data, re-viewed":

```typescript
table.preserveScroll = false
```

> Consumers previously had to do this from outside, and it is harder than it looks
> ([#67](https://github.com/tonioloewald/tosijs-ui/issues/67)). Writing `scrollTop` in a
> single `requestAnimationFrame` after the change **silently fails**: the virtualising list
> sizes the spacer that gives the scroll container its height a frame later, so the write is
> clamped against a container that is momentarily one viewport tall. Any correct version had
> to re-apply across frames until it took. That now lives in the component.
