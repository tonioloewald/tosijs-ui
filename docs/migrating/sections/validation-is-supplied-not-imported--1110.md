From https://ui.tosijs.net/migrating/#validation-is-supplied-not-imported--1110

## Validation is supplied, not imported — 1.11.0

If you use `<tosi-schema-form>`, `<tosi-crud>` or an editable `<tosi-table>` **from ESM**, add
one line. Nothing else changes, and nothing breaks silently — a form with no validator warns
in the console and reports `validationAvailable === false`.

```js:static
import { setSchemaValidator } from 'tosijs-ui'
import { validate, inferSchema, unenforcedKeywords } from 'tosijs-schema' // ^1.8.0

setSchemaValidator({ validate, inferSchema, unenforcedKeywords })
```

**Pass all three.** `unenforcedKeywords` is what lets a field ask the validator *"do you
actually check this keyword?"* — omit it and the form falls back to a list frozen at
tosijs-schema 1.7.0 and labels every `oneOf` and `exclusiveMinimum` field "not validated"
while it is being validated.

Nothing to do if you load the CDN `<script>` build or use `tosijs-ui/site` — both register it
themselves.

**Why it changed.** A bare `import('tosijs-schema')` in shipped code is either resolved by
your bundler — which fails the build for anyone who did not install it, including people using
only `<tosi-table>` — or left external, which cannot resolve in a browser and kills validation
for everyone. Both were measured; there is no third option. Asking for two functions instead
of a package also means anything can supply them: an Ajv wrapper, a house validator, a stub.
