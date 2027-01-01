From https://ui.tosijs.net/doc-site-system/#a-tunnel-that-opens-with-the-dev-server

##### A tunnel that opens with the dev server

With a [preview host](#host-bootstrap--do-this-once-per-box) set up, `bun start` can open the
tunnel itself. It takes two settings, one from each side:

1. **The project allows a public address**, in its site config: `preview: { tunnel: {} }`. Nothing
   more is needed. The address is `<name>.edit.<the box's domain>`, from the config's `name`, and the
   ports are found for you.
2. **The machine opens tunnels by itself**, set once beside `PREVIEW_HOST` in
   `~/local-secrets/tosijs-preview.env`:

```bash
PREVIEW_TUNNEL=auto
```

The dev server then says where the site is, and who gets in:

```
🌍 https://my-project.edit.dev.example.com
   Nobody gets in without a link: `tosijs-tunnel --link --share` makes one, to look.
   To edit from a device, or where signing in is awkward (a headset): `tosijs-tunnel --link` gives a code.
```

It takes a few seconds, and a little longer the first time, when the address gets its certificate.
The line comes when the address really leads to this server. It prints no link and no code, so its
output is safe in an agent's transcript. The tunnel closes when the dev server does, reopens by
itself after a dropped connection, and `tosijs-tunnel --close` closes it until the next start.

**Who gets in** is whoever you gave a link, a code, or an [edit pass](#global-keys--one-link-for-every-workspace)
to, and whoever your [visitor check](#let-another-service-vouch-for-a-visitor) vouches for. **A static
preview's invite doesn't open it**, as it does a tunnel you open by hand: you may have sent those to
anyone, and nobody decided to show them this workspace. To let somebody look, `tosijs-tunnel --link
--share`. Everything else is as described below.

**What the machine's yes covers.** Every project you run here that allows a tunnel, a repo you have
just cloned too. So it opens only what stays locked, and only on your own box:

- A site that anyone may read (`requireToken: false`) isn't opened.
- An address in the config that isn't under your box's domain isn't used, and neither is a host
  that only the repo names.
- The machine's settings are read from that file and not from the environment, where a project's own
  `.env` would count as yours.

An address makes the project's name public: see "What the hostname discloses" below. To take one
back, remove its route from the box: `/srv/preview/_sites/<name>-tunnel.caddy`, then
`systemctl reload caddy`.

It is not opened in CI, in a test run, with `DEV_NO_TUNNEL=1`, or when `PORT` is in the
environment: that is how a second server is started, for a test lane say, and it would take the
address from the first. The dev server says so, and `tosijs-tunnel` still opens it.

**Tell another tool that it is open**, a board that links to your workspaces, say, with a command
beside the others. It is run once at each launch, without a shell, and `{name}` and `{url}` are the
project's:

```bash
PREVIEW_TUNNEL_OPENED=my-board address {name} "Dev server" {url}
```
