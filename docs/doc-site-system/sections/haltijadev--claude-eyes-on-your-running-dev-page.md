From https://ui.tosijs.net/doc-site-system/#haltijadev--claude-eyes-on-your-running-dev-page

#### `haltijaDev` — Claude eyes on your running dev page

Set `haltijaDev: true` (or run with `HALTIJA_DEV=1`) and `bun start` gives a coding
agent (Claude) eyes **and hands** on your actual running page via
[haltija](https://github.com/tonioloewald/haltija): read the live DOM, click, type,
run JS, watch console/network, and **screen-capture** the rendered page — on the
real page you have open, with your real session state.

How it stays clean:

- The dev server injects a **one-line loader** into served HTML — a localhost-gated
  runtime `import()` of the local haltija channel's `dev.js`. Because it's pulled
  from the local server at runtime, **haltija is never bundled** (zero build bytes),
  and the `localhost` guard means it **self-disables** anywhere else.
- Injection happens **at serve time only**, so it never lands in the built output —
  your deployed static site is untouched.
- The dev server also **spins up (or reuses) a server-only haltija channel**
  (no desktop app) in `--both` mode: **HTTP 8700** (which the `hj` CLI drives) and
  **HTTPS 8701** (which the injected widget loads, so an HTTPS page has no
  mixed-content). Both certs are mkcert-signed — mkcert is already required for the
  dev server's own HTTPS — so there's no browser warning.

Then drive the page with the `hj` CLI (`hj tree`, `hj eval`, `hj click …`,
`hj screenshot`). The widget shows itself when the channel is active (Option+Tab to
toggle) — no silent snooping. For **screen capture** (`getDisplayMedia`, so no
Electron app needed), click the 🖥 button in the widget once to grant the share;
`hj screenshot` then writes a file and returns its path — no giant base64 in the
agent's context (add `--format webp --scale 0.5` for a compact capture, `--chyron
false` to drop the burned-in caption). Local dev only; off by default.

**Turn it off in an end-to-end lane.** The dev server overrides `haltijaDev` only for
`HALTIJA_DEV=0` (or any other word that isn't `1`, `true`, `yes`, or `on`) and in CI. A Playwright `webServer` you run on your own
machine is neither, so it joins whatever haltija already holds 8700/8701 (another project's
session included) or starts one that nobody looks at, and your tests run against a page with
the haltija widget in it, which your deployed site never has. Set it where the server starts:

```ts:static
// playwright.config.ts
webServer: {
  command: 'bun bin/site.ts', // however you start your dev server
  env: { HALTIJA_DEV: '0' },
  // Without this Playwright kills the server outright, and it leaves its build lock behind.
  gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
},
```

Tell your agent about it in the project's own agent instructions (`CLAUDE.md`,
`AGENTS.md`). `llms.txt` does not mention it: that file is for whoever consumes your
library, and how to run and drive your dev server is not their concern.

> The channel tracks haltija's **`@beta`** dist-tag, where the in-browser WebRTC
> screen capture landed ahead of `latest`.

##### `haltijaDev: 'tunnel'` — drive a page that is NOT on this machine

`true` is localhost-gated, and that gate is exactly what stops the feature working where
it is worth the most: a **VR headset**, or a phone. Debugging in a headset is close to
blind — no readable console, no devtools, no way to inspect the DOM without taking it off,
and taking it off is the thing you cannot do, because the bug is usually _about_ being in
it: viewport, pose, input, stereo layout.

Set `haltijaDev: 'tunnel'` and the channel is also served **same-origin over the tunnel**,
so the page in the headset attaches to the haltija running on your machine and `hj` drives
it exactly as it drives a local page:

```typescript
export default defineSiteConfig({
  haltijaDev: 'tunnel',
  preview: { tunnel: { url: 'https://myproject.edit.dev.example.com' } },
})
```

Redeem an edit link on the device (`tosijs-tunnel --link` gives you an 8-letter code),
load the page, and it appears in `hj windows` like any other.

**Why it is a separate opt-in, not part of `true`.** `true` means "an agent may drive the
page on this machine", and the localhost gate is what makes that safe to leave on.
Upgrading must never silently turn that into "an agent may drive the page wherever it is
reachable". `HALTIJA_DEV=1` deliberately does **not** enable it either — that variable is a
convenience toggle, and this is not a convenience.

**What authorizes it.** Every piece — the loader, the component, and the socket — requires
a **live dev session that may write** (a share link's or the view key's read-only session
does not count), the same credential that gates source writes, decided by the same predicate
(`mayDriveWithAgent`, which delegates to `mayWriteSource`). The component and the socket must
also come from the workspace's own origin. Driving a page
with an agent is at least as powerful as writing source, so it gets no weaker a gate. As
everywhere else in this server, what authorizes is the **listener**, not the peer address —
a reverse tunnel counterfeits "local" by construction. Unauthorized requests get a **404**,
not a 403: whether this project enabled the bridge is nobody's business but the session
holder's.

**Why same-origin.** Over the tunnel, `localhost` is the **headset**. Every hardcoded
`https://localhost:8701` in the upstream loader chain resolves on the wrong machine. So the
dev server serves the two things the page actually needs — the component and the socket —
from the page's own origin under `/__haltija/`, and relays the socket to the local channel.
Nothing has to reach _into_ the device: the page dials **out**, which is what makes this a
relay rather than a hole.

**Requires haltija to be running** on your machine (`bun start` starts the channel). If it
is not, the component proxy answers `502` and says so rather than failing silently.

**What the session gate does NOT cover.** Everything above is about _our_ relay, and the relay
is gated. But enabling `haltijaDev` at all means haltija itself is running, and **its own port
is a separate surface we do not gate**. A default haltija binds beyond loopback, answers
`Access-Control-Allow-Origin: *`, and with no token set an unauthenticated caller — script on
any origin in a browser on the same machine, or anything on your LAN — can reach
`POST /terminal/command`, which spawns a shell. That is
[haltija#40](https://github.com/tonioloewald/haltija/issues/40), it is open, and it is a
deliberate posture question upstream rather than an oversight (the obvious per-endpoint patches
break the tunnel case itself).

So: set **`HALTIJA_TOKEN`** if you enable this on a network you do not control. It only became
genuinely usable in haltija 1.12.6 — before that the widget never sent the token, so requiring
one broke every page-side feature, which is why older advice said to skip it. Do not read our
404-on-unauthorized as covering the channel underneath; it covers the bridge, not the port.
