From https://ui.tosijs.net/doc-site-system/#by-hand

##### By hand

```bash
tosijs-tunnel            # open the tunnel (foreground; Ctrl-C closes it)
tosijs-tunnel --status   # is one already up?
tosijs-tunnel --link     # print a fresh edit link + its 8-letter code (5 min)
tosijs-tunnel --close    # close any tunnel this project opened
```

**How the gate works.** `--link` prints a URL carrying a short-lived token (see _Link security_ below). Opening it
once exchanges the token for a durable `HttpOnly; Secure; SameSite=Lax` session cookie
and redirects to the same URL with the token stripped — so the token never lands in
history, in the address bar, or in a `Referer`. A second window shares the cookie. A link
that has already been used says so rather than failing silently, because a chat app's
link-preview bot will often spend it before you click.

**What authorizes a write is the LISTENER, not the peer or a header.** The dev server
binds a separate loopback-only port for tunnel traffic; anything arriving there needs a
valid session to write, whatever its address claims. This matters because a reverse
tunnel counterfeits "local" by construction — an earlier design inferred "local" from
absent `X-Forwarded-*` headers and therefore failed _open_ for every forwarder that
omits them.

| option                  | default                       | purpose                                                                                                    |
| ----------------------- | ----------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `tunnel.url`            | `<name>.edit.<box's domain>`  | the authenticated public URL fronting the workspace                                                        |
| `tunnel.requireToken`   | `true`                        | require a session even to VIEW; set `false` for a live read-only audience                                  |
| `tunnel.globalKeys`     | `true`                        | accept the preview host's [global keys](#global-keys--one-link-for-every-workspace): `'view'` for the view key only, `false` for neither |
| `tunnel.linkPolicy`     | `'window'`                    | `'window'` — a link is redeemable repeatedly until it ages out; `'single-use'` — spent on first redemption |
| `tunnel.linkTtlMinutes` | `5`                           | how long an EDIT link stays redeemable (write-capable, so keep it short)                                    |
| `tunnel.shareTtlMinutes`| `1440`                        | how long a `--share` link stays redeemable; read-only, capped at 7 days                                     |
| `tunnel.remotePort`     | a free one                    | loopback port on the box, used if no other project has it. There is seldom a reason to set it |
| `tunnel.localPort`      | `port + 1`, or a free one     | the loopback port the tunnel forwards to                                                                   |

**The tunnel forwards only to this project's own listener.** The dev server opens its tunnel
listener only when the site config has a `preview.tunnel` block (an empty `tunnel: {}` will
do), and it records the port it bound, or why it could not bind it, in the build lock it holds
for the project. `tosijs-tunnel` reads that record and refuses to open unless a live dev server
of this project vouches for the port it is about to forward. Asking the port itself cannot tell
you whose server answers. When `port + 1` is taken, as it is beside a project on the next port
number, the dev server listens on any free port. `tosijs-tunnel --status` prints the reason it
would refuse. An explicit `--local-port=` is forwarded as given, for a site served by something
other than the dev server, and the bin says that it did not check it.

**An address leads to one project.** The tunnel is forwarded first, on a port that no other project's
address points at, and only then does the address point at it. That goes for a port you set too: if
another project has it, a free one is used, and you are told. An address that is another project's is
refused. Then the address itself is asked, and it is announced when this very dev server answers.
Projects on versions before 1.21.4 don't check, so upgrade every project that uses the box.

**It follows the dev server.** The tunnel closes when the server stops, opens again when it is back,
on whatever port, and reconnects by itself after a dropped connection. There is one for each
checkout, which `--status` and `--close` mean, whatever else is running.
