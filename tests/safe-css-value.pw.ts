import { test, expect } from './fixtures'

/*
`isSafeCssValue` decides whether a stranger's theme value stays one declaration's value, by reading
CSS as a browser does. It was wrong twice (#5405, 1.21.0 review), each time over a token nobody
had thought of, so this asks the browser: strings made of the awkward pieces, and every one the
check accepts must leave the declarations around it alone.
*/
const PIECES = [
  ...['url(', 'URL( ', 'rgb(', '(', ')', '[', ']', '"', "'", ';', ':', ','],
  ...['\\', '\\75 rl(', '\\"', '\\)', ' ', '\t', '\f', '#', '@', '!', '/', '*'],
  ...['a', '1', '-', '--x:1', 'é', '<!--', '-->', '\u0000', 'display:none'],
]

// A fixed sequence, so a failure is the same one next time.
function* values(count: number) {
  let seed = 20261224
  const next = (n: number) => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff
    return (seed >> 8) % n
  }
  for (let i = 0; i < count; i++)
    yield Array.from(
      { length: 1 + next(9) },
      () => PIECES[next(PIECES.length)]
    ).join('')
}

test('every value isSafeCssValue accepts stays inside its declaration', async ({
  page,
}) => {
  await page.goto('/theme-data/')
  await page.waitForFunction(() => (window as any).xinjsui?.isSafeCssValue)
  const accepted = await page.evaluate(
    (all) =>
      all.filter((value) => (window as any).xinjsui.isSafeCssValue(value)),
    [...new Set(values(60_000))]
  )
  expect(accepted.length).toBeGreaterThan(1000)
  const known = `url(a"b);display:none;x:url(c"d)`
  const escaping = (list: string[]) =>
    page.evaluate((list) => {
      const style = document.head.appendChild(document.createElement('style'))
      const out = list.filter((value) => {
        style.textContent = `.a{--before:1;--v:${value};--after:1}.b{--b:1}`
        const rules = [...style.sheet!.cssRules] as CSSStyleRule[]
        const names = rules[0] ? [...rules[0].style] : []
        return !(
          rules.length === 2 &&
          rules[1].style.getPropertyValue('--b') === '1' &&
          names.includes('--before') &&
          names.includes('--after') &&
          names.every((n) => ['--before', '--v', '--after'].includes(n))
        )
      })
      style.remove()
      return out
    }, list)
  // The control: the browser does let this one out, so an empty list below means something.
  expect(await escaping([known])).toEqual([known])
  expect(await escaping(accepted)).toEqual([])
})
