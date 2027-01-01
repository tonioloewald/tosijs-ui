/*#
# checklist

`<tosi-checklist>` shows a list of things to check and takes a 👍 or 👎 and a comment for each.
It is how a doc site's dev server asks a person to try something an agent cannot (see
[test checklists](/doc-site-system/#test-checklists)), but it knows nothing about servers:
`value` is the list, `answers` holds the answers, and it fires `change` with the item that
changed. Saving the answer is up to you.

In an app, import it from `tosijs-ui/checklist`: it is not in the root barrel, so an app that
does not use it ships none of it.

A list has a `title` and either `items` or `sections`, each with a `title` and `items`. An item
is text, or `{ id, text, url, steps }`. Items without an `id` are numbered (`s1-1`, `s1-2`, …).

```js
import { tosiChecklist } from 'tosijs-ui/checklist'

const list = tosiChecklist({
  value: {
    id: 'demo',
    title: 'Before the release',
    sections: [
      {
        title: 'Phone',
        items: [
          { id: 'tap', text: 'The menu opens with one tap', url: '/menu/' },
          {
            id: 'scroll',
            text: 'The table scrolls smoothly',
            steps: ['Open the table page', 'Flick the rows up and down'],
          },
        ],
      },
      { title: 'Desktop', items: ['Keyboard focus is always visible'] },
    ],
  },
})
const log = document.createElement('pre')
list.addEventListener('change', (event) => {
  log.textContent = JSON.stringify(event.detail, null, 2)
})
preview.append(list, log)
```
```test
const list = preview.querySelector('tosi-checklist')
test('a verdict is an answer, and pressing it again takes it back', async () => {
  await list.whenHydrated
  await new Promise((resolve) => requestAnimationFrame(resolve))
  const pass = list.shadowRoot.querySelector('[data-id="tap"] .pass')
  pass.click()
  expect(list.answers.tap.verdict).toBe('pass')
  expect(pass.getAttribute('aria-pressed')).toBe('true')
  pass.click()
  expect(list.answers.tap.verdict).toBe(null)
  expect(list.shadowRoot.querySelectorAll('.item').length).toBe(3)
})
```

## Answers

`answers` maps an item's id to `{ verdict, comment }`, where `verdict` is `'pass'`, `'fail'` or
`null`. Pressing a verdict again takes it back. Each `change` event's `detail` is
`{ itemId, verdict, comment, changed }`, where `changed` is `'verdict'` or `'comment'`, so a
caller can, for instance, capture the page only when a verdict is given. A comment fires
`change` as it is typed, so a caller that saves comments should debounce them.

An item's `url` becomes an **Open** link. Only a site path (`/button/`) or an http(s) URL is
linked; anything else is shown as text.

## One item at a time

With `paged`, one item shows at a time, and a row of dots says how each was answered and takes you
to it: a green disc passed, a red square failed, and a ring is still to check. The arrow keys go
from dot to dot. It suits a small panel over the page being checked, which is where the doc site
uses it.

```js
import { tosiChecklist } from 'tosijs-ui/checklist'

preview.append(
  tosiChecklist({
    paged: true,
    value: {
      title: 'Before the release',
      items: [
        { id: 'tap', text: 'The menu opens with one tap' },
        {
          id: 'scroll',
          text: 'The table scrolls smoothly',
          steps: ['Open the table page', 'Flick the rows up and down'],
        },
        { id: 'focus', text: 'Keyboard focus is always visible' },
      ],
    },
    answers: { tap: { verdict: 'pass', comment: '' } },
  })
)
```
```test
const list = preview.querySelector('tosi-checklist')
test('it opens on the first item still to check, and a dot goes to another', async () => {
  await list.whenHydrated
  await new Promise((resolve) => requestAnimationFrame(resolve))
  const showing = () =>
    [...list.shadowRoot.querySelectorAll('.item')]
      .filter((item) => item.offsetHeight > 0)
      .map((item) => item.dataset.id)
  expect(showing()).toEqual(['scroll'])
  list.shadowRoot.querySelectorAll('.dot')[2].click()
  expect(showing()).toEqual(['focus'])
  expect(list.shown).toBe('focus')
})
```

It opens on the first item still to check. `shown` is the id of the item on show, which you can set
(after `value`, since a new list starts again), and an `item-shown` event, whose `detail` is
`{ itemId }`, says when it changes. Nothing moves on by itself after an answer: a comment may follow.
*/

