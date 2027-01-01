From https://ui.tosijs.net/doc-site-system/#identity--seo

### Identity & SEO

| field         | default        | purpose                                       |
| ------------- | -------------- | --------------------------------------------- |
| `name`        | —              | brand name; `<title>` suffix, `og:site_name`  |
| `description` | —              | site-level meta + structured-data fallback    |
| `baseUrl`     | —              | absolute origin for canonical/OG/sitemap URLs |
| `lang`        | `'en'`         | `<html lang>`                                 |
| `favicon`     | `/favicon.svg` | favicon href                                  |
| `ogImage`     | —              | default share image (per-page overridable; see "Share images" below) |
| `headExtra`   | —              | raw lines injected into every `<head>`        |
