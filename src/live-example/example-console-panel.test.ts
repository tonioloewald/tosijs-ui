import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import { liveExample, testManager } from './component.js'
import { setExampleConsole } from './example-console.js'
import { registerDialect } from './dialects.js'

afterEach(() => setExampleConsole(true))

async function mount(js: string, options?: Record<string, unknown>) {
  const example: any = liveExample()
  document.body.append(example)
  await example.whenHydrated
  if (options) example.options = options
  example.js = js
  return example
}

// what the Console tab holds for the current run, as [level, text]
const lines = (example: any) =>
  example.consoleOutput.map((line: { level: string; text: string }) => [
    line.level,
    line.text,
  ])

async function quietly<T>(fn: () => Promise<T>): Promise<T> {
  // the example console forwards to the real one; keep the test output clean
  const spies = (['log', 'warn', 'error'] as const).map((m) =>
    spyOn(console, m).mockImplementation(() => {})
  )
  const previous = testManager.enabled.value
  testManager.enabled.value = false
  try {
    return await fn()
  } finally {
    testManager.enabled.value = previous
    spies.forEach((s) => s.mockRestore())
  }
}

test('what an example logs appears under its preview, by level, and still reaches devtools', async () => {
  await quietly(async () => {
    const spy = console.log as any
    const example = await mount(
      `console.log('hello', { n: 1 }); console.warn('careful'); console.error('bad')`
    )
    await example.refresh()
    expect(lines(example)).toEqual([
      ['log', 'hello {\n  "n": 1\n}'],
      ['warn', 'careful'],
      ['error', 'bad'],
    ])
    expect(spy).toHaveBeenCalledWith('hello', { n: 1 })
    example.remove()
  })
})

test('an example that logs nothing has an empty console', async () => {
  await quietly(async () => {
    const example = await mount(`preview.textContent = 'quiet'`)
    await example.refresh()
    expect(lines(example)).toEqual([])
    example.remove()
  })
})

test("a re-run starts a clean console, and a previous run's late log is dropped", async () => {
  await quietly(async () => {
    const example = await mount(
      `console.log('now'); setTimeout(() => console.log('late'), 30)`
    )
    await example.refresh()
    example.js = `console.log('second run')`
    await example.refresh()
    await new Promise((r) => setTimeout(r, 60))
    expect(lines(example)).toEqual([['log', 'second run']])
    example.remove()
  })
})

test('{"console": false} on the fence, or setExampleConsole(false), turns it off', async () => {
  await quietly(async () => {
    const fence = await mount(`console.log('x')`, { console: false })
    await fence.refresh()
    expect(lines(fence)).toEqual([])
    fence.remove()

    setExampleConsole(false)
    const page = await mount(`console.log('x')`)
    await page.refresh()
    expect(lines(page)).toEqual([])
    page.remove()
  })
})

test('a logging loop is capped, with a count of what was dropped', async () => {
  await quietly(async () => {
    const example = await mount(`for (let i = 0; i < 520; i++) console.log(i)`)
    await example.refresh()
    const all = lines(example)
    expect(all.length).toBe(501)
    expect(all[499]).toEqual(['log', '499'])
    expect(all[500][1]).toBe('… 20 more (see the browser console)')
    example.remove()
  })
})

test('an example that declares its own console still runs (it keeps the real console)', async () => {
  await quietly(async () => {
    const example = await mount(
      `const console = { log: (x) => (preview.textContent = 'own ' + x) }\nconsole.log(1)`
    )
    let failed: unknown
    example.addEventListener('error', (e: unknown) => (failed = e))
    await example.refresh()
    expect(example.querySelector('.preview-error')).toBe(null)
    expect(example.querySelector('.preview').textContent).toBe('own 1')
    expect(lines(example)).toEqual([])
    expect(failed).toBeUndefined()
    example.remove()
  })
})

test('a nested or destructured console, or one in a comment, is handled by the engine, not guessed', async () => {
  await quietly(async () => {
    // a nested declaration is legal with the parameter: the example console still captures
    const nested = await mount(
      `// let console = 'a comment'\nfunction f() { const console = 1; return console }\nconsole.log(f())`
    )
    await nested.refresh()
    expect(lines(nested)).toEqual([['log', '1']])
    nested.remove()

    // these redeclare the parameter: the example keeps its own and still runs
    for (const code of [
      `let a = 1, console = { log() {} }\npreview.textContent = 'ran'`,
      `const { console } = { console: { log() {} } }\npreview.textContent = 'ran'`,
    ]) {
      const example = await mount(code)
      await example.refresh()
      expect(example.querySelector('.preview-error')).toBe(null)
      expect(example.querySelector('.preview').textContent).toBe('ran')
      example.remove()
    }
  })
})

