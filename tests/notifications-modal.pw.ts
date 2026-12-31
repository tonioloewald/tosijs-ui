import { test, expect, type Page } from './fixtures'

/*
A notification can be read and pressed while a modal dialog is open (#6091).

A modal dialog is drawn above everything in the page, whatever its z-index, and makes everything
outside itself dead to the pointer and the keyboard. The notes were on <body>, so "Couldn't save"
was behind the dialog that couldn't save.

On a bare page that loads only the iife. Clicks are real ones: Playwright refuses to click what
something else covers.
*/
const barePage = async (page: Page, baseURL?: string) => {
  await page.goto(`${baseURL}/robots.txt`)
  await page.setContent('<!doctype html><body></body>')
  await page.addScriptTag({ url: `${baseURL}/iife.js` })
}

const post = (page: Page, message: string, more: object = {}) =>
  page.evaluate(
    ([message, more]) => {
      const w = window as any
      w.closedNotes ??= []
      w.xinjsui.postNotification({
        message,
        close: () => w.closedNotes.push(message),
        ...(more as object),
      })
    },
    [message, more] as const
  )

const closed = (page: Page) =>
  page.evaluate(() => (window as any).closedNotes as string[])

const note = (page: Page, message: string) =>
  page.locator('tosi-notification .note', { hasText: message })

const pressClose = (page: Page, message: string) =>
  note(page, message).locator('.close').click({ timeout: 3000 })

/** Add a plain modal <dialog id=…> to the page, and open it. */
const openPlain = (page: Page, id: string, style = '') =>
  page.evaluate(
    ([id, style]) => {
      const dialog = document.createElement('dialog')
      dialog.id = id
      dialog.style.cssText = style
      dialog.innerHTML = `<p>This is ${id}.</p><button>Something</button>`
      document.body.append(dialog)
      dialog.showModal()
    },
    [id, style] as const
  )

const closePlain = (page: Page, id: string) =>
  page.evaluate(
    (id) => (document.getElementById(id) as HTMLDialogElement).close(),
    id
  )

const box = async (page: Page, message: string) => {
  const { x, y, width, height } = (await note(page, message).boundingBox())!
  return [x, y, width, height].map(Math.round)
}

const parent = (page: Page) =>
  page.evaluate(() => {
    const parent = document.querySelector('tosi-notification')?.parentElement
    return parent && (parent.id || parent.localName)
  })

test('a note posted while a modal dialog is open is above it, and can be closed', async ({
  page,
  baseURL,
}) => {
  await barePage(page, baseURL)
  await post(page, 'On the page')
  const onThePage = await box(page, 'On the page')
  await pressClose(page, 'On the page')
  await expect(page.locator('tosi-notification .note')).toHaveCount(0)

  await page.evaluate(() => {
    const { tosiDialog } = (window as any).xinjsui
    const dialog = tosiDialog({ id: 'dialog', closeOnBackgroundClick: true })
    document.body.append(dialog)
    void dialog.showModal()
  })
  await post(page, 'Over a dialog')
  // Where it is on the page, and as large: the dialog's own rules don't reach it.
  expect(await box(page, 'Over a dialog')).toEqual(onThePage)
  await pressClose(page, 'Over a dialog')
  expect(await closed(page)).toEqual(['On the page', 'Over a dialog'])
  // It is outside the dialog's box, and a press there would have closed that.
  await expect(page.locator('#dialog dialog')).toBeVisible()
  // With no note left, there is nothing of ours in the dialog.
  await expect.poll(() => parent(page)).toBe('body')
})

