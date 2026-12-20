import { test, expect } from 'bun:test'
import { tosiCssValue } from './css-value.js'

// #5462: the amount field steps in units that fit its unit.
test("a length's amount steps by an eighth of a rem, or a whole px", async () => {
  const field: any = tosiCssValue({ kind: 'length', value: '1.5rem' } as any)
  document.body.append(field)
  const amount = async () => {
    for (let i = 0; i < 50; i++) {
      const el = field.shadowRoot?.querySelector('[data-key="amount"]')
      if (el) return el as HTMLInputElement
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
    throw new Error('no amount field')
  }
  expect((await amount()).step).toBe('0.125')
  field.value = '12px'
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect((await amount()).step).toBe('1')
  field.remove()
})

// An emptied number is half typed: the value, the field and its unit all stay (owner, on a phone).
test('emptying the amount keeps the length, its field and its unit', async () => {
  const field: any = tosiCssValue({ kind: 'length', value: '1.5rem' } as any)
  document.body.append(field)
  const find = async (key: string) => {
    for (let i = 0; i < 50; i++) {
      const el = field.shadowRoot?.querySelector(`[data-key="${key}"]`)
      if (el) return el as HTMLInputElement
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
    throw new Error(`no ${key} field`)
  }
  const amount = await find('amount')
  amount.value = ''
  amount.dispatchEvent(new Event('input', { bubbles: true }))
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(field.value).toBe('1.5rem')
  expect(await find('amount')).toBe(amount)
  expect((await find('unit')).value).toBe('rem')
  // Left empty, it shows the value again; typed, it keeps the unit.
  amount.dispatchEvent(new Event('change', { bubbles: true }))
  expect(amount.value).toBe('1.5')
  amount.value = '2'
  amount.dispatchEvent(new Event('change', { bubbles: true }))
  expect(field.value).toBe('2rem')
  field.remove()
})

test('emptying a number keeps the number', async () => {
  const field: any = tosiCssValue({ kind: 'number', value: '1.25' } as any)
  document.body.append(field)
  let input: HTMLInputElement | null = null
  for (let i = 0; i < 50 && !input; i++) {
    input = field.shadowRoot?.querySelector('[data-key="value"]')
    if (!input) await new Promise((resolve) => setTimeout(resolve, 10))
  }
  input!.value = ''
  input!.dispatchEvent(new Event('input', { bubbles: true }))
  input!.dispatchEvent(new Event('change', { bubbles: true }))
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(field.value).toBe('1.25')
  expect(input!.value).toBe('1.25')
  field.remove()
})
