From https://ui.tosijs.net/doc-site-system/#a-landing-page-that-moves-as-you-scroll

#### A landing page that moves as you scroll

[tosijs-product](https://product.tosijs.net)'s components work in a page of your site, so the home
page can be a product story while the rest stays documentation. Its own home page is a README. Add
`import 'tosijs-product'` to your `bundleEntry`, and write the scenes as HTML in the markdown:

```markdown
# Our product

<style>
tosi-doc-system[data-layout="full-screen"] .doc-content:has(tosi-product) {
  --doc-content-padding: 0;
  --doc-content-overflow: visible;
}
.scene { height: var(--tosi-view-size, 100vh); display: grid; place-items: center; }
</style>
<tosi-product>
<tosi-product-section scroll="100">
<div class="scene">
<tosi-interpolator data-scroll-animate>
<tosi-waypoint progress="0" style="transform: scale(1)"></tosi-waypoint>
<tosi-waypoint progress="1" style="transform: scale(2)"></tosi-waypoint>
<h2>It does one thing well</h2>
</tosi-interpolator>
</div>
</tosi-product-section>
</tosi-product>
```

- **`--doc-content-overflow: visible` is what lets a scene stay put** while the page scrolls past it. A
  full-screen page scrolls its own content, and a pinned scene needs the pane outside to do it.
- **No blank lines inside the HTML.** Markdown ends a block of HTML at the first one.
- **A scene is `--tosi-view-size` high**, which is the height of the pane it scrolls in. `100vh` counts the
  site's header too.
