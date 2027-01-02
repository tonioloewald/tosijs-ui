From https://ui.tosijs.net/migrating/#edit-links-are-shorter-and-shorter-lived--1110

## Edit links are shorter and shorter-lived — 1.11.0

Only affects `tosijs-ui/site` users running the `tosijs-tunnel` bin. The token is now **7 Crockford
base32 characters** instead of 22, and `linkTtlMinutes` defaults to **5** rather than 15. A
link minted by an older dev server is not redeemable by a newer one; both live in memory, so
this only matters across a restart mid-session.

The token is case-insensitive and forgives the lookalikes — `I`/`L` read as `1`, `O` as `0`,
hyphens ignored — because it is meant to be read off one screen and typed on another.

**Changed again in 1.14.0:** the token is now eight letters with no digits. See
[the token is eight letters](/doc-site-system/#the-token-is-eight-letters-and-you-can-type-it).
