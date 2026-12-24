import { test, expect, describe, beforeEach, afterEach } from 'bun:test'
import {
  TosiMenu,
  tosiMenu,
  menu,
  createMenuAction,
  createSubMenu,
  createMenuItem,
  createDropMenuItem,
  filterForDrop,
  filterForClick,
  findShortcutAction,
  MenuItem,
  MenuAction,
  SubMenu,
  PopMenuOptions,
  resolveMenuItems,
} from './menu.js'

const noop = () => {}

describe('menu', () => {
  let container: HTMLElement

  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
  })

  afterEach(() => {
    container.remove()
    // Clean up any popped menus
    document.querySelectorAll('.xin-menu').forEach((el) => el.remove())
  })

  describe('createMenuAction', () => {
    const baseOptions: PopMenuOptions = {
      target: document.createElement('button'),
      menuItems: [],
    }

    test('creates button for function action', () => {
      const item: MenuAction = {
        caption: 'Test Action',
        action: () => {
          /* noop */
        },
      }
      const element = createMenuAction(item, baseOptions)
      expect(element.tagName.toLowerCase()).toBe('button')
      expect(element.classList.contains('xin-menu-item')).toBe(true)
    })

    test('creates anchor for string action (URL)', () => {
      const item: MenuAction = {
        caption: 'Test Link',
        action: 'https://example.com',
      }
      const element = createMenuAction(item, baseOptions)
      expect(element.tagName.toLowerCase()).toBe('a')
      expect(element.getAttribute('href')).toBe('https://example.com')
    })

    test('displays caption', () => {
      const item: MenuAction = {
        caption: 'My Caption',
        action: () => {
          /* noop */
        },
      }
      const element = createMenuAction(item, baseOptions)
      expect(element.textContent).toContain('My Caption')
    })

    test('displays shortcut', () => {
      const item: MenuAction = {
        caption: 'Copy',
        shortcut: '⌘C',
        action: () => {
          /* noop */
        },
      }
      const element = createMenuAction(item, baseOptions)
      // displayShortcut renders platform-appropriate symbols
      const text = element.textContent || ''
      expect(text).toContain('Copy')
      // Mac: ⌘C, Linux/Windows: Meta+C
      expect(text.includes('⌘C') || text.includes('Meta+C')).toBe(true)
    })

    test('adds checked class when checked', () => {
      const item: MenuAction = {
        caption: 'Toggle',
        checked: () => true,
        action: () => {
          /* noop */
        },
      }
      const element = createMenuAction(item, baseOptions)
      expect(element.classList.contains('xin-menu-item-checked')).toBe(true)
    })

    test('does not add checked class when not checked', () => {
      const item: MenuAction = {
        caption: 'Toggle',
        checked: () => false,
        action: () => {
          /* noop */
        },
      }
      const element = createMenuAction(item, baseOptions)
      expect(element.classList.contains('xin-menu-item-checked')).toBe(false)
    })

    test('adds disabled attribute when disabled', () => {
      const item: MenuAction = {
        caption: 'Disabled',
        enabled: () => false,
        action: () => {
          /* noop */
        },
      }
      const element = createMenuAction(item, baseOptions)
      expect(element.hasAttribute('disabled')).toBe(true)
      expect(element.getAttribute('aria-disabled')).toBe('true')
    })

    test('uses role="menuitem" by default', () => {
      const item: MenuAction = {
        caption: 'Test',
        action: () => {
          /* noop */
        },
      }
      const element = createMenuAction(item, { ...baseOptions, role: 'menu' })
      expect(element.getAttribute('role')).toBe('menuitem')
    })

    test('uses role="option" when role is listbox', () => {
      const item: MenuAction = {
        caption: 'Test',
        action: () => {
          /* noop */
        },
      }
      const element = createMenuAction(item, {
        ...baseOptions,
        role: 'listbox',
      })
      expect(element.getAttribute('role')).toBe('option')
    })

    test('adds aria-selected when checked in listbox mode', () => {
      const item: MenuAction = {
        caption: 'Selected',
        checked: () => true,
        action: () => {
          /* noop */
        },
      }
      const element = createMenuAction(item, {
        ...baseOptions,
        role: 'listbox',
      })
      expect(element.hasAttribute('aria-selected')).toBe(true)
    })

    test('localizes caption when localized option is true', () => {
      const item: MenuAction = {
        caption: 'test-key',
        action: () => {
          /* noop */
        },
      }
      // Just verify it doesn't throw when localized is true
      const element = createMenuAction(item, {
        ...baseOptions,
        localized: true,
      })
      expect(element).toBeDefined()
    })
  })

  describe('createSubMenu', () => {
    const baseOptions: PopMenuOptions = {
      target: document.createElement('button'),
      menuItems: [],
    }

    test('creates button element', () => {
      const item: SubMenu = {
        caption: 'Submenu',
        menuItems: [
          {
            caption: 'Child',
            action: () => {
              /* noop */
            },
          },
        ],
      }
      const element = createSubMenu(item, baseOptions)
      expect(element.tagName.toLowerCase()).toBe('button')
    })

    test('displays caption', () => {
      const item: SubMenu = {
        caption: 'More Options',
        menuItems: [],
      }
      const element = createSubMenu(item, baseOptions)
      expect(element.textContent).toContain('More Options')
    })

    test('is disabled when enabled returns false', () => {
      const item: SubMenu = {
        caption: 'Disabled Submenu',
        enabled: () => false,
        menuItems: [],
      }
      const element = createSubMenu(item, baseOptions)
      expect(element.hasAttribute('disabled')).toBe(true)
    })
  })

  describe('createMenuItem', () => {
    const baseOptions: PopMenuOptions = {
      target: document.createElement('button'),
      menuItems: [],
    }

    test('creates separator for null', () => {
      const element = createMenuItem(null, baseOptions)
      expect(element.classList.contains('xin-menu-separator')).toBe(true)
    })

    test('creates menu action for action item', () => {
      const item: MenuAction = {
        caption: 'Action',
        action: () => {
          /* noop */
        },
      }
      const element = createMenuItem(item, baseOptions)
      expect(element.classList.contains('xin-menu-item')).toBe(true)
    })

    test('a disabled link item has no href, so it cannot navigate (#5412)', () => {
      const off = createMenuItem(
        { caption: 'Docs', action: '/docs/', enabled: () => false },
        baseOptions
      )
      expect(off.tagName).toBe('A')
      expect(off.hasAttribute('href')).toBe(false)
      expect(off.getAttribute('aria-disabled')).toBe('true')
      const on = createMenuItem(
        { caption: 'Docs', action: '/docs/' },
        baseOptions
      )
      expect(on.getAttribute('href')).toBe('/docs/')
    })

    test('creates submenu for item with menuItems', () => {
      const item: SubMenu = {
        caption: 'Submenu',
        menuItems: [
          {
            caption: 'Child',
            action: () => {
              /* noop */
            },
          },
        ],
      }
      const element = createMenuItem(item, baseOptions)
      expect(element.classList.contains('xin-menu-item')).toBe(true)
    })

    test('returns custom element from function MenuItem with tosi-menu-element class', () => {
      const probe = document.createElement('span')
      probe.id = 'fn-menu-item-probe'
      const element = createMenuItem(() => probe, baseOptions)
      expect(element).toBe(probe)
      expect(element.classList.contains('xin-menu-element')).toBe(true)
      expect(element.classList.contains('tosi-menu-element')).toBe(true)
    })
  })

  describe('menu function', () => {
    test('creates menu container with role', () => {
      const target = document.createElement('button')
      container.appendChild(target)
      const menuElement = menu({
        target,
        menuItems: [
          {
            caption: 'Test',
            action: () => {
              /* noop */
            },
          },
        ],
        role: 'menu',
      })
      expect(menuElement.getAttribute('role')).toBe('menu')
    })

    test('creates menu with listbox role', () => {
      const target = document.createElement('button')
      container.appendChild(target)
      const menuElement = menu({
        target,
        menuItems: [
          {
            caption: 'Test',
            action: () => {
              /* noop */
            },
          },
        ],
        role: 'listbox',
      })
      expect(menuElement.getAttribute('role')).toBe('listbox')
    })

    test('adds xin-menu-with-icons class when items have icons', () => {
      const target = document.createElement('button')
      container.appendChild(target)
      const menuElement = menu({
        target,
        menuItems: [
          {
            caption: 'Test',
            icon: 'check',
            action: () => {
              /* noop */
            },
          },
        ],
      })
      expect(menuElement.classList.contains('xin-menu-with-icons')).toBe(true)
    })

    test('does not add xin-menu-with-icons class when no icons', () => {
      const target = document.createElement('button')
      container.appendChild(target)
      const menuElement = menu({
        target,
        menuItems: [
          {
            caption: 'Test',
            action: () => {
              /* noop */
            },
          },
        ],
      })
      expect(menuElement.classList.contains('xin-menu-with-icons')).toBe(false)
    })
  })

  describe('TosiMenu component', () => {
    test('creates custom element', () => {
      const menuComponent = tosiMenu({ menuItems: [] })
      container.appendChild(menuComponent)
      expect(menuComponent).toBeInstanceOf(TosiMenu)
      expect(menuComponent.tagName.toLowerCase()).toBe('tosi-menu')
    })

    test('stores menuItems', () => {
      const items: MenuItem[] = [
        {
          caption: 'One',
          action: () => {
            /* noop */
          },
        },
        {
          caption: 'Two',
          action: () => {
            /* noop */
          },
        },
      ]
      const menuComponent = tosiMenu({ menuItems: items })
      container.appendChild(menuComponent)
      expect(menuComponent.menuItems).toEqual(items)
    })

    test('accepts menuWidth property', () => {
      const menuComponent = tosiMenu({ menuItems: [], menuWidth: '200px' })
      container.appendChild(menuComponent)
      expect(menuComponent.menuWidth).toBe('200px')
    })

    test('accepts localized property', () => {
      const menuComponent = tosiMenu({ menuItems: [], localized: true })
      container.appendChild(menuComponent)
      expect(menuComponent.localized).toBe(true)
    })

    test('has trigger button', () => {
      const menuComponent = tosiMenu({ menuItems: [] }, 'Click me')
      container.appendChild(menuComponent)
      const trigger = menuComponent.querySelector('button[part="trigger"]')
      expect(trigger).not.toBeNull()
    })

    test('accepts acceptsDrop property', () => {
      const menuComponent = tosiMenu({
        menuItems: [],
        acceptsDrop: 'text/plain;text/html',
      })
      container.appendChild(menuComponent)
      expect(menuComponent.acceptsDrop).toBe('text/plain;text/html')
    })
  })

  describe('filterForDrop', () => {
    test('disables items without acceptsDrop by default', () => {
      const items: MenuItem[] = [
        {
          caption: 'Has drop',
          acceptsDrop: ['text/plain'],
          dropAction: () => {},
          action: () => {},
        },
        { caption: 'No drop', action: () => {} },
      ]
      const result = filterForDrop(items, ['text/plain'])
      expect(result.length).toBe(2)
      expect((result[0] as MenuAction).caption).toBe('Has drop')
      expect((result[1] as MenuAction).enabled!()).toBe(false)
    })

    test('hides items without acceptsDrop when hideDisabled', () => {
      const items: MenuItem[] = [
        {
          caption: 'Has drop',
          acceptsDrop: ['text/plain'],
          dropAction: () => {},
          action: () => {},
        },
        { caption: 'No drop', action: () => {} },
      ]
      const result = filterForDrop(items, ['text/plain'], true)
      expect(result.length).toBe(1)
      expect((result[0] as MenuAction).caption).toBe('Has drop')
    })

    test('disables non-matching MIME types by default', () => {
      const items: MenuItem[] = [
        {
          caption: 'Text only',
          acceptsDrop: ['text/plain'],
          dropAction: () => {},
          action: () => {},
        },
        {
          caption: 'HTML only',
          acceptsDrop: ['text/html'],
          dropAction: () => {},
          action: () => {},
        },
      ]
      const result = filterForDrop(items, ['text/plain'])
      expect(result.length).toBe(2)
      expect((result[0] as MenuAction).caption).toBe('Text only')
      expect((result[1] as MenuAction).enabled!()).toBe(false)
    })

    test('hides non-matching MIME types when hideDisabled', () => {
      const items: MenuItem[] = [
        {
          caption: 'Text only',
          acceptsDrop: ['text/plain'],
          dropAction: () => {},
          action: () => {},
        },
        {
          caption: 'HTML only',
          acceptsDrop: ['text/html'],
          dropAction: () => {},
          action: () => {},
        },
      ]
      const result = filterForDrop(items, ['text/plain'], true)
      expect(result.length).toBe(1)
      expect((result[0] as MenuAction).caption).toBe('Text only')
    })

    test('supports wildcard MIME types', () => {
      const items: MenuItem[] = [
        {
          caption: 'Any text',
          acceptsDrop: ['text/*'],
          dropAction: () => {},
          action: () => {},
        },
      ]
      const result = filterForDrop(items, ['text/html'])
      expect(result.length).toBe(1)
    })

    test('recursively filters submenu children when hideDisabled', () => {
      const items: MenuItem[] = [
        {
          caption: 'Folder',
          acceptsDrop: ['text/plain'],
          menuItems: [
            {
              caption: 'Accepts text',
              acceptsDrop: ['text/plain'],
              dropAction: () => {},
              action: () => {},
            },
            {
              caption: 'Accepts images',
              acceptsDrop: ['image/png'],
              dropAction: () => {},
              action: () => {},
            },
          ],
        },
      ]
      const result = filterForDrop(items, ['text/plain'], true)
      expect(result.length).toBe(1)
      const sub = result[0] as SubMenu
      expect(resolveMenuItems(sub.menuItems).length).toBe(1)
      expect((resolveMenuItems(sub.menuItems)[0] as MenuAction).caption).toBe(
        'Accepts text'
      )
    })

    test('removes empty submenus when hideDisabled', () => {
      const items: MenuItem[] = [
        {
          caption: 'Empty folder',
          acceptsDrop: ['text/plain'],
          menuItems: [
            {
              caption: 'Images only',
              acceptsDrop: ['image/png'],
              dropAction: () => {},
              action: () => {},
            },
          ],
        },
      ]
      const result = filterForDrop(items, ['text/plain'], true)
      expect(result.length).toBe(0)
    })

    test('keeps submenu with dropAction even if children filtered out', () => {
      const items: MenuItem[] = [
        {
          caption: 'Drop here too',
          acceptsDrop: ['text/plain'],
          dropAction: () => {},
          menuItems: [
            {
              caption: 'Images only',
              acceptsDrop: ['image/png'],
              dropAction: () => {},
              action: () => {},
            },
          ],
        },
      ]
      const result = filterForDrop(items, ['text/plain'], true)
      expect(result.length).toBe(1)
      expect((result[0] as SubMenu).caption).toBe('Drop here too')
    })

    test('cleans up double separators when hideDisabled', () => {
      const items: MenuItem[] = [
        {
          caption: 'Keep',
          acceptsDrop: ['text/plain'],
          dropAction: () => {},
          action: () => {},
        },
        null,
        { caption: 'Remove', action: () => {} },
        null,
        {
          caption: 'Also keep',
          acceptsDrop: ['text/plain'],
          dropAction: () => {},
          action: () => {},
        },
      ]
      const result = filterForDrop(items, ['text/plain'], true)
      expect(result.length).toBe(3)
      expect(result[1]).toBeNull()
    })

    test('removes trailing separators when hideDisabled', () => {
      const items: MenuItem[] = [
        {
          caption: 'Keep',
          acceptsDrop: ['text/plain'],
          dropAction: () => {},
          action: () => {},
        },
        null,
        { caption: 'Remove', action: () => {} },
      ]
      const result = filterForDrop(items, ['text/plain'], true)
      expect(result.length).toBe(1)
    })

    test('returns empty for no matches when hideDisabled', () => {
      const items: MenuItem[] = [
        { caption: 'No drop', action: () => {} },
        { caption: 'Also no drop', action: () => {} },
      ]
      const result = filterForDrop(items, ['text/plain'], true)
      expect(result.length).toBe(0)
    })

    test('disables all for no matches by default', () => {
      const items: MenuItem[] = [
        { caption: 'No drop', action: () => {} },
        { caption: 'Also no drop', action: () => {} },
      ]
      const result = filterForDrop(items, ['text/plain'])
      expect(result.length).toBe(2)
      expect((result[0] as MenuAction).enabled!()).toBe(false)
      expect((result[1] as MenuAction).enabled!()).toBe(false)
    })
  })

  describe('filterForClick', () => {
    test('keeps items with action', () => {
      const items: MenuItem[] = [
        { caption: 'Click me', action: () => {} },
        {
          caption: 'Drop only',
          acceptsDrop: ['text/plain'],
          dropAction: () => {},
        },
      ]
      const result = filterForClick(items, true)
      expect(result.length).toBe(1)
      expect((result[0] as MenuAction).caption).toBe('Click me')
    })

    test('disables drop-only items by default', () => {
      const items: MenuItem[] = [
        { caption: 'Click me', action: () => {} },
        {
          caption: 'Drop only',
          acceptsDrop: ['text/plain'],
          dropAction: () => {},
        },
      ]
      const result = filterForClick(items)
      expect(result.length).toBe(2)
      expect((result[1] as MenuAction).enabled!()).toBe(false)
    })

    test('keeps submenus with clickable children', () => {
      const items: MenuItem[] = [
        {
          caption: 'Sub',
          menuItems: [{ caption: 'Child', action: () => {} }],
        },
      ]
      const result = filterForClick(items)
      expect(result.length).toBe(1)
    })

    test('hides submenus with no clickable children when hideDisabled', () => {
      const items: MenuItem[] = [
        {
          caption: 'Sub',
          menuItems: [
            {
              caption: 'Drop only',
              acceptsDrop: ['text/plain'],
              dropAction: () => {},
            },
          ],
        },
      ]
      const result = filterForClick(items, true)
      expect(result.length).toBe(0)
    })

    test('disables submenus with no clickable children by default', () => {
      const items: MenuItem[] = [
        {
          caption: 'Sub',
          menuItems: [
            {
              caption: 'Drop only',
              acceptsDrop: ['text/plain'],
              dropAction: () => {},
            },
          ],
        },
      ]
      const result = filterForClick(items)
      expect(result.length).toBe(1)
      expect((result[0] as MenuAction).enabled!()).toBe(false)
    })
  })

  describe('createDropMenuItem', () => {
    const baseOptions: PopMenuOptions = {
      target: document.createElement('button'),
      menuItems: [],
      _dropMode: true,
      _dataTypes: ['text/plain'],
    }

    test('creates button element', () => {
      const item: MenuAction = {
        caption: 'Drop here',
        acceptsDrop: ['text/plain'],
        dropAction: () => {},
        action: () => {},
      }
      const element = createDropMenuItem(item, baseOptions)
      expect(element.tagName.toLowerCase()).toBe('button')
      expect(element.classList.contains('xin-menu-item')).toBe(true)
    })

    test('displays caption', () => {
      const item: MenuAction = {
        caption: 'My Drop Target',
        acceptsDrop: ['text/plain'],
        dropAction: () => {},
        action: () => {},
      }
      const element = createDropMenuItem(item, baseOptions)
      expect(element.textContent).toContain('My Drop Target')
    })

    test('respects disabled state', () => {
      const item: MenuAction = {
        caption: 'Disabled',
        acceptsDrop: ['text/plain'],
        dropAction: () => {},
        action: () => {},
        enabled: () => false,
      }
      const element = createDropMenuItem(item, baseOptions)
      expect(element.hasAttribute('disabled')).toBe(true)
    })
  })

  describe('createMenuItem in drop mode', () => {
    const dropOptions: PopMenuOptions = {
      target: document.createElement('button'),
      menuItems: [],
      _dropMode: true,
      _dataTypes: ['text/plain'],
    }

    test('creates drop item for action with dropAction', () => {
      const item: MenuAction = {
        caption: 'Drop target',
        acceptsDrop: ['text/plain'],
        dropAction: () => {},
        action: () => {},
      }
      const element = createMenuItem(item, dropOptions)
      expect(element.classList.contains('xin-menu-item')).toBe(true)
    })

    test('creates submenu for item with menuItems', () => {
      const item: SubMenu = {
        caption: 'Folder',
        acceptsDrop: ['text/plain'],
        menuItems: [
          {
            caption: 'Child',
            acceptsDrop: ['text/plain'],
            dropAction: () => {},
            action: () => {},
          },
        ],
      }
      const element = createMenuItem(item, dropOptions)
      expect(element.classList.contains('xin-menu-item')).toBe(true)
    })

    test('creates disabled item for acceptsDrop without dropAction or menuItems', () => {
      const item = {
        caption: 'Label only',
        acceptsDrop: ['text/plain'],
      } as MenuItem
      const element = createMenuItem(item, dropOptions)
      expect(element.hasAttribute('disabled')).toBe(true)
    })
  })

  describe('findShortcutAction', () => {
    const mockEvent = (key: string, mods: Partial<KeyboardEvent> = {}) =>
      ({
        key,
        code: '',
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        shiftKey: false,
        ...mods,
      }) as KeyboardEvent

    test('finds matching shortcut', () => {
      const items: MenuItem[] = [
        { caption: 'Copy', shortcut: '⌘C', action: noop },
      ]
      const match = findShortcutAction(items, mockEvent('c', { metaKey: true }))
      expect(match).toBeDefined()
      expect(match!.action.caption).toBe('Copy')
    })

    test('returns undefined when no match', () => {
      const items: MenuItem[] = [
        { caption: 'Copy', shortcut: '⌘C', action: noop },
      ]
      const match = findShortcutAction(items, mockEvent('x', { metaKey: true }))
      expect(match).toBeUndefined()
    })

    test('skips disabled actions', () => {
      const items: MenuItem[] = [
        {
          caption: 'Disabled',
          shortcut: '⌘D',
          enabled: () => false,
          action: noop,
        },
      ]
      const match = findShortcutAction(items, mockEvent('d', { metaKey: true }))
      expect(match).toBeUndefined()
    })

    test('finds shortcut in submenu', () => {
      const items: MenuItem[] = [
        {
          caption: 'Edit',
          menuItems: [{ caption: 'Paste', shortcut: '⌘V', action: noop }],
        },
      ]
      const match = findShortcutAction(items, mockEvent('v', { metaKey: true }))
      expect(match).toBeDefined()
      expect(match!.action.caption).toBe('Paste')
      expect(match!.path.length).toBe(1)
      expect(match!.path[0].caption).toBe('Edit')
    })

    test('skips shortcut when parent submenu is disabled', () => {
      const items: MenuItem[] = [
        {
          caption: 'Edit',
          enabled: () => false,
          menuItems: [{ caption: 'Paste', shortcut: '⌘V', action: noop }],
        },
      ]
      const match = findShortcutAction(items, mockEvent('v', { metaKey: true }))
      expect(match).toBeUndefined()
    })

    test('returns path for deeply nested shortcut', () => {
      const items: MenuItem[] = [
        {
          caption: 'Level 1',
          menuItems: [
            {
              caption: 'Level 2',
              menuItems: [{ caption: 'Deep', shortcut: '^D', action: noop }],
            },
          ],
        },
      ]
      const match = findShortcutAction(items, mockEvent('d', { ctrlKey: true }))
      expect(match).toBeDefined()
      expect(match!.path.length).toBe(2)
      expect(match!.path[0].caption).toBe('Level 1')
      expect(match!.path[1].caption).toBe('Level 2')
    })
  })
})

