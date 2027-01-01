From https://ui.tosijs.net/doc-site-system/#dependency-audit-gate

#### Dependency audit gate

`bun audit` knows the registry advisory database; nothing in a normal build ever
asks it, so a high-severity advisory in a transitive dep stays invisible until
someone runs it by hand. The gate asks once, at the point a human is looking:

- **When it runs.** The **initial** build only, and it blocks in one mode but not the other:
  `bun run build` / `--test` audit **synchronously** inside `buildSite`, and a finding fails
  the build. `devServer` binds the port **first** and audits after, reporting when the answer
  arrives — it never refuses to start.

  That asymmetry replaced "synchronous everywhere", which rested on the audit being
  sub-second. It is not: measured against the live registry, `bun audit` took **79.5s**, and
  the guard's own `AUDIT_TIMEOUT_MS` (20s) capped it, gave up, and **failed open** — so the
  twenty-second stall on every `bun start` was the cost of a check that did not happen. A
  release build is the place to wait; the edit loop is not. **Watch rebuilds never audit** —
  that would put a network call in your edit loop and break offline dev.

  A late finding is printed loudly and prefixed, so it cannot be mistaken for part of the
  startup banner it now comes after — non-blocking must not mean easy to miss.
- **It audits once per process**, however many callers there are. That invariant lives
  inside `auditDependencies` (the result is memoized), not in each call site
  remembering to pass `skipAudit`. It has to: the `{ build }` pattern above re-calls
  `buildSite` on every rebuild, so when the flag was the only guard, anyone following
  these docs got a registry round-trip on every keystroke — and offline dev broke.
- **What blocks.** Any advisory at or above `level` (default `high`, so `high` +
  `critical`) that isn't gated. `moderate`/`low` are reported, never fatal.
  Consumer-facing and developer-facing advisories block **alike**: a dev-only
  dependency still runs on your machine, and the time-boxed gate below is the escape
  hatch, so the cost of over-blocking is a two-minute gate entry while the cost of
  under-blocking is a miss.
- **Fails open, not closed, when it can't check.** Offline, registry down, a `bun`
  too old, or the audit exceeding its 20s timeout → it warns and proceeds. It fails
  **closed** only on a real finding.
