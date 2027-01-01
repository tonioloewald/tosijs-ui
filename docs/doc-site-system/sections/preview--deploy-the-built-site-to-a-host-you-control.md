From https://ui.tosijs.net/doc-site-system/#preview--deploy-the-built-site-to-a-host-you-control

#### `preview` — deploy the built site to a host you control

A doc site is a folder of static files, so sharing one is a copy, not a pipeline. Set a
host and deploy:

```typescript
preview: {
  url: 'https://ui.dev.example.com', // optional; also names the route to register
}
```

**Do not put `host` in a committed config.** The bins resolve
`--host=` > `PREVIEW_HOST` > `PREVIEW_SSH` > config > `~/local-secrets/tosijs-preview.env`,
and a committed address means any fork running `bun run tunnel` opens outbound SSH to your
box. Keep it in `~/local-secrets/tosijs-preview.env` — a `700` directory beside your repos,
never inside one, sourced from `~/.zshenv` so scripts and agents see it as well as you.
A profile-only `export` is present for a human and absent for every tool.

That is a _structural_ guarantee rather than a rule, and it needed to be: this project
documented "keep it out of a committed config" here while its own `tosijs-site.config.ts`
published the address in a public repo's history for months. **A credential that has ever
been committed is public — rotate it.** Rewriting history does not un-publish anything.

```bash
bun run deploy        # DRY RUN — shows exactly what would change
bun run deploy --go   # sync, self-register, refresh the host's index
```

**Dry run is the default** because this is `rsync --delete` — the remote must mirror the
build so stale pages can't linger, which is destructive if aimed wrong. It also **warns
when your working tree is dirty**, since `/version.json` records the last _commit_ and a
build from a dirty tree may not match it.

The target must sit **inside a known preview root** — `/srv/preview`, `/srv/www`,
`/var/www/preview` or `/opt/preview` — and strictly inside one, never the root itself.
(An earlier rule accepted "any absolute path at least two levels deep", which happily
admitted `/usr/lib` and `/etc/caddy`; `rsync --delete` would have _mirrored_ those, i.e.
emptied them. Admitting the preview root itself was just as bad in a subtler way: one
dropped path segment would have deleted every other project on the box.) If your host
uses a different location, pass it explicitly and open an issue — the allowlist is
deliberately short.

**Projects register themselves.** With `url` set, the deploy writes a small Caddy
fragment declaring its hostname and root; the server glob-imports
`/srv/preview/_sites/*.caddy`. So adding a project touches no shared file, and with a
wildcard DNS record it needs no DNS change either. The deploy **validates the server
config before reloading** and refuses to reload if invalid — one malformed fragment would
otherwise break routing for every project on that host.

The host's root can serve a generated index of everything deployed (see
`deploy/build-index.sh` in the tosijs-ui repo), which makes it self-describing: what is
on it, and which commit each preview is serving.

> The _static_ preview host has **no write endpoint**, so its security question is
> disclosure rather than code execution. It is gated by an invite-link cookie rather than
> `basicauth`: a password dialog on every phone defeats the point of a shareable link,
> and one shared secret is no stronger. Do not confuse this with exposing a _dev server_
> — that has a write endpoint, and is gated by a per-session magic link; see
> [`preview.tunnel`](#previewtunnel--the-live-workspace) below.
