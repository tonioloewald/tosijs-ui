import { test, expect } from 'bun:test'
import { storageGet, storageRemove, storageSet } from './safe-storage.js'

// #5458: one wrapper for both storage areas, including removal.
// A Storage of our own for the session area: the test DOM puts only localStorage on globalThis.
const memoryStorage = (): Storage => {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => [...map.keys()][i] ?? null,
    removeItem: (k: string) => void map.delete(k),
    setItem: (k: string, v: string) => void map.set(k, String(v)),
  }
}

test('values go to the area asked for, and come out again', () => {
  const descriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    'sessionStorage'
  )
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: memoryStorage(),
  })
  try {
    check()
  } finally {
    if (descriptor)
      Object.defineProperty(globalThis, 'sessionStorage', descriptor)
    else delete (globalThis as any).sessionStorage
  }
})

const check = () => {
  expect(storageSet('safe-storage-test', 'local')).toBe(true)
  expect(storageSet('safe-storage-test', 'session', 'session')).toBe(true)
  expect(storageGet('safe-storage-test')).toBe('local')
  expect(storageGet('safe-storage-test', 'session')).toBe('session')
  expect(storageRemove('safe-storage-test', 'session')).toBe(true)
  expect(storageGet('safe-storage-test', 'session')).toBeNull()
  expect(storageGet('safe-storage-test')).toBe('local')
  storageRemove('safe-storage-test')
}

test('a missing storage area reads as empty and refuses writes', () => {
  const descriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    'sessionStorage'
  )
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: undefined,
  })
  try {
    expect(storageGet('x', 'session')).toBeNull()
    expect(storageSet('x', '1', 'session')).toBe(false)
    expect(storageRemove('x', 'session')).toBe(false)
  } finally {
    if (descriptor)
      Object.defineProperty(globalThis, 'sessionStorage', descriptor)
    else delete (globalThis as any).sessionStorage
  }
})

test('a storage accessor that throws reads as empty and refuses writes', () => {
  const descriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    'sessionStorage'
  )
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    get() {
      throw new DOMException('denied', 'SecurityError')
    },
  })
  try {
    expect(storageGet('x', 'session')).toBeNull()
    expect(storageSet('x', '1', 'session')).toBe(false)
    expect(storageRemove('x', 'session')).toBe(false)
  } finally {
    if (descriptor)
      Object.defineProperty(globalThis, 'sessionStorage', descriptor)
  }
})
