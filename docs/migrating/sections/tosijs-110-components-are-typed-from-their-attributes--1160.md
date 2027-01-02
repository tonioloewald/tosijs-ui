From https://ui.tosijs.net/migrating/#tosijs-110-components-are-typed-from-their-attributes--1160

## tosijs 1.10: components are typed from their attributes — 1.16.0

tosijs-ui now needs **tosijs `^1.10.3`**; upgrade it alongside. Nothing changes at runtime. What
changes is what TypeScript knows about a component instance:

```typescript
const rating = tosiRating()
rating.max        // number — was unknown to TypeScript on tosijs 1.9
rating.maxx       // now a type error (a typo)
rating.readonly = 'yes' // now a type error (wrong type)
```

So TypeScript code that read or wrote a property a component does not have, or with the wrong
type, stops compiling. That is the point: those were bugs the old typing hid. (Our own
migration found one: filter-builder read a `selectedIndex` that `<tosi-select>` never had, and
returned an empty string every time.)

**Your own components** built on tosijs `Component` get the same benefit by moving
`static initAttributes` into the class header, as tosijs's migration notes describe:

```typescript
// before
class MyWidget extends Component<MyParts> {
  static initAttributes = { size: 3, label: '' }
}
// after
class MyWidget extends withAttributes({ size: 3, label: '' })<MyParts> {}
```

Element-creator arguments are not typed by this: `tosiRating({ maxx: 1 })` still compiles.
