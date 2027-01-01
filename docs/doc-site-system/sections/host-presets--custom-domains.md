From https://ui.tosijs.net/doc-site-system/#host-presets--custom-domains

## Host presets & custom domains

| `host`                      | `.nojekyll` | `CNAME`  | `basePath`               | other                             |
| --------------------------- | :---------: | :------: | ------------------------ | --------------------------------- |
| `github-pages` + `domain`   |     ✅      | `domain` | `/`                      | —                                 |
| `github-pages`, no `domain` |     ✅      |    —     | set `'/<repo>'` yourself | —                                 |
| `firebase`                  |      —      |    —     | `/`                      | optional `firebase.json` rewrites |
| `static` (default)          |      —      |    —     | `/`                      | nothing host-specific             |

`domain` is derived from `baseUrl`'s hostname when omitted (and
`host: 'github-pages'`), so the common case needs no extra config; set it
explicitly to override (apex vs `www`, or a domain that differs from the
canonical origin). A custom domain always serves from root, so it forces
`basePath: '/'`.

### One build, wherever it is served

The build emits every **functional** URL — nav / content links, `scriptUrl`,
`stylesUrl`, favicon, `docsUrl` — **relative to each page**, so a single build
works at a `/repo` project page, a custom-domain root, or a moved mount with **no
rebuild**. `basePath` is for **metadata** URLs (`canonical`, `og:url`,
`og:image`, `sitemap.xml`), which need the real absolute served path for SEO.

The practical payoff: adding a custom domain to a project page — GitHub flips the
site to the domain root the instant you set it — no longer serves a broken,
unstyled shell in the window before you rebuild with `basePath: '/'`. The assets
resolve at whatever mount the page is served from. (Keep `basePath` correct anyway
so crawlers see canonical URLs at the real path; a stale `basePath` doesn't 404 the page.)

The page keeps to its mount once it is live, too: each page says where the site starts
(`site-root` on `<tosi-doc-system>`), so its links, its search, Back and Forward, and the old
`?file.md` links stay under `/repo`. Code of your own, such as a component in your
`bundleEntry` that fetches a data file, reads the same place from the element:

```typescript
const { rootUrl } = document.querySelector('tosi-doc-system')
const skills = await fetch(new URL('data/skills.json', rootUrl))
```

Four things are written with `basePath`, and need it to be right: the metadata above, a
header `logo` that is a relative path, `404.html` (a host serves it at any depth), and the
bundles and modules that live examples load (`/tjs/`, `/_examples/`). The dev server answers
under `basePath` as well as at `/`, so all of them work there.
