import { test, expect, describe, beforeEach, afterEach } from 'bun:test'
import { TosiTag, tosiTag, TosiTagList, tosiTagList } from './tag-list.js'

describe('TosiTag', () => {
  let container: HTMLElement

  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
  })

  afterEach(() => {
    container.remove()
  })

  describe('initialization', () => {
    test('creates a custom element', () => {
      const tag = tosiTag({ caption: 'test' })
      container.appendChild(tag)
      expect(tag).toBeInstanceOf(TosiTag)
      expect(tag.tagName.toLowerCase()).toBe('tosi-tag')
    })

    test('displays caption', () => {
      const tag = tosiTag({ caption: 'Hello' })
      container.appendChild(tag)
      expect(tag.caption).toBe('Hello')
    })

    test('removeable defaults to false', () => {
      const tag = tosiTag({ caption: 'test' })
      container.appendChild(tag)
      expect(tag.removeable).toBe(false)
    })

    test('accepts removeable property', () => {
      const tag = tosiTag({ caption: 'test', removeable: true })
      container.appendChild(tag)
      expect(tag.removeable).toBe(true)
    })
  })

  describe('structure', () => {
    test('has caption span', () => {
      const tag = tosiTag({ caption: 'Test Caption' })
      container.appendChild(tag)
      const caption = tag.querySelector('span[part="caption"]')
      expect(caption).not.toBeNull()
      expect(caption?.textContent).toBe('Test Caption')
    })

    test('has remove button', () => {
      const tag = tosiTag({ caption: 'test', removeable: true })
      container.appendChild(tag)
      const removeBtn = tag.querySelector('button[part="remove"]')
      expect(removeBtn).not.toBeNull()
    })

    test('remove button has aria-label', () => {
      const tag = tosiTag({ caption: 'MyTag', removeable: true })
      container.appendChild(tag)
      const removeBtn = tag.querySelector('button[part="remove"]')
      expect(removeBtn?.getAttribute('aria-label')).toBe('Remove MyTag')
    })
  })

  describe('removeCallback', () => {
    test('calls removeCallback when set', () => {
      let called = false
      const tag = tosiTag({
        caption: 'test',
        removeable: true,
        removeCallback: () => {
          called = true
        },
      })
      container.appendChild(tag)
      tag.removeCallback(new Event('click'))
      expect(called).toBe(true)
    })
  })
})

