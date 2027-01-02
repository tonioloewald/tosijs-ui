import { type ExamplePolicy } from '../example-policy.js';
/** Thrown by `misconfigured` under `strict`, so a caller can tell it from a crash. */
export declare class SiteMisconfiguredError extends Error {
    name: string;
}
/**
 * Report a misconfiguration: a warning by default, a thrown `SiteMisconfiguredError` (which
 * fails `buildSite`) when the site config sets `strict: true`.
 */
export declare function misconfigured(strict: boolean | undefined, message: string): void;
/**
 * The languages of the corpus's LIVE fences, under the site's example policy.
 *
 * Code blocks come from marked (`collectCodeTokens`), the parser the pages are rendered with,
 * and liveness from `isLiveFence`, THE predicate. Neither is re-derived here: a second copy of
 * the liveness rule is what disagreed when `:static` shipped, a regex of its own in the bundle
 * guard is what the 1.16.7 review caught deciding a `strict` build, and the line scanner that
 * first replaced it missed CRLF files and blockquoted fences. Every build-side "does this
 * corpus have live examples?" asks here.
 */
export declare function liveFenceLanguages(docs: Array<{
    text?: string;
}>, policy?: ExamplePolicy): Set<string>;
/**
 * What to say to a site whose `tjs` examples stopped running in 1.23 (#5972): they are shown as
 * code, and a `test` after one runs alone, and fails. Null for a site that has none, or that
 * declares `tjs` in `dialects`.
 */
export declare function undeclaredTjs(docs: Array<{
    filename?: string;
    text?: string;
}>, policy?: ExamplePolicy, dialects?: readonly string[]): string | null;
export declare function deadInPageAnchors(html: string): string[];
/** What a rendered page can be linked at, and what it links to (its images included). */
export declare function pageLinks(html: string): {
    ids: Set<string>;
    links: {
        href: string;
        image: boolean;
    }[];
};
/** The id a link's `#…` names. */
export declare function anchorOf(href: string): string;
/** An anchor no element has and that works all the same: see `deadInPageAnchors`. */
export declare const isScriptedAnchor: (target: string) => boolean;
/**
 * Links in a RENDERED page written as a bare page name (`[valueRenderer](value-renderer)`).
 *
 * Every page is served at `/slug/`, so a relative `value-renderer` resolves to
 * `/this-page/value-renderer`, which is never a page: the link is broken with or without
 * script. It is the natural thing to write and reads correctly in the source, which is how
 * three of them shipped. Only a name with no `.` and no `/` is reported, so a relative asset
 * (`diagram.svg`, `img/x.png`) is left alone. The fix is the root-relative `/value-renderer/`.
 */
export declare function bareNameLinks(html: string): string[];
/**
 * Links in a RENDERED page still written as a path to a markdown file (`docs/recipes.md`). The
 * renderer turned the ones that name a page into links to it (`relativeDocLink`), so these name
 * none (#6232).
 */
export declare function relativeMarkdownLinks(html: string): string[];
/**
 * The `[[wikilinks]]` in a RENDERED page that reach no page, as their authors wrote them.
 *
 * The renderer marks one `-missing` (with its target in `data-target`) when it was given the
 * corpus's `wikilinkTargets` and neither a slug nor a title matched. Nine of these sat in one
 * site for five releases, every one a live 404, because nothing said so (GitHub #234).
 */
export declare function missingWikilinks(html: string): string[];
