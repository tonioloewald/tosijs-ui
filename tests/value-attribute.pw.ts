/*
`value="…"` in markup, for the components that keep their value behind an accessor of their own
(#4336). tosijs hands each the attribute once, on first connect. So it is shown, and a value somebody
has changed since stays when the element is moved in the page (it used to go back to the attribute).
*/
import { expect, test } from './fixtures'

const CASES: {
  tag: string
  attributes?: string
  value: string
  /** What the property says, if it isn't the attribute's text. */
  reads?: unknown
  next: unknown
}[] = [
  { tag: 'tosi-css-value', value: ' 12px ', reads: '12px', next: '2em' },
  { tag: 'tosi-highlight', value: 'let a = 1', next: 'let b = 2' },
  { tag: 'tosi-rich-text', value: '<b>one</b>', next: '<i>two</i>' },
  { tag: 'tosi-code', value: 'let a = 1', next: 'let b = 2' },
  { tag: 'tosi-rating', value: '3', next: 5 },
  {
    tag: 'tosi-segmented',
    attributes: 'choices="a, b, c"',
    value: 'b',
    next: 'c',
  },
  { tag: 'tosi-select', attributes: 'options="a,b,c"', value: 'b', next: 'c' },
  { tag: 'tosi-month', value: '2026-12-05', next: '2027-01-02' },
]

// Values that are objects: text means nothing to them, and must do no harm.
const OBJECT_VALUED = [
  'tosi-table',
  'tosi-schema-form',
  'tosi-theme-editor',
  'tosi-checklist',
  'tosi-search-field',
]

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    document.body.insertAdjacentHTML(
      'beforeend',
      '<div id="here"></div><div id="there"></div>'
    )
  })
})

for (const { tag, attributes = '', value, reads = value, next } of CASES)
  test(`<${tag} value> is shown, and a change outlives a move`, async ({
    page,
  }) => {
    await page.evaluate(
      ([tag, attributes, value]) => {
        const here = document.getElementById('here')!
        here.innerHTML = `<${tag} ${attributes}></${tag}>`
        // again, with the attribute there from the start, as in a page's own markup
        const markup = here.innerHTML.replace('>', ' value="@">')
        here.innerHTML = markup.replace(
          '@',
          value.replace(/&/g, '&amp;').replace(/"/g, '&quot;')
        )
      },
      [tag, attributes, value]
    )
    const read = () =>
      page.evaluate(
        () => (document.querySelector('#here > *, #there > *') as any).value
      )
    await expect.poll(read).toEqual(reads)

    await page.evaluate((next) => {
      const element = document.querySelector('#here > *') as any
      element.value = next
      document.getElementById('there')!.append(element)
    }, next)
    await page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done))
        )
    )
    expect(await read()).toEqual(next)
  })

for (const tag of OBJECT_VALUED)
  test(`<${tag} value="text"> does no harm`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.evaluate((tag) => {
      document.getElementById('here')!.innerHTML =
        `<${tag} value="text"></${tag}>`
    }, tag)
    await page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done))
        )
    )
    expect(errors).toEqual([])
    expect(await page.evaluate((tag) => !!customElements.get(tag), tag)).toBe(
      true
    )
  })
