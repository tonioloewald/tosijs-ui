import type { ExamplePolicy } from '../example-policy.js';
export interface PageSection {
    /** Its file's name, without `.md`: the id of its heading on the page. */
    id: string;
    title: string;
    /** How deep it sits in the list, from 0. */
    level: number;
    /** Its markdown, heading included. */
    text: string;
}
/** The sections of a page's markdown, in order; none when it is short enough to read whole. */
export declare function pageSections(markdown: string, opts?: {
    policy?: ExamplePolicy;
    accessible?: boolean;
    title?: string;
}): PageSection[];
/**
 * The files for a page's sections, by name: the list (`index.md`) and one for each. `url` is the
 * page's own address.
 */
export declare function sectionFiles(sections: PageSection[], title: string, url: string): Map<string, string>;
