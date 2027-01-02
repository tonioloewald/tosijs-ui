From https://ui.tosijs.net/migrating/#tosi-md-sanitizes-by-default--1160

## `<tosi-md>` sanitizes by default — 1.16.0

A `<tosi-md>` with no `sanitize` attribute now strips executable content from the rendered
markdown, and **unwraps custom elements** (their content stays, the element goes). 1.15.3 logged a
console warning announcing this.

- **Markdown you control** (your own docs, posts you wrote) that embeds HTML such as a `<form>`,
  `<iframe>`, `<style>` or `<script>`: set `sanitize="off"` on that element to keep the old
  behaviour.
- **Markdown that embeds your own display components** (`<tosi-icon>`, a tag chip): keep
  sanitizing and allow them by name, `allowed-elements="tosi-icon tosi-tag"`.
- **Markdown from anyone else** (comments, issue bodies, API data): leave it sanitized. That is
  the point of the change: unsanitized, such text can run script in your page.

`tosi-md`, `tosi-example` and `tosi-doc-system` can't be allowed; they render raw HTML or run code.
