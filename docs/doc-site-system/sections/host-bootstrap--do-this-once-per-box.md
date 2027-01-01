From https://ui.tosijs.net/doc-site-system/#host-bootstrap--do-this-once-per-box

#### Host bootstrap — do this once per box

Both `tosijs-deploy` and `tosijs-tunnel` write a Caddy fragment ending in
`import preview_site` / `import tunnel_site`. **Those snippets have to exist first**, or
`caddy validate` fails on every deploy forever — and the failure is per-project, so
nothing routes.

The package ships a template at `node_modules/tosijs-ui/deploy/Caddyfile`. It is a
_template_, not a drop-in: `{{ACME_EMAIL}}` (your Let's Encrypt account),
`{{PREVIEW_DOMAIN}}` (the domain your preview hosts live under), `__PREVIEW_TOKEN__` (the
shared invite secret) and `__PREVIEW_EDIT_TOKEN__` (the optional [global edit
key](#global-keys--one-link-for-every-workspace)) have to be filled in.

Installing it with the placeholders intact would give you a preview host whose invite gate
is a literal string published in a public repo, issuing certificates under someone else's
account. So don't do it by hand — **`tosijs-caddy-install` does it and refuses when it would
go wrong**:

```bash
# 1. on the box, once: the values the template needs
#    (a secret you invent; never in the Caddyfile, never in git)
cat > /etc/caddy/preview.env <<'EOF'
PREVIEW_TOKEN=<a long random string>
PREVIEW_EDIT_TOKEN=<another, only if you want the global edit key>
ACME_EMAIL=you@example.com
PREVIEW_DOMAIN=dev.example.com
EOF

# 2. from your project — DRY RUN, prints a diff against the live config, changes nothing
tosijs-caddy-install

# 3. once the diff looks right
tosijs-caddy-install --go
```

It reads `preview.host` from your site config (or `--host=user@box`, or `PREVIEW_HOST`), and:

- **substitutes on the box**, reading `/etc/caddy/preview.env` — so the installer never
  carries `PREVIEW_TOKEN` or `PREVIEW_EDIT_TOKEN` to your laptop, they never appear in your
  shell history, and they are redacted out of the diff before it is printed (the [global
  keys](#global-keys--one-link-for-every-workspace) are the one case where you copy them to a
  machine yourself). The redaction covers the keys the LIVE file holds too: after you rotate a
  key, the diff's removed lines carry the previous one, so every value in a key position
  (`tosi_preview=`, `tosi_edit=`, `query t=`) on either side is blanked, and so is every other
  place that value appears. Through 1.16.34 only the current keys were, and a dry run after a
  rotation printed the old key in clear: if you ran one, treat that key as seen by whatever kept
  your terminal output;
- **fills in an unknown value** for `__PREVIEW_EDIT_TOKEN__` when `PREVIEW_EDIT_TOKEN` is unset,
  so the edit key opens nothing, and refuses one shorter than 24 letters, digits, `-` or `_`,
  or one equal to `PREVIEW_TOKEN`;
- **refuses a `PREVIEW_TOKEN`** with anything but letters, digits, `-` and `_`: it goes into
  the gate's cookie regex, where a `.` would loosen the match;
- **refuses to install** if any placeholder survived substitution, naming the line — the
  guard that a hand-rolled `sed` pipeline does not have;
- **validates before swapping**: `caddy fmt` then `caddy validate` against a scratch file,
  and the live config is replaced by an atomic `mv` only once it parses, so a bad template
  leaves the running site untouched;
- **installs the file readable by Caddy and nobody else**, because it holds both keys: mode
  `640` with the group systemd runs Caddy as (`Group=` in the unit, or `User=`'s own group), or
  `600` when Caddy runs as root;
- **takes group and other access off the preview access logs** (`/var/log/caddy/preview*.log*`)
  that exist when you run `--go`, so only their owner (Caddy) and root read them. They record
  short-link codes (see "What it costs" under short links, below);
- **reloads Caddy, or starts it if it is stopped**, and if Caddy refuses the new config puts
  the previous one back (it stays in `/etc/caddy/Caddyfile.bak` either way) and exits non-zero.
  Versions 1.10.0 to 1.16.26 installed the file readable by root only, which a Caddy running as
  its own user cannot read: if you ran `--go` with one of those, re-run it;
- is **dry-run by default**, because it replaces `/etc/caddy/Caddyfile` wholesale — if the
  box serves anything else through Caddy, read that diff before `--go`.

Bring your own template with `--template=./path/to/Caddyfile`; the same guards apply.

**A template of your own does not pick up changes to the shipped one.** In particular it keeps
whatever gate page it had, and `tosijs-tunnel` keeps saying "the box's Caddyfile does not serve
short links yet" however often you re-run the installer, because short links need routes your
template does not have. To get them, copy from `deploy/Caddyfile` (in
`node_modules/tosijs-ui/deploy/`):

- into the block that gates your previews (`preview_site` in the shipped file), the `@unauthed`
  handler, so a browser without a cookie gets the page with the box for a link or a code:

  ```text
  handle @unauthed {
  	header Content-Type "text/html; charset=utf-8"
  	header Cache-Control "no-store"
  	respond "__GATE_PAGE__" 401
  }
  ```

- into your `{{PREVIEW_DOMAIN}} { … }` block, BEFORE its cookie gate (before `import
  preview_site`), everything from `@codefile {` to the end of `handle @codequery { … }`: the
  `_codes/` file server, its explicit 404, and the two routes that answer `/<CODE>` and `/?t=<code>`
  with the gate page.

The installer fills `__GATE_PAGE__` from `deploy/gate-page.html` in the package, and reads that
file only when your template names it.

You also want a wildcard DNS record (`*.dev.example.com`) pointing at the box, so a new
project needs no registrar visit, and sshd running `GatewayPorts no`.
