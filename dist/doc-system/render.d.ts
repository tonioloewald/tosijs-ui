import type { ExamplePolicy } from './example-policy.js';
export interface ExampleBake {
    dialect: string;
    js: string;
    /**
     * `SiteConfig.exampleModules` (#245): where the example's module is served, which a page
     * under a strict CSP imports instead of compiling `js`.
     */
    module?: string;
    /** The module's source, between the example check and the build writing it out. */
    moduleSource?: string;
}
export type ExampleBakes = Map<string, ExampleBake>;
/** `SiteConfig.accessibility`. One level for now; the name says which standard it targets. */
export type AccessibilityMode = 'wcag22-aa';
/**
 * The accessibility mode's token rewrites (#3521), exported so the build's report reads exactly
 * the structure the page renders.
 */
export declare function accessibleTokens(tokens: any[], title?: string): any[];
export declare function unwrapLoneCustomElements(html: string): string;
export declare function renderDocMarkdown(text: string, opts?: {
    bakes?: ExampleBakes;
    /** the corpus's `wikilinkTargets`; without it a `[[target]]` is slugified as written */
    wikilinks?: Map<string, string>;
    /**
     * Where a link written as a path to another file goes, or null to leave it as it is:
     * `relativeDocLink` for this page.
     */
    docLink?: (href: string) => string | null;
    /**
     * The accessibility mode (#3521): figures with captions, and exactly one `<h1>`. `title` is
     * the page title, rendered as that `<h1>` when the markdown has none.
     */
    accessible?: boolean;
    title?: string;
    /**
     * Which fences are live examples on this page. Given it, each example's first block gets the
     * example's id (`nameAnchors`), so a link to it works before, and without, the script that
     * makes it live. Without it only headings get ids.
     */
    policy?: ExamplePolicy;
}): string;
/**
 * A doc's top-level tokens as the page's renderer reads them, with its extensions (footnotes,
 * wikilinks). `lexCodeTokens` counts examples with this: plain `marked.lexer` read a footnote
 * definition as a paragraph, where the page renders nothing for it and so groups the fences on
 * either side into one example, and save-to-source wrote an edit into the wrong one (1.20.0
 * review, M2).
 */
export declare function docTokens(text: string): any[];
export declare function rendersNoElement(token: any): boolean;
/**
 * A doc's tokens as the accessibility mode renders them, for the build's report: the same
 * lexer and the same rewrites as `renderDocMarkdown`, so the report and the page cannot
 * disagree about what is a figure or which heading is the `<h1>`.
 */
export declare function accessibleDocTokens(text: string, title?: string): any[];
/**
 * Where search engines cut a description (#3563). A derived one is cut to fit, on a sentence
 * boundary where it can be, and the metadata lint flags a written one that is longer.
 */
export declare const DESCRIPTION_MAX = 155;
/**
 * Derive a clean <meta name="description"> from a doc's first prose paragraph.
 * Skips the title heading, code fences, tables, quotes, html and image/link-only
 * lines; strips inline markdown; drops low-value "This is a…" leads; and truncates
 * on a sentence boundary where possible (never mid-clause ending in a comma).
 * Pages can override this entirely via their JSON metadata `description`.
 */
export declare function docDescription(text: string, maxLength?: number): string;
/**
 * `docDescription`, saying whether the paragraph had to be cut mid-sentence (it then ends in
 * "…"), which the metadata lint reports: the useful half of a cut description is usually the
 * half that was cut.
 */
export declare function derivedDescription(text: string, maxLength?: number): {
    text: string;
    cut: boolean;
};
/**
 * Visit every block of a page in document order, nested ones (quotes, lists) included.
 *
 * `followsCode` is the rule `insert-examples` groups by: the previous element on the page is a
 * code block, with nothing between them but what renders no element. `top` is false inside a
 * quote or a list.
 */
export declare function walkBlocks(tokens: any[], visit: (token: any, place: {
    followsCode: boolean;
    top: boolean;
}) => void, top?: boolean): void;
/** A live example of a page: its id, and the code blocks it is made of. */
export interface PageExample {
    id: string;
    blocks: any[];
}
/**
 * THE names of a page's anchors, build, browser, book and search alike: every heading's id, and
 * every live example's. It writes them on the tokens (`token.anchor`; an example's is on its
 * first block), where the renderer finds them, and returns the examples.
 *
 * An example is named after the heading it is under: `behaviour-example`, then
 * `behaviour-example-2`. Numbered by its place on the page (`example-3`), as it was until
 * 1.22.5, its name passed to another example whenever one was added above it. An author's own
 * id (```` ```js#my-id ````) wins, and an example above the first heading has only its place.
 *
 * Headings choose first, so no example takes the id of a heading further down.
 */
export declare function nameAnchors(tokens: any[], policy?: ExamplePolicy): PageExample[];
/**
 * A page's tokens as its renderer names them, with its live examples: what the search reads, so
 * a result's anchor is one the page carries.
 */
export declare function pageTokens(text: string, opts?: {
    policy?: ExamplePolicy;
    accessible?: boolean;
    title?: string;
}): {
    tokens: any[];
    examples: PageExample[];
};