test('logged markup is shown as text, never parsed', async () => {
  await quietly(async () => {
    const example = await mount(
      `console.log('<img src=x onerror="window.__pwned = true">')`
    )
    await example.refresh()
    // render the Console tab the way the code panel does
    const view = example.buildConsoleView()
    expect(view.querySelector('img')).toBe(null)
    expect(lines(example)).toEqual([
      ['log', '<img src=x onerror="window.__pwned = true">'],
    ])
    expect((window as any).__pwned).toBeUndefined()
    example.remove()
  })
})

test('a site built with exampleConsole: false (the build stamps a global) shows no console', async () => {
  await quietly(async () => {
    ;(globalThis as any).__TOSI_EXAMPLE_CONSOLE = false // what the site build emits
    try {
      const example = await mount(`console.log('x')`)
      await example.refresh()
      expect(lines(example)).toEqual([])
      example.remove()
    } finally {
      delete (globalThis as any).__TOSI_EXAMPLE_CONSOLE
    }
  })
})

describe('the REPL', () => {
  test('an expression shows its value; the input is echoed', async () => {
    await quietly(async () => {
      const example = await mount(`preview.textContent = 'hello'`)
      await example.refresh()
      expect(await example.consoleEval('1 + 1')).toBe(2)
      expect(await example.consoleEval('preview.textContent')).toBe('hello')
      expect(lines(example)).toEqual([
        ['input', '1 + 1'],
        ['result', '2'],
        ['input', 'preview.textContent'],
        ['result', 'hello'],
      ])
      example.remove()
    })
  })

  test('a test block can use it, though the run that it waits for runs the tests too', async () => {
    await quietly(async () => {
      testManager.enabled.value = true
      const example = await mount('const words = 3; console.log(words)')
      // The line that starts the run again must not land in what that run logged.
      example.test = `test('the log', () => {
        expect(preview.closest('tosi-example').consoleOutput.length).toBe(1)
      })
      test('reads a variable', async () => {
        const example = preview.closest('tosi-example')
        expect(await example.consoleEval('words')).toBe(3)
      })`
      await example.refresh()
      for (let i = 0; i < 40 && !example.testResults; i++) await Bun.sleep(50)
      expect(example.testResults).toMatchObject({ passed: 2, failed: 0 })
      example.remove()
    })
  }, 10_000)

  test('a second line, sent while the first waits for the scope, has it too (#2857)', async () => {
    await quietly(async () => {
      const example = await mount('const words = 3')
      await example.refresh()
      const first = example.consoleEval('words')
      const second = example.consoleEval('words + 1')
      expect([await first, await second]).toEqual([3, 4])
      expect(
        lines(example)
          .filter(([level]: string[]) => level === 'input')
          .map(([, text]: string[]) => text)
      ).toEqual(['words', 'words + 1'])
      example.remove()
    })
  })

  test('a line can declare $ itself (#2857)', async () => {
    await quietly(async () => {
      const example = await mount('preview.textContent = "ok"')
      await example.refresh()
      expect(await example.consoleEval('let $ = 1; $ + 1')).toBe(2)
      expect(await example.consoleEval('class $$ {}; typeof $')).toBe(
        'function'
      )
      expect(await example.consoleEval("$('p')")).toBe(null)
      example.remove()
    })
  })

  test("it sees the example's own top-level variables, whenever it ran", async () => {
    await quietly(async () => {
      // the case that failed first time: the example ran before the console was opened
      const example = await mount(
        `const words = ['tosijs', 'tjs']\nfunction shout(w) { return w.toUpperCase() }\npreview.textContent = 'ok'`
      )
      await example.refresh()
      expect(await example.consoleEval('words.map(shout)')).toEqual([
        'TOSIJS',
        'TJS',
      ])
      // statements give their completion value, as a browser console does
      expect(await example.consoleEval('const n = 2; n * 21')).toBe(42)
      // and await works, still in the example's scope
      expect(
        await example.consoleEval('await Promise.resolve(words.length)')
      ).toBe(2)
      example.remove()
    })
  })

  test('an example that throws partway still exposes what it defined first', async () => {
    await quietly(async () => {
      const example = await mount(
        `const before = 'defined'\nthrow new Error('stop')`
      )
      await example.refresh()
      expect(await example.consoleEval('before')).toBe('defined')
      example.remove()
    })
  })

  test('$ and $$ query the example, as in a browser console', async () => {
    await quietly(async () => {
      const example = await mount(
        `preview.innerHTML = '<b class="x">one</b><b class="x">two</b>'`
      )
      await example.refresh()
      expect(await example.consoleEval("$('.x').textContent")).toBe('one')
      expect(
        await example.consoleEval("$$('.x').map((b) => b.textContent)")
      ).toEqual(['one', 'two'])
      // scoped to THIS example's preview, not the whole page
      const outside = document.createElement('b')
      outside.className = 'x'
      document.body.prepend(outside)
      expect(await example.consoleEval("$$('.x').length")).toBe(2)
      outside.remove()
      example.remove()
    })
  })

  test("an example's own $ wins over the helper", async () => {
    await quietly(async () => {
      const example = await mount(
        `const $ = (n) => n * 2\npreview.textContent = 'x'`
      )
      await example.refresh()
      expect(await example.consoleEval('$(21)')).toBe(42)
      example.remove()
    })
  })

  test('await works, and statements run', async () => {
    await quietly(async () => {
      const example = await mount(`preview.textContent = 'x'`)
      await example.refresh()
      expect(await example.consoleEval('await Promise.resolve(5)')).toBe(5)
      await example.consoleEval("preview.dataset.touched = 'yes'; let n = 1")
      expect(example.querySelector('.preview').dataset.touched).toBe('yes')
      example.remove()
    })
  })

  test("an error is shown in the console, and doesn't throw", async () => {
    await quietly(async () => {
      const example = await mount(`preview.textContent = 'x'`)
      await example.refresh()
      expect(await example.consoleEval('nope()')).toBeUndefined()
      const [, last] = lines(example).at(-1)
      expect(last).toContain('nope')
      expect(lines(example).at(-1)[0]).toBe('error')
      example.remove()
    })
  })

  test("the REPL's console.log lands in the same console", async () => {
    await quietly(async () => {
      const example = await mount(`preview.textContent = 'x'`)
      await example.refresh()
      await example.consoleEval("console.log('from the repl')")
      expect(lines(example)).toContainEqual(['log', 'from the repl'])
      example.remove()
    })
  })
})