/*{ "parent": "Helper Libraries", "description": "<tosi-checklist> shows things to check and takes a thumbs up or down and a comment for each; the dev server's test checklists use it." }*/

import { ElementCreator, XinStyleSheet, elements, withAttributes } from 'tosijs'

const { h2, div, h3, ol, li, a, button, textarea, span } = elements

import {
  checklistSections,
  type ChecklistItemAnswer,
  type ChecklistChange,
  type ChecklistSpec,
} from './doc-system/checklist-client.js'

// Defined with the client, which needs no DOM, and re-exported here as they always were.
export { checklistSections } from './doc-system/checklist-client.js'
export type {
  ChecklistItem,
  ChecklistItemAnswer,
  ChecklistItemSpec,
  ChecklistChange,
  ChecklistSpec,
  ChecklistVerdict,
} from './doc-system/checklist-client.js'

/** A site path or an http(s) URL: what an item may link to. */
export const linkableUrl = (url: string): boolean =>
  (url.startsWith('/') && !url.startsWith('//')) || /^https?:\/\//i.test(url)

const sizesItself =
  typeof CSS !== 'undefined' && CSS.supports?.('field-sizing', 'content')

/** Fit a comment field to its text, where the browser will not do it itself. */
const fitComment = (field: HTMLTextAreaElement): void => {
  if (sizesItself) return
  field.style.height = 'auto'
  field.style.height = `${field.scrollHeight + field.offsetHeight - field.clientHeight}px`
}

