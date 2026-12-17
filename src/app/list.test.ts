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

describe('swipe pointer state machine (#5402)', () => {
  const ptr = (
    type: string,
    opts: { clientX?: number; clientY?: number; buttons?: number } = {}
  ) =>
    new PointerEvent(type, {
      bubbles: true,
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
      buttons: opts.buttons ?? (type === 'pointerup' ? 0 : 1),
      clientX: opts.clientX ?? 0,
      clientY: opts.clientY ?? 0,
    })

  const openSwipeRow = (row: HTMLElement) => {
    Object.defineProperty(row, 'clientWidth', {
      value: 360,
      configurable: true,
    })
    row.dispatchEvent(ptr('pointerdown', { clientX: 200 }))
    row.dispatchEvent(ptr('pointermove', { clientX: 110 }))
    row.dispatchEvent(ptr('pointerup', { clientX: 110 }))
    // settle past the drag-end click hush
    delete row.dataset.swiped
  }

  test('abandoned press on destructive action does not fire when closing row body', async () => {
    const ran: string[] = []
    const row = listRow({
      title: 'Swipe me',
      swipe: {
        trailing: [{ label: 'Delete', run: () => ran.push('Delete') }],
      },
    })
    document.body.append(tosiList(row))
    openSwipeRow(row)
    expect(row.style.getPropertyValue('--tosi-list-row-swipe')).not.toBe('0px')
    const del = row.querySelector('.tosi-list-row-action') as HTMLElement
    expect(del).toBeTruthy()
    // press down on Delete, then release outside the row
    del.dispatchEvent(ptr('pointerdown', { clientX: 330 }))
    document.body.dispatchEvent(ptr('pointerup', { clientX: 10, buttons: 0 }))
    // now click row body to close it — Delete must NOT run, and row closes even without onClick
    row.dispatchEvent(ptr('pointerdown', { clientX: 50 }))
    row.dispatchEvent(ptr('pointerup', { clientX: 50, buttons: 0 }))
    row.click()
    await settle()
    expect(ran).toEqual([])
    expect(row.style.getPropertyValue('--tosi-list-row-swipe')).toBe('0px')
  })

  test('stale drag released outside row does not hover-swipe later', () => {
    const row = listRow({
      title: 'Swipe me',
      swipe: { trailing: [{ label: 'Delete', run() {} }] },
    })
    document.body.append(tosiList(row))
    Object.defineProperty(row, 'clientWidth', {
      value: 360,
      configurable: true,
    })
    row.dispatchEvent(ptr('pointerdown', { clientX: 200 }))
    document.body.dispatchEvent(ptr('pointerup', { clientX: 200, buttons: 0 }))
    // plain hover with buttons: 0 must not open the swipe panel
    row.dispatchEvent(ptr('pointermove', { clientX: 100, buttons: 0 }))
    expect(row.style.getPropertyValue('--tosi-list-row-swipe')).toBe('')
  })

  test('non-swipe row ignores click when dismissing an open swipe row', () => {
    let clicked = 0
    const plain = listRow({
      title: 'Profile',
      onClick() {
        clicked++
      },
    })
    const swiping = listRow({
      title: 'Swipe me',
      swipe: { trailing: [{ label: 'Delete', run() {} }] },
    })
    document.body.append(tosiList(plain, swiping))
    openSwipeRow(swiping)
    // tapping plain row closes swiping row and sets quietUntil
    plain.dispatchEvent(ptr('pointerdown', { clientX: 20 }))
    plain.click()
    expect(clicked).toBe(0)
  })
})

// #5454: the library's one reduced-motion query, which is safe where matchMedia is missing.
test('reducedMotion() is false, not a throw, without matchMedia', async () => {
  const { reducedMotion } = await import('./nav-style.js')
  const { resetReducedMotionForTests } = await import('../reduced-motion.js')
  const saved = (globalThis as any).matchMedia
  try {
    delete (globalThis as any).matchMedia
    resetReducedMotionForTests()
    expect(reducedMotion()).toBe(false)
  } finally {
    ;(globalThis as any).matchMedia = saved
    resetReducedMotionForTests()
  }
})
