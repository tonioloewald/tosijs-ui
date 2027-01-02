/*
Where a live example's import of a package comes from, on a site with `importResolver` on.

The address is written into the example as it is compiled, so the browser fetches, and keeps, the
module like any other. Until 1.23 a service worker of tjs-lang's answered `/lib/<package>` instead:
it wasn't there on a reader's first visit, and a site has one worker for its pages, which may be its
own. This is that worker's table of addresses.
*/

export interface ImportResolver {
  /** Where a package is fetched from: `'jsdelivr'` (the default) or `'esmsh'`. */
  defaultCdn?: 'jsdelivr' | 'esmsh'
  /**
   * Packages that are always fetched from esm.sh, for the ones that must share a dependency:
   * `react-dom` needs the page's one `react`, and jsDelivr puts a copy in each. Default: those two.
   */
  esmShPackages?: string[]
}

/** What the first part of an import can name, to choose: `import { html } from 'unpkg/lit'`. */
const CDNS = new Map<string, (spec: string) => string>([
  ['jsdelivr', (spec) => `https://cdn.jsdelivr.net/npm/${spec}/+esm`],
  ['esmsh', (spec) => `https://esm.sh/${spec}`],
  ['unpkg', (spec) => `https://unpkg.com/${spec}?module`],
  ['github', (spec) => `https://esm.sh/gh/${spec}`],
])

/**
 * The address of a module, by the name an example imports it by.
 *
 * @example importUrl('canvas-confetti@1.9.3') // 'https://cdn.jsdelivr.net/npm/canvas-confetti@1.9.3/+esm'
 * @example importUrl('@scope/pkg@1.0.0/sub') // 'https://cdn.jsdelivr.net/npm/@scope/pkg@1.0.0/sub/+esm'
 * @example importUrl('react-dom@19/client') // 'https://esm.sh/react-dom@19/client'
 * @example importUrl('nanoid', { defaultCdn: 'esmsh' }) // 'https://esm.sh/nanoid'
 * @example importUrl('unpkg/lit') // 'https://unpkg.com/lit?module'
 * @example importUrl('github/user/repo@main/file.js') // 'https://esm.sh/gh/user/repo@main/file.js'
 * @example importUrl('./mine.js') // './mine.js'
 * @example importUrl('https://example.test/mine.js') // 'https://example.test/mine.js'
 */
export function importUrl(
  name: string,
  {
    defaultCdn = 'jsdelivr',
    esmShPackages = ['react', 'react-dom'],
  }: ImportResolver = {}
): string {
  if (/^(\.|\/|[a-z]+:)/i.test(name)) return name
  const [cdn] = name.split('/', 1)
  const chosen = CDNS.get(cdn)
  if (chosen && name !== cdn) return chosen(name.slice(cdn.length + 1))
  const packageName = name.match(/^(@[^/]+\/)?[^/@]+/)?.[0] ?? name
  return CDNS.get(esmShPackages.includes(packageName) ? 'esmsh' : defaultCdn)!(
    name
  )
}