export class TosiChecklist extends withAttributes({
  /** answers can be seen but not changed */
  disabled: false,
  /** one item at a time, with a dot for each */
  paged: false,
}) {
  static preferredTagName = 'tosi-checklist'

  private _value: ChecklistSpec | null = null
  private _answers: Record<string, ChecklistItemAnswer> = {}
  private builtFor: ChecklistSpec | null | undefined = undefined
  private listening = false
  private _shown: string | null = null
  // The item it last said is on show.
  private reported: string | null = null

  /** the list */
  get value(): ChecklistSpec | null {
    return this._value
  }
  set value(spec: ChecklistSpec | null) {
    this._value = spec && typeof spec === 'object' ? spec : null
    this._shown = null
    this.queueRender()
  }

  /** the id of the item on show, when `paged`; set it after `value` */
  get shown(): string | null {
    return this._shown
  }
  set shown(id: string | null) {
    this._shown = id
    this.queueRender()
  }

  /** each item's answer, by id */
  get answers(): Record<string, ChecklistItemAnswer> {
    return this._answers
  }
  set answers(answers: Record<string, ChecklistItemAnswer> | null) {
    this._answers = answers && typeof answers === 'object' ? answers : {}
    this.queueRender()
  }

  static shadowStyleSpec: XinStyleSheet = {
    ':host': {
      display: 'block',
      fontFamily: 'inherit',
      lineHeight: '1.4',
    },
    h2: { fontSize: '1.15em', margin: '0 0 4px' },
    h3: {
      fontSize: '0.8em',
      textTransform: 'uppercase',
      letterSpacing: '0.04em',
      opacity: '0.7',
      margin: '16px 0 4px',
    },
    '.summary': { fontSize: '0.85em', opacity: '0.75' },
    '.pager': {
      display: 'flex',
      alignItems: 'center',
      gap: '4px',
      margin: '8px 0 0',
    },
    '.pager[hidden]': { display: 'none' },
    '.dots': {
      display: 'flex',
      flex: '1',
      flexWrap: 'wrap',
      justifyContent: 'center',
    },
    '.pager button': {
      display: 'grid',
      placeItems: 'center',
      padding: '0',
      border: 'none',
      borderRadius: '6px',
      background: 'transparent',
      color: 'inherit',
      font: 'inherit',
      cursor: 'pointer',
      touchAction: 'manipulation',
    },
    '.turn': { width: '44px', height: '44px', flexShrink: '0' },
    '.turn::before': {
      content: '""',
      width: '9px',
      height: '9px',
      borderTop: '2px solid currentColor',
      borderRight: '2px solid currentColor',
      transform: 'rotate(45deg) translate(-1px, 1px)',
    },
    '.turn.previous::before': {
      transform: 'rotate(-135deg) translate(-1px, 1px)',
    },
    '.turn[aria-disabled="true"]': { opacity: '0.3', cursor: 'default' },
    '.dot': { width: '26px', height: '30px' },
    // To check: a ring. Passed: a disc. Failed: a square, so that colour isn't all that tells.
    '.dot::before': {
      content: '""',
      boxSizing: 'border-box',
      width: '12px',
      height: '12px',
      borderRadius: '50%',
      border: '2px solid color-mix(in srgb, currentColor 55%, transparent)',
    },
    '.dot[data-verdict="pass"]::before': {
      background: '#2e9e52',
      borderColor: '#2e9e52',
    },
    '.dot[data-verdict="fail"]::before': {
      background: '#d9304c',
      borderColor: '#d9304c',
      borderRadius: '1px',
    },
    '.dot[aria-current="true"]::before': {
      outline: '2px solid currentColor',
      outlineOffset: '2px',
    },
    '.items': { listStyle: 'none', margin: '0', padding: '0' },
    '.item': {
      padding: '8px 0',
      borderBottom:
        '1px solid color-mix(in srgb, currentColor 15%, transparent)',
    },
    '.row': { display: 'flex', alignItems: 'flex-start', gap: '8px' },
    '.text': { flex: '1', minWidth: '0', overflowWrap: 'anywhere' },
    '.steps': { margin: '4px 0 0', paddingLeft: '20px', fontSize: '0.9em' },
    '.verdicts': { display: 'flex', gap: '4px', flexShrink: '0' },
    '.verdicts button': {
      minWidth: '40px',
      minHeight: '36px',
      fontSize: '1.1em',
      border: '1px solid color-mix(in srgb, currentColor 30%, transparent)',
      borderRadius: '6px',
      background: 'transparent',
      color: 'inherit',
      cursor: 'pointer',
      filter: 'grayscale(1)',
      opacity: '0.6',
    },
    '.verdicts button[aria-pressed="true"]': {
      filter: 'none',
      opacity: '1',
    },
    '.verdicts .pass[aria-pressed="true"]': {
      background: '#1b7f3b22',
      borderColor: '#1b7f3b',
    },
    '.verdicts .fail[aria-pressed="true"]': {
      background: '#b0002022',
      borderColor: '#b00020',
    },
    // With the room to itself, an item has its buttons under it, as wide as a thumb likes.
    ':host([paged]) .item': { borderBottom: 'none' },
    ':host([paged]) .row': { flexDirection: 'column', alignItems: 'stretch' },
    ':host([paged]) .verdicts button': { flex: '1', minHeight: '44px' },
    'button:focus-visible, textarea:focus-visible, a:focus-visible': {
      outline: '2px solid #0064d2',
      outlineOffset: '1px',
    },
    '.open': { fontSize: '0.9em', marginLeft: '6px' },
    textarea: {
      display: 'block',
      boxSizing: 'border-box',
      width: '100%',
      marginTop: '6px',
      minHeight: '2.4em',
      font: 'inherit',
      // Full size, never smaller: iOS zooms the page into any field it
      // focuses whose text is under 16px.
      fontSize: '1em',
      color: 'inherit',
      background: 'transparent',
      border: '1px solid color-mix(in srgb, currentColor 25%, transparent)',
      borderRadius: '4px',
      padding: '4px 6px',
      // Grows with what is typed, so the text being written never scrolls out of view.
      fieldSizing: 'content',
      maxHeight: '12em',
      resize: 'none',
    },
  }

  private answerFor(id: string): ChecklistItemAnswer {
    return this._answers[id] ?? { verdict: null, comment: '' }
  }

  private emit(itemId: string, changed: 'verdict' | 'comment'): void {
    this.dispatchEvent(
      new CustomEvent<ChecklistChange>('change', {
        bubbles: true,
        detail: { itemId, ...this.answerFor(itemId), changed },
      })
    )
  }

  private get ids(): string[] {
    return checklistSections(this._value).flatMap((section) =>
      section.items.map((item) => item.id)
    )
  }

  /** Show the item `by` places on, if there is one. */
  private turn(by: number): void {
    const { ids } = this
    const id = ids[ids.indexOf(this._shown ?? '') + by]
    if (id === undefined) return
    this._shown = id
    this.render()
  }

  // The dots are one Tab stop, and the arrow keys go along them.
  handleKey = (event: Event): void => {
    const { key, target } = event as KeyboardEvent
    if (!(target as Element).closest?.('.dot')) return
    const { ids } = this
    const at = ids.indexOf(this._shown ?? '')
    const rightToLeft = getComputedStyle(this).direction === 'rtl'
    const by = {
      ArrowRight: rightToLeft ? -1 : 1,
      ArrowLeft: rightToLeft ? 1 : -1,
      Home: -at,
      End: ids.length - 1 - at,
    }[key]
    if (by === undefined) return
    event.preventDefault()
    this.turn(by)
    this.parts.dots.querySelector<HTMLElement>('[aria-current="true"]')?.focus()
  }

  handleClick = (event: Event): void => {
    const pager = (event.target as Element).closest<HTMLElement>(
      '.pager button'
    )
    if (pager) {
      const { turn, item } = pager.dataset
      if (turn) this.turn(Number(turn))
      else if (item) {
        this._shown = item
        this.render()
      }
      return
    }
    const target = (event.target as Element).closest(
      '.verdicts button[data-verdict]'
    )
    if (!target || this.disabled) return
    const id = target.closest('.item')?.getAttribute('data-id')
    if (!id) return
    const pressed = target.getAttribute('data-verdict') as 'pass' | 'fail'
    const answer = this.answerFor(id)
    this._answers = {
      ...this._answers,
      [id]: { ...answer, verdict: answer.verdict === pressed ? null : pressed },
    }
    this.render()
    this.emit(id, 'verdict')
  }

  handleComment = (event: Event): void => {
    const target = event.target as HTMLTextAreaElement
    // Our own change event, re-dispatched from the host, is not a comment.
    if (target === (this as unknown) || target.localName !== 'textarea') return
    if (this.disabled) return
    const id = target.closest('.item')?.getAttribute('data-id')
    if (!id || this.answerFor(id).comment === target.value) return
    this._answers = {
      ...this._answers,
      [id]: { ...this.answerFor(id), comment: target.value },
    }
    this.emit(id, 'comment')
  }

  // A comment is reported as it is typed, not only when the field loses focus.
  handleInput = (event: Event): void => {
    const target = event.target as HTMLElement
    if (target.localName !== 'textarea') return
    fitComment(target as HTMLTextAreaElement)
    this.handleComment(event)
  }

  content = () => [
    h2({ part: 'title' }),
    div({ part: 'summary', class: 'summary', role: 'status' }),
    div(
      {
        part: 'pager',
        class: 'pager',
        role: 'group',
        ariaLabel: 'Items',
        hidden: true,
      },
      button({
        class: 'turn previous',
        part: 'previous',
        dataTurn: '-1',
        ariaLabel: 'Previous item',
      }),
      div({ class: 'dots', part: 'dots' }),
      button({
        class: 'turn next',
        part: 'next',
        dataTurn: '1',
        ariaLabel: 'Next item',
      })
    ),
    div({ part: 'sections' }),
  ]

  connectedCallback(): void {
    super.connectedCallback()
    /*
    Listened for directly, on the shadow root: tosijs delegates `on*` handlers from the
    document, which does not reach in here (a textarea's `change` is not even composed).
    */
    if (!this.listening) {
      this.listening = true
      this.shadowRoot?.addEventListener('click', this.handleClick)
      this.shadowRoot?.addEventListener('change', this.handleComment)
      this.shadowRoot?.addEventListener('input', this.handleInput)
      this.shadowRoot?.addEventListener('keydown', this.handleKey)
    }
  }

  private build(): void {
    const sections = checklistSections(this._value)
    this.parts.title.textContent = this._value?.title ?? ''
    this.parts.dots.replaceChildren(
      ...this.ids.map((id) => button({ class: 'dot', dataItem: id }))
    )
    this.parts.sections.replaceChildren(
      ...sections.flatMap((section) => [
        ...(section.title ? [h3(section.title)] : []),
        ol(
          { class: 'items' },
          ...section.items.map((item) =>
            li(
              { class: 'item', dataId: item.id },
              div(
                { class: 'row' },
                div(
                  { class: 'text' },
                  span(item.text),
                  ...(item.url && linkableUrl(item.url)
                    ? [
                        a(
                          {
                            class: 'open',
                            href: item.url,
                            ...(item.url.startsWith('/')
                              ? {}
                              : { target: '_blank', rel: 'noopener' }),
                          },
                          'Open'
                        ),
                      ]
                    : item.url
                      ? [span({ class: 'open' }, item.url)]
                      : []),
                  ...(item.steps?.length
                    ? [ol({ class: 'steps' }, ...item.steps.map((s) => li(s)))]
                    : [])
                ),
                div(
                  { class: 'verdicts' },
                  button(
                    {
                      class: 'pass',
                      dataVerdict: 'pass',
                      ariaLabel: `Passes: ${item.text}`,
                    },
                    '👍'
                  ),
                  button(
                    {
                      class: 'fail',
                      dataVerdict: 'fail',
                      ariaLabel: `Fails: ${item.text}`,
                    },
                    '👎'
                  )
                )
              ),
              textarea({
                placeholder: 'Comment (optional)',
                ariaLabel: `Comment on: ${item.text}`,
                rows: 1,
              })
            )
          )
        ),
      ])
    )
  }

  /** When `paged`, hide every item but one, and mark the dots. True if another one shows now. */
  private showOne(ids: string[]): boolean {
    const { pager, dots, previous, next, sections } = this.parts
    pager.toggleAttribute('hidden', !this.paged || ids.length < 2)
    if (this.paged && !ids.includes(this._shown ?? ''))
      this._shown =
        ids.find((id) => !this.answerFor(id).verdict) ?? ids[0] ?? null
    const at = ids.indexOf(this._shown ?? '')
    for (const list of sections.querySelectorAll<HTMLElement>('.items')) {
      let any = false
      for (const item of [...list.children] as HTMLElement[]) {
        item.hidden = this.paged && item.dataset.id !== this._shown
        any ||= !item.hidden
      }
      list.hidden = !any
      const title = list.previousElementSibling as HTMLElement | null
      if (title?.localName === 'h3') title.hidden = !any
    }
    if (!this.paged) {
      this.reported = null
      return false
    }
    previous.setAttribute('aria-disabled', String(at <= 0))
    next.setAttribute('aria-disabled', String(at >= ids.length - 1))
    ;[...dots.children].forEach((dot, index) => {
      const { verdict } = this.answerFor(ids[index])
      const now = index === at
      dot.setAttribute('data-verdict', verdict ?? '')
      dot.setAttribute('aria-current', String(now))
      dot.setAttribute('tabindex', now ? '0' : '-1')
      dot.setAttribute(
        'aria-label',
        `${index + 1} of ${ids.length}, ${
          verdict === 'pass'
            ? 'passed'
            : verdict === 'fail'
              ? 'failed'
              : 'to check'
        }`
      )
    })
    if (this.reported === this._shown) return false
    this.reported = this._shown
    // The host scrolls, where it has less room than an item needs.
    this.scrollTop = 0
    this.dispatchEvent(
      new CustomEvent('item-shown', { detail: { itemId: this._shown } })
    )
    return true
  }

  render(): void {
    super.render()
    if (!this.hydrated) return
    if (this.builtFor !== this._value) {
      this.builtFor = this._value
      this.build()
    }
    const { ids } = this
    const shown = this.showOne(ids)
    let pass = 0
    let fail = 0
    for (const element of this.parts.sections.querySelectorAll('.item')) {
      const id = element.getAttribute('data-id')!
      const answer = this.answerFor(id)
      if (answer.verdict === 'pass') pass++
      if (answer.verdict === 'fail') fail++
      element.setAttribute('data-verdict', answer.verdict ?? '')
      for (const verdict of element.querySelectorAll('button[data-verdict]')) {
        verdict.setAttribute(
          'aria-pressed',
          String(verdict.getAttribute('data-verdict') === answer.verdict)
        )
        ;(verdict as HTMLButtonElement).disabled = this.disabled
      }
      const comment = element.querySelector('textarea')!
      // Never overwrite what someone is typing.
      if (this.shadowRoot?.activeElement !== comment) {
        if (comment.value !== answer.comment) {
          comment.value = answer.comment
          fitComment(comment)
        }
      }
      // One that was filled in while it was hidden had no size to fit.
      if (shown && id === this._shown) fitComment(comment)
      comment.disabled = this.disabled
    }
    const open = ids.length - pass - fail
    this.parts.summary.textContent = ids.length
      ? `${pass} passed · ${fail} failed · ${open} to check`
      : 'Nothing to check'
  }
}

export const tosiChecklist =
  TosiChecklist.elementCreator() as ElementCreator<TosiChecklist>

export { pageSchematic } from './page-schematic.js'
export type { SchematicOptions } from './page-schematic.js'
