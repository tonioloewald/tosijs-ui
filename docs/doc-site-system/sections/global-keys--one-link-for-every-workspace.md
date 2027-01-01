From https://ui.tosijs.net/doc-site-system/#global-keys--one-link-for-every-workspace

#### Global keys — one link for every workspace

The links above hand one workspace to one device, so every extra project means another
redemption, and a link only brings its browser back after a restart for a day. With several
projects tunnelled through one box, that is the recurring cost. The box can instead hold two
machine-wide keys:

| key                  | opens                                                          |
| -------------------- | -------------------------------------------------------------- |
| `PREVIEW_EDIT_TOKEN` | every static preview, and every workspace **for editing**      |
| `PREVIEW_TOKEN`      | every static preview, and every workspace **read-only**        |

`PREVIEW_TOKEN` is the static previews' invite secret you already have; the edit key is new
and optional. Put both in `/etc/caddy/preview.env` on the box (and re-run
`tosijs-caddy-install`, as after every tosijs-ui upgrade, so the box runs the current template), and the same values in `~/local-secrets/tosijs-preview.env` on each
machine that runs a dev server (or in its environment):

```bash
PREVIEW_TOKEN=<the view key>
PREVIEW_EDIT_TOKEN=<the edit key>
```

`tosijs-tunnel` then prints a **single-use link** for each key, which carries a one-use code,
never the key:

```
   Single-use links: each opens this workspace, then keeps that browser in every
   workspace on the box (and its root list) for 30 days:
   edit: https://ui.edit.dev.example.com/?t=KFMRPWQT
   view: https://ui.edit.dev.example.com/?t=HDTXBNEJ  (read-only)
```

Opening one starts a session in this workspace and sets an `HttpOnly`, `Secure` cookie across
the preview domain that lasts 30 days. A view link sets the view key. An edit link sets a
**pass for that one device**, signed with the edit key, so the key itself never reaches a
browser, and each device can be revoked on its own (see "Devices" below); it sets the view key
too, which is what opens the box's root list and the static previews. From then on that
browser opens every workspace holding the key, and the box's root list, without another link,
across dev-server restarts. The code is spent by the first browser that uses it, and both kinds
expire after 5 minutes: the cookie is what lasts, not the code that delivers it.
`tunnel.linkTtlMinutes` can shorten that window but not lengthen it, and `tosijs-tunnel` refuses
`--share-ttl` with `--global`. To give someone view access later, send them a plain `--link --share` link instead.
`tosijs-tunnel --link --global` prints a fresh edit one, and `--link --global --share` a fresh
view one. Plain `--link` and `--link --share` are unchanged: reusable for their window, and
they open this workspace only.

The tunnel offers a link only when it means what it says: the workspace accepts that key, and
the box holds the same one. It reads the box's `PREVIEW_DOMAIN` and a sha256 of each key over
ssh (the keys stay on the box), and when it cannot offer a link it prints why, such as a key
that differs between this machine and the box.

The **view** key can also be given by hand at any preview host with `?t=<view key>`; add
`&to=<label>` to be sent on to `<label>.<preview domain>`. `to` takes DNS labels only, so it
cannot redirect anywhere else. The **edit** key has no URL form (since 1.16.31): a URL holding
it would be a permanent bearer token for writing source on every workspace, sitting in browser
history and anywhere it was pasted. Use `tosijs-tunnel --link --global`.

With the cookie set, the box's root, `https://dev.example.com/`, is where you pick a workspace:
it lists every registered one and asks each what your key opens there (`edit`, `view`, or
nothing), and a workspace that is offline, or whose dev server predates tosijs-ui 1.16.26, says
it is not answering. A dev-server restart costs you nothing, which matters because `bun start`
restarts on any edit to a file in its import graph, examples in component sources included. The
next page load trades the cookie for a fresh session, and so does the next save from a page that
was open across the restart: a request from the workspace's own page renews the session in
place, so an unsaved edit is never lost to a reload, and so does the haltija bridge's
reconnection. "Own page" takes evidence: `Sec-Fetch-Site: same-origin`, or an `Origin` that is
this host. A request from another workspace's page gets nothing though it carries the same
cookie, and so does one with neither header (a script, `curl`). A session opened from a plain
`--link` holds no key, but it comes back the same way for a day: see "Restarts" below. A session started from the view key can browse and never save, never
drive the page with an agent.

