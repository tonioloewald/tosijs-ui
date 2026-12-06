import { test, expect } from 'bun:test'
import { cleanCode, codeInText, insertCode } from './otp'

test('a code keeps only what it can hold', () => {
  expect(cleanCode('12a 3-4')).toBe('1234')
  // Full-width digits, as some keyboards type them, are digits.
  expect(cleanCode('１２３')).toBe('123')
  expect(cleanCode('ab-1c', 'alphanumeric')).toBe('AB1C')
})

test('a pasted code is found however it is written', () => {
  expect(codeInText('123456', 6)).toBe('123456')
  expect(codeInText('123 456', 6)).toBe('123456')
  expect(codeInText(' 123-456 ', 6)).toBe('123456')
  expect(codeInText('12.34.56', 6)).toBe('123456')
  expect(codeInText('Your code is 123456.', 6)).toBe('123456')
  expect(codeInText('Your code is 123 456', 6)).toBe('123456')
  expect(codeInText('Call 555-1234 and enter 123456', 6)).toBe('123456')
  expect(codeInText('Your code is AB12CD', 6, 'alphanumeric')).toBe('AB12CD')
  // A word of the same length is not the code.
  expect(codeInText('Invite code: ab12cd', 6, 'alphanumeric')).toBe('AB12CD')
})

test('no code: too short, too long, letters in a numeric one, or two codes', () => {
  expect(codeInText('12345', 6)).toBeNull()
  expect(codeInText('1234567', 6)).toBeNull()
  expect(codeInText('12a456', 6)).toBeNull()
  expect(codeInText('123456 or 654321', 6)).toBeNull()
  // A code filled twice over is not one code.
  expect(codeInText('123456123456', 6)).toBeNull()
})

test('typing over a filled box replaces it and moves on', () => {
  expect(insertCode('', 0, 0, '1', 6)).toEqual({ value: '1', caret: 1 })
  expect(insertCode('123456', 2, 2, '9', 6)).toEqual({
    value: '129456',
    caret: 3,
  })
  expect(insertCode('12', 1, 1, '9', 6)).toEqual({ value: '19', caret: 2 })
  // At the end of a full code there is nowhere to go.
  expect(insertCode('123456', 6, 6, '7', 6)).toEqual({
    value: '123456',
    caret: 6,
  })
  // A selection is replaced, and so is the whole code when it is all selected.
  expect(insertCode('123456', 0, 6, '7', 6)).toEqual({ value: '7', caret: 1 })
  expect(insertCode('123456', 1, 3, '9', 6)).toEqual({
    value: '19456',
    caret: 2,
  })
  // Several characters at once overwrite as many, and stop at the length.
  expect(insertCode('12', 1, 1, '98765', 6)).toEqual({
    value: '198765',
    caret: 6,
  })
  expect(insertCode('1', 1, 1, '23456789', 6)).toEqual({
    value: '123456',
    caret: 6,
  })
})
