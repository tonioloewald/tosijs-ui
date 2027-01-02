From https://ui.tosijs.net/component/#importing-an-npm-package

## Importing an npm package

An example can import what the page has: `tosijs`, `tosijs-ui` and its parts, and whatever else the
site puts in the page's context. With `importResolver: true` in the site config it can import any
other package from npm too, which the browser fetches from a CDN:

```js:static
import confetti from 'canvas-confetti'
import { nanoid } from 'nanoid@5'

preview.append(nanoid())
confetti()
```

- A name can have a version or a path: `three@0.170`, `date-fns/format`. With no version you get the newest
  on the day somebody reads the page, and it runs in your page, so name one.
- They come from jsDelivr, and `react` and `react-dom` from esm.sh, which gives them one copy of React. A
  package that uses React brings a copy of its own unless you import it from there too: `esmsh/…`.
  Say otherwise for a site (`importResolver: { defaultCdn: 'esmsh' }`), or for one
  import, by putting the CDN's name first: `esmsh/preact`, `jsdelivr/…`, `unpkg/…`, `github/…`.
- The build checks that an example parses, and doesn't fetch what it imports.
