From https://ui.tosijs.net/localize/#without-a-dom

## Without a DOM

`tosijs-ui/localize-core` has `localize`, `localizeOptional`, `localizePhrase` (each with
`{ locale }`), `initLocalization`, `setLocale`, `bestLocale`, `setLocalizationLayers`,
`setMissingLocalizationHandler` and `warnMissingLocalization` without the elements, so code that only translates can import it where
there is no DOM: a formatting module, a test without happy-dom, `tjs check`.

```js:static
import { initLocalization, setLocale, localize } from 'tosijs-ui/localize-core'
```

`tosijs-ui/localize` and `tosijs-ui` export the same functions, so all three entry points
share one table and one current language. When `tosijs-ui/localize` loads, that state moves into `i18n`, and
a table loaded before then carries over. `i18n` itself isn't in the core: it's a tosijs
observable, and tosijs needs a DOM to import.