- **Not downgraded in CI.** Unlike the machine-health preflight (a heuristic about
  someone's local box), an advisory is deterministic and environment-independent, so
  CI is exactly where you want it enforced.

**Each finding is annotated with the _nature_ of the risk** — parsed from the
advisory's CVSS vector (3.x `C/I/A` and 4.0 `VC/VI/VA` both understood) and its CWEs:

| label              | meaning                                                                                                        |
| ------------------ | -------------------------------------------------------------------------------------------------------------- |
| `LEAK/ALTER`       | confidentiality or integrity impact — can leak data or execute code                                            |
| `DoS-only`         | availability impact only — resource exhaustion, hang, crash                                                    |
| `DoS?+ESCALATABLE` | scored availability-only, but an escalatable CWE (e.g. prototype pollution) means the vector may understate it |
| `UNCLASSIFIED`     | no or unparseable vector — **treat as worst case**                                                             |

**The report is grouped, sorted, and complete.** `bun audit` emits one entry per
(package, vulnerable-range) pair, so a single advisory against a package present at
several versions arrives several times — on a real tree, **16 entries were 12
advisories across 6 packages**, and the lone `critical` (a VM-context escape leading
to RCE) printed _sixth_, purely because the raw output is in package order. So the
gate:

- **groups by advisory**, listing the affected ranges together (`affects <3.1.3,
  > =9.0.0 <9.0.6`), and reports the honest count (`12 … in 6 packages, from 16
  > findings`) rather than over-stating the workload;
- **sorts worst-first** — severity descending, then by nature, so `LEAK/ALTER` and
  `UNCLASSIFIED` come before `DoS-only` and the thing you must read is line one;
- **lists sub-threshold advisories compactly** (one line each, severity-sorted).
  These are never fatal, but they used to be invisible — and a `moderate` today is a
  `high` the day someone re-scores it;
- **tallies advisories per package** whenever any package produces more than one.
  A single moderate is noise; a dependency that keeps generating them is a **code
  smell**, and dropping a library with a long tail of quasi-flaky advisories is a
  legitimate call that needs the aggregate the per-finding view hides.

This is **annotation, not policy**: it never changes whether a finding blocks, it
just lets you triage in seconds instead of opening four browser tabs. Classification
deliberately fails **closed**, because it has to — measured against a real
44-advisory sample, **20% carried no CVSS vector at all, and those skewed severe**
(4 high, 2 critical). Anything that auto-softened on classification would have been
blind on exactly the worst ones. Whether a vulnerable path is reachable _in your
usage_ is not encoded anywhere and is not knowable from the data — that judgment is
yours, and the time-boxed gate is where it belongs.

**What to expect the first time you turn it on.** The first real adoption (`tosijs`,
12 blocking advisories → zero, **no allowlist entries**) is a good model for the shape
of the work:

- **The findings will be concentrated, not scattered.** Twelve advisories across four
  packages turned out to be _one_ stale toolchain. Read the per-package tally before
  you start patching — it usually names the real culprit, and fixing that clears a
  cluster.
- **Budget for an upgrade, not a pin.** If `brace-expansion` is flagged,
  `GHSA-mh99-v99m-4gvg` marks _every_ version below **5.0.8** affected, so an override
  is mandatory — and `brace-expansion@5` breaks **eslint 8**'s bundled `minimatch@3`
  with `expand is not a function`. So that one pin forces an **eslint 8 → 10**
  migration (flat config + typescript-eslint 8). It also clears the whole
  `minimatch`/`js-yaml`/`flatted` cluster, which is the tally's point.
- **"Prefer the minimal fix" has a limit.** When the minimal fix is blocked by a
  transitive incompatibility like that one, the larger replacement _is_ the correct
  fix, not a failure of discipline.
- **Expect the worst finding to be in a dev dependency.** `tosijs` ships **zero**
  runtime dependencies, and its critical finding — a happy-dom VM-context escape
  leading to RCE — was dev-only, and carried _no CVSS vector at all_. This is why the
  gate blocks regardless of dependency class and why classification never softens a
  verdict: filtering on either would have downgraded exactly that finding to a warning.

**Gating an accepted risk — with a deadline.** You can't always patch immediately.
Instead of silencing a finding forever, gate it with a reason and an **expiry**:

```typescript
audit: {
  allow: [
    {
      advisory: 'GHSA-25h7-pfq9-p65f', // GHSA id, the numeric id, or a package name
      reason: 'no untrusted parse path reaches it; patch tracked in #123',
      expires: '2026-08-15', // YYYY-MM-DD — after this the gate stops suppressing
    },
  ],
}
```

On/after `expires` the gate stops working and the build fails again — the risk is
forced back onto the table rather than living in an allowlist nobody re-reads. A
gate missing a `reason` or a valid `expires` is **ignored** (fail-closed): "gated"
means _explicitly and specifically_ gated. Stale gates (matching no current
advisory) are reported so you delete them.

**Due diligence when you do adopt a patch** (the gate prints this when it blocks):

- Read the advisory. Confirm the patched version actually fixes it and is published
  by the package's real maintainers — a fresh release is also how a hijacked package
  ships.
- Prefer the **minimal** fix: a targeted `overrides`/`resolutions` pin to the patched
  version beats a broad `bun update --latest` that churns dozens of transitive deps,
  each a new supply-chain surface. (For example, a `flatted` advisory was fixed with a
  one-line `overrides: { "flatted": ">=3.4.2" }`.)
- Treat large churn in a "patch" as itself suspicious; review what moved.

**Continuous drift is GitHub's job, not the gate's.** The gate catches advisories at
build time; advisories published later against an unchanged lockfile are caught by
GitHub Dependabot (alerts are automatic on public repos; add `.github/dependabot.yml`
to also get fix PRs). The two are complementary: Dependabot _notifies_, the gate makes
it _un-ignorable_.
