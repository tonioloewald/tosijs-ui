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
