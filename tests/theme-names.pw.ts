import { test, expect } from './fixtures'

/*
A theme's variables under the names they have (#4367), read back by a browser: `color-red-500` was
written as `--color-red500`, and `Brand-Color` as `---brand--color`.
*/
declare const xinjsui: any

test('a theme sets the variables it names', async ({ page, baseURL }) => {
  await page.goto(`${baseURL}/robots.txt`)
  await page.setContent('<!doctype html><body class="darkmode"></body>')
  await page.addScriptTag({ url: `${baseURL}/iife.js` })
  const names = [
    'tosi-accent',
    'color-red-500',
    'size-1',
    'spacing-2x',
    'Brand-Color',
    'brandColor',
    'ABC',
    '_private',
    '-leading',
  ]
  const read = await page.evaluate((names) => {
    const { applyThemeData } = xinjsui
    const light = Object.fromEntries(
      names.map((name, i) => [name, `#0000${10 + i}`])
    )
    applyThemeData({ modes: { light } }, null)
    const at = (element: Element) =>
      Object.fromEntries(
        names.map((name) => [
          name,
          getComputedStyle(element).getPropertyValue(`--${name}`).trim(),
        ])
      )
    return {
      light,
      root: at(document.documentElement),
      dark: at(document.body),
    }
  }, names)
  expect(read.root).toEqual(read.light)
  // Each has its dark value, derived from the light one.
  for (const name of names) {
    expect(read.dark[name]).toMatch(/^#[0-9a-f]{6}$/)
    expect(read.dark[name]).not.toBe(read.light[name])
  }
})

test('a value that is not a colour or a length is not shown as one', async ({
  page,
  baseURL,
}) => {
  await page.goto(`${baseURL}/robots.txt`)
  await page.setContent('<!doctype html><body style="color: red"></body>')
  await page.addScriptTag({ url: `${baseURL}/iife.js` })
  const shown = await page.evaluate(async () => {
    const { tosiCssValue } = xinjsui
    const show = async (props: Record<string, string>, selector: string) => {
      const element = tosiCssValue(props)
      document.body.append(element)
      await element.whenHydrated
      await new Promise((resolve) => setTimeout(resolve, 100))
      return [...element.shadowRoot.querySelectorAll(selector)].map(
        (control: any) => control.value
      )
    }
    return {
      number: await show({ kind: 'length', value: '16' }, '[data-key]'),
      length: await show({ kind: 'length', value: '1.5rem' }, '[data-key]'),
      colour: await show({ kind: 'color', value: 'nonsense' }, '[data-role]'),
    }
  })
  expect(shown.number).toEqual(['16'])
  expect(shown.length).toEqual(['1.5', 'rem'])
  expect(shown.colour).toEqual(['#000000'])
})
