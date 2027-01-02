/*
What an element creator can set. Before tosijs 1.12.0 (and our peer range starts below it) a creator
gave a function or an object to the PROPERTY only if that wasn't `undefined`; else it set an attribute
holding the function's source, and the setting was lost without a word: `tosiSearchField({ textTest })`
(1.16.1), then `tosiTable({ sort })` (#2857). So a public setting starts as `null`, or anything else.
*/
import { expect, test } from 'bun:test'
import { Component } from 'tosijs'
import { Glob } from 'bun'
import * as root from './index'
import * as codeEditor from './code-editor'
import * as highlight from './highlight-block'
import * as liveExample from './live-example'
import * as docSystem from './doc-system/doc-system'

/** Nothing an app gives a creator: what a component says once it runs, and what a site build adds. */
const NOT_SETTINGS: Record<string, string[]> = {
  B3d: ['BABYLON', 'scene', 'engine'],
  BodymovinPlayer: ['animation'],
  LiveExample: [
    'compiledJs',
    'compiledJsSource',
    'compiledModule',
    'compiledModuleSource',
  ],
}

class Bare extends Component {
  static preferredTagName = 'creator-settings-bare'
}

const startsUndefined = (element: any, name: string): boolean => {
  try {
    return element[name] === undefined
  } catch {
    return false // <tosi-editable-rect> reads the element it is in
  }
}

const settableNames = (element: object): string[] => {
  const names = Object.getOwnPropertyNames(element)
  for (
    let proto = Object.getPrototypeOf(element);
    proto && proto !== Component.prototype && proto !== HTMLElement.prototype;
    proto = Object.getPrototypeOf(proto)
  )
    for (const [name, { set }] of Object.entries(
      Object.getOwnPropertyDescriptors(proto)
    ))
      if (set) names.push(name)
  return names
}

test('no public setting of a component starts undefined', async () => {
  const source = (
    await Promise.all(
      [...new Glob('src/**/*.ts').scanSync('.')].map((path) =>
        Bun.file(path).text()
      )
    )
  ).join('\n')
  const isPrivate = new Set(
    [
      ...source.matchAll(
        /^ {2}(?:private|protected) (?:readonly )?(?:declare )?(\w+)/gm
      ),
    ].map((match) => match[1])
  )
  const tosijsOwn = new Set(settableNames(Bare.elementCreator()()))
  const components = new Set(
    [root, codeEditor, highlight, liveExample, docSystem]
      .flatMap((module) => Object.values(module) as any[])
      .filter(
        (value) =>
          typeof value === 'function' && value.prototype instanceof Component
      )
  )
  expect(components.size).toBeGreaterThan(45)

  const undefinedSettings: string[] = []
  const warn = console.warn
  console.warn = () => {} // <tosi-code> says which of its settings are gone
  try {
    for (const type of components) {
      const element = type.elementCreator()()
      for (const name of settableNames(element))
        if (
          startsUndefined(element, name) &&
          !isPrivate.has(name) &&
          !tosijsOwn.has(name) &&
          !NOT_SETTINGS[type.name]?.includes(name)
        )
          undefinedSettings.push(`${type.name}.${name}`)
    }
  } finally {
    console.warn = warn
  }
  expect(undefinedSettings).toEqual([])
})

test("a table's sort is the function its creator was given", () => {
  const sort = (a: any, b: any) => b.n - a.n
  const table = root.tosiTable({ sort })
  expect(table.sort).toBe(sort)
  expect(table.hasAttribute('sort')).toBe(false)
  table.sort = undefined
  expect(table.sort).toBeNull()
})