test('notes placed at the top, and a stack of them, look the same in a dialog', async ({
  page,
  baseURL,
}) => {
  await barePage(page, baseURL)
  const look = () =>
    page.evaluate(() => {
      const root = document.querySelector('tosi-notification')!.shadowRoot!
      return [...root.querySelectorAll('.note, .dismiss-all')].map((el) => {
        const { x, y, width, height } = el.getBoundingClientRect()
        return [x, y, width, height].map(Math.round)
      })
    })
  for (const placement of ['bottom', 'top']) {
    await page.evaluate((placement) => {
      ;(window as any).xinjsui.TosiNotification.placement = placement
    }, placement)
    for (const message of ['one', 'two', 'three', 'four', 'five'])
      await post(page, `${placement} ${message}`)
    await page.waitForTimeout(400)
    const onThePage = await look()
    await openPlain(page, placement)
    await expect.poll(() => parent(page)).toBe(placement)
    expect(await look(), placement).toEqual(onThePage)
    await page.locator('tosi-notification .dismiss-all').click()
    await expect(page.locator('tosi-notification .note')).toHaveCount(0)
    await closePlain(page, placement)
  }
})

test('a note already open comes forward when a dialog opens, and stays when it closes', async ({
  page,
  baseURL,
}) => {
  await barePage(page, baseURL)
  await post(page, 'First')
  const before = await box(page, 'First')
  // Small, clipped, and a containing block for what is fixed: none of it matters to the note.
  await openPlain(
    page,
    'one',
    'width:120px;height:80px;overflow:hidden;transform:translateX(0)'
  )
  await expect.poll(() => parent(page)).toBe('one')
  expect(await box(page, 'First')).toEqual(before)
  await post(page, 'Second')

  await closePlain(page, 'one')
  await expect.poll(() => parent(page)).toBe('body')
  await expect(note(page, 'First')).toBeVisible()
  await pressClose(page, 'Second')
  await pressClose(page, 'First')
  expect(await closed(page)).toEqual(['Second', 'First'])
})

test('with one dialog over another, the notes are in the one on top', async ({
  page,
  baseURL,
}) => {
  await barePage(page, baseURL)
  // The one opened last is the one on top, wherever it is in the page.
  await openPlain(page, 'late')
  await openPlain(page, 'early')
  await closePlain(page, 'late')
  await page.evaluate(() =>
    (document.getElementById('late') as HTMLDialogElement).showModal()
  )
  await page.evaluate(() =>
    document.body.append(document.createElement('footer'))
  )
  await post(page, 'Saved')
  expect(await parent(page)).toBe('late')
  await closePlain(page, 'late')
  await expect.poll(() => parent(page)).toBe('early')
  await pressClose(page, 'Saved')
  expect(await closed(page)).toEqual(['Saved'])
})

test('a dialog closed and opened again at once, and one that lets the pointer through', async ({
  page,
  baseURL,
}) => {
  await barePage(page, baseURL)
  await openPlain(page, 'one', 'pointer-events:none')
  await page.addStyleTag({ content: '::backdrop { pointer-events: none }' })
  await post(page, 'First')
  expect(await parent(page)).toBe('one')
  await page.evaluate(() => {
    const dialog = document.getElementById('one') as HTMLDialogElement
    dialog.style.cssText =
      'width:100%;height:100%;max-height:none;max-width:none'
    dialog.close()
    dialog.showModal()
  })
  await pressClose(page, 'First')
  expect(await closed(page)).toEqual(['First'])
})

test('a dialog that is removed as it closes doesn’t take the notes with it', async ({
  page,
  baseURL,
}) => {
  await barePage(page, baseURL)
  await page.evaluate(() => {
    const w = window as any
    w.answer = w.xinjsui.TosiDialog.confirm('Save?').then((yes: boolean) => {
      w.xinjsui.postNotification({ message: yes ? 'Saved' : 'Not saved' })
    })
  })
  await expect(page.locator('tosi-dialog [part=ok]')).toBeFocused()
  await post(page, 'Working')
  await page.locator('tosi-dialog [part=ok]').click()
  await expect(page.locator('tosi-dialog')).toHaveCount(0)
  await expect(note(page, 'Saved')).toBeVisible()
  await pressClose(page, 'Working')

  // Taken out while it is open, by a router say, or emptied and filled again.
  await openPlain(page, 'one')
  await expect.poll(() => parent(page)).toBe('one')
  await page.evaluate(() => {
    document.getElementById('one')!.innerHTML = '<button>New</button>'
  })
  await expect(note(page, 'Saved')).toBeVisible()
  await page.evaluate(() => document.getElementById('one')!.remove())
  await expect.poll(() => parent(page)).toBe('body')
  await pressClose(page, 'Saved')
})

