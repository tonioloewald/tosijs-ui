From https://ui.tosijs.net/migrating/#tjs-examples-compile-with-tjs-lang-014--11617

## `tjs` examples compile with tjs-lang 0.14 — 1.16.17

Sites that load tjs-lang from the CDN (no copy of their own installed) now get
**0.14.0-rc.5**. It refuses some code 0.13 accepted, among others `||` in a type (a union is
`|`), `unsafe var` and `unsafe eval`; tjs-lang's
[changelog](https://github.com/tonioloewald/tjs-lang/blob/main/CHANGELOG.md) lists them. Fix
the example. A tjs-lang installed in your project goes with your pages, and they prefer it to the CDN.
