import { PartsMap } from 'tosijs'
import { TosiTabs } from '../tab-selector.js'
import { CodeEditor } from '../code-editor.js'

export interface ExampleContext {
  [key: string]: any
}

// The source language of an example's executable block:
//   js  — plain JavaScript, run as-is (tjs `dialect: 'js'` leaves it untouched)
//   tjs — tjs-lang source, transpiled to JS (structural ==, type guards, etc.)
//   ts  — TypeScript, lowered to tjs (via from-ts) and then to JS
// These are the BUILT-IN dialects; a site registers more with `registerDialect`
// (dialects.ts), so an example's own `dialect` is any registered name.
export type Dialect = 'js' | 'tjs' | 'ts'

export interface ExampleParts extends PartsMap {
  codeEditors: HTMLElement
  undo: HTMLButtonElement
  redo: HTMLButtonElement
  // The example toolbar: the fixture of the example affix; its tests check carries the status.
  exampleWidgets: HTMLElement
  previewPopOut: HTMLButtonElement
  editorPopOut: HTMLButtonElement
  testsCheckbox: HTMLInputElement
  editors: TosiTabs
  code: HTMLElement
  sources: HTMLElement
  style: HTMLStyleElement
  example: HTMLElement
  testResults: HTMLElement
  running: HTMLElement
  output: HTMLElement
  js: CodeEditor
  html: CodeEditor
  css: CodeEditor
  test: CodeEditor
}

export interface RemotePayload {
  remoteKey: string
  sentAt: number
  css: string
  html: string
  js: string
  test?: string
  close?: boolean
  // The pristine source snapshot, so the pop-out editor window can offer the same
  // "has edits" state, View changes, and Save actions the main window has.
  original?: { js?: string; html?: string; css?: string; test?: string }
}

// A transform closure produced by `loadTransform(dialect)`. The dialect is baked
// into the closure, so callers (execution.ts) just pass the rewritten code; the
// legacy `options` argument is accepted for back-compat and ignored.
export type TransformFn = (
  code: string,
  options?: { transforms: ('jsx' | 'typescript' | 'flow' | 'imports')[] }
  // `ts` examples resolve asynchronously (the TypeScript compiler lazy-loads on
  // first use); `js`/`tjs` resolve synchronously. Callers `await` the result —
  // awaiting a plain value is a no-op, so both forms work at every call site.
) => TransformResult | Promise<TransformResult>

export interface TransformResult {
  code: string
  /**
   * tjs-lang's runner for the source's inline tests, built from the test bodies AFTER they
   * were given the module's semantics (TJS `==`, boxed-primitive truthiness, local `extend`
   * calls). Present for `tjs`/`ts` sources that have inline tests, on a tjs-lang new enough
   * to return it. Run as `code + testUtils + 'return ' + testRunner`.
   */
  testRunner?: string
  /**
   * `code` in two parts, from a transform that can separate them (tjs-lang 0.14.0-rc.5 on):
   * `prelude` is the runtime setup the dialect puts in front (`''` when it needs none), and
   * `body` is what the source itself became. The console needs the split to evaluate one
   * line for its own value, and `body` is what it shows as the JavaScript for that line.
   * Give both or neither.
   */
  prelude?: string
  body?: string
}
