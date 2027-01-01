From https://ui.tosijs.net/doc-site-system/#tosijs-uisite--static-pre-rendered-hydrating-doc-sites

# `tosijs-ui/site` — static, pre-rendered, hydrating doc sites

A build system that turns a project's markdown (`.md` files + `/*#` block
comments in source) into a **fast, SEO/AI-friendly documentation site** that
works with no JavaScript and then upgrades itself into the interactive
`<tosi-doc-system>` doc browser when the bundle loads.

The output is a plain folder of static files — drop it on GitHub Pages,
Firebase Hosting, or any static host.

The build half is importable as `tosijs-ui/site`; the runtime component ships in the
bundle. [Where the code lives](#where-the-code-lives) maps each part to its module.
