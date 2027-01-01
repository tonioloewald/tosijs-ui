From https://ui.tosijs.net/menu/#popmenutarget-width-menuitems

## popMenu({target, width, menuItems…})

```
export interface PopMenuOptions {
  target: HTMLElement
  menuItems: MenuItem[]
  width?: string | number
  position?: FloatPosition
  submenuDepth?: number   // don't set this, it's set internally by popMenu
  submenuOffset?: { x: number; y: number }
  localized?: boolean,
  showChecked?: boolean,  // if true, scroll checked item(s) into view
  hideDisabled?: boolean, // if true, non-applicable items are hidden (default: shown disabled)
  menuClass?: string,     // extra class(es) on the popup — see "Theming ONE component's menus"
  label?: string // the menu's name for a screen reader (default: the target's own)
  id?: string // an id for the menu, for an aria-controls that says what opened it
  remainOnScroll?: 'remove' | 'follow' // when a scroll moves the target: close (the default) or keep beside it
}
```

`popMenu` will spawn a menu on a target element. A menu is just a `MenuItem[]`.

### Focus and keys

A menu takes focus when it opens, as a native menu does, so a keyboard or screen reader
user is in it rather than left on the button: the first item, or a listbox's checked
option. Up and Down move between items (round the end), Home and End go to the first and
last, Right opens a submenu and Left closes it. When the menu closes with focus still in
it (Escape, or an item whose action leaves focus alone), focus goes back to where it was
when the menu opened, or to the target. A menu opened while you type in a field or an
editor leaves focus there, so an editable `<tosi-select>` keeps filtering as you type.

A screen reader hears the menu's name (the button's, unless you give a `label`), which items are
checked, and which open another menu. An item with a `checked` function has the role
`menuitemcheckbox`, whether or not it is checked now, so a test that looks items up by role finds
it by that. If your target says it opens a menu (`aria-haspopup`) and has `aria-expanded`, that is
kept in step with the menu. An `aria-expanded` alone is about something else, and is left alone.