const their = (page: Page, method: 'showModal' | 'close') =>
  page.evaluate((method) => {
    if (!document.getElementById('theirs')) {
      const host = document.createElement('div')
      host.id = 'theirs'
      host.attachShadow({ mode: 'open' }).innerHTML =
        '<dialog><slot></slot></dialog>'
      host.innerHTML = '<button>Theirs</button>'
      document.body.append(host)
    }
    const root = document.getElementById('theirs')!.shadowRoot!
    root.querySelector('dialog')![method]()
  }, method)

test('a note posted in another library’s dialog, in a shadow root, stays when that closes', async ({
  page,
  baseURL,
}) => {
  await barePage(page, baseURL)
  await their(page, 'showModal')
  await post(page, 'One')
  await post(page, 'Two')
  await pressClose(page, 'One')
  await expect(note(page, 'One')).toHaveCount(0)
  await their(page, 'close')
  await expect.poll(() => parent(page)).toBe('body')
  await pressClose(page, 'Two')
  expect(await closed(page)).toEqual(['One', 'Two'])
})

test('a note comes forward when another library’s dialog opens in a shadow root', async ({
  page,
  baseURL,
}) => {
  await barePage(page, baseURL)
  await post(page, 'There before it')
  await their(page, 'showModal')
  await pressClose(page, 'There before it')
  expect(await closed(page)).toEqual(['There before it'])
})

test('a note keeps its time through a dialog opening and closing', async ({
  page,
  baseURL,
}) => {
  await barePage(page, baseURL)
  await page.clock.install()
  await post(page, 'Brief', { duration: 4 })
  await page.clock.runFor(1500)
  await openPlain(page, 'one')
  await page.clock.runFor(1500)
  await closePlain(page, 'one')
  await expect.poll(() => parent(page)).toBe('body')
  await expect(note(page, 'Brief')).toBeVisible()
  await page.clock.runFor(1500)
  await expect(note(page, 'Brief')).toHaveCount(0)
})

test('only a note that arrives fades in: not those there before it, nor on a move', async ({
  page,
  baseURL,
}) => {
  await barePage(page, baseURL)
  const fading = () =>
    page.evaluate(() => {
      const root = document.querySelector('tosi-notification')!.shadowRoot!
      return [...root.querySelectorAll('.note')]
        .filter((note) =>
          note
            .getAnimations()
            .some((a) => (a as CSSAnimation).animationName === 'tosi-note-in')
        )
        .map((note) => note.querySelector('.text')!.textContent)
    })
  await post(page, 'First')
  expect(await fading()).toEqual(['First'])
  await expect.poll(fading).toEqual([])
  await post(page, 'Second')
  expect(await fading()).toEqual(['Second'])
  await expect.poll(fading).toEqual([])
  await openPlain(page, 'one')
  await expect.poll(() => parent(page)).toBe('one')
  expect(await fading()).toEqual([])
  await closePlain(page, 'one')
  await expect.poll(() => parent(page)).toBe('body')
  expect(await fading()).toEqual([])
})

test('the keyboard reaches a note in a dialog, and Escape still closes the dialog', async ({
  page,
  baseURL,
}) => {
  await barePage(page, baseURL)
  await openPlain(page, 'one')
  await post(page, 'Saved')
  await note(page, 'Saved').locator('.close').focus()
  // Another post leaves the focus where it was.
  await post(page, 'Again')
  expect(
    await page.evaluate(
      () =>
        document.querySelector('tosi-notification')!.shadowRoot!.activeElement
          ?.className
    )
  ).toBe('close')
  await page.keyboard.press('Enter')
  await expect.poll(() => closed(page)).toEqual(['Saved'])
  await page.getByRole('button', { name: 'Something' }).focus()
  await page.keyboard.press('Escape')
  await expect(page.locator('#one')).toBeHidden()
  await expect(note(page, 'Again')).toBeVisible()
})
