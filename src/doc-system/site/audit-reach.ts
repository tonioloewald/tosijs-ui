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

export type Reach = 'runtime' | 'build-only'

export interface RootManifest {
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
  optionalDependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
}

/** An installed package's manifest: the edges the walk follows. */
export interface PackageManifest {
  dependencies?: Record<string, string>
  optionalDependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
}

/** The packages reachable from runtime edges, and whether the walk could follow every one. */
export type Reachable = Set<string> & {
  /**
   * False when a regular (not optional, not peer) dependency could not be found where Node
   * would resolve it: the tree is laid out in a way the walk doesn't understand (an isolated
   * linker, a workspace), so whatever sits under it is unknown, and unknown is runtime.
   */
  complete: boolean
}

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
export function runtimeReachable(
  root: RootManifest,
  manifestOf: (
    pkg: string,
    parent: string | null
  ) => PackageManifest | undefined
): Reachable {
  const seen = new Set<string>() as Reachable
  seen.complete = true
  type Edge = { pkg: string; parent: string | null; optional: boolean }
  const edges = (from: PackageManifest, parent: string | null): Edge[] => [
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
  ]
  const queue = edges(root, null)
  while (queue.length) {
    const { pkg, parent, optional } = queue.shift() as Edge
    if (seen.has(pkg)) continue
    const manifest = manifestOf(pkg, parent)
    if (!manifest) {
      // Counted as reachable (so runtime) either way; a regular one we can't find means we
      // can't see what's under it.
      seen.add(pkg)
      if (!optional) seen.complete = false
      continue
    }
    seen.add(pkg)
    queue.push(...edges(manifest, pkg))
  }
  return seen
}

/**
 * `runtime` when the package is reachable from a runtime edge, or when the walk was incomplete
 * (unknown is runtime); else `build-only`.
 */
export function classifyReach(pkg: string, reachable: Reachable): Reach {
  if (!reachable.complete) return 'runtime'
  return reachable.has(pkg) ? 'runtime' : 'build-only'
}