test('the error that stopped the example is in its console', async () => {
  await quietly(async () => {
    const example = await mount(`throw new TypeError('boom')`)
    await example.refresh()
    expect(lines(example)).toContainEqual(['error', 'TypeError: boom'])
    example.remove()
  })
})

describe('1.16.4 review', () => {
  test("C1: a 'use strict' example stays strict with the REPL hook installed", async () => {
    await quietly(async () => {
      const example = await mount(`'use strict'\nundeclaredStrictGlobal = 1`)
      await example.refresh()
      await example.consoleEval('1 + 1') // installs the hook and re-runs
      expect((globalThis as any).undeclaredStrictGlobal).toBeUndefined()
      expect(
        lines(example).some(
          ([level, text]: string[]) =>
            level === 'error' && text.startsWith('ReferenceError')
        )
      ).toBe(true)
      example.remove()
    })
  })

  test('E1: no scope hook until someone uses the REPL', async () => {
    await quietly(async () => {
      const example = await mount(`const secret = 1\npreview.textContent = 'x'`)
      await example.refresh()
      expect(example.replEvaluate).toBeUndefined() // a reader's run: no direct-eval closure
      expect(await example.consoleEval('secret')).toBe(1) // first use re-runs with it
      expect(typeof example.replEvaluate).toBe('function')
      example.remove()
    })
  })

  test('E2: past the cap, lines are counted, not formatted', async () => {
    await quietly(async () => {
      ;(globalThis as any).__formatted = 0
      const example = await mount(
        `for (let i = 0; i < 520; i++) console.log({ toJSON() { globalThis.__formatted++; return i } })`
      )
      await example.refresh()
      expect((globalThis as any).__formatted).toBe(500)
      delete (globalThis as any).__formatted
      example.remove()
    })
  })
})

