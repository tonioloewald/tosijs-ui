import { test, expect, describe } from 'bun:test'
import { Component } from 'tosijs'
import * as ui from './index'
import { docSystemStyleSpec } from './doc-system/doc-system-styles'

type Rules = Record<string, any>

/** The selectors with a `:hover` that a phone's tap would leave lit. */
const stuck = (rules: Rules, media = ''): string[] =>
  Object.entries(rules).flatMap(([selector, rule]) => {
    if (selector.startsWith('@media')) return stuck(rule, selector)
    if (/hover: hover/.test(media)) return []
    const all = selector.split(', ')
    // `.dot, .dot:hover` says a hover changes nothing.
    return all.filter(
      (one) =>
        one.includes(':hover') && !all.includes(one.replace(':hover', ''))
    )
  })

const components: any[] = Object.values(ui).filter(
  (value: any) => value?.prototype instanceof Component
)

describe('touch (#6291)', () => {
  test('a hover style is for a pointer that hovers', () => {
    expect(components.length).toBeGreaterThan(30)
    for (const {
      preferredTagName,
      lightStyleSpec,
      shadowStyleSpec,
    } of components)
      expect([
        preferredTagName,
        ...stuck({ ...lightStyleSpec }),
        ...stuck({ ...shadowStyleSpec }),
      ]).toEqual([preferredTagName])
  })

  test('on a doc site too', () => {
    expect(stuck(docSystemStyleSpec() as Rules)).toEqual([])
  })
})
