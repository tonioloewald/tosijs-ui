import { test, expect } from './fixtures'

/*
`svg2DataUrl(icon)` is a picture of the icon, so it looks like it (#4365). It dropped the styles
of the svg itself, where an outline icon has all of them: `check` came out a black wedge, and
`chevronDown`, which is `chevronRight` turned, pointed right.

Every built-in icon is drawn both ways, at once, and compared.
*/

declare const xinjsui: any

const CELL = 48

test('a data URL of an icon looks like the icon', async ({ page }) => {
  await page.goto('/icon-svg/')
  await page.waitForFunction(() => typeof (window as any).xinjsui === 'object')
  const labels = await page.evaluate((cell) => {
    const { icons, iconNames, svg2DataUrl } = xinjsui
    const simple = (name: string) =>
      icons[name]().querySelectorAll('svg').length === 0
    const names: string[] = [
      ...iconNames().filter(simple),
      'star50o',
      'check30r',
      'arrowUp50s25x',
      'cornerDownRight0f',
      'starFf80F008S3W',
    ]
    const pairs: Array<[string, Element, Element]> = names.map((name) => [
      name,
      icons[name](),
      icons[name](),
    ])
    const props = () => ({
      style: { stroke: 'teal', fill: 'gold', strokeWidth: '4' },
    })
    pairs.push(
      ['styled', icons.star(props()), icons.star(props())],
      // The instrument sees a difference: these must differ.
      ['control:turned', icons.chevronDown(), icons.chevronRight()],
      [
        'control:filled',
        icons.check(),
        icons.check({ style: { fill: '#000' } }),
      ]
    )
    const sheet = document.createElement('div')
    sheet.id = 'sheet'
    sheet.style.cssText =
      `position:absolute;inset:0 auto auto 0;z-index:99999;background:white;color:black;` +
      `--tosi-icon-size:${cell}px;display:grid;grid-template-columns:repeat(24,${cell}px);` +
      `grid-auto-rows:${cell}px`
    for (const [, dom, copied] of pairs) {
      const drawn = document.createElement('div')
      drawn.style.cssText = `width:${cell}px;height:${cell}px;overflow:hidden`
      drawn.append(dom)
      const image = document.createElement('div')
      image.style.cssText = `width:${cell}px;height:${cell}px`
      image.style.background = `${svg2DataUrl(copied)} left top / auto ${cell}px no-repeat`
      sheet.append(drawn, image)
    }
    document.body.replaceChildren(sheet)
    return pairs.map(([label]) => label)
  }, CELL)
  expect(labels.length).toBeGreaterThan(280)

  const png = (await page.locator('#sheet').screenshot()).toString('base64')
  const counts = await page.evaluate(
    async ([png, cell, count]) => {
      const bitmap = await createImageBitmap(
        await (await fetch(`data:image/png;base64,${png}`)).blob()
      )
      const scale = bitmap.width / (24 * (cell as number))
      const size = Math.round((cell as number) * scale)
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
      const context = canvas.getContext('2d')!
      context.drawImage(bitmap, 0, 0)
      const pixels = (index: number) =>
        context.getImageData(
          (index % 24) * size,
          Math.floor(index / 24) * size,
          size,
          size
        ).data
      return Array.from({ length: count as number }, (_, i) => {
        const [a, b] = [pixels(i * 2), pixels(i * 2 + 1)]
        let differ = 0
        for (let at = 0; at < a.length; at += 4) {
          const delta = Math.max(
            Math.abs(a[at] - b[at]),
            Math.abs(a[at + 1] - b[at + 1]),
            Math.abs(a[at + 2] - b[at + 2])
          )
          // More than a different shade at an edge.
          if (delta > 128) differ++
        }
        return Math.round(differ / scale ** 2)
      })
    },
    [png, CELL, labels.length] as const
  )
  const results = labels.map((label, i) => [label, counts[i]] as const)
  const isControl = (label: string) => label.startsWith('control:')
  expect(results.filter(([l, n]) => isControl(l) && n < 20)).toEqual([])
  expect(results.filter(([l, n]) => !isControl(l) && n > 2)).toEqual([])
})