**Use long keys.** The box compares them with no rate limit in front, unlike the link codes,
so both must be at least 24 letters, digits, `-` or `_`; the installer refuses a shorter edit
key, and the dev server ignores a short key and says so at launch. The two must differ.

**Devices.** Every `--link --global` edit link is a pass for one device, recorded on the box
when the link is printed. Name the device with `--label`:

```bash
tosijs-tunnel --link --global --label="iPad"   # a link for one device, named
tosijs-tunnel --devices                         # every pass issued, newest first, and which are revoked
tosijs-tunnel --revoke=k3v9x2mq7a               # end that device's edit access, on every workspace
```

Revoking adds the id to `revoked.txt` beside the box's root list. Every workspace sweeps that
list once a minute and ends the sessions a revoked device already holds when the sweep sees it.
To honour a new pass it uses its copy of the list, refreshing it behind the request once the
copy is a minute old, so a pass can be honoured on a copy up to ten minutes old while the box
is slow to answer. Revoking removes EDIT access only: an edit link also gave
that device the shared view key, so it can still browse, read-only, until you rotate the view
key. A workspace that cannot read the list (and has no copy less than ten minutes old) honours
**no** new pass until it can: it fails closed. Sessions a pass already opened carry on until
they expire (24 hours) or a readable sweep ends them. A pass also expires 30 days after it was issued (a
workspace refuses one claiming longer); a fresh link gives a fresh one.

Edit links from tosijs-ui 1.16.30 and earlier set the raw edit key as the cookie. That cookie no
longer opens a workspace, and a new link expires it, so each device needs one new
`--link --global`. The box itself still accepts it for the root list and the static previews,
because the dev servers present the edit key there to read `revoked.txt`.

**If you used `--global` edit links or `?t=<edit key>` on 1.16.26–1.16.30, rotate the edit
key.** Those versions put its raw value in browser cookies (for 30 days) and URLs (so browser
history and anywhere one was pasted), and in 1.16.31 that same value signs every device pass:
anyone holding a copy could sign passes of their own that `--revoke` cannot see. Set a new
`PREVIEW_EDIT_TOKEN` in `/etc/caddy/preview.env` on the box and in
`~/local-secrets/tosijs-preview.env` on each machine, re-run `tosijs-caddy-install --go`, and
restart the dev servers. Upgrade every project that tunnels through the same box first: a new
edit link expires the old `tosi_edit` cookie, so a workspace still on tosijs-ui 1.16.30 or
earlier then opens read-only in that browser.

**What it costs.** The view key is still a shared value in the cookie, because Caddy can only
compare a fixed value: a leaked view cookie is read access until you rotate the view key (edit
both files, re-run the installer, restart the dev servers). From 1.16.31 the edit key only signs
passes and never reaches a browser. Rotating it invalidates every pass at once; revoking ends
one device's edit access.

**The view key is your preview invite.** Everyone you have given a static-preview link (or its
30-day cookie) can also read every workspace that accepts the view key while it is up,
`requireToken` or not. That is what "global view" means here; if some of those people should
not see live work, set `tunnel.globalKeys: false` on that project, or rotate the invite
secret. A workspace that [opened its own tunnel](#a-tunnel-that-opens-with-the-dev-server) never
accepts the view key. The cookie is
`HttpOnly` and `Secure`, it goes only to hosts under your preview domain, and a page on one of
them cannot use it to write to another: source and data writes over the tunnel are refused
unless they come from the workspace's own origin (sibling hosts are the same *site*, so
`SameSite` alone would not stop them).

**Per project.** `tunnel.globalKeys: 'view'` lets either key browse a workspace from the list
and neither edit it; `false` makes it ignore both keys, so only its own `--link` opens it. Any
other value accepts neither key and says so at launch.

**Not logged.** The shipped Caddyfile redacts `t` and `token` from the URIs in its access log
(`/var/log/caddy/preview.log`), and Caddy keeps cookies out of it. Versions before 1.16.28
logged them: if you ever visited `?t=<key>` on such a box, scrub or delete the old logs
(`preview*.log*`), or rotate the key.
