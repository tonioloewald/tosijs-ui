From https://ui.tosijs.net/doc-site-system/#syntax-highlighting

## Syntax highlighting

Static code blocks are highlighted **at build time**, so the tokens are in the pre-rendered
HTML, the ePub and the printed page — places a runtime highlighter could never reach. There is
nothing to configure; it happens.

Token colours come from the doc-system stylesheet, which ships two contrast-checked palettes (a
light default and a dark one under `.darkmode`).

### A language that ships its own grammar

27 languages are built in. If yours is not one of them — a DSL, or a language too young for
Prism — supply a grammar rather than waiting for us:

```typescript
import { registerGrammar } from 'tosijs-ui/site'
import { tjsGrammar } from 'tjs-lang/prism'

registerGrammar('tjs', tjsGrammar)
```

Call it before `buildSite`. A registered grammar wins over a built-in one of the same name, so
this is also how you override a grammar you disagree with.

> **Register in both places if you also want it client-side.** The build-time registry lives in
> the build process and does not cross into the browser, so a page that is navigated to
> client-side (rather than hard-loaded) highlights with whatever the browser knows. For an ESM
> consumer, import `tosijs-ui/doc-system/highlight` in your `bundleEntry` and register there
> too. A CDN `<script>` consumer has no seam for this yet.

### tosijs-ui and the `Prism` global

From 1.15.0 this package uses [Prism](https://prismjs.com/) for highlighting, and Prism is a
free-global library: its grammar files register against `window.Prism` at load time, so load
order decides who owns it.

**If your page already has a Prism, we adopt it** rather than importing our own over the top —
your languages and plugins keep working and our grammars are added to your instance. We also
never set `Prism.manual` on an instance we did not create, because that flag stops *your*
`highlightAll()` from running.

**If it does not, we create it**, and from that point the page's `Prism` is ours. If you load
your own Prism afterwards it will win, and our highlighting stops — that is Prism's model, not
a bug we can fix from here. Load yours first, or use `registerGrammar` to add a language to
ours instead of bringing a second copy.

### Highlighting code at runtime

If code arrives *after* the build — a fetched snippet, an API response, a chat message — use
[`<tosi-highlight>`](/highlight-block/), which is a separate subpath import and not in the root
barrel. If the code is in your markdown you do not need it.
