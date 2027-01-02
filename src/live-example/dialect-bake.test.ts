import { afterEach, expect, test } from 'bun:test'
import { liveExample, testManager } from './component.js'
import { registerDialect, resetBuiltInDialectsForTests } from './dialects.js'

afterEach(() => {
  resetBuiltInDialectsForTests()
})

/** What a `ts` example that the build compiled (the bake) shows, with `more` done to it. */
async function shown(
  more: (example: any) => void | Promise<void> = () => {},
  tests = false
): Promise<string> {
  const previous = testManager.enabled.value
  testManager.enabled.value = tests
  try {
    const example: any = liveExample()
    document.body.append(example)
    await example.whenHydrated
    example.dialect = 'ts'
    example.js = 'source'
    example.compiledJs = `preview.textContent = 'baked'`
    example.compiledJsSource = 'source'
    await more(example)
    await example.refresh()
    const text = example.querySelector('.preview')?.textContent ?? ''
    example.remove()
    return text
  } finally {
    testManager.enabled.value = previous
  }
}

test('ts runs what the build compiled, with tests off and on', async () => {
  expect(await shown()).toBe('baked')
  expect(await shown(undefined, true)).toBe('baked')
})

/*
1.16.1 review B2: the bake is made by the build's compiler, so a site that replaced a built-in got
its own in dev and the build's in production. The bake is only for the built-in.
*/
test('a replaced ts runs the override, not the bake', async () => {
  registerDialect('ts', {
    transform: () => ({ code: `preview.textContent = 'override'` }),
  })
  expect(await shown()).toBe('override')
})

test('an edit that will not compile is not kept as what to run (1.23)', async () => {
  let works = false
  registerDialect('ts', {
    transform: () => {
      if (!works) throw new Error('no such syntax')
      return { code: `preview.textContent = 'compiled'` }
    },
  })
  const text = await shown(async (example) => {
    example.js = 'edited'
    await example.refresh()
    expect(example.querySelector('.preview-error')?.textContent).toContain(
      'no such syntax'
    )
    expect(example.compiledJs).toBe(`preview.textContent = 'baked'`)
    // The compiler couldn't be fetched, say, and now it can.
    works = true
  })
  expect(text).toBe('compiled')
})

test('persistToDom keeps code as the text it is (#4342)', async () => {
  const source = {
    js: 'if (1 < 2 && 3 > 2) preview.append("<i>")',
    css: 'a > b { color: red }',
    html: '<b>bold</b> &amp; plain',
  }
  const example: any = liveExample()
  document.body.append(example)
  await example.whenHydrated
  Object.assign(example, source, { persistToDom: true })
  example.updateSources()
  const copy: any = liveExample()
  document.body.append(copy)
  await copy.whenHydrated
  copy.initFromElements([...example.parts.sources.children])
  expect({ js: copy.js, css: copy.css, html: copy.html }).toEqual(source)
  example.remove()
  copy.remove()
})