describe('REPL autocomplete (Tab)', () => {
  async function ready() {
    const example = await mount(
      `const words = ['a', 'b']\nfunction shout(w) { return w }\nconst { tosi } = tosijs\npreview.textContent = 'x'`
    )
    await example.refresh()
    return example
  }

  test("after a dot: the value's properties, prototype chain included", async () => {
    await quietly(async () => {
      const example = await ready()
      const { start, options } = await example.consoleCompletions('words.le')
      expect(options).toEqual(['length'])
      expect(start).toBe('words.'.length)
      expect(
        (await example.consoleCompletions('preview.textCon')).options
      ).toContain('textContent')
      expect((await example.consoleCompletions('words.')).options).toContain(
        'map'
      )
      example.remove()
    })
  })

  test("case doesn't matter (a phone capitalises the first letter); exact case sorts first", async () => {
    await quietly(async () => {
      const example = await ready()
      // the example's own name first, though the global Worker matches the case exactly
      expect((await example.consoleCompletions('Wor')).options).toEqual([
        'words',
        'Worker',
      ])
      expect((await example.consoleCompletions('words.LE')).options).toEqual([
        'length',
      ])
      // the field asks the keyboard not to capitalise or correct in the first place
      const field = example.buildConsoleView().querySelector('textarea')
      expect(field.getAttribute('autocapitalize')).toBe('off')
      expect(field.getAttribute('autocorrect')).toBe('off')
      example.remove()
    })
  })

  test('a bare name: what the example declares, and what is in scope', async () => {
    await quietly(async () => {
      const example = await ready()
      expect((await example.consoleCompletions('wor')).options[0]).toBe('words')
      expect((await example.consoleCompletions('sho')).options).toEqual([
        'shout',
      ])
      expect((await example.consoleCompletions('pre')).options).toContain(
        'preview'
      )
      // an empty name offers nothing, rather than every global
      expect((await example.consoleCompletions('x = ')).options).toEqual([])
      example.remove()
    })
  })

  test('typing opens a touchable list; tapping a suggestion inserts it', async () => {
    await quietly(async () => {
      const example = await ready()
      const view = example.buildConsoleView()
      document.body.append(view) // the field needs to be on the page to anchor the list
      const field = view.querySelector('textarea') as HTMLTextAreaElement
      field.value = 'words.re'
      field.setSelectionRange(8, 8)
      await example.updateCompletions()
      const options = [
        ...document.querySelectorAll(
          '.tosi-example-completions [role="option"]'
        ),
      ] as HTMLElement[]
      expect(options.map((o) => o.textContent)).toEqual([
        'reduce',
        'reduceRight',
        'reverse',
      ])
      expect(field.getAttribute('aria-expanded')).toBe('true')
      options[2].click()
      expect(field.value).toBe('words.reverse')
      expect(field.getAttribute('aria-expanded')).toBe('false')
      expect(
        document.querySelectorAll('.tosi-example-completions [role="option"]')
          .length
      ).toBe(0)
      view.remove()
      example.remove()
    })
  })

  test('keyboard: arrows move through the list, Enter inserts, Tab takes the first', async () => {
    await quietly(async () => {
      const example = await ready()
      const view = example.buildConsoleView()
      document.body.append(view)
      const field = view.querySelector('textarea') as HTMLTextAreaElement
      const key = (k: string) =>
        field.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: k,
            bubbles: true,
            cancelable: true,
          })
        )
      field.value = 'words.re'
      field.setSelectionRange(8, 8)
      await example.updateCompletions()
      key('ArrowDown')
      key('ArrowDown')
      expect(field.getAttribute('aria-activedescendant')).toMatch(/-1$/)
      key('Enter')
      expect(field.value).toBe('words.reduceRight')

      field.value = 'words.le'
      field.setSelectionRange(8, 8)
      await example.updateCompletions()
      key('Tab')
      expect(field.value).toBe('words.length')
      view.remove()
      example.remove()
    })
  })

  test('a resize closes the list, and the prompt says so', async () => {
    await quietly(async () => {
      const example = await ready()
      const view = example.buildConsoleView()
      document.body.append(view)
      const field = view.querySelector('textarea') as HTMLTextAreaElement
      field.value = 'words.re'
      field.setSelectionRange(8, 8)
      await example.updateCompletions()
      field.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })
      )
      expect(field.hasAttribute('aria-activedescendant')).toBe(true)
      window.dispatchEvent(new Event('resize'))
      await Promise.resolve()
      expect(
        document.querySelector('.tosi-example-completions [role="option"]')
      ).toBe(null)
      expect(field.getAttribute('aria-expanded')).toBe('false')
      expect(field.hasAttribute('aria-activedescendant')).toBe(false)
      view.remove()
      example.remove()
    })
  })

  test('Tab with nothing to complete is not intercepted (focus can move on)', async () => {
    await quietly(async () => {
      const example = await ready()
      const view = example.buildConsoleView()
      const field = view.querySelector('textarea') as HTMLTextAreaElement
      field.value = 'words.length + '
      field.setSelectionRange(field.value.length, field.value.length)
      const event = new KeyboardEvent('keydown', {
        key: 'Tab',
        bubbles: true,
        cancelable: true,
      })
      field.dispatchEvent(event)
      expect(event.defaultPrevented).toBe(false)
      example.remove()
    })
  })
})

