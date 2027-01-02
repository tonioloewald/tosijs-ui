From https://ui.tosijs.net/migrating/#iconsvg-throws-for-a-name-it-cannot-draw-as-one-svg--11619

## `iconSvg()` throws for a name it cannot draw as one SVG — 1.16.19

A stack (`tosi$hat`), a composition rule (`unLock`, `spin90Loader`), a style suffix other
than rotation or flip (`check50o`), a redirect to a missing icon, or a redirect cycle used to
return `undefined`. Each now **throws**, naming the problem. A name nothing would draw still
returns `undefined`. Code that relied on `undefined` for those names should catch, or draw them
with `icons.<name>()` where there is a DOM.
