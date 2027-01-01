From https://ui.tosijs.net/doc-site-system/#short-links-devexamplecomcode-or-type-the-code-into-the-box

#### Short links: `dev.example.com/<CODE>`, or type the code into the box

An edit link names its workspace (`https://ui.edit.dev.example.com/?t=RCQAMHFX`), and on a
headset `/`, `=` and digits are each a trip to another keyboard page. So the tunnel also tells
the box which workspace minted the code, and prints a short form with the code in two groups,
which are easier to hold in your head than eight letters:

```
🔗 Single-use link (that browser keeps every workspace for 30 days):
   https://ui.edit.dev.example.com/?t=RCQAMHFX
   https://dev.example.com/RCQAMHFX   (the same link, shorter)

   code:  RCQA MHFX   (type it into the box at dev.example.com; case doesn't matter)
```

On a headset, the shortest route is to open `dev.example.com` (letters and dots only) and type
the eight letters into the box on the page that opens. That box is on the page a browser
without a cookie sees, and on the root list too, because a browser that still holds the view
cookie lands there instead. The box also takes a whole link pasted in, and follows it only to
a host under your preview domain. `?t=<code>` at the root, or on any preview host, works the same.

How it works: `tosijs-tunnel` writes `/srv/preview/_codes/<CODE>` on the box, holding the full
link, and sweeps codes past their five minutes. The box's gate page (`deploy/gate-page.html`,
embedded by `tosijs-caddy-install`) reads it and goes there, so the code is still redeemed by
the dev server that minted it, at the rate above. The codes of `--link`, of `--link --global`, and
of the links printed at tunnel start are recorded. A `--share` link's is not: it lasts longer than
the box keeps a code, so it works at the workspace's own address only, and the command says so.

**What it costs.** The box answers "is this a live code?" with no rate limit in front, so a
guesser can test codes there faster than at the workspace. At a sustained 2,000 requests a
second for a code's whole five minutes, the odds of hitting a given live code are about **1 in
100,000**, against 1 in 18 million at the workspace. That was judged worth it for typing a short
link on a headset (the maintainer's call, 1.16.33). Short-link codes appear in the box's
access log as paths, unredacted; a code there is spent or expired within five minutes. Keep the
log readable only by root and the Caddy user. Caddy 2.6 (Debian's) has no setting for a log
file's mode, so `tosijs-caddy-install --go` takes group and other access off every
`/var/log/caddy/preview*.log*` that exists when it runs. That is what is guaranteed: the files
present at install time. A log Caddy creates afterwards (the first one on a new box, or the next
file when it rolls) gets whatever mode Caddy gives it, so check with `ls -l /var/log/caddy`, or
re-run `--go` once Caddy has written the log.

The **session** token is untouched at 128 bits. It lives in an HttpOnly cookie, is never
typed, and is the credential that actually authorises writes. That asymmetry is the design;
only the half a human has to transcribe got shorter.
