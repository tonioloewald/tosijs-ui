import { elements } from 'tosijs'
import {
  describeError,
  diagnoseConstruction,
  firstUserStackFrame,
  sourceLineAt,
  EXAMPLE_SOURCE_URL,
} from './error-location.js'
import { ExampleContext, TransformFn } from './types.js'
import {
  rewriteImports,
  assertContextProvided,
  AsyncFunction,
  contextParamNames,
  contextVarName,
} from './code-transform.js'

const { div } = elements

/**
 * Register web components in an iframe's customElements registry.
 *
 * Uses two strategies:
 * 1. Scans context exports for creator functions with a `tagName` property
 * 2. Scans the iframe HTML for any custom-element tags (contain a hyphen)
 *    and registers them from the main window's customElements registry
 */
export function registerComponentsInIframe(
  iframeWindow: Window,
  context: ExampleContext
): void {
  const iframeCustomElements = iframeWindow.customElements
  if (!iframeCustomElements) return

  const register = (tagName: string) => {
    if (!tagName || iframeCustomElements.get(tagName)) return
    const ComponentClass = customElements.get(tagName)
    if (ComponentClass) {
      try {
        iframeCustomElements.define(tagName, ComponentClass)
      } catch {
        // May fail if already defined — ignore
      }
    }
  }

  // Strategy 1: context exports with tagName (e.g. element creators)
  for (const lib of Object.values(context)) {
    if (lib && typeof lib === 'object') {
      for (const creator of Object.values(lib as Record<string, unknown>)) {
        if (typeof creator === 'function' && 'tagName' in creator) {
          register((creator as { tagName: string }).tagName)
        }
      }
    }
  }

  // Strategy 2: scan iframe DOM for unregistered custom-element tags
  const iframeDoc = iframeWindow.document
  if (iframeDoc) {
    const allElements = iframeDoc.querySelectorAll('*')
    for (const el of allElements) {
      const tag = el.tagName.toLowerCase()
      if (tag.includes('-')) {
        register(tag)
      }
    }
  }
}

export interface ExecutionOptions {
  /** Markup, or a fragment a `sanitize` hook returned (inserted as it is, never re-parsed). */
  html: string | DocumentFragment
  css: string
  js: string
  context: ExampleContext
  /**
   * What compiles the source. Optional ONLY when `compiledJs` is supplied — then the
   * source is already transpiled and no transpiler is loaded or called.
   */
  transform?: TransformFn
  /**
   * Build-time transpiled JS for the source block (the bake — see
   * self-contained-examples-plan.md). When present it is run VERBATIM: the
   * `rewriteImports` + `transform` step is skipped entirely, so a page runs the
   * example without loading a compiler. Equals `transform(rewriteImports(js, contextKeys))`.
   */
  compiledJs?: string
  /**
   * The URL of the example's build-time module (`SiteConfig.exampleModules`, #245). When
   * present the example is IMPORTED and its default export called, and nothing is compiled:
   * the path for a page whose CSP forbids `eval`/`Function`. Inline only.
   */
  module?: string
  onError?: (error: Error) => void
  /**
   * Receives an evaluator that runs source IN the example's own scope (the Console tab's
   * REPL): its top-level `const`/`let`/functions/imports are all reachable, and it returns the
   * completion value, as a browser console does. See `withReplHook`.
   */
  onRepl?: (
    evaluate: (source: string, helpers?: Record<string, unknown>) => unknown
  ) => void
  /**
   * The `console` the example's code sees (see example-console.ts). Injected as a parameter,
   * like `preview`, so it shadows the global for this run only. Omitted: the real console.
   */
  console?: Console
}

/*
Injected context name for the REPL hook (see withReplHook). The hook is a direct `eval` closure,
and a direct eval in a function de-optimises that whole scope (measured 1.5x slower on V8, 2.6x
on JSC for hot code) and keeps it alive until the next run. So the component asks for it only
once someone has used the REPL (1.16.4 review E1), never for a reader who doesn't.
*/
const REPL_HOOK_VAR = '__tosiReplHook'

