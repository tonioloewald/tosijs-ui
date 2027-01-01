From https://ui.tosijs.net/doc-site-system/#sending-a-link-to-a-person---link---share

#### Sending a link to a PERSON: `--link --share`

Everything above is tuned for **device** handoff — you read a code off one screen and type it
into the headset in your hands, seconds later, and you want to edit. **Human** handoff is a
different shape and has its own flag:

```bash
tosijs-tunnel --link --share                 # read-only, 24 hours
tosijs-tunnel --link --share --share-ttl=120 # …or two
```

A share link is **read-only**: whoever opens it can browse the workspace and cannot save
source. That capability is exactly what pays for the long life, which is why it is one flag
rather than `--ttl` plus `--read-only` — two orthogonal knobs would let you build the thing
nobody should have, a week-long write-capable token sitting in a chat log, and nothing would
stop you. For the same reason `linkTtlMinutes` is the wrong place to solve this: raising it
gives you a long-lived link that can still write.

The session it mints is narrowed to match, and expires after **7 days** rather than the usual
30 — it belongs to someone else, so its horizon should be the demo rather than your dev
server's uptime. A `--share-ttl` beyond that is capped, because past it the link would outlive
the credential it can hand over.

It also ignores `linkPolicy: 'single-use'`. A link you text gets opened when the recipient
gets to it, sometimes twice, sometimes after being forwarded to the person who actually needed
it — and spending it on first redemption is the friction that led one adopter to replace the
whole mechanism with a permanent token of their own.

> **This still needs your machine on.** A share link fronts the *running dev server*. If you
> text one at 17:00 and your laptop sleeps, it is dead by the time they click it — which reads
> as *your feature is broken*, not *your link expired*. For a demo that has to survive your
> laptop, use the static preview.

`requireToken` defaults to **`true`**: a workspace mirrors an uncommitted tree, and the
hostname is not a secret — Let's Encrypt publishes every certificate it issues to public
Certificate Transparency logs, so the URL is discoverable by construction. If you want to
show someone the site, point them at the static preview; that is what it is for.

**What the hostname discloses, and what to do about it.** The edit host's _existence and
name_ are public by construction, even though its content is session-gated. Choose
accordingly:

- **Project name public, content private** — the normal case. Nothing to do; the session
  gate carries the weight. This is the posture the defaults assume.
- **Project _name_ sensitive** — use a random string as the subdomain. `tunnel.url` is
  arbitrary and self-registration doesn't care: `https://khx7q2mwp4.edit.dev.example.com`.
  CT logs then show only that something unnamed exists.
- **Project _existence_ sensitive** — don't use this feature. A public hostname whose
  existence must be secret is a contradiction, and no naming scheme fixes it.

A random-string hostname is a **capability**, and hostnames leak through different
channels than links do — DNS queries, browser history, `Referer`. It buys obscurity of
the name; it is never a substitute for the session gate.

> Not recommended: a wildcard certificate (`*.edit.dev.example.com` via DNS-01) would
> keep individual names out of CT entirely, but it puts a DNS API credential on the
> preview box — escalating a box compromise from "the previews it serves" to
> "cert-minting for the whole zone". That is the wrong trade for a convenience feature,
> and needing no credentials at all is exactly what makes on-demand HTTP certs and
> self-registration clean.

Writing source additionally requires [`editableSources`](#build-toggles--dev-server) to be
enabled. Note the two gates compose but are not the same: `editableSources` says _this
server may write to disk at all_; the session says _you may ask it to_.

The box should also run sshd with `GatewayPorts no`, so the forwarded port binds the
box's loopback rather than the internet. That is defence in depth, not the wall — verify
it yourself with `sshd -T | grep gatewayports`.
