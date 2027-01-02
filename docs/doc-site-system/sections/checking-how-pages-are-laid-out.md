From https://ui.tosijs.net/doc-site-system/#checking-how-pages-are-laid-out

### Checking how pages are laid out

Some breakage throws no error and fails no test: icons at many times their size, buttons on top of
each other, a table whose last columns are off a phone's screen. `layoutProblems` finds such things
in an open page, from sizes and positions alone, so it reads the same on every machine. It returns a
line for each problem, and none for a good page. A page that isn't drawn yet has none either, so wait for
its header, and for its live examples if it has any. In Playwright:

```typescript
import { layoutProblems } from 'tosijs-ui/visual-checks'

test('/start/ is laid out right on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/start/')
  await page.locator('header .site-brand').waitFor()
  await page.locator('tosi-example .preview').first().waitFor()
  await expect.poll(() => page.evaluate(layoutProblems)).toEqual([])
})
```