/**
 * Give the Console tab's REPL the example's own scope.
 *
 * Prepends `__tosiReplHook((src) => eval(src));` to the example's body. A DIRECT `eval` inside
 * the example's function runs in that function's scope, so the closure can reach every
 * top-level binding — `const`, `let`, functions, rewritten imports — whenever the REPL calls
 * it, and returns the completion value (`const n = 2; n * 21` → 42), like a browser console.
 *
 * At the START, not the end: an example that returns early or throws would never reach an
 * epilogue. The closure is only CALLED later, after the bindings are initialised. On the same
 * line as the first line of code, so error line numbers still match the example's source.
 */
/** @internal */
export function withReplHook(
  code: string,
  onRepl?: (
    evaluate: (source: string, helpers?: Record<string, unknown>) => unknown
  ) => void
): { code: string; extraContext: Record<string, unknown> } {
  if (!onRepl) return { code, extraContext: {} }
  /*
  AFTER the directive prologue: a statement in front of `'use strict'` stops it being a
  directive, and the example silently ran sloppy (an undeclared assignment made a global
  instead of throwing). Still on the first line of the code, so line numbers don't move; the
  leading `;` ends a directive that has no semicolon of its own.
  */
  const prologue = code.match(DIRECTIVE_PROLOGUE)?.[0] ?? ''
  // the second parameter carries the REPL's helpers ($, $$) into the eval's scope
  const hook = `;${REPL_HOOK_VAR}((__tosiSrc, __tosiHelpers) => eval(__tosiSrc));`
  return {
    code: prologue + hook + code.slice(prologue.length),
    extraContext: { [REPL_HOOK_VAR]: onRepl },
  }
}

