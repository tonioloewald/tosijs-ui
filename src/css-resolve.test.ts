import { test, expect } from 'bun:test'
import { splitLength } from './css-resolve.js'

test('splitLength reads a length, and only a length (#4367)', () => {
  expect(splitLength('16px')).toEqual({ amount: 16, unit: 'px' })
  expect(splitLength(' -.5REM ')).toEqual({ amount: -0.5, unit: 'rem' })
  expect(splitLength('0')).toEqual({ amount: 0, unit: 'px' })
  // A number that isn't a length: shown as 16px, an edit would have made it one.
  for (const other of ['16', '1.5', 'calc(1px + 2px)', 'var(--h)', '4fr', ''])
    expect(splitLength(other)).toBeNull()
})
