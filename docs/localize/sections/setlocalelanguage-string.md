From https://ui.tosijs.net/localize/#setlocalelanguage-string

## `setLocale(language: string)`

```js
import { button, p } from 'tosijs'.elements
import { setLocale } from 'tosijs-ui'

preview.append(
  p(
    button(
      {
        onClick() {
          setLocale('en-US')
        }
      },
      'setLocale("en-US")'
    )
  ),
  p(
    button(
      {
        onClick() {
          setLocale('fr')
        }
      },
      'setLocale("fr")'
    )
  ),
  p(
    button(
      {
        onClick() {
          setLocale('qq')
        }
      },
      'setLocale("qq") (see console for error message)'
    )
  ),
)
```

If you want to directly set locale, just use `setLocale()`.

`setLocale` takes the best match in the table: the exact locale, else the first locale in
the same language, so `setLocale('de-AT')` picks `de` and `setLocale('en-GB')` picks `en-US`.
A language the table doesn't have logs an error and changes nothing. With no argument it
uses the device's language (`navigator.language`), which is what a "Same as device" setting
wants.

`bestLocale(language)` returns that match (or `undefined`) without switching to it.