describe('TosiTagList', () => {
  let container: HTMLElement

  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
  })

  afterEach(() => {
    container.remove()
  })

  describe('initialization', () => {
    test('creates a custom element', () => {
      const tagList = tosiTagList()
      container.appendChild(tagList)
      expect(tagList).toBeInstanceOf(TosiTagList)
      expect(tagList.tagName.toLowerCase()).toBe('tosi-tag-list')
    })

    test('value defaults to empty string', () => {
      const tagList = tosiTagList()
      container.appendChild(tagList)
      expect(tagList.value).toBe('')
    })

    test('editable defaults to false', () => {
      const tagList = tosiTagList()
      container.appendChild(tagList)
      expect(tagList.editable).toBe(false)
    })

    test('textEntry defaults to false', () => {
      const tagList = tosiTagList()
      container.appendChild(tagList)
      expect(tagList.textEntry).toBe(false)
    })

    test('disabled defaults to false', () => {
      const tagList = tosiTagList()
      container.appendChild(tagList)
      expect(tagList.disabled).toBe(false)
    })
  })

  describe('value handling', () => {
    test('accepts value as string', () => {
      const tagList = tosiTagList({ value: 'one,two,three' })
      container.appendChild(tagList)
      expect(tagList.tags).toEqual(['one', 'two', 'three'])
    })

    test('tags getter parses comma-separated string', () => {
      const tagList = tosiTagList({ value: 'alpha, beta, gamma' })
      container.appendChild(tagList)
      expect(tagList.tags).toEqual(['alpha', 'beta', 'gamma'])
    })

    test('tags getter filters empty strings', () => {
      const tagList = tosiTagList({ value: 'one,,two,,,three' })
      container.appendChild(tagList)
      expect(tagList.tags).toEqual(['one', 'two', 'three'])
    })
  })

  describe('addTag', () => {
    test('adds new tag to value', () => {
      const tagList = tosiTagList({ value: 'existing' })
      container.appendChild(tagList)
      tagList.addTag('new')
      expect(tagList.tags).toContain('new')
    })

    test('does not add duplicate tags', () => {
      const tagList = tosiTagList({ value: 'existing' })
      container.appendChild(tagList)
      tagList.addTag('existing')
      expect(tagList.tags.filter((t) => t === 'existing').length).toBe(1)
    })

    test('does not add empty tags', () => {
      const tagList = tosiTagList({ value: 'a' })
      container.appendChild(tagList)
      tagList.addTag('')
      tagList.addTag('   ')
      expect(tagList.tags).toEqual(['a'])
    })
  })

  describe('toggleTag', () => {
    test('removes existing tag', () => {
      const tagList = tosiTagList({ value: 'a,b,c' })
      container.appendChild(tagList)
      tagList.toggleTag('b')
      expect(tagList.tags).toEqual(['a', 'c'])
    })

    test('adds non-existing tag', () => {
      const tagList = tosiTagList({ value: 'a' })
      container.appendChild(tagList)
      tagList.toggleTag('b')
      expect(tagList.tags).toContain('b')
    })
  })

  describe('properties', () => {
    test('accepts editable property', () => {
      const tagList = tosiTagList({ editable: true })
      container.appendChild(tagList)
      expect(tagList.editable).toBe(true)
    })

    test('accepts textEntry property', () => {
      const tagList = tosiTagList({ textEntry: true })
      container.appendChild(tagList)
      expect(tagList.textEntry).toBe(true)
    })

    test('accepts placeholder property', () => {
      const tagList = tosiTagList({ placeholder: 'Custom placeholder' })
      container.appendChild(tagList)
      expect(tagList.placeholder).toBe('Custom placeholder')
    })

    test('parses availableTags from attribute string', () => {
      const tagList = document.createElement('tosi-tag-list') as ReturnType<
        typeof tosiTagList
      >
      tagList.setAttribute('available-tags', 'x,y,z')
      container.appendChild(tagList)
      expect(tagList.availableTags).toEqual(['x', 'y', 'z'])
    })

    test('accepts availableTags as array', () => {
      const tagList = tosiTagList()
      tagList.availableTags = ['x', 'y', 'z']
      container.appendChild(tagList)
      expect(tagList.availableTags).toEqual(['x', 'y', 'z'])
    })

    test('accepts disabled property', () => {
      const tagList = tosiTagList({ disabled: true })
      container.appendChild(tagList)
      expect(tagList.disabled).toBe(true)
    })
  })

  describe('accessibility', () => {
    test('tag container has role="list"', () => {
      const tagList = tosiTagList({ value: 'test' })
      container.appendChild(tagList)
      tagList.render()
      const tagContainer = tagList.querySelector('[part="tagContainer"]')
      expect(tagContainer?.getAttribute('role')).toBe('list')
    })

    test('each chip is a listitem, and an empty container is not a list (#3570)', () => {
      const tagList = tosiTagList({ value: 'a,b' })
      container.appendChild(tagList)
      tagList.render()
      const tagContainer = tagList.querySelector('[part="tagContainer"]')!
      const roles = [...tagContainer.children].map((c) =>
        c.getAttribute('role')
      )
      expect(roles).toEqual(['listitem', 'listitem'])
      const empty = tosiTagList({ value: '' })
      container.appendChild(empty)
      empty.render()
      const emptyContainer = empty.querySelector('[part="tagContainer"]')!
      expect(emptyContainer.hasAttribute('role')).toBe(false)
      expect(emptyContainer.hasAttribute('aria-label')).toBe(false)
    })

    test('tag container has aria-label', () => {
      const tagList = tosiTagList({ value: 'test' })
      container.appendChild(tagList)
      tagList.render()
      const tagContainer = tagList.querySelector('[part="tagContainer"]')
      expect(tagContainer?.getAttribute('aria-label')).toBe('Selected tags')
    })

    test('input has aria-label', () => {
      const tagList = tosiTagList({ editable: true, textEntry: true })
      container.appendChild(tagList)
      const input = tagList.querySelector('[part="tagInput"]')
      expect(input?.getAttribute('aria-label')).toBe('Enter new tag')
    })

    test('menu button has aria-haspopup', () => {
      const tagList = tosiTagList({ editable: true })
      container.appendChild(tagList)
      const menuBtn = tagList.querySelector('[part="tagMenu"]')
      expect(menuBtn?.getAttribute('aria-haspopup')).toBe('menu')
    })

    test('menu button has aria-label', () => {
      const tagList = tosiTagList({ editable: true })
      container.appendChild(tagList)
      const menuBtn = tagList.querySelector('[part="tagMenu"]')
      expect(menuBtn?.getAttribute('aria-label')).toBe('Select tags from list')
    })
  })
})

