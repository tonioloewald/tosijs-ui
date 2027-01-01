From https://ui.tosijs.net/localize/#leveraging-tosilocalized-automatic-updates

## Leveraging TosiLocalized Automatic Updates

To redraw your own UI when the language changes, observe `i18n.locale`. `observe` returns
the function that stops it:

```
const stop = i18n.locale.observe(redraw)
// when that UI goes away
stop()
```

If you want to leverage TosiLocalized's automatic updates you simply need to
implement `localeChanged` and register yourself with `TosiLocalized.allInstances`
(which is a `Set<AbstractLocalized>`). `localeChanged` is what a locale change calls;
an instance without one throws, and stops every instance after it updating.

Typically, this would look like something like:

```
class MyLocalizedComponent extends Component {
  ...

  // register yourself as a localized component
  connectedCallback() {
    super.connectedCallback()

    TosiLocalized.allInstances.add(this)
  }

  // avoid leaking!
  disconnectedCallback() {
    super.disconnectedCallback()

    TosiLocalized.allInstances.delete(this)
  }

  // presumably your render method does the right things
  localeChanged = () => {
    this.queueRender()
  }
}
```
