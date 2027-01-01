From https://ui.tosijs.net/icons/#building-an-icon-vocabulary

### Building an icon vocabulary

You don't need to spell out the DSL every time. The real power is in
defining named patterns that become your application's icon language.
For example, a `remove` prefix that overlays a trash icon:

    iconRules.push({
      prefix: 'remove',
      apply: (baseName) =>
        `trash75o_actionColorS$${baseName}50o`,
    })

Now `removeUser`, `removeFile`, `removeProject` all just work — and
they're consistent. If you redesign the trash icon or change
`--action-color`, every "remove" icon updates automatically.

You can also use `defineIcons` for one-off named compositions. Then just
use `icons.cloudSync()` or `<tosi-icon icon="cloudSync">`: the composition
is invisible to consumers of the icon.

```js
import { defineIcons, icons } from 'tosijs-ui'

defineIcons({
  cloudSync: 'spin120Loader40s_30x$cloud',
  secureShield: 'lock50s75o_10y$shield',
  newFile: 'plus75o60s25x25y$file',
})

preview.style.setProperty('--tosi-icon-size', '48px')
preview.append(icons.cloudSync(), icons.secureShield(), icons.newFile())
```
```test
test('named compositions draw their composites, not the placeholder', () => {
  // A spin layer is a composite of its own, so count only the outer ones.
  const composites = preview.querySelectorAll(':scope > .tosi-icon-composite')
  expect([...composites].map((icon) => icon.dataset.icon)).toEqual([
    'cloudSync',
    'secureShield',
    'newFile',
  ])
  for (const composite of composites) {
    expect(composite.querySelectorAll('svg').length).toBeGreaterThan(1)
  }
})
```
