From https://ui.tosijs.net/schema-form/#localization

## Localization

The form's own chrome — the *Add …* button and the reorder tooltips — goes through
[`localize`](/localize/), and the form **rebuilds when the locale changes**, so switching
language does not leave one form behind in the old one.

A curated form adds one more string, `Problems in fields not shown here`, and proposals add
`Proposed`, `Accept`, `Reject` and `Proposed changes to fields not shown here`.

**Labels from your schema are shown as written.** A property's `title`, a curation's
`caption` and `help`, and a section's title are never humanised or passed through
`localize`: they are your data, and a schema generated from data (one property per company,
titled with the company's name) shows those names untouched. Only a property with no `title`
gets a label derived from its key (`firstName` becomes `first name`).

The add button's key is the whole sentence, `Add {item}`, with the item name interpolated
afterwards. Building it as `'Add ' + label` would leave a translator with a dangling fragment
and no way to move the placeholder to where their language puts it.

Labels that come from your **schema** are not localized — a `title` is your string, and a
humanised property name is a data name rather than a UI string. Localize them in the schema if
you need to.
