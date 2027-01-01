import { XinStyleSheet } from 'tosijs';
import { type AccessibilityMode } from './doc-system/render.js';
import { TestResults } from './live-example/test-harness.js';
import { type ExamplePolicy, type ExampleView } from './doc-system/example-policy.js';
export declare const hasTestBlock: (text: string | undefined, policy?: ExamplePolicy) => boolean;
export interface PageTestResults {
    passed: boolean;
    tests: TestResults['tests'];
    totalPassed: number;
    totalFailed: number;
}
export interface DocTestResults {
    passed: number;
    failed: number;
    pages: Record<string, PageTestResults>;
    /**
     * How many pages the runner INTENDED to run, and how many reported back.
     *
     * `passed + failed > 0` only proves the runner started. It cannot tell a full corpus from
     * a corpus that silently lost half its pages — and a page-selection defect that ran 16 of
     * 17 pages is exactly the false green fixed in 1.14.0, so this is a live failure mode
     * rather than a hypothetical one. A consumer gate should assert
     * `pagesTested === pagesWithTests && pagesWithTests > 0`.
     *
     * Framed by tosijs-platform in #142: "we didn't look" and "we looked and it's fine" must
     * not produce the same output. Reporting a total is how a skipped run stays comfortable.
     */
    pagesWithTests: number;
    pagesTested: number;
}
declare global {
    interface Window {
        __docTestResults?: Promise<DocTestResults>;
    }
}
export declare const testIndicatorStyleSpec: XinStyleSheet;
export interface Doc {
    text: string;
    title: string;
    filename: string;
    path: string;
    pin?: string;
    hidden?: boolean;
    /** this doc is the site root instead of README (the site's `home` option) */
    home?: boolean;
    /** `false` drops the site header on this page (see the site `Doc.header`) */
    header?: boolean;
    /** `'full-width'` drops the reading measure; `'full-screen'` also puts the nav away. */
    layout?: 'full-width' | 'full-screen';
    /** the view this page's live examples open in (see the site `Doc.exampleView`) */
    exampleView?: ExampleView;
    testStatus?: 'passed' | 'failed' | 'pending';
    bakes?: Array<[string, {
        dialect: string;
        js: string;
    }]>;
}
export interface ProjectLinks {
    github?: string;
    npm?: string;
    discord?: string;
    blog?: string;
    tosijs?: string;
    bundle?: string;
    cdn?: string;
    [key: string]: string | undefined;
}
/** A configurable link for the header bar or the overflow menu. */
export interface LinkItem {
    href: string;
    label: string;
    /** optional icon name (from `icons`); falls back to the text label if unknown */
    icon?: string;
}
/**
 * How the doc browser maps docs to URLs.
 * - 'memory' (default since 1.20.0): self-contained — navigation never touches
 *   window.history/location and the instance ignores the page URL. For an
 *   embedded/nested browser (a live demo, a floating help panel). Drive it via
 *   `initialRoute` + `onRouteChange`, and the returned element's `.navigate(slug)`.
 * - 'path': clean per-page URLs (`/slug/`), for the static pre-rendered site
 *   driven by <tosi-doc-system>. Requires a real page to exist at each path.
 * - 'query' (legacy; the default until 1.20.0): single-page app, links are
 *   `?filename`, and it reads and rewrites the page's URL.
 */
export type DocRoutingMode = 'query' | 'path' | 'memory';
export interface DocBrowserOptions {
    docs: Doc[];
    context?: Record<string, any>;
    projectName?: string;
    projectLinks?: ProjectLinks;
    /**
     * The brand mark shown left of the site title in the header. One of:
     * - the name of a known icon (from `icons`), e.g. `'tosiUi'`
     * - an image URL / path / data: URI (rendered as an `<img>`)
     * - a raw inline `<svg …>…</svg>` string
     * Omit to fall back to the tosijs-ui logo when `projectLinks.tosijs` is set,
     * or to no mark at all otherwise. Size and spacing are CSS-tunable via
     * `--tosi-logo-mark-size` (default 32px) and `--tosi-logo-mark-gap` (default
     * 10px) on the `.logo-mark` element.
     */
    logo?: string;
    navSize?: number;
    minSize?: number;
    routing?: DocRoutingMode;
    /**
     * The path the site is served under (`/repo`), for its links and, with path routing, for
     * reading the page's address. Default: the root. `<tosi-doc-system>` works it out.
     */
    basePath?: string;
    /**
     * Memory routing only: the slug to show first (instead of the page URL / first
     * doc). Lets a host mount the browser already pointed at a specific doc.
     */
    initialRoute?: string;
    /**
     * Path routing only: extra paths a doc is served at, `{ alias: slug }` (`''` is the root
     * page). The site build passes its `aliases` here, so `/readme/` opens the README.
     */
    aliases?: Record<string, string>;
    /**
     * Memory routing only: called with the current doc's slug whenever in-app
     * navigation happens, so a host can reflect it (e.g. to an attribute).
     */
    onRouteChange?: (slug: string) => void;
    /**
     * The key that opens the search palette from anywhere on the page, in `<tosi-palette>`'s
     * `shortcut` form. Default `'mod+k'` (Cmd-K on a Mac, Ctrl-K elsewhere); `''` binds none,
     * for a host page that owns that key or embeds more than one browser.
     */
    searchShortcut?: string;
    /**
     * The hint in the header's search field (default `'Search'`). Localized through the site's
     * strings, like every other piece of the doc system's own text.
     */
    searchPlaceholder?: string;
    /**
     * `SiteConfig.accessibility` (#3521): render figures with captions and exactly one `<h1>`
     * per page, as the static build does, so a hydrated page matches it.
     */
    accessibility?: AccessibilityMode;
    /**
     * The address of each file that is no page but that a page links to by its path
     * (`[licence](LICENSE)`), by path from the project's root. The site build finds them (#6377).
     */
    fileLinks?: Record<string, string>;
    /**
     * Header-bar links. When provided, these replace the legacy `projectLinks` icon
     * set in the header (each renders as an icon if `icon` names a known icon, else
     * as its text label). `projectLinks` is still used for the logo and view-source.
     */
    navbarLinks?: LinkItem[];
    /**
     * Pre-rendered content for the landing doc to ADOPT in place (true hydration).
     * When provided, the current page's already-rendered markdown is left untouched
     * — only live examples are wired up — instead of being re-rendered from text.
     * Used by <tosi-doc-system>. Subsequent navigation renders from doc text.
     */
    contentElement?: HTMLElement;
}
export declare function focusableCodeBlocks(root: ParentNode): void;
export declare function createDocBrowser(options: DocBrowserOptions): HTMLElement;