/*
Leading string-literal statements: `'use strict'`, `"use asm"`, … each ended by `;` or a line
break. A string followed by anything else (`'abc'.length`) is an expression, not a directive,
so the lookahead stops there.
*/
const DIRECTIVE_PROLOGUE =
  /^(?:\s*(?:'[^'\n]*'|"[^"\n]*")[ \t]*(?:;|(?=\r?\n)))*/

interface BuiltExample {
  func: (...args: unknown[]) => Promise<unknown>
  values: unknown[]
}

/**
 * Build the example's function from its context, as parameters.
 *
 * The example console is one of those parameters, and a parameter cannot be redeclared:
 * an example with its own top-level `const console = …` (or `let a, console`, or
 * `const { console } = …`) is a SyntaxError with it, and ran fine before 1.16.2. So when
 * construction fails and `console` was injected, build again without it — the example keeps
 * its own console, and anything else that is really wrong fails the second build too and is
 * reported as before. The ENGINE decides what is a declaration; a regex got nested functions,
 * comments and destructuring wrong (1.16.2 re-review).
 */
function buildExample(
  // the AsyncFunction constructor, of this realm or an iframe's (typed `Function` either way)
  Ctor: any,
  context: Record<string, unknown>,
  body: string
): BuiltExample {
  const build = (ctx: Record<string, unknown>): BuiltExample => ({
    func: new Ctor(...contextParamNames(Object.keys(ctx)), body),
    values: Object.values(ctx),
  })
  try {
    return build(context)
  } catch (err) {
    if (!('console' in context) || (err as Error)?.name !== 'SyntaxError')
      throw err
    const { console: _injected, ...withoutConsole } = context
    return build(withoutConsole)
  }
}

/**
 * True when an example has no script of its own to run: an empty source, or `compiledJs: ''`,
 * which is what a dialect that runs its source itself (`run`) is handed.
 *
 * Such an example must not construct a function at all (tosijs-ui#245, #246). Building one from
 * an empty body did nothing useful and was not free: under a strict CSP (`script-src 'self'`,
 * no `'unsafe-eval'`) the `AsyncFunction` constructor throws, so a pure-HTML example, or one
 * whose dialect only sanitizes and binds markup, showed an error and filed a CSP violation
 * report every time it ran.
 */
/*
Run an example from its build-time module (#245): import it and call its default export with
what the compiled path passes as parameters, keyed by the same identifiers (exampleModuleSource
in check-examples.ts builds the matching destructured parameter). Same-origin `import()` is
allowed by `script-src 'self'`, which is the point: nothing here compiles.
*/
async function runModule(
  url: string,
  preview: HTMLElement,
  context: ExampleContext,
  exampleConsole: Console | undefined
): Promise<void> {
  const named: Record<string, unknown> = { preview }
  if (exampleConsole) named.console = exampleConsole
  for (const [key, value] of Object.entries(context))
    named[contextVarName(key)] = value
  const mod = await import(/* @vite-ignore */ url)
  await mod.default(named)
}

// A module's lines are the example's own (its body starts on line 1), so no header to subtract.
function describeModuleError(
  err: unknown,
  source: string | undefined,
  url: string
): string {
  const message = String((err as Error)?.message ?? err)
  const frame = firstUserStackFrame((err as Error)?.stack, url)
  if (!frame) return message
  const src = sourceLineAt(source ?? null, frame.line)
  return src
    ? `${message} | ${src} (line ${frame.line})`
    : `${message} (line ${frame.line})`
}

/*
The constructor refused to compile because the page's CSP forbids it (an `EvalError` in every
engine). Under `exampleModules` that is an EDITED example (the published one runs from its
module), so say what happened and what still works, instead of an engine message about
'unsafe-eval' a reader cannot act on.
*/
const CSP_REFUSED =
  "This page's security policy (CSP) does not allow code compiled in the browser, so an edited " +
  'example cannot run here. Revert the edit to run the published example.'

export function nothingToRun(js: string, compiledJs?: string): boolean {
  return compiledJs === undefined ? !js.trim() : !compiledJs.trim()
}

/**
 * Execute code inline (directly in the page)
 */
export async function executeInline(
  options: ExecutionOptions & {
    exampleElement: HTMLElement
    styleElement: HTMLStyleElement
    widgetsElement: HTMLElement
  }
): Promise<HTMLElement> {
  const {
    html,
    css,
    js,
    context,
    transform,
    compiledJs,
    module,
    exampleElement,
    styleElement,
    widgetsElement,
    onError,
    onRepl,
    console: exampleConsole,
  } = options

  const preview = div({ class: 'preview' })
  if (typeof html === 'string') preview.innerHTML = html
  else preview.append(html)
  styleElement.innerText = css

  const oldPreview = exampleElement.querySelector('.preview')
  if (oldPreview) {
    oldPreview.replaceWith(preview)
  } else {
    exampleElement.insertBefore(preview, widgetsElement)
  }

  if (nothingToRun(js, compiledJs)) return preview

  if (module) {
    try {
      assertContextProvided(js, context)
      await runModule(module, preview, context, exampleConsole)
    } catch (e) {
      console.error(e)
      const described = describeModuleError(e, compiledJs, module)
      preview.append(div({ class: 'preview-error' }, described))
      if (onError) onError(e as Error)
    }
    return preview
  }

  // For `describeError` to quote a line of. Its own: others run at the same time (#4349).
  let exampleSource: string | null = null
  try {
    assertContextProvided(js, context)
    const transformedCode =
      compiledJs ??
      (
        await transform!(rewriteImports(js, Object.keys(context)), {
          transforms: ['typescript'],
        })
      ).code

    const { code: finalCode, extraContext } = withReplHook(
      transformedCode,
      onRepl
    )
    const fullContext = {
      preview,
      ...(exampleConsole ? { console: exampleConsole } : {}),
      ...context,
      ...extraContext,
    }

    /*
    Tag the body so a thrown error's stack names the EXAMPLE rather than the bundle it is
    running inside. The doc-test path has always done this; the example path never did, which
    is why an example that threw reported a message with no line and a stack pointing at
    minified harness code.
    */
    const taggedCode = `${finalCode}\n//# sourceURL=${EXAMPLE_SOURCE_URL}`
    exampleSource = transformedCode // the example as written: the REPL hook isn't its code

    let built: BuiltExample
    try {
      built = buildExample(AsyncFunction, fullContext, taggedCode)
    } catch (err) {
      if (err instanceof EvalError) throw new Error(CSP_REFUSED, { cause: err })
      /*
      Construction failed, so no user frame exists — say what was rejected instead.

      `cause` carries the original. `diagnoseConstruction` renders a readable message, but the
      engine's own error is the thing that names WHICH parameter it choked on, and dropping it
      is how a construction failure becomes "one synthetic test failure with a message nobody
      can grep for" — the shape reported in tosijs-ui#109.
      */
      throw new Error(
        diagnoseConstruction(
          err,
          contextParamNames(Object.keys(fullContext)),
          taggedCode,
          // @ts-expect-error AsyncFunction constructor typing
          (...args: string[]) => new AsyncFunction(...args)
        ),
        { cause: err }
      )
    }
    await built.func(...built.values)
  } catch (e) {
    console.error(e)
    // The EXAMPLE tag — this path runs example code, not a test block.
    const described = describeError(e, exampleSource, EXAMPLE_SOURCE_URL)
    preview.append(div({ class: 'preview-error' }, described))
    if (onError) onError(e as Error)
    else
      window.alert(
        `Error: ${described}, the console may have more information…`
      )
  }

  return preview
}

/**
 * Execute code in an isolated iframe
 */
export async function executeInIframe(
  options: ExecutionOptions & {
    exampleElement: HTMLElement
    widgetsElement: HTMLElement
  }
): Promise<HTMLElement | null> {
  const {
    html,
    css,
    js,
    context,
    transform,
    compiledJs,
    exampleElement,
    widgetsElement,
    onError,
    onRepl,
    console: exampleConsole,
  } = options

  // Create or reuse iframe
  let iframe = exampleElement.querySelector(
    'iframe.preview-iframe'
  ) as HTMLIFrameElement | null

  if (!iframe) {
    iframe = document.createElement('iframe')
    iframe.className = 'preview-iframe'
    iframe.style.cssText = 'width: 100%; height: 100%; border: none;'
    const oldPreview = exampleElement.querySelector('.preview')
    if (oldPreview) {
      oldPreview.replaceWith(iframe)
    } else {
      exampleElement.insertBefore(iframe, widgetsElement)
    }
  }

  const iframeDoc = iframe.contentDocument
  if (!iframeDoc) {
    console.error('Could not access iframe document')
    return null
  }

  const iframeWindow = iframe.contentWindow as Window & {
    tosijs?: unknown
    tosijsui?: unknown
  }

  // Copy libraries to iframe window
  if (context['tosijs']) {
    iframeWindow.tosijs = context['tosijs']
  }
  if (context['tosijs-ui']) {
    iframeWindow.tosijsui = context['tosijs-ui']
  }

  // Write HTML and CSS to iframe
  iframeDoc.open()
  iframeDoc.write(`<!DOCTYPE html>
<html>
<head>
  <style>
    body { margin: 0; }
    .preview { height: 100%; position: relative; }
    ${css}
  </style>
</head>
<body>
  <div class="preview">${typeof html === 'string' ? html : ''}</div>
</body>
</html>`)
  iframeDoc.close()

  // Register web components in iframe
  registerComponentsInIframe(iframeWindow, context)

  const preview = iframeDoc.querySelector('.preview') as HTMLElement
  if (!preview) {
    console.error('Could not find preview element in iframe')
    return null
  }
  // A sanitized fragment goes in as nodes, after the frame's elements are registered.
  if (typeof html !== 'string') preview.append(iframeDoc.importNode(html, true))

  // No script: not even the iframe's `eval` that fetches its AsyncFunction (see nothingToRun).
  if (nothingToRun(js, compiledJs)) return preview

  try {
    assertContextProvided(js, context)
    const transformedCode =
      compiledJs ??
      (
        await transform!(rewriteImports(js, Object.keys(context)), {
          transforms: ['typescript'],
        })
      ).code

    const { code: finalCode, extraContext } = withReplHook(
      transformedCode,
      onRepl
    )
    // Execute JS in iframe context
    const fullContext = {
      preview,
      ...(exampleConsole ? { console: exampleConsole } : {}),
      ...context,
      ...extraContext,
    }

    // Create AsyncFunction in iframe's context
    const IframeAsyncFunction = (
      iframeWindow as Window & { eval: typeof eval }
    ).eval('(async () => {}).constructor')

    const built = buildExample(IframeAsyncFunction, fullContext, finalCode)
    await built.func(...built.values)
  } catch (e) {
    console.error(e)
    const errorDiv = iframeDoc.createElement('div')
    errorDiv.className = 'preview-error'
    errorDiv.textContent = String((e as Error).message || e)
    preview.append(errorDiv)
    if (onError) onError(e as Error)
    else window.alert(`Error: ${e}, the console may have more information…`)
  }

  return preview
}
