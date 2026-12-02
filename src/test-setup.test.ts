import { expect, test } from 'bun:test'
import { DOM_CONSTRUCTOR } from './test-setup'

/*
#4542 (from tosijs-virta): the preload copied a hand-kept list of happy-dom's globals, and a
library that checks a class not on it throws. tosijs 1.10.13's StyleSheet() checks
`instanceof HTMLStyleElement`, which was one of 50 element classes left out, so every component
test that styled itself threw `ReferenceError: HTMLStyleElement is not defined`.
*/

test('every DOM class happy-dom has is a global under the preload (#4542)', () => {
  const window = (globalThis as any).window
  const missing = Object.getOwnPropertyNames(window).filter(
    (name) =>
      DOM_CONSTRUCTOR.test(name) &&
      typeof window[name] === 'function' &&
      !(name in globalThis)
  )
  expect(missing).toEqual([])
  expect(typeof (globalThis as any).HTMLStyleElement).toBe('function')
})

test('a style element is an instance of the global HTMLStyleElement (#4542)', () => {
  const style = document.createElement('style')
  expect(style instanceof (globalThis as any).HTMLStyleElement).toBe(true)
})

test("Bun's own URL and fetch are not replaced by the sweep", () => {
  /*
  The sweep adds only what globalThis lacks. The hand-kept list still decides the rest, as it
  did before: it copies happy-dom's URL, Event and fetch on purpose.
  */
  const window = (globalThis as any).window
  expect(globalThis.URL).toBe(window.URL)
  expect(typeof globalThis.fetch).toBe('function')
})
