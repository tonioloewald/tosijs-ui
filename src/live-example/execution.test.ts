import { describe, expect, test } from 'bun:test'
import {
  executeInline,
  nothingToRun,
  registerComponentsInIframe,
} from './execution.js'
import * as ui from '../index.js'

// A transform that MUST NOT be called on the bake path. If it runs, the test fails
// loudly instead of silently transpiling — proving the transpiler stays untouched.
const forbiddenTransform: any = () => {
  throw new Error('transform must not be called when compiledJs is supplied')
}

function harness() {
  const exampleElement = document.createElement('div')
  const styleElement = document.createElement('style') as HTMLStyleElement
  const widgetsElement = document.createElement('div')
  exampleElement.append(styleElement, widgetsElement)
  return { exampleElement, styleElement, widgetsElement }
}

describe('executeInline with a build-time bake', () => {
  test('runs compiledJs verbatim and never calls transform', async () => {
    const { exampleElement, styleElement, widgetsElement } = harness()
    const preview = await executeInline({
      html: '<p id="target">before</p>',
      css: '',
      js: 'THIS IS NOT VALID JS — proves the source is ignored in favor of the bake',
      context: {},
      transform: forbiddenTransform,
      // Plain JS (what the tjs transform would have produced): mutate the preview.
      compiledJs: "preview.querySelector('#target').textContent = 'ran'",
      exampleElement,
      styleElement,
      widgetsElement,
      onError: (e) => {
        throw e
      },
    })
    expect(preview.querySelector('#target')?.textContent).toBe('ran')
  })

  test('still transpiles via transform when there is no bake', async () => {
    const { exampleElement, styleElement, widgetsElement } = harness()
    let called = false
    const transform: any = async (code: string) => {
      called = true
      return { code }
    }
    const preview = await executeInline({
      html: '<p id="t">x</p>',
      css: '',
      js: "preview.querySelector('#t').textContent = 'y'",
      context: {},
      transform,
      exampleElement,
      styleElement,
      widgetsElement,
      onError: (e) => {
        throw e
      },
    })
    expect(called).toBe(true)
    expect(preview.querySelector('#t')?.textContent).toBe('y')
  })

  test('says which part the page hasn’t got, however the example is run', async () => {
    const js = `import { tosiQr } from 'tosijs-ui/qr'\ntosiQr()`
    const compiled = 'const { tosiQr } = tosijsui\ntosiQr()'
    for (const how of [
      { compiledJs: compiled },
      {
        compiledJs: compiled,
        module: `data:text/javascript,export default ({ tosijsui }) => { ${encodeURIComponent(compiled)} }`,
      },
    ]) {
      const errors: string[] = []
      await executeInline({
        html: '',
        css: '',
        js,
        context: { 'tosijs-ui': {} },
        transform: forbiddenTransform,
        ...how,
        ...harness(),
        onError: (error) => errors.push(error.message),
      })
      expect(errors, Object.keys(how).join()).toEqual([
        expect.stringContaining("imports `tosiQr` from 'tosijs-ui/qr'"),
      ])
    }
  })
})

/*
tosijs-ui#245/#246: an example with no script of its own constructs no function, so a pure-HTML
example, or a `run` dialect (handed `compiledJs: ''`), works under a CSP without
`unsafe-eval`. tests/live-example-csp.pw.ts holds that against a real policy.
*/
describe('nothingToRun', () => {
  test('no source and no bake: nothing to run', () => {
    expect(nothingToRun('')).toBe(true)
    expect(nothingToRun('  \n ')).toBe(true)
  })
  test('a run dialect is handed an empty bake: nothing to run, whatever its source', () => {
    expect(nothingToRun('<p>{{name}}</p>', '')).toBe(true)
  })
  test('a source, or a non-empty bake, runs', () => {
    expect(nothingToRun('preview.append(1)')).toBe(false)
    expect(nothingToRun('ignored', 'preview.append(1)')).toBe(false)
  })
  test('an html-only example still shows its markup', async () => {
    const { exampleElement, styleElement, widgetsElement } = harness()
    const preview = await executeInline({
      html: '<p id="m">markup</p>',
      css: '',
      js: '',
      context: {},
      transform: forbiddenTransform,
      exampleElement,
      styleElement,
      widgetsElement,
      onError: (e) => {
        throw e
      },
    })
    expect(preview.querySelector('#m')?.textContent).toBe('markup')
  })
})

/*
tjs-lang 0.14.1 (board #4634): `tjs()` can now THROW 'tjs internal error: …' when its own output
does not parse, where before the module failed wherever it was loaded. The example must show that
message, not go blank.
*/
describe('a transform that throws', () => {
  test('shows its message in the preview, keeps the markup, and reports it', async () => {
    const { exampleElement, styleElement, widgetsElement } = harness()
    const message = 'tjs internal error: emitted code does not parse (line 3)'
    const reported: Error[] = []
    const { error } = console
    console.error = () => {} // executeInline logs the error too; keep the run quiet
    const preview = await executeInline({
      html: '<p id="kept">markup</p>',
      css: '',
      js: 'const x = 1',
      context: {},
      transform: (async () => {
        throw new Error(message)
      }) as any,
      exampleElement,
      styleElement,
      widgetsElement,
      onError: (e) => void reported.push(e),
    }).finally(() => {
      console.error = error
    })
    expect(preview.querySelector('#kept')?.textContent).toBe('markup')
    expect(preview.querySelector('.preview-error')?.textContent).toContain(
      message
    )
    expect(reported.map((e) => e.message)).toEqual([message])
  })
})

test('an example that throws while another runs quotes its own line (#4349)', async () => {
  const { error } = console
  console.error = () => {}
  const run = (js: string) =>
    executeInline({
      html: '',
      css: '',
      js,
      context: { wait: (ms: number) => Bun.sleep(ms) },
      transform: (async (code: string) => ({ code })) as any,
      ...harness(),
      onError: () => {},
    })
  const [a] = await Promise.all([
    run(`await wait(30)\nthrow new Error('A broke')`),
    run(`await wait(60)\nconst second = 'this is B'`),
  ]).finally(() => {
    console.error = error
  })
  expect(a.querySelector('.preview-error')?.textContent).toBe(
    `A broke | throw new Error('A broke') (line 2)`
  )
})

test('an example iframe gets the elements of the libraries it is given', () => {
  const registered: string[] = []
  registerComponentsInIframe(
    {
      customElements: {
        get: () => undefined,
        define: (tag: string) => registered.push(tag),
      },
      document: { querySelectorAll: () => [] },
    } as unknown as Window,
    { 'tosijs-ui': ui }
  )
  expect(registered).toContain('tosi-select')
  expect(registered.length).toBeGreaterThan(10)
})
