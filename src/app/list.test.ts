import { test, expect, describe, afterEach } from 'bun:test'
import { listRow, listRowHeight, tosiList, TosiList } from './list.js'
import { navStyle, setNavStyle } from './nav-style.js'

// <tosi-list> and listRow(), adopted from tosijs-native (#4684).

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

afterEach(() => {
  setNavStyle(null)
  document.body.replaceChildren()
})

describe('listRow()', () => {
  test('a row that does something is a button; one that does not is a div', () => {
    expect(listRow({ title: 'Tap', onClick() {} }).tagName).toBe('BUTTON')
    expect(listRow({ title: 'Opens', opens: true }).tagName).toBe('BUTTON')
    expect(listRow({ title: 'Read' }).tagName).toBe('DIV')
  })

  test('its parts carry the list-row names', () => {
    const row = listRow({ title: 'Storage', subtitle: '3.2 GB', value: '64%' })
    expect(row.classList.contains('tosi-list-row')).toBe(true)
    expect(row.classList.contains('two')).toBe(true)
    expect(row.querySelector('.tosi-list-row-title')!.textContent).toBe(
      'Storage'
    )
    expect(row.querySelector('.tosi-list-row-subtitle')!.textContent).toBe(
      '3.2 GB'
    )
    // no class left from the old name, which reads as <tosi-row>, the layout element
    expect(row.outerHTML).not.toMatch(/\btosi-row\b/)
  })

  test('a row with swipe actions also offers them by an Actions button', () => {
    const swipe = { trailing: [{ label: 'Delete', run() {} }] }
    // a button cannot hold another: a row that acts is a div holding its own button and Actions
    const acting = listRow({ title: 'Swipe', onClick() {}, swipe })
    expect(acting.tagName).toBe('DIV')
    expect(acting.querySelector('.tosi-list-row-main')!.tagName).toBe('BUTTON')
    const row = listRow({ title: 'Swipe', swipe })
    expect(row.tagName).toBe('DIV')
    expect(row.querySelector('.tosi-list-row-main')).toBeNull()
    const more = row.querySelector('.tosi-list-row-more') as HTMLElement
    expect(more.tagName).toBe('BUTTON')
    // localized where it lands, in the language of that part of the page
    expect(more.getAttribute('data-tosi-localized')).toBe(
      '{"aria-label":"Actions"}'
    )
  })

  test('localized rows show their strings through <tosi-localized>', () => {
    const row = listRow({ title: 'Cancel', subtitle: 'Okay', localized: true })
    expect(
      row.querySelector('.tosi-list-row-title tosi-localized')
    ).toBeTruthy()
    expect(
      row.querySelector('.tosi-list-row-subtitle tosi-localized')
    ).toBeTruthy()
    const plain = listRow({ title: 'Cancel' })
    expect(plain.querySelector('tosi-localized')).toBeNull()
  })
})

describe('setNavStyle and the look', () => {
  test('sets the property and the attribute, on the root or on part of the page', () => {
    setNavStyle('ios')
    expect(navStyle(document.documentElement)).toBe('ios')
    expect(document.documentElement.getAttribute('data-tosi-nav-style')).toBe(
      'ios'
    )
    const part = document.createElement('div')
    document.body.append(part)
    setNavStyle('material', part)
    expect(part.getAttribute('data-tosi-nav-style')).toBe('material')
    setNavStyle(null)
    expect(document.documentElement.hasAttribute('data-tosi-nav-style')).toBe(
      false
    )
    expect(navStyle(document.documentElement)).toBe('plain')
  })

  test('a list shows the look, and follows a change of it', async () => {
    const list = tosiList(listRow({ title: 'Row' })) as TosiList
    document.body.append(list)
    await settle()
    expect(list.getAttribute('nav-style')).toBe('plain')
    // on the list itself: happy-dom doesn't inherit custom properties (inheritance from the
    // root is tests/app-list.pw.ts's)
    setNavStyle('ios', list)
    await settle()
    expect(list.getAttribute('nav-style')).toBe('ios')
  })

  test("listRowHeight is the look's, with a subtitle or without, never under it", () => {
    expect([listRowHeight(), listRowHeight(true)]).toEqual([48, 64])
    setNavStyle('ios')
    expect([listRowHeight(false, 1), listRowHeight(true, 1)]).toEqual([44, 60])
    setNavStyle('material')
    expect(listRowHeight(false, 1)).toBe(56)
    // larger text grows it; smaller never shrinks it below a finger's height
    expect(listRowHeight(false, 1.5)).toBe(84)
    expect(listRowHeight(false, 0.5)).toBe(56)
  })
})