/*
#216: the REPL speaks the example's language.

A stand-in dialect whose one difference from JavaScript is observable in a single line:
`a is b` means strict equality, and is a syntax error as JavaScript.
*/
describe("the REPL evaluates in the example's dialect", () => {
  const dialectMount = async (js: string) => {
    registerDialect('islang', {
      transform: (source, options) => ({
        code:
          `/* ${options.tag ?? 'none'} */ ` + source.replace(/ is /g, ' === '),
      }),
    })
    const example: any = liveExample()
    document.body.append(example)
    await example.whenHydrated
    example.dialect = 'islang'
    example.options = { tag: 'from-fence' }
    example.js = js
    await example.refresh()
    return example
  }

  test("a line goes through the example's transform, with the example's scope and options", async () => {
    await quietly(async () => {
      const example = await dialectMount(
        `const five = 5\npreview.textContent = 'x'`
      )
      // Not JavaScript: this only evaluates if the line was transformed.
      expect(await example.consoleEval('five is 5')).toBe(true)
      expect(await example.consoleEval("five is '5'")).toBe(false)
      expect(
        lines(example).filter(([level]: string[]) => level === 'error')
      ).toEqual([])
      example.remove()
    })
  })

  test('the transform is told which calls are console lines', async () => {
    await quietly(async () => {
      const seen: unknown[] = []
      registerDialect('tellme', {
        transform: (source, options) => {
          seen.push(options.repl)
          return { code: source }
        },
      })
      const example: any = liveExample()
      document.body.append(example)
      await example.whenHydrated
      example.dialect = 'tellme'
      example.js = `preview.textContent = 'x'`
      await example.refresh()
      expect(seen.length).toBeGreaterThan(0)
      expect(seen.every((flag) => flag === undefined)).toBe(true) // the example's own run
      seen.length = 0
      await example.consoleEval('1 + 1')
      expect(seen).toContain(true)
      example.remove()
    })
  })

  test('a line the dialect rejects is reported, not retried as JavaScript', async () => {
    await quietly(async () => {
      registerDialect('strictlang', {
        transform: (source) => {
          if (source.includes('==')) throw new Error('strictlang has no ==')
          return { code: source }
        },
      })
      const example: any = liveExample()
      document.body.append(example)
      await example.whenHydrated
      example.dialect = 'strictlang'
      example.js = `preview.textContent = 'x'`
      await example.refresh()
      // Valid JavaScript, so a fallback would have answered `true`.
      expect(await example.consoleEval('1 == 1')).toBeUndefined()
      expect(lines(example).at(-1)).toEqual([
        'error',
        'Error: strictlang has no ==',
      ])
      example.remove()
    })
  })

  /*
  A dialect that puts runtime setup in front of the line, and says where it ends (#216, with
  tjs-lang 0.14.0-rc.5's `prelude` / `body`). The setup's LAST statement is an assignment of
  a function, which is what a declaration used to print as its value.
  */
  describe('a transform that returns its setup apart from the line', () => {
    const PRELUDE =
      'const __rt = { eq: (a, b) => a === b };\n__rt.last = __rt.eq;\n'
    const preludeMount = async () => {
      registerDialect('prelang', {
        transform: (source) => {
          const body = source.replace(/(\w+) is ('?\w+'?)/g, '__rt.eq($1, $2)')
          return { code: PRELUDE + body, prelude: PRELUDE, body }
        },
      })
      const example: any = liveExample()
      document.body.append(example)
      await example.whenHydrated
      example.dialect = 'prelang'
      example.js = `const five = 5\npreview.textContent = 'x'`
      await example.refresh()
      return example
    }
    // Both evaluators: inside the example's scope, and the one used when there is no hook.
    const paths: Array<[string, (example: any) => Promise<void>]> = [
      ["in the example's scope", async () => {}],
      [
        'without the scope hook',
        async (example) => {
          await example.consoleEval('1')
          example.replEvaluate = undefined
        },
      ],
    ]
    for (const [name, prepare] of paths) {
      test(`${name}: each line has its own value`, async () => {
        await quietly(async () => {
          const example = await preludeMount()
          await prepare(example)
          expect(await example.consoleEval('1 is 1')).toBe(true)
          expect(await example.consoleEval("1 is '1'")).toBe(false)
          // A declaration has no value. It used to show the setup's last assignment.
          expect(await example.consoleEval('const z = 1 is 1')).toBeUndefined()
          expect(lines(example).at(-1)).toEqual(['result', 'undefined'])
          // An awaiting line needs an expression wrapper AND the setup.
          expect(
            await example.consoleEval('await Promise.resolve(1 is 1)')
          ).toBe(true)
          expect(
            lines(example).filter(([level]: string[]) => level === 'error')
          ).toEqual([])
          example.remove()
        })
      })
    }

    test('the input line offers the JavaScript it became, and nothing of the setup', async () => {
      await quietly(async () => {
        const example = await preludeMount()
        await example.consoleEval('1 is 1')
        const input = example.consoleOutput.find(
          (line: { level: string }) => line.level === 'input'
        )
        expect(input.js).toBe('__rt.eq(1, 1)')
        const view = example.buildConsoleView()
        document.body.append(view) // handlers are delegated from the document
        const toggle = view.querySelector('.console-js-toggle') as HTMLElement
        const shown = view.querySelector('.console-js') as HTMLElement
        expect(shown.textContent).toBe('__rt.eq(1, 1)')
        expect(shown.hidden).toBe(true)
        toggle.click()
        expect(shown.hidden).toBe(false)
        expect(toggle.getAttribute('aria-expanded')).toBe('true')
        toggle.click()
        expect(shown.hidden).toBe(true)
        expect(toggle.getAttribute('aria-expanded')).toBe('false')
        view.remove()
        example.remove()
      })
    })

    test('a line the dialect left alone offers nothing', async () => {
      await quietly(async () => {
        const example = await preludeMount()
        await example.consoleEval('five + 1')
        const input = example.consoleOutput.find(
          (line: { level: string }) => line.level === 'input'
        )
        expect(input.js).toBeUndefined()
        example.remove()
      })
    })

    test('a rejected line still shows what was typed, then the error', async () => {
      await quietly(async () => {
        registerDialect('refuser', {
          transform: (source) => {
            if (source.includes('nope')) throw new Error('refused')
            return { code: source }
          },
        })
        const example: any = liveExample()
        document.body.append(example)
        await example.whenHydrated
        example.dialect = 'refuser'
        example.js = `preview.textContent = 'x'`
        await example.refresh()
        await example.consoleEval('nope')
        expect(lines(example).slice(-2)).toEqual([
          ['input', 'nope'],
          ['error', 'Error: refused'],
        ])
        example.remove()
      })
    })
  })

  test('a transform that returns only code offers no JavaScript for a line', async () => {
    await quietly(async () => {
      const example = await dialectMount(`const five = 5`)
      await example.consoleEval('five is 5')
      const input = example.consoleOutput.find(
        (line: { level: string }) => line.level === 'input'
      )
      expect(input.js).toBeUndefined()
      example.remove()
    })
  })

  test('a plain js example is evaluated exactly as before', async () => {
    await quietly(async () => {
      const example = await mount(`const n = 2`)
      await example.refresh()
      expect(await example.consoleEval('n * 21')).toBe(42)
      example.remove()
    })
  })
})

