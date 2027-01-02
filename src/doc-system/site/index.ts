/*
Public entry for `tosijs-ui/site` — the static, pre-rendered, hydrating
doc-site build system. Build-time only (Bun/node APIs); never import this from
browser code. See ./README is at ../doc-site-system.md and the repo docs.
*/

export { defineSiteConfig } from './site-config.js'
export type { AccessibilityMode } from '../render.js'
export type { AltTextHook, AltTextRequest } from './alt-text.js'
export type {
  SiteConfig,
  SiteHost,
  LibraryBuildContext,
} from './site-config.js'
export { buildSite } from './orchestrator.js'
// For a project that replaces the hydration bundle after `buildSite`: re-stamp the pages
// from what is served, and check it registers the doc system (board #3248).
export { restampSite } from './restamp.js'
export type { RestampResult } from './restamp.js'
// Thrown by `buildSite` under `strict: true` — exported so a caller can tell a refused
// misconfiguration from a crash (`catch (e) { if (e instanceof SiteMisconfiguredError) … }`).
export { SiteMisconfiguredError } from './build-warnings.js'
// THE pass/fail rule for a browser-test report (`window.__docTestResults`), for adopters'
// own gates: it fails on pages that never reported, not only on failed tests.
export { testReportVerdict } from './test-report.js'
export type { TestReportLike, TestReportVerdict } from './test-report.js'
export { devServer } from './dev-server.js'
export type { EditableDataOptions } from './data-store.js'
export { DATA_EXTENSIONS } from './data-store.js'
export {
  auditDependencies,
  reportAudit,
  resolveAuditMode,
} from './audit-guard.js'
export type {
  AuditConfig,
  AuditGate,
  AuditResult,
  AuditSeverity,
  AuditMode,
  AuditAdvisory,
} from './audit-guard.js'
export { openDevBrowser, buildOpenPlan } from './open-browser.js'
export type { OpenPlan, OpenPlanInput } from './open-browser.js'
export { extractDocs, saveDocsJSON } from './docs.js'
export type { Doc } from './docs.js'
export type { LibraryBundle } from './library-bundle.js'
// For a project that builds itself: keep inline tests out of what it ships (#5963).
export { shipsInlineTests, stripInlineTests } from './strip-inline-tests.js'
export { generateSite } from './generate-site.js'
export type { GenerateSiteConfig } from './generate-site.js'
export { buildEpub, DEFAULT_BOOK_CSS, EpubImageError } from './epub.js'
export type { BuildEpubOptions, BookMeta } from './epub.js'
export { selectBookDocs } from '../book-manifest.js'
export type { BookManifest } from '../book-manifest.js'
export { placeInBook, bookTextOf } from '../book-target.js'
export type { BookPlacement } from '../book-target.js'
// Insets and conditional text (#217): `extractDocs` applies these; exported for a consumer
// that builds its corpus some other way.
export {
  assembleCorpus,
  resolveInsets,
  splitConditions,
  SingleSourceError,
} from './single-source.js'

export {
  listEpubVolumes,
  epubVolumeIdentity,
  renderEpubDownloads,
  attachCovers,
  printCoverManifestUrl,
  VOLUME_MANIFEST,
  type EpubVolume,
} from './epub-volumes.js'

/*
Reading the build lock is part of the PUBLIC surface, not an internal detail (#117).

A consumer writing `bun run stop` needs to answer "is a server already running for this
project, and which process is it?" — and the honest answer lives in the lock file this
package writes. Without these exports the only routes were an internal path (`blocked by the
exports map`) or re-deriving the lock path locally, which means copying the FNV-1a hash of
the resolved root. That copy is the dangerous option: if the hash ever changes, the consumer
reports "nothing running" WHILE a server runs — a silently wrong answer, which is precisely
the failure this whole area exists to prevent. Exporting the reader is what makes the safe
choice also the easy one.
*/
export {
  currentHolder,
  describeHolder,
  lockPathFor,
  lockDecision,
  isProcessAlive,
} from './build-lock.js'
export type { LockHolder, LockDecision } from './build-lock.js'
/*
Test checklists (#4147, #4182): the store `tosijs-checklist` writes to, and the endpoints as one
`Request` → `Response` handler, for a server that is not this package's dev server.
*/
export { checklistHandler, loopbackHost } from './checklist-handler.js'
export type { ChecklistHandlerOptions } from './checklist-handler.js'
export {
  checklistDirFor,
  checklistResults,
  checklistVerdict,
  formatChecklistResults,
  normalizeChecklist,
  postChecklist,
  clearChecklist,
  unreadChecklistAnswers,
  markChecklistRead,
} from './checklist-store.js'
export type {
  Checklist,
  ChecklistAnswer,
  ChecklistResults,
} from './checklist-store.js'

/*
Syntax highlighting for static code blocks.

`registerGrammar` is the seam for a language that ships its own Prism definition — tjs-lang
generates one for TJS from the same source that emits their TextMate grammars (#155), and
hardcoding it in our alias table would put their grammar behind our release cadence.

Registered grammars are used by the BUILD-time pass too, so they reach the pre-rendered page,
the ePub and print — not just a hydrated browser tab. That matters more than usual here: a
wrong token colour is cosmetic on the web and permanent in a printed book.
*/
export {
  registerGrammar,
  registeredGrammars,
  highlightHtml,
  highlightBlocks,
  grammarFor,
} from '../highlight.js'
// For a site whose registered dialect (#184) shares its name with a highlighter grammar: call
// this in the site config so the build treats those fences as live examples too.
export { registerLiveLanguage } from '../example-policy.js'
