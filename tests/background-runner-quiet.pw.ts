import { test, expect } from './fixtures'

/*
What an example does in the background runner's hidden frame stays in it (#5639). WebKit carried
`scrollIntoView()` on into the page somebody was reading, 2000px for a smooth one, and a field
focused by a script brought up an iPhone's keyboard over half of it.

The frame is a page of the site opened as the runner opens it, so this is what every example
there gets, without waiting for one that happens to do each.
*/
test('a hidden test frame neither scrolls the page around it nor asks for a keyboard', async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem('tosijs-ui-tests-enabled', 'false')
  )
  await page.goto('/')
  const seen = await page.evaluate(async () => {
    document.body.innerHTML = '<div style="height: 6000px">the reader</div>'
    const frame = document.createElement('iframe')
    frame.style.cssText =
      'position: fixed; left: 0; top: 0; width: 800px; height: 600px; clip-path: inset(100%); opacity: 0'
    frame.src = '/segmented/?_testMode=1'
    document.body.append(frame)
    await new Promise((resolve) => (frame.onload = resolve))
    const win = frame.contentWindow as Window & typeof globalThis
    const doc = win.document
    // The page's own markup stands aside, and the page's own script has been.
    while (!doc.querySelector('tosi-doc-system header'))
      await new Promise((resolve) => setTimeout(resolve, 50))
    doc.body.innerHTML =
      '<div style="height: 3000px"></div><p>here</p><input inputmode="numeric">' +
      '<div contenteditable>text</div><div id="host"></div><div style="height: 3000px"></div>' +
      '<dialog><input id="first"><input id="second"></dialog>'
    const host = doc.getElementById('host')!
    host.attachShadow({ mode: 'open', delegatesFocus: true }).innerHTML =
      '<button hidden>no</button><textarea></textarea>'
    const here = doc.querySelector('p')!
    const pause = () => new Promise((resolve) => setTimeout(resolve, 600))

    const moved: number[] = []
    const reached: boolean[] = []
    for (const how of [
      undefined,
      false,
      { block: 'center' },
      { behavior: 'smooth' },
    ] as (ScrollIntoViewOptions | undefined)[]) {
      win.scrollTo(0, 0)
      window.scrollTo(0, 300)
      here.scrollIntoView(how)
      await pause()
      moved.push(window.scrollY - 300)
      const { top } = here.getBoundingClientRect()
      reached.push(top >= 0 && top < win.innerHeight)
    }

    const [input, editable] = doc.querySelectorAll<HTMLElement>(
      'input, [contenteditable]'
    )
    const area = host.shadowRoot!.querySelector('textarea')!
    const modes: (string | null)[] = []
    for (const [target, field] of [
      [input, input],
      [editable, editable],
      [host, area],
    ]) {
      target.focus()
      modes.push(
        field.matches(':focus') ? field.getAttribute('inputmode') : 'no focus'
      )
      field.blur()
      modes.push(field.getAttribute('inputmode'))
    }
    const dialog = doc.querySelector('dialog')!
    dialog.showModal()
    const fields = [...dialog.querySelectorAll('input')]
    const focused = fields.map((field) => field.matches(':focus'))
    const inDialog = fields.map((field) => field.getAttribute('inputmode'))
    return { moved, reached, modes, focused, inDialog }
  })
  expect(seen.moved).toEqual([0, 0, 0, 0])
  expect(seen.reached).toEqual([true, true, true, true])
  expect(seen.modes).toEqual(['none', 'numeric', 'none', null, 'none', null])
  // A dialog focuses its first field by itself.
  expect(seen.focused).toEqual([true, false])
  expect(seen.inDialog).toEqual(['none', null])
})
