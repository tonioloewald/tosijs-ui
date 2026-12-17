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
