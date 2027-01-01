import type { ExamplePolicy } from './example-policy.js';
export interface SearchableDoc {
    filename: string;
    title: string;
    text: string;
    description?: string;
    keywords?: string | string[];
    parent?: string;
    hidden?: boolean;
}
export interface DocHeading {
    text: string;
    id: string;
    depth: number;
}
/** A place on a page a result can open at. */
export interface DocPlace {
    kind: 'section' | 'example';
    id: string;
    /** The heading: the section's own, or the one the example is under ('' above the first). */
    text: string;
    /** What matched: the heading, or the section's text, or the example's code. */
    by: 'heading' | 'text' | 'code';
    /** The line that matched, for the result's description ('' when only the heading did). */
    snippet: string;
}
interface Place {
    kind: 'section' | 'example';
    heading: DocHeading;
    id: string;
    words: string[];
    source: string;
    body: Map<string, number>;
}
interface Entry {
    doc: SearchableDoc;
    order: number;
    title: string;
    titleWords: string[];
    headings: (DocHeading & {
        words: string[];
    })[];
    places: Place[];
    keywords: string[];
    description: string[];
    lead: string[];
    /** How many times each word appears in the text, code included. */
    body: Map<string, number>;
}
export interface DocSearchHit {
    doc: SearchableDoc;
    score: number;
    /** The heading that matched best, when one did: a deep link into the page. */
    heading?: DocHeading;
    /** Where on the page the match is, best first. Empty when the title says it all. */
    places: DocPlace[];
    /** A line of the page around the first match, for the result's description. */
    snippet: string;
}
export interface DocIndexOptions {
    /** Which fences are live examples on the site; without it none are offered as results. */
    policy?: ExamplePolicy;
    /** The site's accessibility mode, which can add a page's title as its first heading. */
    accessible?: boolean;
}
/** The headings of a markdown text, with the ids the rendered page gives them. */
export declare const docHeadings: (text: string) => DocHeading[];
/** Prepare a corpus for searching. Hidden pages are left out. */
export declare function buildDocIndex(docs: SearchableDoc[], options?: DocIndexOptions): Entry[];
/** Score every page against `query`; best first, at most `limit`. */
export declare function searchDocs(index: Entry[], query: string, limit?: number): DocSearchHit[];
export {};
