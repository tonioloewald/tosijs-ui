import { expect, test } from 'bun:test'
import { envFlag, envOpens, inCI } from './env-flags'

test('on, off, or not set', () => {
  for (const on of ['1', 'true', 'TRUE', 'yes', 'on', 'please'])
    expect(envFlag(on), on).toBe(true)
  for (const off of ['0', 'false', 'False', 'no', 'off', ' 0 '])
    expect(envFlag(off), off).toBe(false)
  for (const unset of [undefined, '', '  '])
    expect(envFlag(unset)).toBeUndefined()
})

test('what opens something is on only for a word that says so', () => {
  for (const on of ['1', 'true', 'TRUE', ' yes ', 'on'])
    expect(envOpens(on), on).toBe(true)
  for (const off of ['0', 'false', 'no', 'off', 'none', 'disabled', 'n', '2'])
    expect(envOpens(off), off).toBe(false)
  for (const unset of [undefined, '', '  '])
    expect(envOpens(unset)).toBeUndefined()
})

test('CI is CI however it says so, and not when it says no', () => {
  expect(inCI({ CI: 'true' })).toBe(true)
  expect(inCI({ CI: '1' })).toBe(true)
  // Woodpecker's.
  expect(inCI({ CI: 'woodpecker' })).toBe(true)
  expect(inCI({ GITHUB_ACTIONS: 'true' })).toBe(true)
  expect(inCI({ CI: 'false' })).toBe(false)
  expect(inCI({ CI: '' })).toBe(false)
  expect(inCI({})).toBe(false)
})
