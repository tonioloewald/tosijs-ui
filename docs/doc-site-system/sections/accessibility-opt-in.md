From https://ui.tosijs.net/doc-site-system/#accessibility-opt-in

### Accessibility (opt-in)

| field           | default | purpose                                                         |
| --------------- | ------- | --------------------------------------------------------------- |
| `accessibility` | —       | `'wcag22-aa'` builds to WCAG 2.2 AA as far as a build can       |
| `altText`       | —       | asked for alt text for each image that has none (needs the mode) |

The site's own frame meets WCAG 2.2 AA whether or not you set anything, and the Playwright lane
holds it there with an axe scan. Your content is a different matter: the build cannot know what
an image shows. `accessibility: 'wcag22-aa'` makes the build do what it can decide on its own,
and report what it cannot.

What it changes, on the site, in print and in the ePub alike:

- **Figures.** An image alone in its paragraph, followed by a paragraph that is only italic text
  (on the next line, or after a blank one), becomes a `<figure>` with that text as its
  `<figcaption>`. The caption is then tied to the image, which is what makes an empty alt right
  for an image the caption describes:

  ```markdown:static
  ![](key-light.png)

  *The key light, at 45° to the subject.*
  ```

- **One `<h1>` per page, its title.** A page with no `#` heading has its first heading promoted
  if that heading is where its title came from, and gets its title as an `<h1>` otherwise. A
  later `#` becomes `##`, and the other headings shift so the first level below the title is
  `##`. A page that starts at `###` comes out starting at `##`.

What it reports, by file and line, and fails the build on under `strict`:

- an image with no alt text and no caption, a linked image with no alt text (the link then has
  no name), and a raw `<img>` with no `alt` attribute (`alt=""` is taken as deliberate);
- a heading that skips a level (an `<h4>` straight under an `<h2>`), as rendered;
- a link whose whole text is "here", "click here", "read more" and the like, which says nothing
  in a screen reader's list of links.

It does not judge whether a caption or an alt text is any good; that stays yours.

**The axe audit.** A full build in the mode then opens every page of the built site in Chromium,
waits for it to hydrate, and runs [axe-core](https://github.com/dequelabs/axe-core) with its WCAG
2.0–2.2 A and AA rules. Each failure is listed by page, rule and element, worst first, and fails
the build under `strict`. This covers what the markdown report cannot see: contrast, the names
of controls inside your live examples, ARIA on the components you embed.

It needs `playwright` and `axe-core` installed in your project (`bun add -d playwright
axe-core`, then `bunx playwright install chromium`). Without them the build says the audit did
not run, and makes no claim about what it would have found. It runs on the first build in a
process and never under a dev server. Pages are audited four at a time, each once it has
settled: about half a second a page, measured on this site. To keep the mode on but skip the
audit and the Ace check for one build, set `TOSIJS_A11Y_AUDIT=off`; the ePub then claims no
conformance.

**Slow pages: mark them `aria-busy`.** A page counts as settled when no element has been added or
removed for half a second, and nothing on it is marked `aria-busy="true"`. A page that keeps
changing is audited after five seconds as it stands. A page that is still loading, such as a 3D
scene fetching large models or a chart waiting on data, should say so: while any element carries
`aria-busy="true"`, the audit waits, up to 30 seconds. A page that never loads, or is still busy
at 30 seconds, is listed as not fully checked; the build makes no claim about it, and the rest of
the audit goes on.

This is the standard ARIA signal, not a tosijs-ui convention: a screen reader also holds off
announcing a busy region until it is ready. A component that loads asynchronously sets it on its
own element (the host, not inside its shadow root, where the audit cannot see it) and removes it
when it is ready, failed included:

```js:static
class SceneViewer extends HTMLElement {
  async connectedCallback() {
    this.setAttribute('aria-busy', 'true')
    try {
      await this.loadModels()
    } finally {
      this.removeAttribute('aria-busy')
    }
  }
}
```

Always clear it in a `finally`: a component left busy after an error is waited for the full 30
seconds on every build, and reported as not fully checked.

**The ePub.** In the mode the book's package document declares its accessibility, as EPUB
Accessibility 1.1 asks (and the European Accessibility Act points e-books at): its access modes,
which of them is sufficient alone, its features, its hazards and a summary. Each statement is
derived from the build, so it cannot say more than the build knows: "alternative text" is
claimed only when every image in the volume has alt text or a caption. Override the summary and
hazards, or name who certified the book, with `epub: { accessibility: { summary, hazards,
certifiedBy } }`.

Conformance (`dcterms:conformsTo` "EPUB Accessibility 1.1 - WCAG 2.2 Level AA") is claimed only
when [DAISY Ace](https://daisy.github.io/ace/) has checked the finished book and passed it. Ace
runs on release builds when it is installed. Install it globally (`npm install -g @daisy/ace`):
it brings Electron and Puppeteer, and in your project their advisories fail the build's own
[dependency audit](#dependency-audit-gate). The build looks in the project's `node_modules/.bin`
first, then on `PATH`. Without it the build says no conformance is claimed and why. A claim nothing verified is worse than none: a
distributor takes it at face value.

**`altText`** fills the gap for a corpus with hundreds of undescribed images. It is called for
each image the build would report, and what it returns becomes that image's alt text in the
built site, `docs.json` and the ePub. It never writes a source file, so generated text stays
something you review before it becomes authored text. Return nothing to leave an image reported.

```ts:static
altText: async ({ src, title, doc }) => {
  // a relative src resolves from doc.path, the source file the image appears in
  return cache[src] ??= await describeImage(path.resolve(path.dirname(doc.path!), src))
},
```

It runs on every build, watch rebuilds included, so cache anything slow or paid by `src`.
