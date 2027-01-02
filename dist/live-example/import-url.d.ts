export interface ImportResolver {
    /** Where a package is fetched from: `'jsdelivr'` (the default) or `'esmsh'`. */
    defaultCdn?: 'jsdelivr' | 'esmsh';
    /**
     * Packages that are always fetched from esm.sh, for the ones that must share a dependency:
     * `react-dom` needs the page's one `react`, and jsDelivr puts a copy in each. Default: those two.
     */
    esmShPackages?: string[];
}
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
export declare function importUrl(name: string, { defaultCdn, esmShPackages, }?: ImportResolver): string;
