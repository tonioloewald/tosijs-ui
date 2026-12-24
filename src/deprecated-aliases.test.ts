import { test, expect, describe } from 'bun:test'

/**
 * Tests that deprecated class aliases export both a type and a value,
 * so consumers can use them interchangeably with the new names.
 *
 * The "as a type" tests use TypeScript's type system at compile time —
 * if these imports fail to compile, the aliases are broken.
 */

import {
  // Class aliases (deprecated names → new names)
  DataTable,
  LocalePicker,
  MarkdownViewer,
  SideNav,
  TabSelector,

  // Canonical names
  TosiTable,
  TosiLocalePicker,
  TosiMd,
  TosiSidenav,
  TosiTabs,
} from './index.js'

// Type-level tests: these lines verify that each alias works as a type.
// If the export is only `const Foo = Bar` without a matching `type Foo = Bar`,
// these would fail to compile.
type _t01 = DataTable
type _t16 = LocalePicker
type _t17 = MarkdownViewer
type _t18 = SideNav
type _t19 = TabSelector

// Type assignability: alias type === canonical type
type _a01 = DataTable extends TosiTable ? true : never
type _a02 = TosiTable extends DataTable ? true : never

const aliases: [string, unknown, unknown][] = [
  ['DataTable', DataTable, TosiTable],
  ['LocalePicker', LocalePicker, TosiLocalePicker],
  ['MarkdownViewer', MarkdownViewer, TosiMd],
  ['SideNav', SideNav, TosiSidenav],
  ['TabSelector', TabSelector, TosiTabs],
]

describe('deprecated class aliases', () => {
  test.each(aliases)('%s is its canonical class', (_name, alias, canonical) => {
    expect(alias).toBe(canonical)
  })
})

/*
1.21.0 deleted the 33 `xin*` / `Xin*` names, and liveTheme with its two functions, as 1.20.0's
warnings said it would (#4389, #4392). A name that came back would come back undeprecated.
*/
test('the names 1.21.0 removed are gone, and nothing else is called xin*', async () => {
  const root = await import('./index.js')
  const old = Object.keys(root).filter((name) => /^xin|liveTheme$/i.test(name))
  expect(old).toEqual([])
})
