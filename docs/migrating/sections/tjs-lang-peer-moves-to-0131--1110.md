From https://ui.tosijs.net/migrating/#tjs-lang-peer-moves-to-0131--1110

## `tjs-lang` peer moves to `^0.13.1` — 1.11.0

Only affects you if you have `tjs-lang` installed (it is an optional peer, for live examples
and `.tjs` sources). `^0.12.0` could not reach 0.13.x — caret pins the minor on `0.x` — so an
adopter on current tjs-lang hit a hard `ERESOLVE`.

**0.12.0 is deprecated on npm**, and the deprecation names this exact combination: *"tosijs-schema
>=1.5.0 breaks the battery atoms' output validation in these versions. Upgrade to 0.13.1."*
Since 1.11.0 also floors `tosijs-schema` at `^1.8.0`, staying on 0.12.0 is the pairing the
upstream author deprecated it over.