describe('a drop-only item is expressible and excluded from click menus (F8)', () => {
  /*
  `acceptsDrop` + `dropAction` with no `action` is a shape the runtime supports and the docs
  describe, but `MenuAction.action` was required until 1.14.0 — so the four literals above
  compiled only through `as unknown as MenuItem`. The casts are gone; these assert the
  behaviour the type was hiding, so widening it cannot quietly become "anything goes".
  */
  const dropOnly: MenuItem = {
    caption: 'Documents',
    acceptsDrop: ['text/plain'],
    dropAction: () => {},
  }

  test('it survives as a literal with no cast, and shows DISABLED in a click menu', () => {
    // Not removed: `hideDisabled` is what decides that, and it defaults to false — a
    // drop target you cannot click is still worth showing, greyed, so the menu does not
    // change shape between a drag and a click.
    expect(filterForClick([dropOnly], false).length).toBe(1)
    expect(filterForClick([dropOnly], true)).toEqual([])
  })

  test('an item WITH an action survives hideDisabled — the filter keys on action', () => {
    const clickable: MenuItem = { ...dropOnly, action: () => {} }
    expect(filterForClick([clickable], true).length).toBe(1)
  })
})

/*
Per-menu theming (#148).

The popup is built per-invocation and mounted in a body-level `<tosi-float>`, so it is not a
descendant of whatever opened it. Custom properties inherit down the DOM, so setting
`--menu-item-height` on your component reaches nothing, and `:root` — the only thing that
works — restyles every menu on the page, including the doc system's own when your component
is documented on a `tosijs-ui/site` site. The reporter did not ship their fix for exactly
that reason: a component reaching out to re-theme the page around it is the wrong direction.
*/
describe('#148: menuClass scopes menu theming to one component', () => {
  const items: MenuItem[] = [
    { caption: 'Cut', action: () => {} },
    { caption: 'More', menuItems: [{ caption: 'Deeper', action: () => {} }] },
  ]

  test('the class lands on the popup, beside the built-in ones', () => {
    const el = menu({
      target: document.createElement('div'),
      menuItems: items,
      menuClass: 'my-editor-menu',
    })
    expect(el.classList.contains('my-editor-menu')).toBe(true)
    // The defaults must survive — they carry every base style.
    expect(el.classList.contains('tosi-menu')).toBe(true)
    expect(el.classList.contains('xin-menu')).toBe(true)
  })

  test('omitting it leaves the class list exactly as it was', () => {
    /*
    The OUTCOME, not the mechanism: the element creator normalizes whitespace in `class`
    (verified — a trailing space is stripped), so the `.filter(Boolean)` in `menu()` is
    belt-and-braces rather than what produces this. Asserted anyway because the contract
    that matters to a consumer is "adding this option changed nothing for everyone else".
    */
    const el = menu({ target: document.createElement('div'), menuItems: items })
    expect(el.className).toBe('xin-menu tosi-menu')
  })

  test('it survives the with-icons variant', () => {
    const el = menu({
      target: document.createElement('div'),
      menuItems: [{ caption: 'Cut', icon: 'scissors', action: () => {} }],
      menuClass: 'mine',
    })
    expect(el.classList.contains('mine')).toBe(true)
    expect(el.classList.contains('tosi-menu-with-icons')).toBe(true)
  })

  test('multiple classes work — it is a class LIST, not a single name', () => {
    const el = menu({
      target: document.createElement('div'),
      menuItems: items,
      menuClass: 'dense editor-chrome',
    })
    expect(el.classList.contains('dense')).toBe(true)
    expect(el.classList.contains('editor-chrome')).toBe(true)
  })

  test('a SUBMENU inherits it — otherwise theming stops one level down', () => {
    /*
    Submenus are separate popups spawned via `Object.assign({}, options, …)`, so this
    propagates for free today. Asserted because it is exactly the kind of thing a later
    refactor to an explicit option list would silently drop, and the symptom — a correctly
    themed menu whose submenu reverts to 48px rows — reads as a CSS problem, not a
    plumbing one.
    */
    const spawned = Object.assign(
      {},
      {
        target: document.createElement('div'),
        menuItems: items,
        menuClass: 'mine',
      },
      { menuItems: [{ caption: 'Deeper', action: () => {} }], submenuDepth: 1 }
    )
    expect(menu(spawned).classList.contains('mine')).toBe(true)
  })
})

test('a removed <tosi-menu> stops handling its shortcuts (the listener was never removed)', () => {
  let fired = 0
  const menu = tosiMenu({
    menuItems: [{ caption: 'Go', shortcut: 'ctrl-g', action: () => fired++ }],
  })
  document.body.append(menu)
  menu.remove()
  document.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'g', ctrlKey: true, bubbles: true })
  )
  expect(fired).toBe(0)
})
