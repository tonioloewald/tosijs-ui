From https://ui.tosijs.net/doc-site-system/#link-security--pick-your-level

#### Link security — pick your level

A link is redeemable for **5 minutes**, as many times as you like, and hands over a session
cookie. The cookie is the durable credential; the link only delivers it. For those five
minutes the link is a bearer token — anyone who sees the URL can mint a session — which is a
deliberate trade: a credential too painful to use is one people route around, and the
measured alternative was developers abandoning the tunnel to type LAN IP addresses instead.

```typescript
tunnel: {
  linkPolicy: 'single-use',  // spend it on first redemption
  linkTtlMinutes: 2,         // …and narrow the window
}
```

**This default was deliberately loosened.** Links used to be single-use, and that collided
with the feature's own purpose: glance at a link and close the tab and you need a new one;
open it on your laptop, then reach for your phone, and it is dead — in a workspace built for
reading your uncommitted tree _on a phone_. One project replaced it with a never-expiring
link of their own. That is the argument: security people route around is not security, it is
friction plus a weaker system built beside it.

So the bound moved from _uses_ to _time_. A token scraped from a log or a chat preview is
still worthless — after the window closes rather than after the first redemption — and the
window is short and configurable.

**Ratchet up** with `linkPolicy: 'single-use'` when a link travels somewhere you do not
control (pasted into a shared channel, say), and shorten `linkTtlMinutes`. **Ratchet down**
with a longer TTL for a link you want to keep working across a session. Widening reuse never
widens lifetime: an expired link is refused under either policy.