/*
#216: a fence picks the view an example opens in, in the page.
*/
describe('the inline views', () => {
  const opened = async (options: Record<string, unknown>) => {
    const example = await mount(`console.log('hi')`, options)
    await example.refresh()
    return example
  }
  // happy-dom's IntersectionObserver never reports; stand in for "scrolled into view".
  const withoutObserver = async <T>(fn: () => Promise<T>): Promise<T> => {
    const real = (globalThis as any).IntersectionObserver
    ;(globalThis as any).IntersectionObserver = undefined
    try {
      return await fn()
    } finally {
      ;(globalThis as any).IntersectionObserver = real
    }
  }

  test('view: code opens the editor beside the preview, not maximized', async () => {
    await quietly(() =>
      withoutObserver(async () => {
        const example = await opened({ view: 'code' })
        expect(example.parts.codeEditors.hidden).toBe(false)
        expect(example.classList.contains('-maximize')).toBe(false)
        expect(example.classList.contains('-inline-code')).toBe(true)
        // the console is still a tab, not docked
        expect(example.classList.contains('-console-docked')).toBe(false)
        expect(
          example.parts.editors.querySelector('.example-console')
        ).not.toBe(null)
        example.remove()
      })
    )
  })

  test('view: console puts the console where the preview is, and closing puts it back', async () => {
    await quietly(() =>
      withoutObserver(async () => {
        const example = await opened({ view: 'console' })
        const dock = () =>
          example.parts.example.querySelector(':scope > .example-console')
        expect(example.classList.contains('-maximize')).toBe(false)
        expect(example.parts.codeEditors.hidden).toBe(false)
        expect(dock()).not.toBe(null)
        expect(example.parts.editors.querySelector('.example-console')).toBe(
          null
        )
        // and it is the working console: the run's log is in it, and it evaluates
        expect(dock().textContent).toContain('hi')
        expect(await example.consoleEval('1 + 1')).toBe(2)

        example.closeCode()
        expect(example.parts.codeEditors.hidden).toBe(true)
        expect(dock()).toBe(null)
        expect(
          example.parts.editors.querySelector('.example-console')
        ).not.toBe(null)
        expect(example.classList.contains('-inline-code')).toBe(false)
        example.remove()
      })
    )
  })

  test('the status line reports DOM tests and a dialect’s inline tests together (#219)', async () => {
    await quietly(() =>
      withoutObserver(async () => {
        const example = await opened({ view: 'code' })
        const strip = example.parts.testStatus as HTMLElement
        // no tests of either kind: no line, and no room reserved for one
        expect(strip.hidden).toBe(true)
        expect(example.classList.contains('-has-test-status')).toBe(false)

        example.testResults = {
          passed: 1,
          failed: 0,
          tests: [{ name: 'renders', passed: true }],
        }
        example.inlineTests = {
          passed: 2,
          failed: 0,
          results: [
            { description: 'adds', passed: true },
            { description: 'subtracts', passed: true },
          ],
        }
        example.updateTestStatus()
        expect(strip.hidden).toBe(false)
        expect(strip.textContent).toBe('✓ 3/3 tests passed')
        expect(strip.classList.contains('test-pass')).toBe(true)

        // The first failure is the line, whichever kind of test it came from.
        example.inlineTests.results[1] = {
          description: 'subtracts',
          passed: false,
          error: 'Expected 1 but got 3',
        }
        example.updateTestStatus()
        expect(strip.textContent).toBe(
          '✗ subtracts — Expected 1 but got 3 (1 of 3 failed)'
        )
        expect(strip.classList.contains('test-fail')).toBe(true)
        expect(strip.classList.contains('test-pass')).toBe(false)
        expect(strip.title).toBe(strip.textContent)
        example.remove()
      })
    )
  })

  test('no view option, or an unknown one, leaves the example as it was', async () => {
    await quietly(() =>
      withoutObserver(async () => {
        for (const options of [{}, { view: 'sideways' }]) {
          const example = await opened(options)
          expect(example.parts.codeEditors.hidden).toBe(true)
          expect(example.classList.contains('-inline-code')).toBe(false)
          example.remove()
        }
      })
    )
  })

  test('the editor is not built until the example nears the viewport', async () => {
    await quietly(async () => {
      let report: ((entries: any[]) => void) | undefined
      const real = (globalThis as any).IntersectionObserver
      ;(globalThis as any).IntersectionObserver = class {
        constructor(callback: (entries: any[]) => void) {
          report = callback
        }
        observe() {}
        disconnect() {}
      }
      try {
        const example = await opened({ view: 'code' })
        expect(example.parts.codeEditors.hidden).toBe(true)
        expect(example.parts.codeEditors.childElementCount).toBe(0)
        report!([{ isIntersecting: true }])
        expect(example.parts.codeEditors.hidden).toBe(false)
        expect(example.parts.codeEditors.childElementCount).toBe(1)
        example.remove()
      } finally {
        ;(globalThis as any).IntersectionObserver = real
      }
    })
  })
})
