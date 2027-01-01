import { test, expect, type Page } from './fixtures'

/*
A notification shows, and can be pressed, while something is full screen (#6240).

An element that is full screen is drawn above everything in the page, and the browser ignores
presses on everything outside it, as with a modal dialog (notifications-modal.pw.ts).
*/
const page_ = async (page: Page, baseURL: string | undefined, view: string) => {
  await page.goto(`${baseURL}/robots.txt`)
  await page.setContent(
    `<!doctype html><body>${view}<button id="full">Full screen</button></body>`
  )
  await page.addScriptTag({ url: `${baseURL}/iife.js` })
  await page.evaluate(() => {
    document.getElementById('full')!.onclick = () =>
      void document.getElementById('view')!.requestFullscreen()
  })
}

const post = (page: Page, message: string) =>
  page.evaluate((message) => {
    const w = window as any
    w.pressed ??= []
    w.xinjsui.postNotification({
      message,
      close: () => w.pressed.push(message),
    })
  }, message)

const pressClose = async (page: Page, message: string) => {
  const note = page.locator('tosi-notification .note', { hasText: message })
  await note.locator('.close').click({ timeout: 3000 })
  expect(await page.evaluate(() => (window as any).pressed.pop())).toBe(message)
  await expect(note).toHaveCount(0)
}

const isFull = (page: Page) => page.evaluate(() => !!document.fullscreenElement)
const goFull = async (page: Page) => {
  await page.locator('#full').click()
  await expect.poll(() => isFull(page)).toBe(true)
}
const leave = async (page: Page) => {
  await page.evaluate(() => document.exitFullscreen())
  await expect.poll(() => isFull(page)).toBe(false)
}

const where = (page: Page) =>
  page.evaluate(() => {
    const note = document.querySelector('tosi-notification')!
    const parent = note.parentElement!
    const box = note.getClientRects().length > 0
    return `${parent.id || parent.localName}${
      note.matches(':popover-open') ? ', above' : ''
    }${box ? '' : ', not shown'}`
  })

test('posted before and during full screen, and after it', async ({
  page,
  baseURL,
}) => {
  await page_(page, baseURL, '<div id="view"><button>Play</button></div>')
  await post(page, 'Before')
  expect(await where(page)).toBe('body')
  await goFull(page)
  await expect.poll(() => where(page)).toBe('view, above')
  await post(page, 'During')
  await pressClose(page, 'Before')
  expect(await isFull(page)).toBe(true)
  await leave(page)
  await expect.poll(() => where(page)).toBe('body')
  await pressClose(page, 'During')
})

test('it does not take its look from what is full screen', async ({
  page,
  baseURL,
}) => {
  const look = () =>
    page.evaluate(() => {
      const note = document
        .querySelector('tosi-notification')!
        .shadowRoot!.querySelector('.note')!
      const style = getComputedStyle(note)
      const message = note.querySelector('.message') ?? note
      const { textAlign, textTransform, letterSpacing, whiteSpace, cursor } =
        getComputedStyle(message)
      return {
        color: style.color,
        background: style.backgroundColor,
        textAlign,
        textTransform,
        letterSpacing,
        whiteSpace,
        cursor,
      }
    })
  await page_(
    page,
    baseURL,
    `<div id="view" style="text-align: center; text-transform: uppercase; letter-spacing: 5px;
      white-space: nowrap; cursor: none; color: white; background: #246">A game</div>`
  )
  await post(page, 'A note')
  const onThePage = await look()
  await goFull(page)
  await expect.poll(() => where(page)).toBe('view, above')
  expect(await look()).toEqual(onThePage)
})

for (const view of [
  '<video id="view"></video>',
  '<canvas id="view"></canvas>',
]) {
  const name = view.slice(1, 6).trim()
  test(`over a ${name}…, which may show nothing that is in it`, async ({
    page,
    baseURL,
  }) => {
    await page_(page, baseURL, view)
    await goFull(page)
    await post(page, 'During')
    expect(await where(page)).toMatch(/^(view|body), above$/)
    await leave(page)
    await expect.poll(() => where(page)).toBe('body')
    await pressClose(page, 'During')
  })
}

test('a modal dialog opened in full screen is in front of it', async ({
  page,
  baseURL,
}) => {
  await page_(
    page,
    baseURL,
    '<div id="view"><dialog id="dialog"><button>OK</button></dialog></div>'
  )
  await goFull(page)
  await post(page, 'One')
  expect(await where(page)).toBe('view, above')
  const dialog = (method: 'showModal' | 'close') =>
    page.evaluate((method) => {
      ;(document.getElementById('dialog') as HTMLDialogElement)[method]()
    }, method)
  await dialog('showModal')
  await expect.poll(() => where(page)).toBe('dialog, above')
  await post(page, 'Two')
  await pressClose(page, 'One')
  await dialog('close')
  await expect.poll(() => where(page)).toBe('view, above')
  await pressClose(page, 'Two')
})

test('the whole page full screen is still the page', async ({
  page,
  baseURL,
}) => {
  await page_(page, baseURL, '')
  await page.evaluate(() => {
    document.getElementById('full')!.onclick = () =>
      void document.documentElement.requestFullscreen()
  })
  await goFull(page)
  await post(page, 'During')
  expect(await where(page)).toBe('body')
  await pressClose(page, 'During')
})