describe('TosiTagList popSelectMenu hook (#172)', () => {
  test('a replacement made AFTER the element is connected is what the button calls', () => {
    const tagList = tosiTagList({ availableTags: ['a', 'b'], editable: true })
    document.body.appendChild(tagList)
    try {
      let called = 0
      tagList.popSelectMenu = () => {
        called += 1
      }
      const button = tagList.querySelector(
        '[part="tagMenu"]'
      ) as HTMLButtonElement
      button.click()
      expect(called).toBe(1)
    } finally {
      tagList.remove()
    }
  })
})

describe('TosiTagList pick menu with Tag objects (#189)', () => {
  test('a Tag without a caption shows its value, and is not listed twice', () => {
    const tagList = tosiTagList({
      availableTags: [
        { value: 'bug', color: 'white', background: 'red' },
        'docs',
      ],
      value: 'bug',
      editable: true,
    })
    document.body.appendChild(tagList)
    try {
      tagList.popSelectMenu()
      const captions = [
        ...document.querySelectorAll('[role="menuitemcheckbox"]'),
      ].map((item) => item.textContent!.trim())
      expect(captions).toEqual(['bug', 'docs'])
    } finally {
      document
        .querySelectorAll('[role="menuitemcheckbox"]')
        .forEach((el) => el.closest('body > *')?.remove())
      tagList.remove()
    }
  })
})

describe('Tag colours on chips and in the pick menu (#173)', () => {
  const availableTags = [
    { value: 'bug', background: '#ff0000' },
    { value: 'docs', background: '#1565c0', color: '#ffeb3b' },
    'plain',
  ]

  test('chips take their Tag colours; text contrast is automatic unless given', () => {
    const tagList = tosiTagList({ availableTags, value: 'bug,docs,plain' })
    document.body.appendChild(tagList)
    tagList.render()
    try {
      const chips = [...tagList.querySelectorAll('tosi-tag')] as HTMLElement[]
      const colours = chips.map((c) => [
        c.style.getPropertyValue('--tag-bg'),
        c.style.getPropertyValue('--tag-text-color'),
      ])
      expect(colours).toEqual([
        ['#ff0000', '#000000'], // black beats white on pure red (5.25 vs 4.0)
        ['#1565c0', '#ffeb3b'], // an explicit color wins
        ['', ''], // no Tag, no colours: the theme's defaults apply
      ])
    } finally {
      tagList.remove()
    }
  })

  test('coloured menu rows carry the lozenge class and the colours; plain rows do not', () => {
    const tagList = tosiTagList({ availableTags, value: 'bug', editable: true })
    document.body.appendChild(tagList)
    try {
      tagList.popSelectMenu()
      const rows = [
        ...document.querySelectorAll('[role="menuitemcheckbox"]'),
      ] as HTMLElement[]
      expect(
        rows.map((r) => [
          r.textContent!.trim(),
          r.classList.contains('tosi-tag-menu-colored'),
          r.style.getPropertyValue('--tag-bg'),
        ])
      ).toEqual([
        ['bug', true, '#ff0000'],
        ['docs', true, '#1565c0'],
        ['plain', false, ''],
      ])
      expect(document.getElementById('tosi-tag-menu')).not.toBeNull()
    } finally {
      document
        .querySelectorAll('[role="menuitemcheckbox"]')
        .forEach((el) => el.closest('body > *')?.remove())
      tagList.remove()
    }
  })
})

test('value may be an array, as documented', () => {
  const tagList = tosiTagList({ value: ['a', 'b, c'] as unknown as string })
  document.body.appendChild(tagList)
  try {
    tagList.render()
    expect(tagList.tags).toEqual(['a', 'b, c'])
    expect(tagList.querySelectorAll('tosi-tag').length).toBe(2)
  } finally {
    tagList.remove()
  }
})

// #5463: a chip shows its tag's caption, and removing it removes its value.
describe('<tosi-tag-list> captions and values (#5463)', () => {
  test('a chip shows the caption, and removing it drops the value', () => {
    const tagList = tosiTagList({ value: 'en', editable: true }) as any
    tagList.availableTags = [{ value: 'en', caption: 'English' }]
    document.body.append(tagList)
    tagList.render()
    const chip = tagList.querySelector('tosi-tag') as any
    expect(chip.querySelector('span[part="caption"]').textContent).toBe(
      'English'
    )
    chip.querySelector('button[part="remove"]').click()
    expect(tagList.tags).toEqual([])
    tagList.remove()
  })
})
