import { test, expect, describe } from 'bun:test'
import { classicScriptSyntaxError } from './bundle-guard.js'

describe('classicScriptSyntaxError', () => {
  test('accepts a valid classic script', () => {
    expect(classicScriptSyntaxError('var a = 1; console.log(a)')).toBeNull()
  })

  test('rejects a real import.meta reference', () => {
    const err = classicScriptSyntaxError('var u = import.meta.url')
    expect(err).not.toBeNull()
    expect(String(err)).toMatch(/import\.meta/i)
  })

  test('does NOT fire on "import.meta" inside a string literal', () => {
    // The regression this guard exists for: bundling a JS parser (acorn, say) inlines error-message strings containing "import.meta",
    // which made the old substring check warn on every single build.
    const js = `var msg = "Cannot use 'import.meta' outside a module"; console.log(msg)`
    expect(js).toContain('import.meta')
    expect(classicScriptSyntaxError(js)).toBeNull()
  })

  test('does NOT fire on "import.meta" inside a comment or template literal', () => {
    const js = 'var t = `import.meta`; /* import.meta */ console.log(t)'
    expect(classicScriptSyntaxError(js)).toBeNull()
  })

  test('dynamic import() stays legal in a classic script', () => {
    expect(classicScriptSyntaxError('import("./x.js").then(m=>m)')).toBeNull()
  })

  test('catches unrelated syntax breakage too', () => {
    expect(classicScriptSyntaxError('function (){')).not.toBeNull()
  })
})
