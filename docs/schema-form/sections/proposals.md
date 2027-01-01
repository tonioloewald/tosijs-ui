From https://ui.tosijs.net/schema-form/#proposals

## Proposals

A review screen shows what someone, or something, wants to change and lets a person decide.
Set **`proposals`** to a map from path to `{ value, reason?, source? }`, and each one appears
under its field with **Accept** and **Reject**:

```typescript
form.proposals = {
  'thresholds.default': {
    value: 0.9,
    reason: 'Three false escalations last week.',
    source: 'triage agent',
  },
}
```

- `form.value` stays the **current** value. Accepting writes the proposed value and fires
  `proposalaccept`, then `change`; rejecting fires `proposalreject` and leaves the value
  alone. Both carry `detail: { path, proposal }`, and both remove the entry from
  `form.proposals`.
- `acceptProposal(path)` and `rejectProposal(path)` do the same from code.
- Paths are value paths, so an array item is `thresholds.0.value`. A proposal can be for a
  whole array, object or union: it sits at the top of that panel, and accepting it replaces
  the lot. They work with or without a curation; a proposal for something that is not shown
  is named above the fields.
- An object item of an array can be proposed whole (`thresholds.0`).
- Accepting a proposal drops any others for things inside it, since they no longer refer to
  what is there. A proposal for an array item follows its item when items are moved, and is
  dropped when its item is removed. Neither fires an event: read `form.proposals` after a
  `change` if you keep your own list. One for a field inside a union stays at its path if the branch
  changes.
- `reason` and `source` are shown as text, and only when they are strings.
- A field that is `readOnly` in a curation can still have its proposal accepted: that is the
  review screen, where nobody types and somebody decides. A form with `readOnly` set shows
  the proposals with no buttons.
- Set **`proposalView`** to a function to render a proposal yourself. It receives
  `{ path, label, current, proposal, readOnly, accept, reject, elements }` and returns an
  element. While the form is read-only `accept` and `reject` do nothing, and `readOnly` is
  true so your view can leave its buttons out. `acceptProposal()` called from code is not
  affected by `readOnly`.
- Proposals are presentation, like the rest of this page: nothing stops code from writing
  `form.value`. Who may accept is for your application to enforce.

```js
import { tosiSchemaForm } from 'tosijs-ui'
import { elements } from 'tosijs'

const { div, pre } = elements

const reviewForm = tosiSchemaForm({
  schema: {
    type: 'object',
    properties: {
      thresholds: {
        type: 'object',
        properties: {
          default: { type: 'number', minimum: 0, maximum: 1 },
          escalate: { type: 'number', minimum: 0, maximum: 1 },
        },
      },
      routing: {
        type: 'object',
        properties: {
          mode: { type: 'string', enum: ['manual', 'assisted', 'automatic'] },
        },
      },
    },
  },
  value: {
    thresholds: { default: 0.8, escalate: 0.95 },
    routing: { mode: 'assisted' },
  },
  fields: {
    'thresholds.default': { caption: 'Default threshold', readOnly: true },
    'thresholds.escalate': { caption: 'Escalation threshold', readOnly: true },
    'routing.mode': { caption: 'How invoices are routed', readOnly: true },
  },
  proposals: {
    'thresholds.default': {
      value: 0.9,
      reason: 'Three false escalations last week.',
      source: 'triage agent',
    },
    'routing.mode': {
      value: 'automatic',
      reason: 'Assisted routing has matched a person for 30 days.',
      source: 'M. Okafor',
    },
  },
})

const reviewLog = pre({ class: 'review-log' }, 'Nothing decided yet.')
const decided = (verb) => (event) => {
  const { path, proposal } = event.detail
  reviewLog.textContent = `${verb} ${path} = ${JSON.stringify(proposal.value)}`
}
reviewForm.addEventListener('proposalaccept', decided('Accepted'))
reviewForm.addEventListener('proposalreject', decided('Rejected'))

preview.append(reviewForm, reviewLog)
```
```test
const reviewForm = await waitFor('tosi-schema-form')
await waitMs(100)

test('a proposal is shown under its field, and accepting it writes the value', async () => {
  const field = reviewForm.querySelector('[data-field="thresholds.default"]')
  for (let i = 0; i < 50 && !field.querySelector('.schema-proposal'); i += 1) await waitMs(100)
  expect(field.querySelector('.schema-proposal-value').textContent).toBe('Proposed: 0.9')
  expect(field.querySelector('.schema-proposal-source').textContent).toBe('triage agent')
  expect(reviewForm.value.thresholds.default).toBe(0.8)

  const events = []
  const record = (event) => events.push(event.type)
  for (const type of ['proposalaccept', 'proposalreject', 'change']) {
    reviewForm.addEventListener(type, record)
  }
  const proposals = reviewForm.proposals
  expect(reviewForm.acceptProposal('thresholds.default')).toBe(true)
  expect(reviewForm.value.thresholds.default).toBe(0.9)
  expect(events).toEqual(['proposalaccept', 'change'])
  expect(Object.keys(reviewForm.proposals)).toEqual(['routing.mode'])
  expect(reviewForm.acceptProposal('thresholds.default')).toBe(false)

  // put it back, so the example still has something to decide
  reviewForm.value = { ...reviewForm.value, thresholds: { default: 0.8, escalate: 0.95 } }
  reviewForm.proposals = proposals
  for (const type of ['proposalaccept', 'proposalreject', 'change']) {
    reviewForm.removeEventListener(type, record)
  }
})
```
