export type Reach = 'runtime' | 'build-only';
export interface RootManifest {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
    optionalDependencies?: Record<string, string>;
    peerDependencies?: Record<string, string>;
}
/** An installed package's manifest: the edges the walk follows. */
export interface PackageManifest {
    dependencies?: Record<string, string>;
    optionalDependencies?: Record<string, string>;
    peerDependencies?: Record<string, string>;
}
/** The packages reachable from runtime edges, and whether the walk could follow every one. */
export type Reachable = Set<string> & {
    /**
     * False when a regular (not optional, not peer) dependency could not be found where Node
     * would resolve it: the tree is laid out in a way the walk doesn't understand (an isolated
     * linker, a workspace), so whatever sits under it is unknown, and unknown is runtime.
     */
    complete: boolean;
};
/**
 * Mark every package reachable from the root's runtime edges.
 *
 * `manifestOf(pkg, parent)` returns the installed package's manifest, resolved from where its
 * `parent` was found (`null`: the root), or `undefined` when it isn't installed where Node would
 * find it. Its `dependencies`, `optionalDependencies` and `peerDependencies` are all followed
 * (#5406: only `dependencies` were, so a runtime package's optional or peer dependencies, and
 * anything under them, read as build-only).
 *
 * A missing optional or peer dependency isn't installed, so it hides nothing and is skipped.
 * A missing regular dependency makes the result incomplete (see `Reachable.complete`).
 */
export declare function runtimeReachable(root: RootManifest, manifestOf: (pkg: string, parent: string | null) => PackageManifest | undefined): Reachable;
/**
 * `runtime` when the package is reachable from a runtime edge, or when the walk was incomplete
 * (unknown is runtime); else `build-only`.
 */
export declare function classifyReach(pkg: string, reachable: Reachable): Reach;
