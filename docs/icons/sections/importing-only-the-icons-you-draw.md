From https://ui.tosijs.net/icons/#importing-only-the-icons-you-draw

## Importing only the icons you draw

`icons` carries all of them. To carry only the ones you draw, import each from its own module.
It exports the icon as a function, the same one `icons.name` gives you:

```js:static
import { chevronDown } from 'tosijs-ui/icons/chevronDown'
import { x } from 'tosijs-ui/icons/x'

button(x(), 'Close')
```

Each module registers its icon once, however many modules import it, and brings any icon it
is drawn from (`chevronDown` is `chevronRight` turned), so names, suffixes and composition
work for it as for any icon. The two names that are reserved words export `deleteIcon` and
`packageIcon`. tosijs-ui's components import their own icons this way: a `<tosi-tag>`
carries one icon, not all of them.

A component that draws an icon you name — a menu item's `icon: 'folder'`, a select option's,
a rating's — carries only its own. Import the icon's module, or pass the icon itself where an element is
accepted (`icon: folder()`), and it draws at once. A name that nobody registered still draws: on a page that has
not loaded the whole set, it appears a moment late, like a web font, while the whole set
loads. Import `tosijs-ui/icons` (or anything from `tosijs-ui`) up front to rule that out.

`tosijs-ui/icons/data/<name>` exports the icon's SVG source as a string, for code without a
DOM.
