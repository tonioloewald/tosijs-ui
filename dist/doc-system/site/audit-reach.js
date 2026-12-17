/*
Where in the tree does an advisory's package actually sit? (tosijs-ui#56)

The gate classifies findings on ONE axis — severity — so a HIGH in a webpack plugin under
`react-scripts` fails a build exactly as hard as a HIGH in the HTTP client. Reported by a
consumer running `buildSite` inside an app monorepo: **18 high/critical advisories in the tree,
of which the runtime-reachable subset was a small fraction.** Blocking on the rest would have
bricked local dev for a team over risk they do not carry.

`bun audit` offers no help here — its only filters are `--audit-level` and `--ignore` — so the
walk has to be done from manifests.

CONSERVATIVE BY CONSTRUCTION. Every ambiguity resolves to `runtime`:

  - Root `dependencies` AND `optionalDependencies` AND `peerDependencies` are all runtime
    seeds. A peer is provided by the consumer and ends up in *their* app, so from a blast-radius
    point of view it is production code even though it is not installed here.
  - A package we cannot resolve is `runtime`, not build-only. The failure mode of guessing
    wrong in the other direction is a security finding silently downgraded, and that is the one
    outcome worth engineering against.

This DOES NOT decide policy — it only labels. What blocks is decided by the caller, which by
default still blocks on severity alone (see `AuditConfig.blockOn`); changing that silently
would be weakening a security gate on someone else's behalf.
*/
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
export function runtimeReachable(root, manifestOf) {
    const seen = new Set();
    seen.complete = true;
    const edges = (from, parent) => [
        ...Object.keys(from.dependencies ?? {}).map((pkg) => ({
            pkg,
            parent,
            optional: false,
        })),
        ...Object.keys(from.optionalDependencies ?? {}).map((pkg) => ({
            pkg,
            parent,
            optional: true,
        })),
        ...Object.keys(from.peerDependencies ?? {}).map((pkg) => ({
            pkg,
            parent,
            optional: true,
        })),
    ];
    const queue = edges(root, null);
    while (queue.length) {
        const { pkg, parent, optional } = queue.shift();
        if (seen.has(pkg))
            continue;
        const manifest = manifestOf(pkg, parent);
        if (!manifest) {
            // Counted as reachable (so runtime) either way; a regular one we can't find means we
            // can't see what's under it.
            seen.add(pkg);
            if (!optional)
                seen.complete = false;
            continue;
        }
        seen.add(pkg);
        queue.push(...edges(manifest, pkg));
    }
    return seen;
}
/**
 * `runtime` when the package is reachable from a runtime edge, or when the walk was incomplete
 * (unknown is runtime); else `build-only`.
 */
export function classifyReach(pkg, reachable) {
    if (!reachable.complete)
        return 'runtime';
    return reachable.has(pkg) ? 'runtime' : 'build-only';
}
