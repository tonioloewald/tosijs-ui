From https://ui.tosijs.net/menu/#theming-one-components-menus

## Theming ONE component's menus

A menu wears the theme's surface and text (`--tosi-surface`, `--tosi-text`), and its hover,
press and separators are washes of its text colour, so it reads in a dark theme with nothing
set. `--menu-item-color`, `--menu-item-hover-bg`, `--menu-item-active-bg` and
`--menu-item-active-color` still override them.

An item is `--menu-item-height` high, and higher if its caption doesn't fit on one line: it wraps,
so that nothing is cut off at large text sizes.

Menu metrics are all theme variables — `--menu-item-height`, `--menu-item-padding`,
`--menu-bg`, `--menu-inset`, `--menu-separator-margin`, `--menu-item-gap`. Setting them on
your component **does not work**, and it is worth knowing why rather than concluding they are
broken: the popup is built per-invocation and mounted in a `<tosi-float>` at the end of the page
(or of the modal dialog it is opened in), so it is not a descendant of whatever opened it. Custom
properties inherit down the DOM, so there is nothing for them to inherit from.

The only selector that reaches it is `:root` — which restyles **every** menu on the page,
including the doc system's own if your component is documented on a `tosijs-ui/site` site. A
component reaching out to re-theme the page around it is the wrong direction.

So pass a class:

```typescript
popMenu({ target, menuItems, menuClass: 'my-editor-menu' })
```

```xml
<tosi-menu menu-class="my-editor-menu" icon="menu"></tosi-menu>
```

```scss
.my-editor-menu {
  --menu-item-height: 30px;
  --menu-item-padding: 0 16px;
}
```

The class lands on the popup beside `xin-menu tosi-menu`, takes a space-separated list, and
**propagates to submenus** — which are separate popups, so without that the theming would
apply at the top level and silently revert one level down.

`<tosi-select>` takes the same `menu-class` attribute for its listbox, which mounts the same
way.
