import { test, expect, describe } from 'bun:test'
import { blockStyle, tosiRichText } from './rich-text.js'
import { tosiSelect } from './select.js'

// #5412: a selection that starts or ends at the editor itself (empty, select-all).
describe('<tosi-rich-text> selectedBlocks (#5412)', () => {
  const select = (container: Node, from: number, to: number) => {
    const range = document.createRange()
    range.setStart(container, from)
    range.setEnd(container, to)
    const selection = window.getSelection()!
    selection.removeAllRanges()
    selection.addRange(range)
  }

  test('a range on the editor itself lists the blocks it covers', async () => {
    const editor: any = tosiRichText()
    document.body.append(editor)
    await editor.whenHydrated
    editor.value = '<p>one</p><h2>two</h2><p>three</p>'
    const doc = editor.parts.doc as HTMLElement
    select(doc, 0, doc.childNodes.length)
    expect(editor.selectedBlocks.map((b: Element) => b.tagName)).toEqual([
      'P',
      'H2',
      'P',
    ])
    editor.remove()
  })

  test('an empty editor with the caret in it lists no blocks, and does not throw', async () => {
    const editor: any = tosiRichText()
    document.body.append(editor)
    await editor.whenHydrated
    editor.value = ''
    const doc = editor.parts.doc as HTMLElement
    select(doc, 0, 0)
    expect(() => editor.selectedBlocks).not.toThrow()
    expect(editor.selectedBlocks.length).toBe(0)
    editor.remove()
  })
})

test('a select that the page puts in the toolbar is the page’s own (1.22.0 review, R12)', async () => {
  const editor: any = tosiRichText()
  const heard: string[] = []
  const commands: string[] = []
  const form = document.createElement('form')
  form.addEventListener('change', (event) =>
    heard.push((event.target as Element).className)
  )
  form.append(editor)
  document.body.append(form)
  await editor.whenHydrated
  editor.doCommand = (command: string) => commands.push(command)
  const ours = blockStyle()
  const theirs = tosiSelect({ class: 'theirs', options: ['bold'] })
  editor.parts.toolbar.append(ours, theirs)
  for (const [select, value] of [
    [ours, 'formatBlock,H2'],
    [theirs, 'bold'],
  ] as const) {
    select.value = value
    select.dispatchEvent(new Event('change', { bubbles: true }))
  }
  expect(commands).toEqual(['formatBlock,H2', 'bold'])
  expect(heard).toEqual(['theirs'])
  form.remove()
})
