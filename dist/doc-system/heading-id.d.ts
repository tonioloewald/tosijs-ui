/** The text a reader sees in a heading: marked's inline tokens with the markup dropped. */
export declare function headingText(token: any): string;
/** GitHub-flavoured slug of some heading text. May be empty (a heading of punctuation). */
export declare function slugOfHeadingText(text: string): string;
/** The slug of a marked heading token, before any `-1` de-duplication. */
export declare const headingSlug: (token: any) => string;
/**
 * Hands out ids for one page, suffixing a repeat the way GitHub does.
 *
 * Headings choose first: every heading has its id before the first live example is named
 * (`nameAnchors` in render.ts), so an example never takes a heading's id. A heading "Example 2"
 * is `example-2`, as on GitHub, whatever examples the page has.
 */
export declare class HeadingIds {
    private seen;
    /** The id for the next heading with this slug, or '' when the slug is empty. */
    next(slug: string): string;
    /** Something on the page already has this id (an author's own, say): hand it to nothing else. */
    take(id: string): void;
    /** `base`, or `base-2`, `base-3`, … when it is taken: the name of a live example. */
    nth(base: string): string;
}
