# After-action reports

Short, factual notes per release — `practices/releasing.md` step 10. Three to six bullets:
what surprised us, what the gate caught, what it missed.

**Why this file has to exist**, since it did not for two releases: a per-release review records
facts, but the patterns that matter are only visible *across* releases. The 1.15.0 quarterly
lens had to reconstruct them by hand from seven 20–30KB reports, and the three it found —
`release-check` red three times, pre-bump artifacts twice, wrong diff basis twice — are each
invisible inside any single release. `../tosijs-floorplan/reviews/AAR.md` has been doing this
since its 0.4.0 and its 0.5.0 entry caught a two-release recurrence for exactly this reason.

Entries are backfilled where noted; a backfilled entry is reconstructed from the review record
and the git history, so it is thinner than one written at the time. That is the cost of the
gap, recorded rather than hidden.

---

## 1.14.0 (2026-09-06) — *backfilled 2026-09-20*

- **The gate caught:** a blocker plus five majors in the nine-lens review, including the
  machine-health guard (F5) that became the orphaned-build-process detector.
- **The gate missed:** that `import 'tosijs-ui/doc-browser'` — the line every adoption doc
  prescribes — registered nothing. Two adopters found it independently (#158, #159) *after*
  release. No lens looked at whether a documented import does what it says.
- **Recurrence:** `release-check` red at tag time, first instance of what became a
  three-release pattern.

## 1.14.1 (2026-09-08) — *backfilled 2026-09-20*

- **Shipped:** doc-test-gate integrity — the lane could no longer silently drop a page and
  report green.
- **The gate missed:** the same doc-browser registration defect, still live.
- **Note:** the AAR mandate (`practices/releasing.md` step 10, landed 2026-09-05) was already
  in force for this release and the previous one. Neither wrote an entry, and nothing noticed
  for two weeks — a mandated step with no gate behind it is a suggestion.

## 1.14.2 (2026-09-19) — single-fix patch

- **Shipped:** the doc-browser registration fix, cut from `v1.14.1` rather than `main` so it
  carried none of the in-progress 1.15.0 work.
- **What worked:** the post-publish tarball diff against the tag. All 871 built files were
  byte-identical, which is what it was for — and it incidentally surfaced a gitignored
  `dist/.metadata_never_index` in the tarball. `files` selects `/dist` wholesale and npm
  consults neither `.gitignore` nor `.npmignore` for selected paths, so a repo-reading check
  could not have seen it. The guard is now an assertion on the packed listing.
- **What bit:** the first `npm publish` ran from `main`, where `package.json` still read
  `1.14.1`. The registry refused it. Publishing must happen from the release branch, and that
  is now stated wherever the flow is written down.

## 1.14.3 (2026-09-19) — single-fix patch

- **Shipped:** tjs-lang 0.13.13, so a quoted `test` block stops executing in the host page.
  Two lines plus a lockfile.
- **What we got wrong, and an adopter told us:** we closed #153/#154/#156 at *merge* saying
  "shipping in 1.15.0", then published two patches on top. tjs-lang reasonably read that as
  "fixes are flowing" and checked; they were absent. They had already said so on #154 — *"this
  is closed, but the fix is not in any published version"* — and we kept closing at merge
  anyway. **Change: close an incoming issue when the version carrying it is published, naming
  that version.**
- **Reclassification:** #135 was triaged "not patch material, transpiler bump" and that was
  wrong — it is a correctness fix, and the four lanes exercise the whole corpus through the
  transpiler. Prompted by the reporter saying they were blocked.

## 1.15.0 (2026-09-20)

- **Cost:** four review passes (pre-release, re-review, dx lens, quarterly lens). The two lens
  tiers had never run for this release and produced **five blockers between them**, including
  the silent source-corruption defect below. The argument for skipping them would have been
  that two passes had already run.
- **The finding that justifies the whole exercise:** `save-to-source` still grouped fences with
  the pre-1.15 rule, so with a `:static` fence present the ordinals diverged from
  `insert-examples` and an edit saved over a *different* block. Silently. In-repo exposure was
  nil — our corpus has no `:static` fences — so every test passed and every page rendered
  correctly. It would have corrupted the source files of the first adopter to use the feature
  the release was announcing.
- **One rule, three copies.** `example-policy.ts` was created *this cycle* to be the single
  source of truth for "is this fence a live example". Two copies survived it — `save-to-source`
  and `epub.ts` — and the second was found one commit after fixing the first. The grep that
  finds them is for the **literal six-language set**, not for `isLiveFence`: searching for the
  shared symbol only finds the places already converted.
- **The same defect twice in one release.** Inserting a field between a JSDoc block and its
  declaration strips the comment from the emitted `.d.ts` (F13). It was then *reintroduced
  while being fixed*, by adding a helper between a comment and its function. The guard is now a
  list to extend rather than a bespoke test.
- **Tests that could not fail, three times.** The first M3 test asserted on a global nothing
  had touched, because module-scoped `prism` made `ensureGrammar` short-circuit — both mutants
  survived. A `perl` mutation matched nothing and reported a clean run. `bun test` printed
  "1 error" beside "0 fail" for a missing `afterEach` import. **Mutation-testing every fix is
  what caught all three**; without it each would have shipped as coverage.
- **Recurrence — `release-check` red at tag time, third consecutive release.** The shape is
  documented in CLAUDE.md and it keeps happening because the write-up commit introduces its own
  annotations. Recorded in the practices repo as a worked example this cycle, with the argument
  that it needs a **mechanical** partner rather than more emphasis — three releases of the rule
  being written down is the evidence.
- **The multi-engine Playwright run paid for itself, once.** CI is chromium-only, and running
  all three engines surfaced a defect that capped every Firefox `<tosi-table>` at 10,000 rows:
  `probeMaxElementHeight` asks for a 1e9-pixel element assuming engines clamp, and Firefox
  returns **0** instead — indistinguishable from "no layout to probe", so it fell back to the
  flat cap #82 exists to replace. Present since the feature shipped; verified pre-existing in a
  worktree at v1.14.3 before touching it. Firefox now gets 520,833 rows. **Nothing was broken,
  it was just quietly 52× smaller** — which is exactly why a lane the gate does not run rots
  without anyone noticing.
- **Shape of the whole cycle: one rule, N copies — four times.** The live-fence rule (three
  copies), the fence-info parser, the `language-*` class pattern, and the height probe. The
  duplicate was consistently in a TEST or an adjacent subsystem, where it reads as independent
  verification while being the same assumption written twice. The grep that finds them is for
  the **literal value**, not for the shared symbol.
- **Two patches shipped mid-cycle** (1.14.2, 1.14.3), both cut from tags rather than `main`, so
  adopters were not blocked behind a large release. That worked — and the adopter-facing cost
  was closing issues at *merge* rather than at *publish*, which is now changed.

## 1.15.1 (2026-09-21, published 2026-09-24)

- **The finding came from the aside the reporter said they did not chase.** Point 5 of #142
  ("two failures both say line 114 — may be an artifact of how I built the fence") was a live
  defect in every published version: the user's stack frame was found by *excluding* known
  bundle names, and that list missed `/iife.js?v=<hash>` (the cache-busting stamp defeats the
  `$` anchor) and `hydrate.js` (the bundle adopters actually load). Fixed by identifying the
  frame positively by its `sourceURL` tag. A 1.12.7 fix for a different line-number bug had
  made this one look handled.
- **Mutation testing caught two tests that could not fail.** Fixing both mechanisms meant the
  old fallback also handled the stamped URL, so the positive-identification path had no test
  that distinguished it; `toBeCloseTo`'s half-unit tolerance had no case straddling the
  boundary. Both mutants survived until the cases were added.
- **`release-check` was green at tag time** — the `[note]`-only release commit ended the
  annotation loop, breaking the three-release red streak recorded under 1.15.0.
- **Attribution checked against the source:** the working assumption was that tjs-lang
  reported #142; the RFC's first line names tosijs-3d-ensemble. Corrected before any reply,
  which matters under the 1.14.3 rule (close on publish, naming the version, to the right
  party).
- **Friction:** tag-to-publish took three days and spanned two sessions. The post-publish
  obligations (tarball verify, #142 reply, scoreboard, this entry) were recorded only in the
  ending session's last message and had to be recovered from its transcript.

## 1.15.2 (2026-09-25)

- **Cut to unblock an upstream release.** tjs-lang's own pre-release review found our
  `^0.13.1` peer would ERESOLVE npm consumers the moment 0.14.0 published (#182; the same defect
  as #98, one minor later). We verified against `0.14.0-rc.0` with every lane before widening,
  and shipped the widened range with the pins still on 0.13.13, so the release does not depend
  on the rc. **Recurrence:** a caret on `0.x` has now bitten twice; the fix each time came from
  the upstream side, never from a lane here, because bun resolves what npm rejects.
- **A gate that had been silently skipping caught a four-month-old break.** `release-doctor`'s
  shipped-relative-specifier check had reported SKIP until the practices repo fixed its
  npm-pack parsing the same day. First real run: `bin/docs.ts`, a shipped back-compat shim,
  re-exported from unshipped `src/` and had thrown `Cannot find module` for every installed
  consumer since 2026-06-14. Reproduced against the packed 1.15.1 tarball before fixing.
- **Checking the fix at the boundary found that it was incomplete.** In a packed install the
  shim now loads by path, but its documented bare specifier `'tosijs-ui/bin/docs'` has never
  resolved, because the exports map sends it to `dist/`. The CHANGELOG was rewritten to say so
  instead of claiming the shim "works"; the disposition is in TODO.md.
- **A justification that turned out false was corrected before shipping.** The `.ts`-extension
  change was first commented as being "for Node"; measured, Node 22 refuses to strip types under
  `node_modules` at all. The comment now says what was measured.
- **`release-check` was red once, correctly:** a `[change]` bullet was unwritten and the
  security-surface bins had no heading of their own. Fixed with a `[note]`-only commit; exit 0
  at tag time.

## 1.15.3 (2026-09-26) — first release through the staged-publish workflow

- **The workflow's first run found four defects before anything reached npm**, each a clean
  red before staging: Bun 1.4.0 vs 1.4.2 bundle differently (now pinned in `.bun-version`, and
  local builds refuse a mismatch); `release-doctor`'s "tags ahead of npm" check could never pass
  while publishing (exemption added upstream); doc-site sourcemaps leaked the builder's home
  directory, for adopters too (fixed, tested, in the CHANGELOG); and `repository.url` still
  named the pre-rename `xinjs-ui`, which provenance rejects. **None of the four lanes could have
  found any of them**: each needed a different machine, a different Bun, or the registry.
- **Reproducibility was assumed, not true.** `bun.lock` had been gitignored since 2025-11 with no
  recorded reason; a fresh clone bundled newer CodeMirror and marked 18. It is now committed.
- **The approval came from a phone, four hours after staging.** The 60-minute wait failed and its
  advice ("re-run failed jobs") was wrong, since a re-run starts over. `verify_only` fixes that,
  and its first run found a latent `Argument list too long` in the verification step that a
  full run would have hit after approval. Verified: published shasum identical to the staged
  tarball, provenance attached, smoke test green on the registry's copy.
- **Caught at the release gate, not by any lane:** `sanitize="on"` rendered the markdown
  component's own form example empty (kilpi removes `<form>` and its subtree). That example had
  no assertions; it has one now.
- **Friction:** the unpublished tag moved five times. Fine while nothing is published, but the
  pre-staging checks should run BEFORE tagging next time, as a dry run of the workflow.

## 1.15.4 (2026-09-26) — the staged-publish flow, end to end in one pass

- **The pre-tag dry run earned its place on its first use.** It failed on `main` before any tag
  existed: a false positive in the shared `release-doctor` (a doc comment quoting
  `export * from './model'` read as a re-export). Fixed upstream in the practices repo, the
  second dry run was clean, and the tag was made once and never moved (1.15.3 moved its five
  times).
- **Staged → approved → verified in one run**, approval inside the one-hour window: published
  bytes identical to the staged tarball, `latest` correct, 51 consumer checks on the registry copy.
- **The same false-positive class twice in one day.** My own extensionless-import scan matched
  specifiers in comments (four hits in our dist, one in its own doc comment); release-doctor's
  re-export scan did the same. Mine now uses Bun's parser; release-doctor strips comments (the
  parser drops type-only imports, which a .d.ts scan needs).
- **A doc example found a real bug:** `<tosi-tag-list>`'s documented array `value` threw on render.
  Examples with test blocks keep finding things unit tests don't.
- **Tested the obvious fix before trusting it:** moving tsc's incremental cache out of `dist/`
  would have emptied `dist/` on every second build (883 files). Dropping `--incremental` was the
  fix.

## 1.15.5 (2026-09-26)

- **Routine, which is the point:** dry run on `main` clean, tag made once, staged, approved about
  53 minutes later (inside the one-hour window), verified in the same run. No tag moved, no
  re-run needed.
- **A real-browser-only bug:** `<tosi-menu>` removed its capture-phase shortcut listener without
  the capture flag, so it was never removed. happy-dom removes it regardless (both mutants
  survived the unit tests); a Playwright spec catches it in all three engines.
- **A test that raced, caught by repetition:** the select-shortcut spec failed about one run in
  three because `change` arrives a frame after `value`. `--repeat-each=10` exposed it before it
  shipped as a flake.
- **Also this cycle, outside the release:** TODO.md pruned (199 items → 39), nine stale issues
  closed with versions, and tosijs-ui onboarded onto the virta board (88 open tasks).

## 1.16.0 (2026-09-28) — a breaking minor, four review passes

- **The review earned its cost.** Pass 1 (pre-minor) found a security bypass of the release's
  headline change: sanitized `<tosi-md>` kept custom elements, so a nested
  `<tosi-md sanitize="off">` rendered raw HTML. Fixed as a class (custom elements unwrapped unless
  allowed), not an instance. It also found that `release-check` had been matching against the
  whole CHANGELOG, a false green that hid a missing #191 entry.
- **Fixes introduced their own findings, twice.** Pass 2 found the new `allowedElements` was a
  plain field (not reactive, so the documented migration did nothing) and that the corrected gate
  now caught my own unwritten entry. Pass 4 found the `tosijs-format` rationale was wrong: a
  Prettier 2 config CAN exclude markdown (`requirePragma`), which I had repeated from the issue
  without testing. Verified, corrected in the bin, CHANGELOG and practices.
- **CI never ran ESLint.** The tosijs 1.10 migration left 32 unused imports that only surfaced when
  `tosijs-format --check` put ESLint in CI. The migration had passed every lane.
- **Mutation testing and "measure before shipping" caught two of my own premises:** a
  "vendored package inlined" build check that Bun already made impossible (deleted, not shipped),
  and a claim that tosijs 1.10 types element-creator arguments (it types instances).
- **Friction:** the one-hour approval wait failed red and emailed a CI failure while the release
  was fine (approval came later; 2FA had been skipped the first time). The template now ends that
  case green with a "run verify_only" summary. A near miss: uncommitted work stashed across a
  build of generated files; recovered, and committed before comparisons since.

## 1.16.1 (2026-09-29) — two features as a patch, one BLOCK and a scoped re-review

- **The gate caught two regressions in code written that day.** The pre-tag review (pre-minor
  tier, run on a patch because the skill says patches aren't exempt) found an uppercase fence
  becoming live, losing its content and shifting save-to-source ordinals, and a registered `tjs`
  override bypassed by the build-time bake on deployed sites. Both came from a SECOND copy of a
  rule (the `language-*` class grammar, case handling), four days after 1.15's lesson on exactly
  that; the class fix single-sourced it as `languageOfClass`. The scoped re-review (remediation
  diff only) returned GO_WITH_FOLLOWUPS with two CHANGELOG overclaims.
- **The doc tests caught what unit tests couldn't, twice.** The new emoji-table example exposed
  `textTest` being stored as an attribute (tosijs sets creator props as properties only over a
  non-`undefined` default); the unit tests assigned the property directly and passed. And the
  maintainer, using the example over the tunnel, found the hints closing instantly after a clear:
  every document scroll removes a float. Filed on tosijs's board; recorded in CLAUDE.md.
- **Missed until review:** `tsconfig.tests.json` isn't in my usual typecheck (release-doctor
  caught a type error in a new test file), and the iife delta (+2.9 kB gzip) went unrecorded for
  the second release running (board #2445).
- **My own slip:** a comment warning against `${{ inputs.tag }}` in a `run:` block contained the
  expression itself, which Actions substitutes inside comments too. Caught on re-read before
  anything ran; fixed in the practices template.
- **Process:** version by narrative, not letter — the maintainer chose a patch for additive work,
  which CLAUDE.md's rule permits for the dialect registry and strains for a new component. Lane
  times at load ~20: unit 12s, Playwright 1.6m, consumer and haltija a few minutes each.

## 1.16.2 (2026-10-01) — console, spinner, carousel; two GO_WITH_FOLLOWUPS passes

- **The review found a regression of my own making that every lane missed:** injecting the
  example console as a parameter made any example declaring its own `console` a SyntaxError.
  Nothing in this repo does that, so no test could have failed. The first fix was a regex; the
  scoped re-review showed it mis-read nested declarations, comments and destructuring. The
  general fix let the engine decide (build, and on a SyntaxError build again without the
  injected console). Lesson, again: when a rule can be asked of the runtime, don't restate it.
- **A Playwright test caught a design error in a fix:** 44px-wide hit areas on dots 16px apart
  made each dot's area cover its neighbour's centre, so a tap dead on dot 1 selected dot 2.
  The test checked every dot, not one; checking one would have passed.
- **The formatter's first two cuts were wrong in ways only adversarial review found:** a
  WeakSet marked any repeated value `[Circular]`; a replacer tracking ancestry by holder lost it
  at the first Map wrapper. Converting to plain data with an explicit ancestor list fixed both.
- **External change mid-release:** new `brace-expansion` advisories (dev-only, high) would have
  failed every build; the existing override's floor was raised. The audit gate did its job.
- **Process:** the maintainer ruled that switch-off-able UI appearing only where there was none
  is a patch; recorded in CLAUDE.md. Test lanes this release: unit ~13s (the spinner tests add
  ~2s of real timers, board #2504), Playwright 1.6m, consumer and haltija a few minutes each.

## 1.16.3 (2026-10-01) — first full run of the split publish workflow; a security BLOCK caught in it

- **The review caught a security regression in a template I had copied verbatim:** the reworked
  publish.yml uploaded the tarball after three post-Pack steps running unpinned code, and its
  stage job never compared the bytes it staged with Pack's hash, so a swap would have been
  staged and then "verified" as identical. Fixed at the source (practices template 890c0fc) and
  filed as a re-copy task for every repo. Copying "unchanged" from a template is not a review.
- **And a UX regression in my own #2460 fix:** the new anchor-scoped scroll rule left submenus
  on screen (their anchor lives in the parent float, mounted on <body>). The class fix follows
  chains of floats; a test fails without it.
- **The new workflow's first full run went green**: build (no credential), stage (integrity
  check, npm pinned), verify (published bytes = staged bytes, registry smoke test). Approval
  took ~10 minutes to show in the registry; the 60-minute wait absorbed it.
- **Process miss, found because the maintainer asked:** for 1.16.0–1.16.2 I hand-wrote the
  scoreboard's Version and Activity cells. Since 2026-09-26 a board project's row is
  tool-generated (Version) and points at the board (Activity). CLAUDE.md's step now says so.
- **Not verified:** #2460 on a real iPhone (emulation has no URL bar). Still open on the board.

## 1.16.4 (2026-10-03) — console as a tab with a REPL; three fixes found by using the site

- **The maintainer found all three shipped defects by using the live site over the tunnel**, not
  by any lane: a test-only example blank on deployed sites (tests off by default off localhost,
  and every lane runs on localhost), the doc nav search with no clear button in Firefox, and a
  demo whose Docs tab was on a nested example nobody would open. A lane with tests OFF now covers
  the first. "Run it as a reader would" belongs beside the four lanes.
- **The REPL's first design failed its first real use**: scope capture only saw runs made with
  the panel open, so `words` was undefined. A direct-eval closure prepended to the example
  reached the real scope; the review then showed that closure cancelled `'use strict'` and
  slowed hot examples 1.5–2.6x for every reader, so it is now installed only on first REPL use.
- **A rework deleted styles it didn't own**: removing the console panel's CSS block took the
  spinner's rules (nested inside it) with it. The real-browser spinner test from #2504 caught it.
- **Verification was owed once again:** approval came after the workflow's 60-minute wait, the
  run ended green with "verification owed", and `verify_only` completed it.
- Lanes: unit 1663 tests in ~13s; Playwright 386 in ~1.7m; consumer and haltija a few minutes.

## 1.16.5 (2026-10-04) — iPhone fixes; a "verified" fix that wasn't, caught by review

- **A check only proves what it exercises.** The maintainer verified the menu re-fit on an
  iPhone, and the unit test was green — while a shadowed `position` (a 2023 destructure inside
  positionFloat) made every re-fit BLANK open floats. The test asserted only the computed room,
  which is right whatever the coordinates; the device check didn't trigger the path. The
  pre-tag review found it by reading the code. Fix + tests that fail without it, the type
  narrowed so the compiler rejects the shape, and a re-check on the device after the fix.
- **The class is a lint rule, deferred honestly:** `@typescript-eslint/no-shadow` reports 69
  shadows repo-wide; filed with the plan rather than patched past in a release.
- **The first Playwright run went red under load** (load average ~15 while the review agents
  ran): 9 Firefox/WebKit timing failures, all green in isolation and in a full re-run at load
  ~4. Run the lanes and the review agents apart, or expect noise.
- **tosijs 1.10.7's long-list advice found a real bug on the way:** `tosiTable({ pinnedTopRows })`
  was ignored from the creator (the same "undefined getter → attribute" trap as `textTest`).
  Two more instances of the class are on the board; the fix belongs in tosijs (#2464).
- Lanes: unit 1674 tests ~13s; Playwright 399 ~1.8m at normal load; consumer and haltija a few
  minutes each.

## 1.16.6 (2026-10-04) — one history fix; the review widened it to the router

- **The reported bug did not reproduce; a neighbour did.** #174's per-link double push (ensemble
  on 1.14.1) measured one entry per click on 1.16.4 with the same deep import. Measuring
  ui.tosijs.net as the control turned up the real defect: a link to the page already showing
  pushed a duplicate entry, the same "Back looks dead" symptom.
- **The pre-tag review earned its cost on a 10-line fix:** it found the same defect in
  `router.ts` `navigate()` and a hash case the first fix got wrong. Both fixed before tagging,
  each with a test that fails with the fix reverted. The re-review's two minors (identity
  coverage, one home for the policy) went to the board rather than another patch round.
- **A lane passed while recording 7 of 19 pages:** `test-browser` reported 41 tests (vs 76) and
  exited 0. An immediate re-run gave 76. Filed as a fail-open lane on the board; until fixed,
  read the count, not just the tick.
- **Approval landed after the 60-minute wait again:** `verify` skipped; `verify_only=true`
  ran green.

## 1.16.7 (2026-10-06) — markdown copies of pages, `strict` builds; a BLOCK on the feature's own gate

- **Trigger was an LLM, not a person:** Gemini's fetcher reported "no `<body>`" for a page whose
  whole article is static HTML (verified raw, hydrated, and through Readability and Jina). Not
  reproducible or fixable from here, so the answer was to hand such readers markdown:
  `/slug/index.md` beside every page. Found on the way: `<meta charset>` at byte ~1550.
- **The pre-tag review BLOCKed on the release's own new gate.** `strict` decided "has live
  examples" with a four-language regex I had seen and left, so it could pass with inert
  examples or fail a prose site. Fixed as a class (one helper for every build-side asker).
- **The fix for the blocker introduced two regressions**, caught by the scoped re-review: a
  hand-written fence scanner that found nothing in CRLF files, and a REPL path that threw
  where nothing printed it. Second fix used marked's own lexer instead of a better scanner.
  No third review: Tier 0 plus the full lanes.
- **`release-check` did its job at the last step:** four `[fix]` bullets from the remediation
  commits were not in the CHANGELOG. Fixes to never-shipped code should be `[note]`.
- **Lanes:** unit 1701 tests 12.4s; build 3.4s; Playwright 405 in 1.8m (one WebKit title flake
  under full load, 12/12 in isolation); consumer 54 checks; test-browser 76 over 18 of 19
  pages, the fail-open lane fixed straight after as #2874.
- **Approval lapsed the 60-minute wait a third time;** `verify_only=true` green.

## 1.16.8 (2026-10-07) — a doc-test lane that cannot pass on missing results; the fix was itself BLOCKed

- **Scope:** #2874 (a page that reports nothing, or times out, is a recorded failure;
  `testReportVerdict` is the one pass/fail rule) and #210 items 1 to 3 (tjs inline tests run,
  `ts` examples transpile without a dialect, logged output shows when the preview is empty).
  Item 5 waits on tjs-lang exporting `stripExports` (board #3109).
- **The pre-tag review BLOCKed the fail-open fix for failing open two more ways:** a page that
  timed out after partial results still passed, and the page a run starts on kept only its last
  example's results. Three code paths added up a page three ways; fixed as a class with one
  tally and one way to close a page.
- **The scoped re-review found a regression in the remediation** (the off-localhost test toggle
  read a stale current page). Fixed; that path is covered by no lane and still wants a check
  over the tunnel.
- **A new test raced hydration** (`__docTestResults` read before it existed); fixed with a wait
  rather than a retry.
- **Lanes:** unit 1718 tests 12.0s; Playwright 419 in 2.9m; consumer 54 checks; test-browser 76
  over 18 of 18 pages, the first run where the page count is asserted rather than printed.
- **Approval lapsed the 60-minute wait a fourth time;** `verify_only=true` green. Four in a row
  says the wait is the wrong length for how approval actually happens.

## 1.16.9 (2026-10-08) — one source, several outputs; an inset that could read `.env`

- **Scope:** two asks from tjs-lang for its book. GitHub #217: per-volume `placement`, text
  insets, conditional text (`only`: `site` or `book`). GitHub #216: an example that opens with
  its code or console showing inline, and a console that evaluates in the example's dialect.
  Also the README now leads the nav and the ePub (the maintainer found "Adopting the doc
  system" on the ePub's first page).
- **The pre-tag review BLOCKed on the inset's file form:** it read any file in the project
  (`.env` included) and published hidden and draft docs. Fixed by making a file inset a
  fragment only (`_name.md`, in a directory doc extraction walked).
- **The scoped re-review found the fix still too loose,** because the gate kept a second copy
  of the ignore rule: a file doc path made the project a root, a path-form ignore was not
  honoured, and a symlink was judged by the link's name. Second fix asks extraction which
  directories it walked and checks the real path. No third review: Tier 0 plus the full lanes.
- **CI failed once on lint** in a new test file. `bun format` had been run with its output
  discarded, which hid the ESLint errors; `bun run format-check` and its exit code are the gate.
- **`release-check` caught a `[fix]` bullet on a markdown-only commit;** retagged `[note]`.
- **Lanes:** unit 1759 tests; Playwright 428 passed and one WebKit failure (a sub-pixel
  rounding in a new test, fixed, 9/9 in the three browsers); consumer 54 checks; test-browser
  77 over 18 pages.
- **Not shipped, by design:** the generated JS per console line (#216 item 3), an ePub
  rendering of the inline views, per-volume `only` targets. Review follow-ups are board #3133;
  tjs-lang #3134 asks for a separable runtime prelude so a console line keeps tjs values.
- **Approval lapsed the 60-minute wait a fifth time;** `verify_only=true` green.

## 1.16.10 (2026-10-10) — Print opens with the book cover; the name was derived twice again

- **Scope:** the maintainer noticed Print as PDF had no cover. The ePub build now writes its
  cover beside the book, `/epub-volumes.json` lists it, and Print opens with it;
  `epub: { printCover: false }` opts out. Illustrating the ePub and Print from live examples
  was scoped and filed as board #3146, not built.
- **The pre-tag review (GO with follow-ups) found the cover filename derived in two places
  that disagreed** for a WebP cover, a missing cover file and a build with no rasterizer. The
  same class as 1.16.9's second copy of the ignore rule. Fixed by reading the name back from
  the output dir after the ePubs are built; nothing predicts it.
- **The scoped re-review found the fix made Print wait on an untimed fetch,** so a stalled
  connection left a blank popup. Bounded at 3s. It also caught that a volume named "cover"
  writes `<stem>-cover.epub`, which the read-back accepted as a cover image.
- **Dropping the inline `onerror`** came from the review's completeness gaps: a CSP would
  block it in the popup. Print loads the image before using it.
- **Lanes:** unit 1769 tests; Playwright 432 in 3.1m; consumer 54 checks; test-browser 77
  over 18 pages. CI and the dry run green on the tagged commit at the first attempt.
- **Approval landed inside the wait this time;** the run's own verify job was green.
- **Open on board #3151:** Print pagination with the cover is checked only in Chromium; a
  corpus with no default volume prints without a cover; "Download ePub" still derives its URL.

## 1.16.11 (2026-10-11) — heading ids, a test result on show; my own fix hung the build

- **Scope:** every rendered heading gets a GitHub-style `id` and the build warns on a dead
  in-page link (board #3178); inline example views show one test status line, always run
  their tests, and hide empty tabs; a wrapped sidebar title keeps its arrow (GitHub #219);
  "Download ePub" follows what the build wrote (GitHub #218).
- **The pre-tag review (GO with follow-ups) found a status line that led nowhere:** on a
  deployed site a failing inline `tjs` test showed, but its tab was created only at setup,
  before the first run finished. The tab is now created when results arrive.
- **The scoped re-review BLOCKed on a fix made for the first review.** Reserving `example-N`
  ids inside `HeadingIds.next` looped forever on a second heading titled "Example", hanging
  the build and the reader's tab. The reservation was removed, not patched; the overlap it
  was meant to prevent is a build-warning task on board #3226. A second scoped re-review
  cleared it.
- **The full Playwright lane caught what the review did not:** the docs example's own test
  called `showInline`, and inline-view tests now run for every reader, so CodeMirror loaded
  at page load (`tests/editor-defer.pw.ts`). A test inside an inline-view example is now
  reader-path code.
- **`release-check` exited 1 once** on a `[change]` bullet the CHANGELOG had worded
  differently; reworded.
- **Shipped as a patch with three `[change]` bullets** (inset anchors match page ids, inline
  views always run tests, empty tabs hidden). All three touch only surfaces new in 1.16.9;
  the maintainer approved it as a patch on 2026-10-11.
- **Lanes:** unit 1785 tests; Playwright 462 passed, 15 skipped; consumer 54 checks;
  test-browser 77 over 18 pages. CI and the dry run green on the tagged commit.
- **Approval lapsed the 60-minute wait** (staged 2026-10-10, approved the next day);
  `verify_only=true` run for the verification.
- **Open on board #3226:** a heading can share an id with a live example; heading ids repeat
  across chapters in Print; the hang regression test would hang, not fail.

## 1.16.12 (2026-10-12)

- **Shipped:** table row detail (`rowDetail`, `expander` column, GitHub #220) and curated
  schema forms (`fields` map, GitHub #221). Published and verified by a `verify_only` run.
- **Review:** two rounds, both GO_WITH_FOLLOWUPS. Round one found four majors (a function
  editor dropping an edit after an outside change, a press in a detail resizing a column, the
  outer table rewriting a nested table's selection marks and sticky offsets, missing-required
  errors on editor fields going to the hidden list). Round two found one major introduced by
  a round-one fix: the unknown-path guard refused editors on real `unsupported` properties.
- **The published 1.16.12 is the FIRST cut (ff4a976f4), not the re-cut.** The maintainer
  asked for a re-cut with better doc examples; the tag was moved to 9fd7ed192 and the stage
  step failed with `409 Cannot stage previously published version`, because the first cut
  was still staged and held the version. The staged first cut was then approved. The tag
  was moved back to ff4a976f4 so it matches the registry; the tarball's `dist/` is
  byte-identical to that commit.
- **A staged version holds its number.** Re-cutting after staging needs the staged copy
  rejected on npmjs.com first, or a new version number. Moving the tag is not enough.
- **The improved examples are on main and the doc site, not in the 1.16.12 package.** The
  difference is two doc comments (`src/data-table.ts`, `src/schema-form.ts`); no library
  code differs.
- **Firefox delays frames in the background doc-test iframe:** an inline test that waited a
  fixed 100ms for a re-render failed there and passed in Chromium. It now polls.
- **Lanes (first cut):** unit 1795; Playwright 498 passed, 15 skipped; consumer 54 checks;
  test-browser 82 over 18 pages. An intermittent doc-test failure seen three times during
  development was never identified; `off-localhost-tests.pw.ts` now names failing tests.
- **Open:** board #3229 (follow-ups, including `<tosi-form schema>` not built), tosijs
  #3230 (variable-height list gaps), #2454 (`fields` versus `x-tosi` annotations).

## 1.16.13 (2026-10-13)

- **Shipped:** a documentation-only patch carrying the improved row detail and curated form
  examples into the package's doc comments and `llms.txt`. No library code changed since
  1.16.12. Published and verified by a `verify_only` run.
- **No multi-lens review:** the diff since v1.16.12 was two doc comments and their inline
  tests.
- **Lanes:** unit 1795; Playwright 498 passed, 15 skipped; consumer 54 checks; test-browser
  83 over 18 pages. CI and the dry run green on the tagged commit.
- **Approval lapsed the 60-minute wait** (staged 2026-10-12, approved the next day), so the
  run's verify job was skipped and `verify_only=true` did the verification.

## 1.16.14 (2026-10-13)

- **Shipped:** a closed-source app's second round on GitHub #221: curation inside arrays and unions
  (nested `fields`), sections, and `proposals` for review screens. Published; the run's own
  verify job passed.
- **Review:** two rounds, both GO_WITH_FOLLOWUPS, no blocker. Round one found three majors,
  all in proposals: a non-string `reason`/`source` was handed to the element creator as
  properties (`innerHTML`), accepting a whole-array proposal left the old rows, and a
  proposal on a visible panel was listed as not shown. Round two found that the title
  hardening covered property titles and missed `anyOf`/`oneOf` branch titles.
- **The same hazard was fixed call site by call site and one site was missed.** tosijs reads
  an object child as element properties (tosijs#43). `titleOf` in `fields.ts` is now the one
  place a schema title becomes a label; `span(item.caption)` in `src/menu.ts` has the same
  shape and is on board #3240.
- **An edit script deleted five class members** (`schema`, `value`, `validate`,
  `refreshErrors`, `handleFieldInput`) by slicing between two anchors that were not adjacent.
  `tsc` caught it at once and the block was restored from HEAD.
- **A pre-existing defect surfaced:** `form.value = …` with a different number of array items
  left the old rows. Fixed with `syncArrays`.
- **The consumer lane's tarball ceiling tripped on ordinary growth** (2.99MB at 1.16.12,
  3.01MB now) and was raised from 3MB to 3.5MB with the reason recorded beside it.
- **Chromium reports a box for a button inside a closed `<details>`** and silently refuses
  to focus it, so the focus fallback now tries candidates until one takes focus.
- **Lanes:** unit 1805; Playwright 558 passed, 15 skipped; consumer 54 checks; test-browser
  85 over 18 pages. CI and the dry run green on the tagged commit.
- **Open:** board #3240 (deferrals, and the maintainer's ruling on shipping the
  `FieldCuration` type widening in a patch); #221 left open for the closed-source app to confirm.

## 1.16.15 (2026-10-13)

- **Shipped:** board #3248, from tosijs's upgrade to 1.16.13: `restampSite` (re-stamp and
  check a hydration bundle replaced after `buildSite`), a duplicate-CodeMirror check, an
  `llms.txt` example drawn from the site being built, and a reworded tsc-import warning.
  Published; the run's own verify job passed.
- **Review:** two rounds, both GO_WITH_FOLLOWUPS, no blocker or major. Round one: ten
  minors, among them `restampSite` taking its stamp from prose and writing pages before a
  strict check could refuse. Round two: six minors, all fixed.
- **Two new tests held nothing.** Their `expect().rejects` were not awaited, and a third
  such line had been in `build-stamp.test.ts` for some time. No lint rule catches it; on
  board #3253.
- **An edit that looked like the fix was not.** Limiting the tsc-import warning to files
  reachable from `package.json` entries would not have helped tosijs (tsc emits its
  `dist/index.js` too), and was backed out for a reworded warning after reading tosijs's
  `tsconfig.build.json`. Reading the reporter's config first would have saved the detour.
- **A scripted edit left a stray brace** by matching `    }\n` inside `      }\n`; `tsc`
  caught it. Second anchor mistake in two releases.
- **Verified at the boundary on a copy:** the new code was run against a scratch copy of
  tosijs's built `docs/` and its real install. tosijs has still to confirm at its own end.
- **Flakes:** `[webkit]` proposal keyboard test read the value before the key's click
  landed (hardened, 100 repeats green); `[firefox] entry-once.pw.ts` failed once in a full
  run with the error not captured, cause unknown.
- **Lanes:** unit 1823; Playwright 558 passed, 15 skipped; consumer 55 checks; test-browser
  85 over 18 pages. CI and the dry run green on the tagged commit.
- **Open:** board #3253 (deferrals); #3248 awaiting tosijs's confirmation.

## 1.16.16 (2026-10-13)

- **Shipped:** GitHub #216 item 3 (a console line's own value and its JavaScript, from a
  transform's `prelude` / `body`), #210 item 5 (`export` removed from `tjs` and `ts`
  examples via tjs-lang's `stripExports`), the tjs-lang peer range widened to admit the
  0.14 release candidates, and the dev-server paragraph removed from `llms.txt` (the
  maintainer's ruling). Published and verified; tag `06b322011`.
- **The first review BLOCKed** on two things: the build check stripped `export` for `tjs`
  but not `ts` (a second transpile route that the fix had not reached), and `release-check`
  was red on wording. It also found the notes pointing adopters at a tjs-lang the peer
  range refused under npm.
- **A lane failure found a defect older than the release.** `off-localhost-tests.pw.ts`
  failed on the release commit and then 2 runs in 5 alone. Cause: a run replaced by a newer
  one went on to run its tests against a detached preview and never returned. The scoped
  review of that fix found the neighbouring case (replaced DURING its tests, writing stale
  results), also fixed. Two releases earlier a failure of this kind was recorded as a flake
  of unknown cause.
- **The doc-test count fell 85 → 83** after the fix. Compared by test name against the
  previous commit: two tests had been recorded twice. A falling count was checked, not
  assumed benign.
- **Mistakes in the work:** `git checkout <file>` to undo a mutation reverted an
  uncommitted fix along with it (redone; mutations are now undone from a saved copy); a
  test's stand-in setup ended in a declaration where the real one ends in an assignment,
  so its mutation check passed while holding nothing; `shapeTjsOutput(…, undefined)` meant
  "use the default", not "none", and only failed once the real tjs-lang was installed.
- **Verified against the real dependency by swapping it in:** rc.5 installed temporarily,
  the new tests on three browsers and the whole Chromium lane, then the pin restored.
- **Lanes (final tree):** unit 1835; Playwright 561 passed, 24 skipped; consumer 55 checks;
  test-browser 83 over 18 pages. CI and the dry run green on the tagged commit.
- **Open:** board #3268 (deferrals), #3272 (#210 item 7); #216 and #210 await tjs-lang.

## 1.16.17 (2026-10-13)

- **Shipped:** tjs-lang pinned to 0.14.0-rc.5 (devDependency and `TJS_VERSION`), the
  maintainer's call. Published and verified; tag `1604bece8`.
- **The review BLOCKed** on three things: `release-check` red on wording (the second
  release running it was red at review time; run it BEFORE requesting the review), a Docs
  tab reading "No documentation available" on every `tjs` example that declares no
  function, and notes that did not say what tjs-lang 0.14 refuses or how to stay on 0.13.13.
- **The patch-versus-minor ruling was recorded too grudgingly, then corrected.** The first
  wording treated the refusals as a cost against the 1.16.2 test. The maintainer's point:
  every refusal is towards correctness and arrives with 0.14 final regardless. `CLAUDE.md`
  now records that reasoning as the test.
- **Approval landed after the 60-minute wait**, so the run ended with verify skipped;
  `verify_only` run 38460390965 is the green verification.
- **Lanes (final tree):** unit 1835; Playwright 573 passed, 15 skipped; consumer 55 checks;
  test-browser 83 over 18 pages. CI and the dry run green on the tagged commit.
- **Open:** board #3268 (deferrals, including the revisit at rc.6 / 0.14 final); #216 and
  #210 await tjs-lang.

## 1.16.18 (2026-10-14)

- **Shipped:** GitHub #224 (filed by tosijs-virta): a `defineIcons` name for a stacked
  composition drew the placeholder square, including the icons page's own documented
  `cloudSync` example, in every version since composites shipped. A redirect's target now
  goes through the whole pipeline; a named composite keeps its name in `data-icon`; cycles
  are detected by a revisited name rather than a ten-hop limit. Published and verified
  (verify-only run 38608599799; approval landed after the 60-minute wait).
- **The review BLOCKed on my own test.** The new live example asserted 3 composites and
  found 4, because a spin layer nests a composite of its own. Unit tests counted SVGs under
  one icon; only the doc-test lane saw the container. Playwright had already failed on it.
- **A hollow test surfaced on the way:** the known-icons test listed `message`, which is not
  an icon, and passed because the placeholder is an SVGElement too.
- **Found by the reviewers, not by me:** a ten-hop chain that ends in a drawing reported as a
  cycle, and the iconSvg gap (filed #3294, then built as 1.16.19 at the maintainer's ask).
- **Lanes (final tree):** unit 1840; Playwright 573 passed, 15 skipped; consumer 55;
  test-browser 84 over 18 pages.

## 1.16.19 (2026-10-14)

- **Shipped:** `iconSvg()` resolves the 27 built-in rotated/flipped icons it silently
  dropped, and throws (saying why) for a name the renderer would draw but that is not one
  SVG; an unknown name still returns `undefined`. The maintainer asked for "an error message
  at minimum" and ruled the throw a patch. Published and verified in run 38609116868.
- **Three review rounds, and the pattern was the same each time: a second copy of a grammar
  the renderer owns.** Round one: my own suffix parser read `edit2_90r` as -90°. Round two:
  the fix guessed rules from capital letters, so `redLock` threw. Round three: resolution
  order differed for `checkCircle90r`. The end state shares both grammars with the renderer
  (`icon-suffixes.ts`, `icon-rules.ts`), and CLAUDE.md names the single owner.
- **CI caught a test-order leak the lanes could not:** `icons.test.ts` left stand-in icons in
  the shared map, and only CI's file order put `icon-svg.test.ts` after it. Reproduced with
  a probe file sorted after it; the file now restores the map.
- **Process slip:** `release-check` was run after pushing the release commit, and was red on
  wording for the third release running. Run it before any push.
- **Pixel parity is now a test**, not a claim: Playwright compares iconSvg markup with the
  renderer in three browsers, with asymmetric controls for rotation, sign and flip axis.
- **Lanes (final tree):** unit 1848; Playwright 576 passed, 15 skipped; consumer 55;
  test-browser 84 over 18 pages. **Open:** #3294 (alias in the missing-target warning),
  #3295 (rule vs suffix order, maintainer's call).

## 1.16.20 (2026-10-15)

- **The gate missed six blank examples for months, all green in every lane.** The maintainer
  saw the table's Column Width demo as an empty rectangle. An example that runs without error
  and has no test cannot fail, so `tests/examples-show-something.pw.ts` now fails on any live
  example that draws nothing. Its first cut passed the blank table (an empty component with a
  grey background counted as drawn); the control run against the old tree is what showed it.
- **What the new spec cannot see:** a control beside an empty view. Discounting controls
  flagged sixteen legitimate button-only demos, so that case needs its own inline test, as
  the router page now has.
- **The review caught:** `defineIcons` warning on overrides of existing names (M1), and the
  router page's later examples taking the shared router from the first (M2). Both were fixed
  with checks that fail on the old code; follow-ups are on board #3332.
- **Process slip:** test-consumer was run alongside Playwright and failed because the dev server
  rebuilt `dist/` under it. Run the lanes one after another.
- **Lanes:** unit 1851; Playwright 783 in three browsers; consumer 55; haltija 86. Approval
  came after the 60-minute window, so verification ran as a separate `verify_only` run (green).
  **Open:** #3326 (drop tosi-table's scrollTop loop), blocked on tosijs #3333 (Firefox snaps
  back after a large jump with focus in a row, on 1.10.9).

## 1.16.21 (2026-10-16)

- **An upstream "bug" was our spec.** tosijs #3333 (Firefox snapping back after a large jump)
  was Firefox's pending caret scroll after `fill()`, overriding a `scrollTop` written in the
  same task. tosijs diagnosed it; the control here was 11/24 failures without a frame between
  typing and jumping, 24/24 passes with one. Filing with the spec attached is what let them
  find it in one pass.
- **Deleting a workaround needed a proof the test still guards it.** With the loop gone, "the
  toggled row keeps its place" fails on tosijs 1.10.7 in all three browsers, which is why the
  peer floor moved to `^1.10.9` (patch ruling recorded in CLAUDE.md).
- **Lane sequencing, again:** `test-browser` started before Playwright's 8799 server had exited
  and refused on the build lock. Serial lanes are not enough; the previous lane's server must
  be gone. Reran clean: 86 over 19 pages.
- **Flake:** `entry-once.pw.ts` failed once in Firefox (known, #3253), then 20/20.
- **Lanes:** unit 1851; Playwright 782 + the flake; consumer 55; haltija 86. Approval came
  after the window again; `verify_only` run 38855963840 green.

## 1.16.22 (2026-10-16)

- **A content audit found what every lane had passed.** One agent reading every page against
  the code found 37 problems: the naturalCompare example printed the sort it warns against
  (not exported from the root), and two pages taught a CLI that does not exist. Lanes check
  that examples run, not that prose is true. A docs pass per few releases is worth its cost.
- **A fix shipped its own defect, and the review caught it.** The bare-page-name link warning
  would have failed `strict` builds on the root page, where such links work. Cleared by a test
  that fails with the fix reverted.
- **Two red e2e tests, neither a regression of the code under test.** The nav regrouping hid
  a link a spec clicked; and a schema-form focus test failed ~half the runs in WebKit on
  1.16.21 too, because the page's own inline test moved focus mid-assertion. Specs that drive
  a doc page should turn page tests off; two of three schema-form specs did not.
- **Probe before you patch.** My first fix for that flake (skip read-only controls) changed
  nothing: the focused input was not in the form under test at all. One probe of
  `document.activeElement` found it.
- **trustLan verified at the boundary**, against a real dev server from this machine's LAN
  address (off 403, on 200, proxied and cross-site refused); handler-level tests are #3346.
- **Lanes:** unit 1867; Playwright 800 + fixes; consumer 55; haltija 87 over 20 pages.
  Approved inside the window; publish run 38894262486 verified green.

## 1.16.23 (2026-10-16)

- **The new syntax collided with its own neighbours.** `:` was chosen because no icon name
  used it, and I fixed the composition demo's `caption:icon` split. I did not look for the
  same grammar in shipped components. The review found it in `<tosi-select>` options and
  `<tosi-segmented>` choices/other, where `done=Done:check:square` drew the plain check. When
  adding a character to a grammar, grep for every place that already splits on it.
- **Fixed with one owner, not three edits.** `src/caption-icon.ts` splits at the first colon
  for both components; the new tests fail with the fix reverted.
- **An unverified nit was real.** `defineIcons({'check:x': …})` silently beat the rule the
  docs said always applies. It now warns, and the docs say the definition wins.
- **Approval landed after the 60-minute window** ("verification owed"); the verify-only run
  38934436297 was green.
- **Lanes:** unit 1874; Playwright 801 passed, 15 skipped; consumer 55; haltija 87 over 20 pages. Review
  always-on/fast: GO_WITH_FOLLOWUPS, both findings fixed before the tag.

## 1.16.24 (2026-10-16)

- **A flake I explained wrongly.** WebKit's `page-layout.pw.ts` timed out on `goto('/')` in
  the release run. It passed 115 of 115 when repeated alone, so I called it load contention.
  The real cause: the home page carries the README's badges (badge.fury.io,
  data.jsdelivr.com) and Google Fonts, and `goto` waits for `load`, which waits for them.
  Hanging the badge host reproduced it on all three engines. Repeating the test only proved
  the badge host was up at the time. Before blaming load, check for third-party servers.
- **Fixed after the release** (test-only, no version): `tests/fixtures.ts` refuses
  third-party images, fonts and stylesheets for every spec, and ESLint refuses
  `@playwright/test` imports in `tests/*.pw.ts`. Specs that make their own contexts call
  `blockThirdPartyPaint` themselves.
- **The fix found a Playwright trap.** In Chromium (Playwright 1.63), any route on an opener
  stalls every request from an `about:blank` popup it opens. The Print popup never asked for
  its cover. `print-cover.pw.ts` drops the routes before opening it.
- **The review's findings were all fixed before the tag**: bounded rule chains, the Save to
  source probe on connect, a quoted `trustLan` record.
- **Approval landed after the 60-minute window** again; the verify-only run 39009945707 was
  green.
- **Lanes:** unit 1889; Playwright 810 passed and 17 skipped, with the one WebKit flake above
  (811 passed with the fixture); consumer 55; haltija 87 over 20 pages.

## 1.16.25 (2026-10-17)

- **Refusing was the wrong default for the fixture.** 1.16.24's `tests/fixtures.ts` refused
  third-party stylesheets, so `via-tag`'s Quill example, which waits for a stylesheet's
  `onload`, drew nothing in Chromium. The fixture now answers instead (a 1x1 image, empty
  CSS) and caches version-pinned CDN scripts. When stubbing a resource, answer it; a refusal
  changes what the page does, not just how fast.
- **Faster tests exposed a race.** The two #119 page-layout tests read layout once, right
  after `customElements.get`. Once Google Fonts stopped holding up `load`, they ran before
  hydration and failed every time (bisected with worktrees: green at v1.16.24). They poll now.
- **The `home` e2e found an older defect.** The dev server's SPA fallback served the root
  page at a deeper URL, so its relative script links 404'd. With `home` set, readers saw the
  home doc. My first fix, a `<base>` tag, sent in-page `#` links to the home page, and the
  review caught it. The fix now rewrites relative URLs and checks the pre-render's `data-doc`.
- **The review (pre-minor, full) was GO_WITH_FOLLOWUPS.** Its three confirmed minors were
  fixed before the tag, each with a test that fails without it: the `<base>` regression; two
  saves of one file at once recording the wrong content against a commit; and a commit into a
  repo mid-rebase. The deferrals are on board #3373.
- **The Playwright popup stall is now filed** as microsoft/playwright#43496. A 40-line
  script reproduces it: Chromium only, any route on the opener.
- **Approval landed after the 60-minute window** a third time running; the verify-only run
  was 39021382154.
- **Lanes:** unit 1916; Playwright 821 passed and 31 skipped; consumer 58; haltija 87 over
  20 pages.

## 1.16.26 (2026-10-18)

- **A feature found two older holes.** Designing a domain-wide key cookie showed that tunnel writes leaned on `SameSite=Lax`, and "site" is the registrable domain: any `*.tosijs.net` page could POST into a workspace with its session (since 1.9.0). The same pass found a read-only share session could attach the haltija bridge (since 1.15.0). Both fixed, with affected versions named. When a credential's scope widens, re-read every gate it reaches.
- **The maintainer's mid-turn steer shaped the design.** They wanted the root list to hand out links that just work. That became a key cookie each workspace trades for a session on page load, which also covers bookmarks and reloads after a restart. Caddy can compare a fixed value but cannot sign one, so the cookie holds the raw key: long keys only, rotation documented.
- **The review's catches:** the edit key opened less than the view key on `globalKeys: 'view'`; a docstring claimed sessions were re-checked against the key (false, so the rotation advice overstated itself); a `//` path made the post-redemption redirect protocol-relative (link redemption had it too). All fixed with tests that fail without them.
- **Box-side work tested off the box:** the Caddy template ran under a scratchpad Caddy 2.11.7 with curl, and `build-index.sh` ran against a fake `/srv/preview` plus a Playwright check of its script. The real box (Debian Caddy 2.6) and the full round trip are untested until the maintainer's next `tosijs-caddy-install --go` (board #3377).
- **A test that would start a shared haltija was refused.** The bridge gate became a pure function (`haltijaBridgeAdmission`) and is unit-tested instead.
- **Lanes:** unit 1934; Playwright 826 passed, 41 skipped; consumer 58; haltija 87 over 20 pages. Approval came inside the window, so the publish run's own verify passed.

## 1.16.27 (2026-10-18)

- **The first real install found what off-box testing could not.** 1.16.26's box steps installed a Caddyfile Caddy could not read (`umask 077`, root-only, since 1.10.0): the reload failed, the file stayed on disk, and the bin said "Nothing was installed". A restart would have taken every site down. The scratchpad Caddy ran as the same user that wrote the file, so it could never see this. Test a deploy tool against a box where the service runs as its own user.
- **The first fix had a hole the review caught.** Rolling back on a failed reload restored the broken root-only file whenever Caddy was stopped, which is exactly the state the bug leaves a box in. A 644 fallback would have exposed both keys. Both came from guessing who Caddy runs as; the fix asks systemd (`Group=`, else `User=`'s group), and every branch is a test with a mutant that fails it.
- **The prefix-matched cookie gate dated from 1.9.0.** It still needed the whole key. Found by curling a wrong cookie at the live box; `git log -S` set the affected range (the CHANGELOG first guessed 1.10.0).
- **A running `bun start` faked a red unit lane twice:** it rebuilt `dist/` while the installer tests imported from it (every test failed in ~10ms). Stop the dev server before running lanes, as CLAUDE.md already says for git surgery.
- **Exporting the keys in `~/.zshenv` leaked into the fake-ssh tests,** which filled in values preview.env left out. They now scrub `PREVIEW_*`.
- **Lanes:** unit 1942; Playwright 826 passed, 41 skipped; consumer 58; haltija 87 over 20 pages. Publish run 39147334158 green including verify; the published dist and installer are identical to the tag.

## 1.16.28 (2026-10-20)

- **The design came from the maintainer, not the first cut.** I proposed printing the permanent edit key in the tunnel banner. The maintainer asked for short-lived single-use links that leave a durable cookie instead. The key now never appears in a URL, a terminal or a log.
- **The re-review caught two regressions the first cut introduced.** Plain `--link` had silently become a single-use global grant, changing its documented meaning; global links are now opt-in with `--global`. `/__devlink` lacked the cross-site check `/__build` has, so any page in the browser could mint grants; it now refuses cross-site requests and caps outstanding grants at 32.
- **Found while testing on the box:** Caddy's access log had recorded `?t=` keys and tokens since 1.9.0. The template now redacts them; the box's logs were scrubbed by hand.
- **Approval came after the 60-minute wait,** so the run ended with verify skipped. `verify_only` run 39453492098 was green, and the published dist is identical to the tag.
- **Lanes:** unit 1963; Playwright 831 passed, 51 skipped; consumer 58; haltija 87 over 20 pages.

## 1.16.29 (2026-10-20)

- **Two adopter reports from tosijs-3d-ensemble, fixed same day.** The test widget (fixed over page content) took a full-page component's clicks 3 runs in 4; nine dangling wikilinks had been live 404s since their 0.3 with no build warning. Both were invisible to our lanes because this corpus uses no wikilinks and no full-page component sits under the widget.
- **The review (v2 skill, always-on/fast for an additive patch) caught one real catch:** under `strict`, a wikilink to a static page now fails the build though the link works. Documented rather than exempted; the exemption is board #3435.
- **One owner per rule, again:** the new `wikilinkKey` was a fifth copy of `slugify`. Folded into `routing.ts` with render.ts's copy; book-html and epub-volumes still carry copies (#3435).
- **The publish watch exited early** (`gh run watch` returned while the stage job sat at approval); an until-loop on `status` is the reliable wait.
- **Lanes:** unit 1968; Playwright 834 passed, 51 skipped; consumer 58; haltija 87 over 20 pages. Publish run 39457705677 green including verify; published dist identical to the tag.

## 1.16.30 (2026-10-20)

- **The maintainer's complaint, not a bug report:** "everything reset on a given dev server restart, which might be triggered by a simple change to an example." `bun --watch` restarts on any of 73 imported files, and save-to-source writes one, so a save restarted the server it had just saved through. A reload already recovered; a page left open did not. The fix is renewing the session in place from the key cookie, for same-origin requests only.
- **The review (pre-minor/full, auth surface) caught one real finding:** the haltija bridge's websocket upgrade bypassed renewal, so the agent bridge stayed dead after a restart. Fixed before tagging (`upgraderSettingCookie`); unit-tested only, because an e2e would start a channel on the shared port 8701.
- **What the review surfaced for the owner:** renewal means a key holder's access is bounded by the 30-day key cookie, not the 24h session. The owner's ruling on approval: the 30-day key is fine as long as the token that delivers it expires quickly (the edit `--global` link: single-use, 5 minutes). Plain `--link` sessions still die on restart (board #3416).
- **One unexplained Playwright run:** 833 passed, 2 failed, exit 1, and a re-run overwrote the report before the failing tests were read. Four later runs were clean (835 passed). An ensemble Playwright run was on the machine at the time; that is a candidate, not a cause. Read `playwright-report` BEFORE re-running.
- **A review agent saw 25 unit failures** from a concurrent `dist/` rebuild; alone, 1970 pass. Agents running lanes in parallel with a build is the same race as a live `bun start`.
- **Lanes:** unit 1970; Playwright 835 passed, 53 skipped; haltija 87 over 20 pages; consumer 58. Approval landed after the 60-minute wait, so verify ran as `verify_only` (run 39483970420), green; published dist identical to the tag.

## 1.16.31 (2026-10-21)

- **Two maintainer-driven threads in one release:** notification stacking (iterated live over the tunnel, five rounds against the maintainer's eyes and one diagram) and per-device edit passes (#3416). The maintainer caught every layout misreading in minutes; no lane would have, because each version was internally consistent. Showing a screenshot after every change was what made the loop fast.
- **The review (pre-minor/full, auth) caught a real BLOCKER:** a revoked device still holds the shared view key, its view session was tagged with the revoked device, and the next request ended it: an endless 302 loop. The e2e test sent a revoked pass alone, never with the view cookie every real device carries. Test the credential set a real browser holds, not the one the feature is about.
- **The review also caught the upgrade gap (M1):** the edit key's raw value sat in cookies and URLs through 1.16.30 and now signs passes, so rotation is a required upgrade step. Its suggested fix (derive the signing key) was declined: a holder of the old key can run the same derivation.
- **Auth work in a separate worktree** kept half-wired code from restarting the maintainer's dev server mid-session; the first attempt in the main checkout locked them out for a few minutes. Do security changes to a running dev server's import graph in a worktree.
- **Lanes:** unit 1986; Playwright 856 passed, 59 skipped; haltija 87 over 20 pages; consumer 58, all re-run after the review fixes. Publish run 39595000398 green including verify; published dist identical to the tag.

## 1.16.32 (2026-10-25)

- **The gate caught:** the dependency-audit gate failed the build on happy-dom
  GHSA-834v-8h66-3h79, which has no fixed 20.x. The maintainer ruled that a test- and
  build-only optional peer may cross a major in a patch ("it's dev only and tests only"); the
  peer is now `^21.0.4`. The ePub, the one shipped path through happy-dom, was rebuilt and
  diffed against the previous build: only the pages that changed differed.
- **The review caught:** a `<tosi-palette>` shortcut with an unknown modifier (`hyper+k`)
  bound the bare key, so plain typing opened the palette; a keydown with no `key` threw.
  Both are fixed with tests that fail with the fix reverted.
- **Recurrence:** `release-check` missed seven CHANGELOG bullets on its first run, six from
  the feature commits and one (`searchShortcut`) from a review fix. It was green before the
  push both times, so the pattern is now caught at the gate rather than at tag time.
- **Process slip:** a `git add -A` swept the review report into the happy-dom commit, so the
  last commit before the tag carried a `[change]` bullet rather than `[note]` only. The gate
  was green; the rule exists to stop the loop, and it did not loop here, but it was not followed.
- **Publish:** approval landed after the workflow's 60-minute wait, so the first run ended
  "verification owed"; `verify_only` then went green. The published `dist/` is identical to
  the tagged tree.
- **Flakes under load (avg ~128):** two Playwright failures that passed 120/120 on re-run,
  recorded on #3484 rather than dismissed.

## 1.16.33 (2026-10-25)

- **Where it came from:** the maintainer needed a new dev link on a Quest 3, where letters,
  digits and `=` are on different keyboards. Short links (#3504) and the box on the box's page
  came out of that, and so did #3505: testing on the headset showed a mistyped code was
  reported as "has been used", which sent the reader off to ask for a fresh link.
- **The review caught:** the box's own page (F1) still answered a typo with "ask for a fresh
  one" after #3505 had fixed the workspace's page. Two pages for one job, and the fix landed on
  only one of them. Fixed before the tag, with a test that fails if it is reverted.
- **Process slip:** the #3505 auth edits were first made in main while the maintainer's dev
  server was running. They were moved to a worktree before that server rebuilt, and main was
  reverted. In that worktree, `rm -rf tls` removed tracked files, which were restored from git.
- **Not yet live:** the box still serves the gate page from before the review, because a
  Caddyfile change needs `tosijs-caddy-install --go`, which is a separate step after publishing.
  The F1 wording reaches the box only when that runs.
- **Publish:** approval came inside the 60-minute window, so the first run went green. The
  published `dist/` is identical to the tagged tree.

## 1.16.34 (2026-10-26)

- **Where it came from:** virta's board splash froze on the maintainer's iPhone (#3507 → #3508).
  `spinN` icons were rotated with `el.animate()` on the `<svg>`; WebKit runs an SVG transform
  animation on the main thread, so a loader stood still exactly while the page worked.
- **Measured before building:** a document-level `@keyframes` does not reach a shadow root in
  Chromium or Firefox (WebKit allows it), which decided where the styles live.
- **The review caught:** a major the first cut introduced. The new wrapper stretched in a tall
  flex container and the icon orbited. It also caught the per-icon `<style>` leaking CSS into
  `textContent`. Both were fixed before the tag; the wobble test was checked to fail with the
  fix reverted. The first version of that test used a `<button>`, which centres its content
  and so never stretched: it passed against the bug.
- **A flaky check, caught by repeating it:** sampling the rotation angle off the wall clock
  failed 3 of 4 runs in WebKit while the animation itself was correct (progress 0.242 at
  242 ms). The test now reads a paused quarter turn.
- **Publish:** approval inside the window; first run green. Published `dist/` identical to the
  tagged tree. The box's Caddyfile reinstall for 1.16.33's gate page was run by the maintainer
  (the classifier refused it twice); verified live afterwards.

## 1.16.35 (2026-10-26)

- **What it was:** the open board items from 1.16.32 and 1.16.33 (#3502, #3506, #3484) and the
  remainder of #3416, where a plain tunnel link now survives a restart for 24 hours through a
  signed pass. Three of the work streams were done in parallel by agents in worktrees and merged.
- **The review caught:** a broken signing secret (permissions loosened, unreadable) made every
  tunnel request fail and spent a redeemed link on an error page; and on a filesystem without
  permissions (WSL on a Windows drive, FAT) the server would have refused every start after the
  first link. Both now turn passes off with one warning. The new e2e was checked to fail with
  the fix reverted.
- **Process cost:** the agents' worktrees under `.claude/worktrees` made `format-check` scan
  their trees; they are removed after merging now.
- **One flake on the final run:** WebKit `/via-tag/` in `examples-show-something`; 4 of 4 on
  repeat, recorded in the review.
- **Publish:** approval came after the 60-minute window, so the stage run skipped verify and a
  `verify_only` run was needed. Published `dist/` identical to the tagged tree.

## 1.16.36 (2026-10-26)

- **What it was:** the site `aliases` option (#3513), so virta can serve its README at `/readme/`
  as well as the root without a host rewrite that 404'd every asset one level down.
- **The review caught:** a case-variant alias (`Guide`) replacing a page's own folder on a
  case-insensitive filesystem, so a crawler at `/guide/` got another page; relative body refs
  (a README's `img/logo.png`) 404ing under the alias; dotted and static-folder collisions. All
  fixed with tests before tagging; the e2e was checked to fail with the client half removed.
- **The guard earned its keep immediately:** while making the showcase screenshot, a rerun into
  an uncleared scratch folder failed with the "site already has /about/" error rather than
  writing into it.
- **Publish:** approval again came after the 60-minute window; the `verify_only` run passed, and
  published `dist/` is identical to the tagged tree. Second release in a row needing it, so the
  window is shorter than the maintainer's approval loop, not an accident.

## 1.16.37 (2026-10-27)

- **What it was:** three fixes found by the maintainer looking at the doc site on a phone through
  the tunnel (#3515): Safari stalled the background test run at "Running 0", the tunnel started
  with tests off, and a pass blanked the header's test widget.
- **A long-standing skip was the bug.** `doc-tests.pw.ts` had skipped WebKit since the gate was
  set up, recorded as "its iframe runner never signals". The cause was WebKit not giving an
  off-screen frame any animation frames; moving the frame into the viewport (clipped) fixed it, and
  the WebKit doc tier passes. A skip whose reason is "the engine is quirky" was hiding a reader-facing
  defect for every Safari developer on localhost too.
- **The review caught:** the dev-server mark injected at the end of `<body>` arrived after a classic
  iife script had read the default, so adopters without `bundleEntry` would have got none of the
  tunnel behaviour. This repo's module bundle masked it, as with every packaging defect the consumer
  lane exists for. Fixed with `injectFirst` before tagging.
- **Process:** the badge took four iterations against the maintainer's eye ("faded green on pink",
  then "a CSS filter"); a screenshot early would have saved two of them.
- **Publish:** approved inside the 60-minute window for once; the workflow's own verify passed and
  the published `dist/` is identical to the tagged tree.

## 1.16.38 (2026-10-27)

- **What it was:** the ePub bound no local images (#3519), so every figure in a 732-figure book
  was broken in every reader. Images are now copied into the book, listed once in the manifest, and
  an unbindable one fails a `strict` build (the maintainer's call).
- **Provenance:** the first commit came from the downstream book project's agent before it had
  adopted the coding practices. Its message has no blank line after the subject, so its `[fix]`
  bullet sat in the subject and `release-check` could not see it. The gate's miss is structural: it
  trusts commit-body layout it does not check.
- **The review caught:** the first cut matched `<img>` with a regex that missed entity-encoded,
  unquoted and `srcset` sources, and could match `src=` inside another attribute. It also missed
  relative srcs and left `.epub-build/` behind on a strict failure. All were fixed before tagging.
- **The gate missed:** the ePub was not accessible either (no a11y metadata, empty alt everywhere).
  The same downstream project filed that within hours (#3520–#3522), along with the theme asks (#3525,
  #3526). A real adopter with a real book exercises the ePub path harder than this repo's corpus,
  which has no images at all.
- **Publish:** approved inside the window; the workflow verified, and the published `dist/` is
  identical to the tagged tree.

## 1.16.39 (2026-10-29)

- **Shipped:** the doc-site frame passes the WCAG 2.2 AA rules an adopter's axe scan failed (#3520),
  `devServer()` builds on start (#3524), and tables have a bottom margin (#3553). All three were
  filed by downstream projects.
- **What worked:** axe-core in the Playwright lane is now a gate on the frame. It caught a fault of
  1.16.40's on its first run: a 75%-opacity ⌘K hint measured 3.39:1. A checklist would not have.
- **The review caught:** two medium faults in the nav rework, both in states the happy path never
  reaches: a slow or failed bundle left closed sections with dead toggles, and an embedded
  `createDocBrowser` got no section styles. It also caught a unit test that passed on the old
  colour because `contrastRatio` ignored alpha.
- **Publish:** the workflow ran 63 minutes end to end and passed; the published `dist/` is identical
  to the tagged tree.

## 1.16.40 (2026-10-29)

- **Shipped:** an example with no script constructs no function, so pure-HTML and `run`-dialect
  examples work under a CSP without `unsafe-eval` (#245); the search hint is configurable
  (`searchPlaceholder`, default "Search") and localized; the ⌘K outline is gone (#246).
- **The review caught:** localizing the hint by importing `localize.ts` added 8.7 kB to the
  palette, through `select.js`. Injecting a localizer cost 53 bytes.
- **The gate missed, and CI caught:** three build commits staged the build's deletions but not
  its new files, so the committed `docs/` had no `hydrate-*.js`. CI went red on `entry-url.test.ts`
  and was not checked until tagging, and GitHub Pages served the site without its hydrate bundle
  for the hours in between. Check CI on every push, not only the one before the tag, and stage
  the build's output with `git add -A docs dist`.
- **Publish:** approved inside the window; the workflow verified, and the published `dist/` is
  identical to the tagged tree. #245 and #246 got comments saying what shipped and what is left
  for 1.17.0; both stay open.

## 1.16.41 (2026-10-29)

- **Shipped:** written descriptions and fuller `<title>`s for 63 pages of ui.tosijs.net, `noindex`
  on three demo pages, and `llms.txt` leaving out `noindex` pages (#3566).
- **What worked:** writing the practice first (tosijs-coding-practices #3561), then applying it as
  one mapping, with a script that refused any description outside 70–155 characters.
- **The gate caught:** a Playwright test pinned the table page's old `<title>`, which showed the
  `headTitle` reaches client-side navigation too.
- **Process slip:** running the haltija, consumer and Playwright lanes in parallel failed two of
  them, because one build rewrote `dist/` while another was packing it. Run the lanes one at a
  time; the build lock said so plainly.
- **Publish:** approved inside the window; the workflow verified, and the published `dist/` is
  identical to the tagged tree.

## 1.17.0-beta.1 (2026-10-29)

- Cut mid-minor at the maintainer's request so Learn 3D could try the accessibility mode on its
  figures before the SEO work and #245/#246 land. No nine-lens review (betas skip it); all four
  lanes ran sequentially: unit 2154, Playwright 1005 (`E2E_PORT=8797`), haltija 88, consumer 66.
- The CHANGELOG's `## 1.17.0 (in progress)` heading was renamed to the beta version, because
  `release-check` looks up the section by exact version. The final will rename it back.
- Published as `beta`; `latest` stayed on 1.16.41. The published `dist` matches `git archive`
  of the tag exactly.
- What the gates did not cover: the mode's axe audit and the Ace check have never run in an
  adopter's project with those tools installed. Learn 3D is the first real test.

## 1.17.0-beta.2 – beta.4 (2026-10-31)

- Three betas in one day, all driven by adopters: Learn 3D filed six issues from its first run of
  the accessibility mode (#3575–#3577, #3584–#3586), tosijs-native two on its first build
  (#3600, #3601). Each beta ran all four lanes sequentially; beta.4: unit 2166, Playwright 1007
  (`E2E_PORT=8797`), haltija 88, consumer 66.
- `release-check` accumulates from the last STABLE tag, so each beta demands the earlier betas'
  bullets too. Fixed by keeping each earlier beta as a `### … (prerelease detail)` section under
  the new `##`, as the 1.9.0 betas did; the final consolidates them.
- Making the axe audit parallel (#3585) exposed that a fixed 300ms wait audited half-built pages
  under load. The settle rule that replaced it then exposed the localhost-only doc-test runner's
  frames on every page. The audit was non-deterministic before either change; nobody noticed
  because it ran one page at a time on an idle machine.
- Process slip: ESLint caught two bare `require()` calls after the lanes had run, and the first
  fix put an import inside the file's `/*#` doc comment (the first `import ` text in the file).
  Only the unit, format and consumer lanes were re-run after the fix.
- beta.2 was approved before beta.3 was ready; harmless, since each beta contains the last.
  beta.3 and beta.4 were approved together. All three workflow runs verified; beta.4's published
  `dist/` is identical to `git archive` of its tag.
- Open dependency: #3601's real fix reads `/# … #/` through tjs-lang's `findDocCommentSpans`,
  exported in tjs-lang d20e936 (#3604) but not yet in a published rc (rc.9 predates it). Until
  then the build names the files it could not read.

## 1.17.0-beta.5 – 1.17.0 (2026-11-02 – 2026-11-05)

- **The gate caught what the betas shipped:** the pre-minor review (14 agents, ~9 min) found an
  Enter-to-open regression in `<tosi-select>` (my own a11y restructure, beta.5), alt text that
  broke out of its attribute (exploitable through the beta.1 `altText` hook), and an mXSS round
  trip in beta.5's `sanitize` hook that a verifier exploited in three engines. All three passed
  every lane, including the a11y spec written for the same work. No lane tested keyboard
  activation, hostile hook output, or a parse-serialize-parse round trip. The betas were
  deprecated on npm for the two security fixes.
- **A test that passed without the fix:** the nested-list-roles test passed on the old code
  until the cell's list was rendered late, as a real component does; `dataCell` is a template,
  so the first version mutated the original rather than the stamped cells. Reverting each fix
  and re-running caught it. Do that for every fix-with-test, not only when asked.
- **The tool that needed the server stopped the server:** `bun run og` wrote cards into a watched
  static dir, and the dev server's rebuild-loop guard (correctly) shut it down mid-run. Twice
  more, the unit lane raced a dev server rebuilding `dist/` (36–40 false failures, clean on
  rerun). Both are tools sharing one tree with a long-lived watcher.
- **Late asks were cheap when taken one at a time:** a closed-source app's elastic columns, tosijs-3d's icon
  fix (smoked against their icon set: identical to their post-pass), and four GitHub issues
  landed between beta.5 and the final, each with a test; #244 (embed seam) was held back as a
  feature.
- `latest` = 1.17.0; publish run 42044110924 green; published `dist/` identical to the repo's.
  iife +4.3 kB gzip (+0.9%) over 1.16.41. Follow-ups #3859–#3870.

## 1.17.1 (2026-11-06) — the 1.17.0 review follow-ups

- **The slow unit lane was the OS, not our code:** the lane went 23.8s → 14.4s once caddy-install's
  tests stopped writing three fresh fake executables per test; macOS checks each new executable on
  its first run (~270ms). Measure where time goes before optimising anything.
- **A test that could not fail:** the nested-roles test passed on the old code because the cell was
  cloned from a template. Reverting each fix and re-running caught it, as at 1.17.0.
- **A user found what the tests did not:** elastic columns could not be dragged narrower. The
  drag test only dragged wider, and the fix (pin the dragged column and the elastic ones to its
  left) also deleted the bisection the old approach needed.
- **The gate warned on a test file:** release-check flagged `bin/caddy-install.test.ts` as a
  security-surface change in a patch; the bin itself was unchanged (diffed against v1.17.0).
- `latest` = 1.17.1; publish run 42268326503 green; published `dist/` identical to the repo's.
  iife unchanged (506.2 kB gzip). Next: the size work, starting with icons (the 1.4.1 per-icon
  modules are unused and stale).

## 1.17.2 (2026-11-08) — components carry only their own icons; affix centring

- **What surprised us:** "we made icons tree-shakeable" (1.4.1) was true of nothing that shipped
  in use. The per-icon modules existed, no component imported them, and they had drifted: 54 of
  313 stale and 6 missing. A measure of what a single component actually bundles found it, not
  a review.
- **Cost accepted, measured first:** keeping the whole set and the per-icon modules as two copies
  grew the iife 4.7 kB; building the set from the modules costs 1.8 kB. Each component imported
  alone ships about 20 kB less.
- **The maintainer found the bug, not a lane:** the affix's own doc example showed an off-centre
  caption. Every geometry test used content that filled its cell, which is the one case where
  the bug cannot show.
- **A flaky test hid behind a fixed wait:** the WebKit affix fallback test failed 6 of 6 at
  HEAD on one run and passed 3 of 3 on another; it waited 100ms for a ResizeObserver. It
  polls now. Bisecting against a stash is what showed it was not this release's change.
- **Measurement trap:** an ESM size measured without `--splitting` inlines dynamic imports, so
  the late-icon fallback made every slim component look like it still carried the whole set.

## 1.17.3 (2026-11-09) — `/slug` without the slash; a real 404; palette z-index

- **The report came from an agent, not a reader:** an onboarding agent's fetch tool did not
  follow the redirect from `/start` to `/start/` and read a "moved" stub. Every host this
  project deploys to can answer `/slug` directly once the build writes `slug.html`; Firebase
  needs `cleanUrls` (filed for virta, #3915).
- **A test that passed against the bug:** the first palette regression test passed with the
  old code. The bug needed a higher z-index somewhere on the page to show, and only the dev
  server has one (haltija's widget, 2147483647); Playwright's server runs without it, which is
  also why the first round of reproduction found nothing. The test now adds an overlay, and
  fails in all three engines without the fix.
- **Repro needed the user's exact sequence:** maximize, then Cmd-K, then dismiss. Toggling the
  class and opening search in other orders never showed it.
- **Publish:** approval came after the stage job finished, so `verify` was skipped in the
  publish run; the `verify_only` re-run (42698511152) went green. Dist identical to the repo.

## 1.17.4 (2026-11-10) — inline live-example views (#252); tabs scroll

- **Asked by a consumer, built to its evidence:** tjs-lang's book puts `{"view": "code"}` on
  nearly every fence; #252 named three changes in order of reader value, and all three shipped
  as asked. The maintainer ruled the toolbar move a patch (recorded in CLAUDE.md).
- **A test passed against a visible defect:** the tab-bar test checked controls were in the
  viewport; the × was inside the viewport but half outside the clipped code panel. Tightened to
  the panel's box, it failed, then passed once the tab names could shrink.
- **Fixed at the right level on the second pass:** the first fix was a live-example-only style;
  the maintainer asked for the behaviour itself, so `<tosi-tabs>` now scrolls its tab names and
  keeps `after-tabs` controls, for every consumer.
- **A transition masqueraded as a bug:** the tabs test read the underline mid-slide. It now
  reads the target position, and the underline moves without the slide while scrolling.
- **Publish:** approval landed within the stage job's wait, so `verify` ran in the main run.
  Dist identical to the tag.

## 1.17.5 (2026-11-10) — doc-site fonts, logo path, 404 as home page

- **A bug found by finishing a card, not by any gate:** removing the font `@import` (#3631)
  meant reading its URL, which read `&famiSpline+Sans+Mono`. The code font had never loaded on
  any doc site since v0.6.39. No test looked at what the URL asked for; one now parses it and
  asserts both families.
- **A test assumption surfaced by ordering:** two alias tests take the FIRST stylesheet link to
  be `doc-system.css`. Putting the fonts link first broke them; the site's own stylesheet goes
  first anyway, so the link moved rather than the tests.
- **One unreproduced unit failure:** a single `bun test src/doc-system` run failed once and
  passed six times after. The dev server was running and rebuilding; it was killed before the
  build and every later lane, all green.
- **Matched a sibling rather than inventing:** the 404 page follows tosijs-platform's
  service-compris (home page plus a note), at the maintainer's pointer.
- **Publish:** approval landed while the run waited, so verify ran in-run (42822292648). Dist
  identical to the tag.

## 1.17.6 (2026-11-10) — board fixes under the standing go-ahead

- **Eight board items, each with a test that fails without its fix,** plus weekly maintenance
  (deps, CI action pins, publish.yml re-copied from the template). Three were reported by
  sibling projects (tosijs-pattern, tosijs-product, tjs-lang), one by tosijs.
- **A test exposed a second bug:** writing a test for the Caddyfile's long-cache rule against
  the files the build emits (#2446) showed source maps never matched it.
- **Committed once on a red run:** a lane chained with `;` instead of `&&` let 4f1ca8770 land
  after a WebKit `goto` timeout. Rerun green, flake filed (#3996); every commit since chains
  the lanes with `&&`.
- **A UI change the maintainer asked for got undone:** the faded pass badge was originally their
  ask; it failed contrast, so it now goes grey without fading (#3642). Flagged in the report
  rather than decided silently.
- **Mistaken commit hashes on the board:** two comments cited guessed hashes; corrected with the
  real ones. Look hashes up, don't recall them.

## 1.17.7 (2026-11-10) — the dev server refuses a port it does not own

- **Found by the previous release's own run:** 1.17.6's first Playwright pass failed 338 tests
  because tjs-lang held 8797 and our server started beside it. The one true line was a warning
  in the WebServer log, followed by "Listening". The fix makes that warning the exit (#4000).
- **Cut at the maintainer's call as a patch;** Prettier 3 rides along (dev-only, no behaviour
  change in dist).
- **An overclaim corrected:** the Prettier 3 commit said dist was byte-identical; only the iife
  and index are. 14 ESM files gained redundant parentheses. Corrected on #1608.

## 1.17.8 (2026-11-11) — the splitter, Continue links, scroll per history entry

- **The maintainer's report did the testing a lane could not:** on the tunnel preview they saw
  the vertical splitter's line draw as a double strip. A 1px line centred with
  `translate(-50%)` lands on a half pixel, and engines antialias that differently. Every
  geometry assertion was green; only eyes on a real screen caught it.
- **The gate caught one of mine:** the first full Playwright run failed the #252 assertion that
  the preview touches the code, which the new splitter now sits between by design.
- **A false red from our own tooling:** a run failed because the 8787 dev server was rebuilding
  while the lane's server delegated its build to it. Stop the dev server before a lane, every
  time.
- **The approval wait expired** (60 minutes) with the version staged and unverified; the
  verify-only run after approval was green. Expect this when a release is cut while the
  maintainer is remote.

## 1.18.0 (2026-11-18) — theme data and `<tosi-theme-editor>` (#3914)

- **The gate caught a CSS injection:** the nine-lens review found that a theme value carrying a
  `}` could close the rule and write arbitrary CSS into every page. `isSafeCssValue` now guards
  the live sheet, and the build throws on an unsafe value rather than skipping it. A theme file
  is author input that reaches every reader, so it was treated as untrusted.
- **A build that failed was committed anyway:** a pipe masked `bun run build`'s exit code, and
  ece055b07 went in while a new picomatch high advisory (no fix available) was failing the
  audit gate. It was time-boxed with an expiry, but the advisory also had to be recorded in
  `package.json` `releaseDoctor.auditExemptions`, because release-doctor does not read the site
  config's `audit.allow`. Two lists for one decision will drift.
- **Doc tests fragile in dark mode:** three inline tests assumed the page starts in light mode
  and failed only for a reader (or a haltija window) in dark mode. The fix was to read the
  page's mode, not to force one. A lane that runs in one mode can't see this.
- **Ordinary growth tripped a tripwire:** the consumer tarball hit 3.54MB against a 3.5MB limit,
  with no regression behind it. The limit is now 4MB, and the rationale is recorded beside it.
  Barrel +12.4kB gzip and iife +15.8kB, both recorded in the CHANGELOG.
- **The approval wait expired again** (second release running): staged at 60 minutes,
  unverified until the verify-only run after approval, which was green. The published `dist/`
  diffs clean against the tag.

## 1.19.0 (2026-11-19) — test checklists (#4147, #4182), editor out of the root barrel (#4153)

- **The gate caught:** the security-focused review cleared a blocker, a major and the security
  minors before tagging. Among them: the store directory had to be private and could not be a
  planted symlink, `clear` had to remove only its own files, and agent-facing output had to
  escape control characters so a comment cannot forge lines.
- **The gate missed:** the feature's main use. A phone reader could not type a sentence into a
  comment field. It was found within minutes of the first real use over the tunnel, and fixed
  in 1.19.1.
- **Surprise:** a unit file failed to load, and I read past it because I tailed the summary
  line. Now I grep the pass and fail counts.

## 1.19.1 (2026-11-19) — the background test runner stops taking the reader's focus

- **Cause:** not the autosave, as it looked, but the background doc-test runner. Its hidden
  frame loads pages whose examples call `focus()`, and Safari lets a child frame take focus
  from the parent page. The runner now pauses while the reader is in a field they focused
  themselves (a trusted tap or key press), and re-runs a page it abandoned.
- **Why no lane saw it:** every Playwright spec turns the background runner off. The
  realistic-typing test added for 1.19.0 passed in all three engines against the bug. The
  regression test turns the runner ON, and failed in all three engines before the fix.
- **How it was found:** a temporary beacon probe to the dev server's `/__debug-sink`. One
  try on the phone named the culprit (`active: iframe` at focusout) after two rounds of
  guessing from desktop had not. Instrument the real device early.
- **The gate caught:** a flaky axe check. Since 1.18.0, `/live-theme/` had only a test-only
  example, whose preview is visible only while the CSS test's boxes are in it. The check now
  points at `/theme-editor/`.
- **Process:** the 60-minute staged-approval window lapsed once. Approving and then running
  `verify_only` recovered it, as designed.

## 1.19.2 (2026-11-20) — `tosijs-ui/checklist-client` for tosijs-3d (#4194)

- **What it was:** an adopter's ask, filed with its evidence on the day tosijs-3d extended the
  checklist to 3D scenes and VR. A DOM-free subpath. The id rule moved with it, so the adopter
  can drop its copy. Additive, so a patch.
- **The gate caught:** a Firefox-only flake in `hydration.pw.ts` (1 run in 8). The fixtures
  abort third-party fonts, and Firefox reports the abort as an error located on our page, so
  the third-party filter missed it. It reproduced on `--repeat-each=8`, where a single re-run
  had passed. Repeat before calling anything a flake.
- **New check:** `test-consumer` imports the new subpath under node, which is the no-DOM
  claim, tested where an adopter would hit it.

## 1.20.0 (2026-11-28) — the lean review's defects, three breaks, and the `xin*` countdown

- **The lean review was the better gate.** A whole-library read (eight area reviewers, one
  merge pass; `reviews/lean-plan-2026-11.md`) found 41 live defects, more than any release
  review here, and "line up the copies" found most of them. Eleven shipped in 1.20.0, each
  with a test that fails on the old code. The pre-release review then found two blockers and
  four majors, all in 1.20.0's own new code, none in the fixes for the old defects.
- **The deprecation wrapper was the riskiest new code.** Warning Proxies for the 33 `xin*`
  names broke two things no lane saw: subclassing an alias built the base element, and the
  library read its own `XinLocalized`, so a localized select warned in apps that never wrote
  the name. A warning that fires once per process makes an in-process test pass vacuously, so
  the guard runs in a child process.
- **A fix's own scanner missed a case.** Save to source moved from a regex to marked's lexer,
  and still split examples the page groups, because the page renders a footnote definition as
  nothing. It now asks the page's own renderer what renders nothing, instead of keeping a
  list.
- **Closed-set tests caught what review missed.** Scanning every site module for request-body
  reads found a `request.clone().json()` the capped-reads fix had missed, and scanning for raw
  `JSON.stringify` in a `<script>` found four more. Per-line scans would have missed the first,
  which split its chain across lines.
- **Proportionality:** the owner judged the tooltip and drop innerHTML fixes worth a
  CHANGELOG note, not an advisory; a draft GHSA was closed unpublished.
- **Lanes:** unit 2484; Playwright 1228 passed, 191 declared engine skips; haltija 99 over 27
  pages; consumer 76, including node refusing `tosijs-ui/doc-system/site/*`. CI green.

## 1.20.1 (2026-12-02) — two adopter fixes, a calendar-dependent check, an order-dependent test

- **Adopters diagnosed both fixes.** tosijs-native traced the missing checklist badge to the
  dev server injecting its flag after a classic-script iife (#4544), and tosijs-virta sent the
  test-setup fix with its report (#4542). No lane here could see either: this site loads a
  module bundle, and our own tests run tosijs 1.10.10. The new test builds an iife-path site;
  the dev dependency now matches what a fresh adopter install resolves (tosijs 1.10.13).
- **The first lane run reported green while Playwright was red.** The script piped each lane
  through `tail`, which hides the exit code. The failure was real: `<tosi-month>`'s borrowed
  days were 2.97:1, and the axe check followed the real calendar, so it only failed in a month
  that borrows days (green on 11-28, red on 12-02). The rerun checked each exit code; the
  check now pins a month.
- **Release CI failed on a test written for 1.20.0.** The alias warn-once test only passed
  while it was first to touch each alias, which held in macOS's name order and not on Linux's
  once a file was added. Fixed with a child process; the unpublished tag was moved.
  `bun test --randomize` finds three more (#4594).
- **The audit gate caught two advisories published since 1.20.0** (cross-spawn critical, ws
  high), both in dev tooling; minimal caret overrides after checking publishers and the diff.
- **Lanes:** unit 2520; haltija 99 over 27 pages; Playwright 1229 passed, 193 declared skips;
  consumer 76. CI green on the moved tag; tarball `dist/` identical to the repo's.

## 1.20.2 (2026-12-04) — app theme presets, two fixes for tosijs-native, the tunnel

- **tosijs-native drove most of it.** It asked for the theme presets in an app (#4670) and found
  `<tosi-segmented>` ignoring the theme (#4683) and the play icon reading off-centre on phones
  (#4676). Our lanes could not see any of the three: the doc site bridges its own colour
  names onto `--tosi-*`, so a component that read only the doc names looked right here.
- **The tree-shaking test caught a spread.** Sharing the radii between the two presets as
  `...RADII` kept Glass in a Material-only bundle, because a bundler must assume a spread
  can run a getter. The test bundles with the `bun build` CLI and reads the sourcemap; the
  values are now written out in each preset.
- **The approval wait lapsed and the run still ended green.** Staging passed, npm was still
  checking the package when the 60-minute wait ran out, and the run concluded `success` with
  `verify: skipped` and a warning. A green run is supposed to mean published and verified;
  here it meant neither. The `verify_only` run after approval passed. The workflow is the
  shared template, so a change belongs there.
- **Lanes:** unit 2549; haltija 100 over 28 pages; Playwright 1232 passed, 193 declared skips;
  consumer 77. Tarball `dist/` identical to the repo's (apart from the gitignored Spotlight
  marker).

## 1.20.3 (2026-12-04) — notifications for phones and themes, the theme's press, kept icon styles

- **tosijs-native drove it again, from real phones.** Notifications under the navigation bar and
  tab bar on a Galaxy A17 and an iPhone (#4718), no visible press feedback (#4739), an icon's
  style dropped (#4736, from longtime-listener), and the owner's screenshot of notifications
  unreadable in dark Glass. Our lanes could see none of it: Playwright runs desktop viewports
  with no safe area and no touch, and the doc site bridges `--text-color`, which an app's theme
  does not set.
- **A new test was too weak until it was run against the old build.** The late tab bar test
  passed on the old code, because the doc page's own z-indexes already sat above the bar; it
  bites only once the bar is above the highest z-index on the page. Every phone test was then
  confirmed to fail on the old build.
- **release-doctor caught what the four lanes cannot.** The first publish run failed before
  staging: a new Playwright test read `.opacity` off `false | { opacity }`, and no lane
  typechecks `tsconfig.tests.json`. release-doctor does, and it had not been run locally before
  `git tag`. 1.20.3 was unpublished, so the tag moved to the fix. Run release-doctor locally
  before tagging, not only in the workflow.
- **`release-check` refuses once the version is tagged**, even with `--version`, so re-gating a
  moved tag takes `--since=<previous tag>`. A `;` where `&&` belonged let the tag move run
  before that exit code was read; the gate passed when run over the range, but the chain should
  have stopped.
- **`release-check` warned about `[change]` in a patch**: seven visual changes (the
  notification card, its colours, Dismiss all, the press). Shipped as a patch under the
  cosmetic rulings, with the Changed section saying what moved. Published and verified in one
  run; the tarball's `dist/` is identical to the repo's.

## 1.20.4 (2026-12-06) — the build stops overwriting a hand-written `llms.txt`

- **A one-fix patch from an adopter's report (#4791, tosijs-platform).** With `outputDir` left at
  `docs/`, every build replaced a hand-written root `llms.txt`; #154's warning fired only for a
  moved `outputDir`, so the default case was silent. The consumer smoke test now builds a project
  on the default with a hand-written `llms.txt` and checks it survives: no lane had ever built a
  site that owned that file.
- **The ownership rule needed a migration path.** Files generated before the marker line carry no
  marker, so "carries the marker" alone would have frozen every existing site's generated index.
  The rule also accepts a file identical to what the last build served, which moved this repo's
  own `llms.txt` over on its first build.
- **Last release's lesson held.** release-doctor ran locally before `git tag` and passed (0
  failed, the same three known warnings), and release-check ran after the release commit. The
  first publish run went through.
- **The approval wait lapsed unannounced.** The watcher waited for the stage job to finish, but
  that job holds the 60-minute approval wait, so the owner was told only after it lapsed. Watch
  for the "Wait for approval" step to start. Approved afterwards; the `verify_only` run passed,
  and the tarball's `dist/` and `llms.txt` are identical to the repo's.

## 1.20.5 (2026-12-06) — `<tosi-otp>`, menus that take focus and follow the theme, checklists that keep answers

- **A new component went out in a patch, at the owner's request** (`<tosi-otp>`, #4831, asked for
  by textreceipts). It is purely additive, but by this file's rule a feature rollout earns a
  minor; flagged to the owner rather than decided silently. #4831 stays open: its "done when"
  needs a person on an iPhone (SMS and Mail QuickType), Android Chrome and the native shells,
  which no lane here can stand in for.
- **WebKit decided two of the OTP's design points.** `maxlength` made WebKit truncate
  `beforeinput` data to the room left, so overtyping a full code inserted nothing; it was removed,
  with the reason in the source. WebKit's focus timer also reset a tapped box's selection, so the
  selection is re-applied in a timeout. Both surfaced only because the Playwright spec runs in
  three engines; Chromium passed both from the start.
- **A commit landed with a failing test.** a882a57d3 broke the root-barrel byte ceiling (+3.0kB
  for the new component), and the check that should have caught it ended in `grep`, which hid the
  test's exit code. The next commit raised the ceiling 110kB → 115kB with the measurement recorded.
  Pipe a test only under `set -o pipefail`.
- **A menu test passed on the old code until it was made specific.** The first select test checked
  the button's text, which was the chosen option's text either way; it now asserts the selected
  option itself has focus, and fails without the fix.
- **The approval wait lapsed again**, though this time the owner was told when the "Wait for
  approval" step started (with the staged time misstated by about ten minutes). Approved
  afterwards; the `verify_only` run passed, and the tarball's `dist/`, `llms.txt` and checklist bin
  are identical to the repo's.

## 1.20.6 (2026-12-06) — localization: layers, missing-string warnings, a DOM-free core, a corrected table

- **The release grew from one table fix into a localization feature set**, driven by cards from
  an adopter localizing 356 rows into 10 languages (#4900–#4904, #4909) and by the owner's
  design calls, each recorded on its card: a callback instead of a coverage report (#4901);
  layers named and ordered by the app, with the app's table having the final word, and no new
  languages (#4907); a default warning for strings with no row unless they have no letters.
  Shipped as a patch: all additive except the new console warning, which fits the 1.16.2 rule
  (the only thing an adopter has to change is turning off something new), and the notes say so.
- **Turning the default warning on found our own doc site warning about 70 times per page load.**
  The nav sends every page title through `localize`, and 12 of the library's interface strings
  were missing from the doc table. A probe loaded all 83 doc pages before and after;
  `localizeOptional`, `<tosi-localized optional>` and 12 translated rows brought it to zero.
  A new default warning has to be run against our own site before it ships.
- **Global state made two tests lie about order.** A table loaded by one test file stayed loaded
  for the files after it, so 25 warnings appeared in unrelated files (the two files that load a
  table now unload it). A test asserting everything a global handler heard failed in the full
  suite because a palette left by another file re-rendered during its `await`; it now checks only
  the strings it asks for. `bun test --randomize` still fails three older tests (#4594).
- **Every new rule was mutation-checked**: each test fails with its rule removed. One rule (an
  annotated key whose base row exists counts as untranslated, not unknown) had no failing test
  until that check, and got one.
- **The publish went through in one run.** All four lanes passed first time, release-check flagged
  the `[change]` bullets in a patch (expected and justified above), and release-doctor reported 0
  failures. The owner was told when the "Wait for approval" step started (18:24 UTC) and approved
  inside the window; the run's verify job passed, and the published `dist/` is identical to the
  repo's.

## 1.20.7 (2026-12-08) — the test checklist fits an iPhone

- **One bug, reported by the owner from a phone** (#5010): the checklist panel was sized by
  `100vh`, which Mobile Safari measures with its toolbars hidden, so its last item sat under the
  bottom toolbar; dragging it up to reach that item took the title bar off the top, and nothing
  bounded a `<tosi-float>` drag. Fixed in the panel, not in `<tosi-float>`: `100svh` less the
  bottom safe area, `overscroll-behavior: contain` on the list, and a clamp after each drag that
  keeps the title bar and × on screen and refits the height below the new top.
- **The gate can't see the half that mattered most.** No desktop engine has Mobile Safari's
  toolbars, so `svh` equals `vh` in every lane. The new Playwright tests hold the drags (without
  the fix the title bar ends at y = -43, and without the refit the panel's bottom is at 958 on a
  664px screen); the sizing was checked by the owner on an iPhone over the tunnel, through a
  checklist posted for it: 7 of 7, including the keyboard and landscape, which the fix didn't
  target. The checklist checked its own fix.
- **A panel test needs no store.** Routing `GET /__checklist` in the page lets every engine run
  the phone-sized tests beside the one-engine round trip that owns the real store.
- **The lane wrapper exited 1 after "ALL GATES EXITED 0"**: its summary assigned `status`, which
  is read-only in zsh. It failed in the safe direction and the lanes' own logs were right, but a
  wrapper's exit code is part of the gate. Name it `rc`.
- **The publish went through in one run.** Staged at 19:43 UTC, the owner told at the step start,
  approved inside the window; the verify job passed at 19:59 and the published `dist/` is
  identical to the repo's.

## 1.20.8 (2026-12-13) — two languages on one screen, dialogs that name their buttons, QR codes and barcodes

- **Four downstream cards from an invoicing app in one patch**, the owner's ruling since
  it is additive (the one behaviour change, an existing `lang` below `<html>` now scoping what is
  localized inside it, leads the notes). Owner's calls: `lang` as the scoping attribute (standard
  HTML for exactly this); an encoder of our own for QR, once reading that app's source showed its
  QR came from qrcode-generator although the card said it drew its own; branding added mid-way.
- **A test passed while testing almost nothing.** The QR differential test's capacity helper
  returned 0 for every version above 1, so most versions were never drawn; it was caught only
  because 160 combinations finished in 320ms. It now asserts all 160 are drawn. A test that runs
  suspiciously fast deserves the same look as one that fails.
- **A second reader found what the first forgave.** jsQR read everything; ZXing misread a branded
  code that the unbounded version step-up had pushed from version 21 to 40, and one version-2 code
  with the mask our scoring chose. The step-up is now capped at four versions. Measured on 84
  codes at 4 scales, ZXing misread 24 with our masks, 26 with the ISO reference's and 43 with
  qrcode-generator's: the library's fifteen years don't extend to mask choice.
- **Real phones settled the rest:** the owner scanned 8 of 9 checklist items over the tunnel; the
  ninth (the bank barcode) was accepted on that app's testing once our bars proved identical to its
  encoder's on all 18 guide invoices.
- **Two process slips.** A mutation was "restored" with `git checkout` on an untracked file, which
  restores nothing, and `|| true` hid it; a grep caught it, and the file came back from a saved
  copy. A doc edit inside the release commit made release-doctor's artifact-freshness warn,
  because the build stamps (`version.json`, the page's `lastmod`) name the commit: land doc edits
  before the release commit.
- **The publish went through in one run.** Staged at 18:48 UTC, the owner told at the step start
  and approving in the window; the verify job passed at 19:04 and the published `dist/` is
  identical to the repo's.

## 1.20.9 (2026-12-14) — dialog text under theme presets, and the iife from <head>

- **One downstream bug, two found behind it.** That app's #5334 (a dialog's text `#222` on a
  preset's dark surface, its background chained and its text not) needed a page without the doc
  site's own `--text-color`, which hid it. On that bare page the iife, loaded from `<head>`,
  threw: `<tosi-babylon-3d>` drew an icon at import, and colouring it needs `<body>`. With that
  fixed the page hung: the localization observer waited for `<body>` by re-queuing a microtask,
  which never yields to the parser. Both had shipped for months; nothing loaded the bundle from
  `<head>`. tests/iife-head.pw.ts does now.
- **The second bug was hidden by the first.** The hang only appeared once the throw was gone,
  because the throw stopped the bundle before the observer ran. A fix that lets more code run can
  expose the next bug: re-run the whole scenario after each fix, not just the assertion.
- **The test reads contrast, not colours.** tests/dialog-theme.pw.ts paints the computed colours
  on a canvas (they can be `color(srgb …)` or `oklab(…)`), composites Glass's translucent surface
  over the page, and asks for 4.5:1; before the fix it read 1.25:1 and 1.14:1.
- **The approval landed after the 60-minute window**, so the run ended green with verify skipped;
  `verify_only=true` passed afterwards, and the published `dist/` is identical to the repo's.
  Release-doctor's artifact-freshness warning from 1.20.8 didn't recur: no doc edits rode in the
  release commit.

## 1.20.10 (2026-12-17) — the outside review's fixes: dev-server boundaries, the bins' arguments, components

- **CI was red for three pushes and nobody looked.** A test written for #5406 passed a 300 KB
  script to `bun -e`; Linux limits one argument to 128 KB, so the spawn failed with E2BIG on CI
  while every local lane (macOS) passed. It surfaced only when the publish run's release-doctor
  ran `bun test` on Linux and failed before staging. Fixed in the test (ce4ddee52), the unpublished
  tag moved to it, and the second run published. Watch main's CI after every push; the local
  lanes can't see a Linux-only failure.
- **The outside review's commits needed a second pass.** 3329f4d36 left #5396 (one build-run
  module still writable), #5400 (stray positionals) and #5406 (the reachability walk) incomplete;
  the branch commit for #5402 still ran an abandoned Delete in Firefox, where a pressed button
  keeps the mouse. Each was found by checking the card's done-when, and each fix got a browser or
  unit test that fails with the fix reverted.
- **Mutation-checking caught my own wrong claim.** I'd said the audit runner could deadlock on a
  full pipe; the mutation passed, a 40 MB probe showed Bun drains a child's pipes, and the claim
  was retracted before it shipped.
- **release-check flagged 12 of 27 annotations as unwritten** although each card number was in
  the section: only `closes #n` counts as a reference, otherwise a three-word run must survive.
  Twelve sentences were reworded to satisfy it (raised on #5429).
- **One Firefox race (1 in 1551)** in hash-state.pw.ts: `goBack()` resolved before the hash moved.
  Fixed in the test (630/630 over 30 repeats). Approval landed inside the window this time:
  published and verified in one run, `dist/` identical to the tag.

## 1.20.11 (2026-12-21) — the outside review's second half, the owner's phone findings, theme variables for tosijs-native

- **The checklist found three defects the lanes never could, and failed two of my fixes.** On an
  iPhone the owner 👎'd the stacked selects (an empty icon slot still took a gap; icons led at
  8px where text leads at 16px; the editable one's icon and caret took the field's colour) and the
  phone header (every control shrank to share an over-committed bar). Both were pre-existing:
  1.20.10's deployed page measures the same. The first fix of each failed again on the follow-up
  list (the text-only select still looked indented; the test chip, without its word, took its
  count's height). Each 👎 became a spec that fails on the code before it.
- **Phone layout bugs need phone widths and real taps in the spec.** Playwright's default
  viewport is wide and turns page tests off; the header spec measures at 440, 375 and 320px with
  the widget forced into its running state, which is the only way it sees the chip at all.
- **A spec run against my long-lived dev server failed where the lane passed.** nav-search's
  "refused navigation" failed in all three engines on 8787 (haltija overlay, the posted
  checklist) with and without my change, and passed in the full lane's own server: a scratch
  config pointing Playwright at a running server is fine for iterating, never for a verdict.
- **release-doctor caught a missing Breaking marker.** The Security entries make the debug sink
  and the deploy and tunnel bins refuse what they used to accept; the headline said "refuse a
  little more" without marking it. Added a [note]-only commit after the release commit (the
  CHANGELOG isn't in the doc corpus, so the build output didn't move).
- **#5667 was a documentation claim the code never kept.** "Override at any level" was false for
  select, tabs and table: a declaration on the element beats `:root`. Now a CLAUDE.md rule
  (varDefault, never declare on `:host`) with a spec pattern; `<tosi-icon>` still does it (#5673).
- **First release on the shared publish workflow (#2557):** approved in the window, published and
  verified in one run, `dist/` identical to the tag. Its "Tarball matches the attested build" step
  skips by design here: the repo commits no `release-attestation.json`.

## 1.21.0 (2026-12-24) — the `xin*` names go, crud looks after its edits, the review of everything since 1.20.0

- **The version was the owner's question, and the right one.** Written up as 1.20.12, it broke crud's
  save rule and followed a dozen patches that had each added features. It became the minor, with the
  full review over everything since 1.20.0 instead of over the last patch.
- **The review found five majors and no blocker**, among them a theme value that escaped
  `isSafeCssValue` (which 1.20.10 had said was closed) and a Bun macro in browser-written source.
  Each fix got a test that fails on the old code.
- **The first trial publish failed on a test that only passed in company:** caption-icon.test.ts
  counted icons another file had loaded. The new workflow's `dry_run` caught it before the tag. All
  189 unit test files were then run alone: it was the only one.
- **What the review and every lane missed:** a screen reader pass on the day of the release found that
  `<tosi-rating>` rates itself 3 when you Tab past it, that Chrome named every table header "Column
  Options", and that `<tosi-segmented>` was plain text. axe passed all three. Now
  `tests/screen-reader.pw.ts` reads Chrome's own accessibility tree (1.21.1).
- Published and verified in one run, `dist/` identical to the tag.

## 1.21.1 (2026-12-27) — what a screen reader hears, control by control, and a security fix

- **A patch that grew by looking.** It started as a pass with a screen reader's own view of every
  control. On the way it found that sanitized HTML could still run a script, through the library's
  own `data-tosi-localized`. The fix stayed off the board and GitHub until npm had it.
- **The owner's checklist caught what every lane passed.** A rating in a `<tosi-field>` drew no
  stars, and an `editable` select's filtered options couldn't be reached with the arrow keys. Both
  were in 1.21.0 too, in all three browsers. The second was a remark on an item marked as passed:
  read the notes on the passes.
- **"Ready for approval" meant only "staged".** GitHub's npm credential may not ask whether npm has
  finished validating, so the run said "ready" at once and the owner was sent to approve hours too
  early. With a login on this machine, `npm stage view` answers: `staged` is ready for approval, and
  by npm's reference `validating` is not yet (#5981).
- **What the gate missed:** tabbing to an off-screen control never shows its tooltip, because the
  scroll cancels it. It was found while taking the showcase picture. The tests only tabbed to
  controls already in view.
- **A warning I nearly sent was wrong.** I had it down that virta puts card text through `<tosi-md>`.
  Its code says otherwise: an allow-list strips the attribute (#5985). Read the consumer's code
  before calling it exposed.
- Published and verified in one run, `dist/` identical to the tag.

## 1.21.2 (2026-12-28) — a tooltip for a control the keyboard scrolls to

- One fix, #5986: what 1.21.1's report listed as missed. It failed in WebKit too, which the card
  had not checked, and again on the live site in all three engines before it was called done.
- **The first test was wrong in Firefox, not the fix.** Firefox makes a box that scrolls a Tab stop
  of its own, so the focus was one stop short.
- **npm sign-ins last two hours.** The login from the evening before got a 401, so nothing here could
  see npm's validation. publish-watch's fallback (file the card after 15 minutes, unchecked) is what
  to rely on: no sign-in just to read a status.
- Dry run, tag, publish and verification each passed the first time. `dist/` identical to the tag,
  checksum on npm's staging area identical to the run's tarball.

## 1.21.3 (2026-12-29) — another service may vouch for a visitor

- **A new way in was reviewed before it was released, by somebody who hadn't written it.** Two rounds
  found 19 things; none led from a visitor's session to editing or a file. The worst was in the time
  limit: a check stopped after ten seconds could exit 0 and let the visitor in. A late answer is
  always a no now. The docs state what is left: a few addresses can keep the door busy, and any
  visitor can change any answer.
- **A flaky-looking test was a real bug.** One menu-focus test failed in Firefox in the full run.
  Investigating it, not running it again, found that an editable select couldn't take the focus
  before its first render.
- **The approval came after the run had stopped waiting** (about 5½ hours), overnight. Nothing was
  lost: `verify_only` checked the published package afterwards. A red publish run can mean only
  that; its last line says which.
- **What the gate missed, all of it older than this release:** a select, menu or tooltip in a modal
  dialog opens behind it, and a shortcut with no modifier takes its letter out of what is typed in a
  field (#4357, #4358; fixed for 1.22.0). No test opened a menu in a modal dialog, or typed in a
  field on a page with shortcuts.
- `dist/` identical to the tag. Not checked before release: a real person signing in from end to end,
  which needed the release.

## 1.21.4 (2026-12-30) — a dev server that puts itself online, and one address for one project

- **The owner's condition found what two reviews hadn't.** The yes to automatic tunnels came with "as long
  as we're not giving access to anyone other than users with the correct roles". Checking that, and not
  the diff, showed that the static previews' invite opened every live workspace for reading. It was
  documented, and older than this release, so no lens had flagged it. A tunnel that opens itself refuses
  it now.
- **"Well tested" became a table:** every address the dev server answers, for everyone who might try it,
  and a test that fails for an address that isn't in it. Eight ways of breaking the gate were each seen
  to fail.
- **The checklist's last item failed for a real reason.** The code from `--link` didn't work at the box's own page,
  the shorter address, which is where a person types it. The docs said so; the page blamed the code. Fixed
  before the release. The owner's next tries failed too, on the old code left in the box (#6156).
- **Not seen:** the Quest 3 itself. The box's log shows the code coming from an iPhone.
- **A finished review still said BLOCK**, two days after its blocker was fixed. release-doctor only warns
  of it. Mark a review when its findings are done.
- Dry run, tag, publish and verification each passed the first time. `dist/` identical to the tag.

## 1.22.0 (2026-12-31) — inline tests, checked examples, and TypeScript without tjs-lang

- **The review found the way out broken, not the change.** The notice that the built-in tjs support is going
  sent people to steps in Migrating that failed every time (B1). Nobody had followed them. A deprecation's
  steps are code: run them in a scratch project before the notice ships.
- **The fixes for the review needed a review.** Looking at them again found three more to fix (F1 to F3). Nobody
  has looked at those last three independently, and the review's record says so.
- **Security was reviewed by reading only.** The tests that attack a running dev server were stopped by the
  model's safeguards, and wait for the owner's access (#6181). The owner chose to release on the reading.
- **Both notes on the checklist were on items that passed**, and both were real: a note that could be dragged to
  32 px wide, and doc examples that styled each other through a bare `.preview` selector. Read the notes, not
  only the marks.
- **Four advisories came out on the day** (`ws`, by way of happy-dom, which we don't ship), and the audit gate
  would have refused the build. A one-line floor in `overrides` was enough.
- **No gate looks for what isn't ours to publish.** Another project's handover had been in the root of this public
  repo since 1.11.0, and a closed-source app's name was in 18 files. A review of 1.11.0 listed the file, as badly named.
  tosijs-coding-practices found both (#6194, #6195). `main` has neither now; the history and the older tags do.
- Dry run, tag, publish, and approval each worked the first time.

## 1.22.1 (2026-12-31) — menus and suggestions at large text sizes

- **Two projects had already worked around it** by restyling the inside of our menu, which is how it was found:
  one of them filed it (#5842). A consumer's CSS that reaches into a component's markup is a bug report.
- **The first test of it tested nothing.** It enlarged the text on the page, and a menu item is a `<button>`,
  which didn't take the size. The test sets the size on the buttons now, and checks that they have it.
- **An ordinary menu was compared with the old one, pixel for pixel,** since most menus never see large text: a row
  that fits on one line is as high as before, and a site's own `height` or `line-height` still wins.
- **Not changed:** an icon stays 16 px beside large text.
- Released without a checklist, on the owner's word, with a before-and-after picture. Dry run, tag, publish, and
  approval each worked the first time. `dist/` identical to the tag.

## 1.22.2 (2027-01-01) — notifications above a dialog, and text that matches its background in the dark

- **Checking one fix found a worse fault.** A picture of a notification over a dialog (#6091) showed that, under
  `createDarkTheme()`, the dialog was white with near-white text (#6241). It had shipped that way. No test looked
  at a component with a theme that is dark by its own colours and not by `color-scheme`.
- **Visible isn't usable.** A notification raised above a modal dialog shows, and the browser ignores every press
  on it. It has to be in the dialog. The tests press the button; one that only looked would have passed.
- **Fifteen unit tests failed on a bare `innerWidth`.** An adopter's test DOM may lack such a global too, so a
  component asks the document's own window.
- **A new wash of colour failed contrast** (4.4:1 on one light theme) until a test measured it on every preset.
- **The dev server switched itself off while the checklist waited** (#6272), after eight idle hours. The owner
  would have found a dead link.
- Checklist 5 of 5. Dry run, tag, publish, and approval each worked the first time. `dist/` identical to the tag.

## 1.22.3 (2027-01-01) — the carousel under a finger, and notifications in full screen

- **Four rounds of a checklist, and the owner was right each time.** "It snaps back constantly" came after every test was
  green. They saw one page load that worked well among bad ones, and asked if the event belonged to some other
  container. It did: the dev site's own hidden test frame.
- **The cause was written down wrong once.** "A frame with a scroller in it" fitted every run on the docs page. A bare
  page with none of our code, and one thing changed at a time, showed it is anything composited with a negative
  `z-index` (#6300, for WebKit). The notes were corrected before the release.
- **A test page that works isn't the page the reader is on.** Eighteen good drags on a page of ours were reported as
  proof. The docs page had the fault all along, and a film of it was misread.
- **safaridriver's drags are false in the Simulator,** and a plain scroller snaps back under them too. An XCUITest drags
  like a finger.
- **CI failed once, on Linux only.** Chromium starts there with the mouse at 0,0, over the carousel the test had put in
  that corner, and `auto` waits under a mouse. CI's own recording showed the hovered arrow.
- **`tsconfig.tests.json` wasn't among the lanes run by hand.** release-doctor caught a type error in a test.
- Dry run, tag, publish, and approval each worked the first time. `dist/` identical to the tag.

## 1.22.4 (2027-01-01)

- **One thing, passed first time.** The test checklist shows one item at a time (#6285), which the owner had asked for
  after using tosijs-3d's. Four of four, "Fantastic" on the dots.
- **The publish stopped on a test that had passed twice on the same commit.** A tunnel test failed 0.76 ms in, before it
  did anything: the test before it killed its programs, but not the `ssh` stand-in they had started, which was still
  writing to the folder being cleared. It was there 6 times out of 6, for less than the 20 ms a first look took, so the
  first look said "no leftovers".
- **Repeating the test found a second fault.** Ports were picked at random, and two picks met once in 18 runs. Both are
  fixed on main. The tag didn't move: the faults were in a test, which isn't in the package, so the same tag was
  published again.
- **release-doctor prints which test failed but not why.** Only the 0.76 ms pointed at the setup.
- **The tarball tripwire tripped on ordinary growth** (3.997 MB to 4.005 MB). Raised to 4.25 MB, and #6341 is about
  `iife.js.map`, 1.7 MB of it.

## 1.22.5 (2027-01-01)

- **The owner's five items passed first time** (#6338: links to headings and live examples, and a search that goes
  there).
- **A test for one bug found another that was live.** Asserting the same link from every address a page has showed `/menu`
  (no trailing slash) pointing to `/menu/data-table/`. Four links on our own site were dead. A 20-line script that
  follows every link of the built site from both addresses said so in a second, and no lane does that.
- **One red test in 1,999 was worth an hour.** The carousel seemed to flick back for a frame in WebKit, 2 runs in 40.
  A bare page did it too, and a film of 100 slides in iPhone Safari showed it is a false reading by Playwright's
  WebKit. First guess at the cause: wrong, and measured to be wrong before anything was changed for it.
- **A test failed because Firefox was open.** It took a random UDP port, whose number Firefox's updater was listening
  on. The refusal it got was correct.
- **The booted simulator belonged to another project.** A screenshot before using it said so.
- Dry run, tag, publish, and approval each worked the first time. `dist/` identical to the tag.

## 1.22.6 (2027-01-02)

- **The owner's question ("would it help?") was answered with a measurement before anything was built** (#6358). Six
  agents, ten questions: section files took one that gets cut-off pages from 3 of 10 to 10 of 10, and did nothing for
  one that can search.
- **The release was held for the link check (#6377), and the check was tried on 22 sites of ours first.** 15 had dead
  links, nearly all README links to `LICENSE` or a source file. So the build sends those to GitHub, and a check that
  would have been noise on most sites has little left to say.
- **It warns and doesn't fail under `strict`,** because it can't know what only a host serves.
- Dry run, tag, publish, and approval each worked the first time. `dist/` identical to the tag.

## 1.22.7 (2027-01-02)

- **Six checklist items, all passed first time.** They were the owner's own reports from a phone (#5639, #6291, #6384),
  and each was reproduced in the iOS Simulator before it was touched, which Playwright can't do for any of the three.
- **The measuring tool was wrong before the code was.** Neither XCUITest's double-tap nor one WebDriver action sequence
  sends two taps, so "fixed" and "not fixed" looked the same. Two separate `/actions` calls do.
- **Waiting for its approval paid for 1.22.8.** A small card about the dev server (#5168) showed that every doc site
  under a path, which is what a new GitHub Pages site is, turned into its home page once live (#6393). It had been an
  open GitHub issue, and a "known limit" in our own docs, since 1.7. All our sites have their own domain.
- **A lane run reported exit code 0 with no lane run:** the script is zsh's and was started with bash. The output said
  so; the exit code didn't. The runner now counts eleven passes.
- Dry run, tag, publish, and approval each worked the first time. `dist/` identical to the tag.

## 1.22.8 (2027-01-02)

- **A known limit in our own docs was the bug.** Every site under a path showed its home page at every address once its
  script ran (#6393). It had been an open GitHub issue (#16) and a documented limit since 1.7, and no test of ours ran a
  site anywhere but at the top of a host. One does now.
- **The publish workflow's wait for approval lapsed** (5½ hours), so its run ended red with the version still waiting on
  npm. Nothing was wrong: `verify_only` passed once it was approved.
- `dist/` identical to the tag. No review ran on this one.

## 1.22.9 (2027-01-02)

- **The layout check found its first fault before it shipped:** tables cut off on phones, on 18 of our own pages and in
  every site built with this (#6407). No one had reported it.
- **A documented recipe is code too.** The review ran the one for `layoutProblems` word for word, and it passed a page
  that was still loading. It also found that the carousel went back to its first page when moved in the document.
- **A reviewer's checkout isn't ours to build in:** a timing run of mine changed files there while it was being read.
- **The watch for the approval ended at one 502 from GitHub**, an hour in, so nothing would have closed the card (#6463).
- Approved after about an hour, and verified in the same run. `dist/` identical to the tag.

## 1.23.0 (2027-01-02)

- **All four items on the owner's checklist passed, and the notes on them were the work:** the first edit of a `ts`
  example was slow on a phone, with nothing to see. It was slow in 1.22.x too, and no test of ours times anything. The spinner for
  a slow run had been there since 1.16.2, and started after the compile.
- **A later pass over the commits made after the big review found three majors**, and the browser lanes then a deadlock that
  the unit tests and the reviewer had missed.
- **A branch pushed as a draft pull request ran on Linux before main had it.** CI and the dry run on main then passed at once.
- Approved within minutes, and verified in one run. `dist/` identical to the tag.
