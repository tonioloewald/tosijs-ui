/** Bun's flag for refusing macros. Not in `bun build --help` (1.4.2): bundle-safety.test.ts holds it. */
export declare const NO_MACROS = "--no-macros";
interface BundleMetafile {
    inputs?: Record<string, {
        imports?: Array<{
            path: string;
            original?: string;
        }>;
    }>;
}
/** The repo `root` is in, so a workspace may import from its siblings; `root` if in none. */
export declare function importBoundary(root: string): string;
/**
 * Imports, by a path, of files outside `boundary`, from the project's own files, as
 * `"src/a.ts imports ../../secret.env"`. `meta` is `bun build --metafile` output; its paths are
 * relative to `root`.
 */
export declare function importsFromOutside(meta: BundleMetafile, root: string, boundary?: string): string[];
export {};
