import { type DocLike } from '../routing.js';
import { type Git } from './page-dates.js';
/**
 * The address on GitHub of a file or folder, given by its path from `cwd`; null for one git doesn't
 * track. Git is asked once, and only when there is something to look up.
 */
export declare function repoFileUrl(github: string | undefined, cwd?: string, git?: Git): (file: string) => string | null;
/**
 * How a page's relative links are resolved by a build, which notes in `found` the ones that go to
 * the repository, for the browser to resolve the same way. `isHere` says whether the site itself
 * has something at the link as written.
 */
export declare function buildDocLinks<T extends DocLike & {
    path?: string;
}>(docs: T[], toRepo: (file: string) => string | null, isHere?: (doc: T, href: string) => boolean): {
    found: Record<string, string>;
    linkFrom: (doc: T) => LinkResolver;
};
type LinkResolver = (href: string) => string | null;
export {};
