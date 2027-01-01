From https://ui.tosijs.net/doc-site-system/#hosting

### Hosting

| field      | default                | purpose                                                                                                                                                                                                                                |
| ---------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `host`     | `'static'`             | `'github-pages' \| 'firebase' \| 'static'` preset                                                                                                                                                                                      |
| `domain`   | derived from `baseUrl` | custom domain → `CNAME` (github-pages); implies `basePath: '/'`                                                                                                                                                                        |
| `basePath` | `'/'`                  | URL prefix; set `'/<repo>'` for a GitHub project page without a custom domain                                                                                                                                                          |
| `preview`  | —                      | `{ host?, path?, url?, tunnel? }` — deploy the built site, and optionally expose the live dev server; see [`preview`](#preview--deploy-the-built-site-to-a-host-you-control) and [`preview.tunnel`](#previewtunnel--the-live-workspace) |
