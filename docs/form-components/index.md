# Form Components

<!--{ "pin": "bottom", "order": 2 }-->

Form-associated custom elements — inputs, selects, and editors that participate
in native `<form>` (and `<tosi-form>`) submission and validation.

## Naming a control

A screen reader says a control's name when you land on it, and what the control shows (a
caption, a colour, some stars) is its value, not its name. Name every one, as you would an
`<input>`, in any of these ways, in this order of precedence:

- `aria-labelledby`, the ids of elements whose text names it
- `aria-label` or `title`
- a `<label>` around it, or one whose `for` is its `id`

```html:static
<label>Service <tosi-rating name="service"></tosi-rating></label>
<tosi-month title="Arrival" selectable></tosi-month>
```

The control takes the name inside, to the element that has the focus. The same goes for
[tables](/data-table/), [tabs](/tab-selector/), and [dialogs](/dialog/), and a
`<tosi-segmented>` takes its name from the text inside it if nothing else names it. A
`<tosi-otp>` takes only an `aria-label`, its own `label`, or a `<label>`.

<!-- toc -->
- [color input field](/color-input/)
- [filter](/filter-builder/)
- [forms](/form/)
- [month](/month/)
- [one-time code](/otp/)
- [password strength](/password-strength/)
- [rating](/rating/)
- [rich text](/rich-text/)
- [search-field](/search-field/)
- [segmented select](/segmented/)
- [select](/select/)
- [tag-list](/tag-list/)
<!-- /toc -->
