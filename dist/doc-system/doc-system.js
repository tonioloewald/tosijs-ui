/*#
# doc-system

`<tosi-doc-system>` turns a folder of pre-rendered, statically-served pages into a
fast, SPA-like documentation site **without giving up SEO or web-1.0 fallback**.

Each page is plain HTML — optimized `<head>`, the doc's markdown already rendered
to HTML, and a real `<ul>` of links to every other page — so search engines and
no-JS browsers get everything. When the library's IIFE bundle loads, the
`<tosi-doc-system>` element upgrades that static content into the interactive
[doc-browser](?doc-browser.ts): client-side navigation (no full reloads), live
code examples, search, responsive navigation, and a settings menu (theme +
language).

```html
<body>
  <tosi-doc-system docs="/docs.json" config='{"projectName":"My Project"}'>
    <article class="doc-content"><!-- markdown pre-rendered to HTML --></article>
    <ul class="doc-nav"><!-- links to every page --></ul>
    <ul class="doc-navbar"><!-- header-bar links --></ul>
  </tosi-doc-system>
  <script src="/iife.js"></script>
</body>
```

## Attributes

- `docs` — URL of the generated `docs.json` (default `/docs.json`). The whole doc
  corpus is the size of a JPEG, so the client fetches it once and renders any page
  instantly.
- `config` — inline JSON `{ projectName, projectLinks }` baked in at build time.
- `site-root` — where the site starts (default `/`). The build writes it relative to each
  page, so the links and routes work where the site is, at `/` or under a path. Your own
  code reads the element's `rootUrl`, the full URL: `new URL('data/skills.json', docSystem.rootUrl)`.
- `localized` — URL of a tab-separated translation table; when set, it powers the
  settings menu's language picker.
- `routing` — `''` (default) drives the page with clean `/slug/` URLs. Set
  `"memory"` for a **self-contained** instance whose navigation never touches the
  page URL or history — for embedding the docs in a dialog, side panel, or
  floating element. (A `<tosi-doc-system>` nested inside another one — e.g. the
  live demo on this page — is forced to memory routing automatically, and a demo
  nested two levels deep renders an inert placeholder instead of recursing.)
- `route` — memory routing only: the current doc's slug. Set it to navigate the
  embedded browser to a doc; it's reflected back here as the user clicks around,
  so a host can observe/bind it (e.g. to remember where a help panel was left).
- `accent` / `background` / `text` — base theme colors (most of the palette is
  derived from `accent` via color math).

The element is light-DOM (no shadow root) so the pre-rendered markdown remains the
real, indexable page content until hydration replaces it with the live browser.
Live-example modules default to the `xinjs` / `xinjsui` IIFE globals; override by
setting the element's `context` property before it connects.

A self-contained, controllable embed (e.g. docs in a floating panel):

```html
<tosi-doc-system docs="/docs.json" routing="memory" route="data-table">
</tosi-doc-system>
```
*/
/*{ "parent": "Documentation System", "order": 40, "description": "<tosi-doc-system> hydrates pre-rendered static doc pages into a fast single-page doc browser, keeping full HTML for search engines and no-JS readers." }*/
import { StyleSheet, elements, tosi, vars, withAttributes, } from 'tosijs';
import * as tosijsModule from 'tosijs';
import { createDocBrowser, } from '../doc-browser.js';
import { buildSlugMap, legacyQueryPath } from './routing.js';
import { buildBookHtml, slugify } from './book-html.js';
import { highlightBlocks } from './highlight.js';
import { printWhenReady, resolveBookCover } from './print-window.js';
import { docSystemStyleSpec } from './doc-system-styles.js';
import { icons } from '../icons.js';
import { popMenu } from '../menu.js';
import { i18n, setLocale, initLocalization } from '../localize.js';
// Side-effect: register <tosi-css-var-editor> so doc pages can drop the live CSS-var
// tweaker under an example. Part of the doc-system, NOT re-exported from tosijs-ui.
import './css-var-editor.js';
import { openThemeEditor, themeEditable, themeEditorOpen, } from './theme-editor-panel.js';
import { DOC_THEME_PRESETS, presetClass } from './theme-presets.js';
import { checklistWaiting, openChecklist, watchChecklist, } from './checklist-panel.js';
import { hasChecklistEndpoint } from './checklist-client.js';
import { allowedFontUrl } from '../theme-fonts.js';
import { sourceWritable } from '../live-example/source-access.js';
import { enablePressFeedback } from '../theme-chain.js';
import { storageGet, storageSet } from '../safe-storage.js';
const { button, div } = elements;
const download = (url) => () => {
    const link = document.createElement('a');
    link.href = url;
    link.download = '';
    link.click();
};
/**
 * The settings menu's "Download ePub" entry, or `null` for none.
 *
 * The item used to be unconditional and its URL derived from the project name, so a site
 * that built no ePub (the default) shipped a menu item that 404s, and a multi-volume site
 * or one with `basePath` or `epub.title` linked to a file nothing wrote (#218). The site
 * build now bakes the list of volumes it makes into the page config:
 *
 *   - a list   → one item (or, for several volumes, a submenu), at the build's own URLs
 *   - `[]`     → the site makes no ePub: no item
 *   - no key   → a hand-written `config` that predates this: the old derived link, unchanged
 */
export function epubMenuItem(ebooks, legacyUrl) {
    if (!Array.isArray(ebooks))
        return {
            caption: 'Download ePub',
            icon: 'book',
            action: download(legacyUrl),
        };
    if (ebooks.length === 0)
        return null;
    if (ebooks.length === 1)
        return {
            caption: 'Download ePub',
            icon: 'book',
            action: download(ebooks[0].url),
        };
    return {
        caption: 'Download ePub',
        icon: 'book',
        menuItems: ebooks.map((book) => ({
            caption: book.title,
            action: download(book.url),
        })),
    };
}
const PREFS_KEY = 'tosi-doc-system-prefs';
/*
Fetch the corpus, retrying a TRANSIENT failure — without becoming the reason it stays down.

A doc site whose `docs.json` request loses renders nothing: no nav, no content, one console
error. That is a real-user failure, not only a flaky-test one — it showed up first as
`hydration.pw.ts` failing about one run in six on WebKit under parallel load, which is exactly
what a slow morning on a shared host looks like.

The retry is deliberately timid, because the obvious version makes things worse. If a server
is struggling and every client retries three times immediately, the retries ARE the outage:

- **Only transient failures.** A network error or a 5xx/429 may fix itself; a 404 or a 403
  will not, and re-asking is pure noise. A malformed body is not retried either — it arrived
  intact and it is wrong.
- **Two retries, not more.** Three total attempts bounds the amplification at 3×, which a
  server can absorb; unbounded retry is a self-inflicted denial of service, and this file is
  loaded by every page of every doc site.
- **Exponential backoff with FULL JITTER.** Fixed delays synchronise clients into a
  thundering herd — every tab that failed together retries together. Randomising the whole
  interval spreads them out, which is the property that actually protects the server.
- **`Retry-After` is honoured** when the server sends one, because a server saying "not yet"
  knows more than our backoff does.
*/
export const CORPUS_ATTEMPTS = 3;
const CORPUS_BASE_DELAY_MS = 250;
const CORPUS_MAX_DELAY_MS = 4000;
function retryableStatus(status) {
    return status === 429 || status >= 500;
}
export async function fetchCorpus(url) {
    let lastError;
    for (let attempt = 0; attempt < CORPUS_ATTEMPTS; attempt++) {
        if (attempt > 0) {
            // Full jitter: a random point in [0, backoff), not backoff itself.
            const ceiling = Math.min(CORPUS_MAX_DELAY_MS, CORPUS_BASE_DELAY_MS * 2 ** (attempt - 1));
            await new Promise((resolve) => setTimeout(resolve, Math.random() * ceiling));
        }
        try {
            const response = await fetch(url);
            if (!response.ok) {
                const failure = new Error(`${response.status} ${response.statusText}`);
                /*
                A permanent failure leaves the loop, and it must not do so by THROWING — the catch
                below is what turns a transient error into a retry, so throwing here was caught and
                retried, which is precisely what this branch exists to prevent. The first version of
                this did exactly that and the 404 test caught it.
                */
                if (!retryableStatus(response.status))
                    return Promise.reject(failure);
                lastError = failure;
                const after = Number(response.headers.get('retry-after'));
                if (Number.isFinite(after) && after > 0) {
                    await new Promise((resolve) => setTimeout(resolve, Math.min(after * 1000, CORPUS_MAX_DELAY_MS)));
                }
                continue;
            }
            return (await response.json());
        }
        catch (error) {
            // A parse failure is not transient — the body arrived and it is wrong.
            if (error instanceof SyntaxError)
                throw error;
            lastError = error;
        }
    }
    throw lastError;
}
export class TosiDocSystem extends withAttributes({
    docs: '/docs.json',
    config: '',
    localized: '',
    // Where the site starts, as this page refers to it: the build writes `./` or `../` by the
    // page's depth, so one build works at `/`, and under the path a GitHub project page has.
    siteRoot: '/',
    // Routing mode. '' (default) → clean `/slug/` URLs that drive the page. Set
    // 'memory' (or 'internal') for a self-contained instance that never touches
    // the page URL — for embedding the docs in a panel, dialog, etc. A nested
    // <tosi-doc-system> (inside a live example) is forced to 'memory' too.
    routing: '',
    // Memory routing only: the current doc slug. Set it to navigate the embedded
    // browser; it's reflected back here as the user clicks around, so a host can
    // bind/observe it (e.g. docs in a floating element).
    route: '',
    // Base theme colors — most of the palette is derived from `accent`.
    accent: '',
    background: '',
    text: '',
}) {
    static preferredTagName = 'tosi-doc-system';
    // Modules exposed to live examples. Defaults to the IIFE globals on connect.
    context;
    // Light DOM: leave the pre-rendered children in place until render() swaps in
    // the live browser. (null = framework leaves our children alone, as in tosi-md.)
    content = null;
    // The loaded corpus and the mounted browser; both also act as one-time guards.
    corpus;
    browser;
    // Route-reflection bookkeeping (memory routing): the last slug applied to the
    // browser, so external `route` changes navigate but internal navigation (which
    // writes `route` back) doesn't re-navigate or loop.
    appliedRoute = '';
    /**
     * Where the site starts, as a full URL ending in `/` (`https://me.github.io/repo/`), for a
     * site's own code: `new URL('data/skills.json', docSystem.rootUrl)` is right on every page,
     * and wherever the site is served. Set once the element is on the page.
     */
    rootUrl = '';
    get mount() {
        return this.rootUrl && new URL(this.rootUrl).pathname.replace(/\/+$/, '');
    }
    suppressed = false;
    // How many <tosi-doc-system> ancestors this element has, crossing shadow
    // boundaries. 0 = the page's own; ≥1 = embedded in another (e.g. the live
    // demo on the doc-system page). Used to force memory routing on nested
    // instances and to stop runaway recursion (a doc page that demos itself).
    nestingDepth() {
        let depth = 0;
        let node = this.parentNode;
        while (node) {
            if (node.nodeType === Node.ELEMENT_NODE &&
                node.tagName === 'TOSI-DOC-SYSTEM') {
                depth++;
            }
            node = node.parentNode || node.host || null;
        }
        return depth;
    }
    // User theme/locale preferences (persisted to localStorage).
    prefs;
    stylesApplied = false;
    // ---- Theme ---------------------------------------------------------------
    applyStyles() {
        if (this.stylesApplied)
            return;
        this.stylesApplied = true;
        // When the generator has burned the theme into a static <link>, the page is
        // already styled (no JS / no flash) — don't inject a duplicate. Otherwise this
        // is a drop-in usage, so inject the computed theme.
        if (!document.querySelector('link[data-tosi-doc-system]')) {
            StyleSheet('tosi-doc-system', docSystemStyleSpec({
                accent: this.accent || undefined,
                background: this.background || undefined,
                text: this.text || undefined,
            }));
        }
    }
    applyThemePrefs = () => {
        const theme = this.prefs.theme.value;
        const dark = theme === 'dark' ||
            (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
        const contrast = this.prefs.highContrast.value;
        document.body.classList.toggle('darkmode', dark);
        document.body.classList.toggle('high-contrast', contrast);
        // Also on <html>, because the generated pages set it there BEFORE first paint
        // (a static page is now painted, not hidden, so a dark reader would otherwise
        // see a flash of the light theme — and only a head script can read the stored
        // preference). If we left that class alone, switching to light would clear it
        // from <body> while <html> still supplied the dark vars, and the page would be
        // stuck dark. Other code watches `body.darkmode` (e.g. the code editor), so the
        // body class stays authoritative — this just keeps the two from disagreeing.
        document.documentElement.classList.toggle('darkmode', dark);
        document.documentElement.classList.toggle('high-contrast', contrast);
        this.applyStylePreset();
    };
    /*
    The style preset (Glass, Material): a class on <html> and <body>, whose CSS the build put in
    the stylesheet (`themePresets`). The head script sets it on <html> before first paint; this
    keeps the two in step, and links the preset's web fonts.
    */
    applyStylePreset() {
        // The theme editor takes the preset off while it is open, so an edit is not hidden by it.
        if (themeEditorOpen())
            return;
        const style = this.themePresets() ? this.prefs.style.value : '';
        for (const { name } of DOC_THEME_PRESETS) {
            for (const element of [document.documentElement, document.body]) {
                element.classList.toggle(presetClass(name), name === style);
            }
        }
        const fonts = new Set((DOC_THEME_PRESETS.find(({ name }) => name === style)?.theme?.fonts ?? [])
            .map(allowedFontUrl)
            .filter((url) => url !== null));
        for (const link of document.querySelectorAll('link[data-tosi-style-font]')) {
            if (fonts.has(link.href))
                fonts.delete(link.href);
            else
                link.remove();
        }
        for (const href of fonts) {
            document.head.append(Object.assign(document.createElement('link'), {
                rel: 'stylesheet',
                href,
            }));
            document.head.lastElementChild.setAttribute('data-tosi-style-font', '');
        }
    }
    // With storage unavailable (private mode), preferences just don't persist.
    persistPrefs() {
        storageSet(PREFS_KEY, JSON.stringify({
            theme: this.prefs.theme.value,
            highContrast: this.prefs.highContrast.value,
            locale: this.prefs.locale.value,
            style: this.prefs.style.value,
        }));
    }
    initPrefs() {
        let saved = {};
        try {
            saved = JSON.parse(storageGet(PREFS_KEY) || '{}');
        }
        catch {
            /* a corrupt entry: start from the defaults */
        }
        this.prefs = tosi({
            prefs: {
                theme: saved.theme || 'system',
                highContrast: saved.highContrast || false,
                locale: saved.locale || '',
                style: typeof saved.style === 'string' ? saved.style : '',
            },
        }).prefs;
        this.applyThemePrefs();
        matchMedia('(prefers-color-scheme: dark)').addEventListener('change', this.applyThemePrefs);
        this.prefs.theme.observe(() => {
            this.applyThemePrefs();
            this.persistPrefs();
        });
        this.prefs.highContrast.observe(() => {
            this.applyThemePrefs();
            this.persistPrefs();
        });
        this.prefs.locale.observe(() => this.persistPrefs());
        this.prefs.style.observe(() => {
            this.applyStylePreset();
            this.persistPrefs();
        });
    }
    // ---- Localization --------------------------------------------------------
    async initLocale() {
        if (!this.localized)
            return;
        try {
            const text = await (await fetch(this.localized)).text();
            initLocalization(text);
            if (this.prefs.locale.value)
                setLocale(this.prefs.locale.value);
        }
        catch (error) {
            console.warn('<tosi-doc-system> could not load localization from', this.localized, error);
        }
    }
    // ---- Settings menu -------------------------------------------------------
    settingsButton() {
        return button({
            class: 'iconic',
            // Header buttons default to the brand color (invisible on the brand bar);
            // use the link color like the nav toggle so the icon is visible.
            style: { color: vars.linkColor },
            title: 'settings',
            onClick: (event) => {
                const menuItems = [];
                // Print / ePub of the whole corpus, before a separator + the prefs.
                let projectName = '';
                let bookVolumes;
                let ebooks;
                let accessible = false;
                try {
                    const parsed = JSON.parse(this.config || '{}');
                    projectName = parsed.projectName || '';
                    bookVolumes = parsed.bookVolumes || undefined;
                    ebooks = parsed.ebooks;
                    accessible = !!parsed.accessibility;
                }
                catch {
                    // ignore — fall through to document.title
                }
                const bookTitle = projectName || document.title || 'Documentation';
                menuItems.push({
                    caption: 'Print as PDF',
                    icon: 'printer',
                    action: async () => {
                        // Opened synchronously, inside the click, or a popup blocker refuses it.
                        const win = window.open('', '_blank');
                        if (!win) {
                            window.alert('Allow pop-ups to print the documentation as a book.');
                            return;
                        }
                        // Checked before the book is written: a cover only if the build wrote one
                        // and it loads. See `resolveBookCover`.
                        const bookCover = await resolveBookCover(bookVolumes);
                        win.document.open();
                        /*
                        `autoPrint: false` — highlight BEFORE printing (review major M1).
          
                        This printed immediately, and `buildBookHtml` is synchronous and never
                        highlighted, so the 13 `.token.*` rules in `DEFAULT_BOOK_CSS` matched nothing on
                        this path while the CHANGELOG said "highlighted on the page, in the ePub, and in
                        print". Print was the one of the three that never was.
          
                        `highlightBlocks` is the same DOM pass the doc-browser uses, run over the popup's
                        document; `'none'` because a printed page has no live examples. If a grammar
                        fails to load we print anyway — plain code beats a print dialog that never opens.
                        */
                        win.document.write(buildBookHtml(this.corpus, {
                            title: bookTitle,
                            cover: bookCover,
                            autoPrint: false,
                            accessible,
                        }));
                        win.document.close();
                        /*
                        Wait for the popup's LOAD event, then highlight, then print.
          
                        `autoPrint: true` used to inject a `load` listener into the book document, so
                        printing waited for its subresources. Switching to `autoPrint: false` to get
                        highlighting in first dropped that wait and printed on a fixed timer — which can
                        fire before fonts and images are ready (1.15.0 re-review). Restored explicitly,
                        and highlighting hangs off the same event rather than racing it.
                        */
                        // Extracted and unit-tested — see `print-window.ts`. This path changed twice
                        // in one cycle and both failure modes are silent: a dialog over a half-rendered
                        // page, or one that never opens.
                        void printWhenReady(win, () => highlightBlocks(win.document, { policy: 'none' }));
                    },
                });
                const epubItem = epubMenuItem(ebooks, `/${slugify(bookTitle)}.epub`);
                if (epubItem)
                    menuItems.push(epubItem);
                menuItems.push(null);
                const localeOptions = i18n.localeOptions.value || [];
                if (localeOptions.length > 1) {
                    menuItems.push({
                        caption: 'Language',
                        icon: 'globe',
                        menuItems: localeOptions.map((locale) => ({
                            caption: locale.caption,
                            icon: locale.icon,
                            checked: () => locale.value === i18n.locale.value,
                            action: () => {
                                this.prefs.locale.value = locale.value;
                                setLocale(locale.value);
                            },
                        })),
                    });
                }
                /*
                The Source submenu, contributed by the doc browser.
      
                It replaces a floating `<> Source` chip that sat over the content — a second
                affordance for something this menu was already the natural home of. The browser
                returns an empty array when the current doc has no source file, and an empty
                submenu is worse than none, so this omits it entirely in that case.
                */
                // The header's links, when the header is too narrow to show them (doc-browser.ts).
                const linkItems = this.browser?.headerLinkMenuItems?.() ?? [];
                if (linkItems.length > 0) {
                    menuItems.unshift(...linkItems, null);
                }
                const sourceItems = this.browser?.sourceMenuItems?.() ?? [];
                if (sourceItems.length > 0) {
                    menuItems.push({
                        caption: 'Source',
                        icon: 'code',
                        menuItems: sourceItems,
                    });
                    menuItems.push(null);
                }
                /*
                Tests, contributed by the doc browser and present only on a page that HAS tests.
      
                Tests are off by default anywhere but localhost, and when off the widget is hidden
                — so a page with failing tests was indistinguishable from a page with none. The
                `localStorage` override existed but required knowing the key, i.e. already
                suspecting there was something to see (tosijs-ui#113). This is that suspicion made
                visible, and it costs nothing on a published page with no tests, where the browser
                returns null.
                */
                const testsItem = this.browser?.testsMenuItem?.() ?? null;
                if (testsItem) {
                    menuItems.push(testsItem);
                    menuItems.push(null);
                }
                if (checklistWaiting()) {
                    menuItems.push({
                        caption: 'Test Checklist…',
                        icon: 'checkSquare',
                        action: () => void openChecklist(),
                    });
                }
                // Only where the dev server would accept the save (theme-editor-panel.ts).
                const themeSite = this.themeSite();
                if (themeSite && sourceWritable(themeSite.file)) {
                    menuItems.push({
                        caption: 'Theme Editor…',
                        icon: 'edit',
                        action: () => void openThemeEditor(themeSite),
                    });
                }
                menuItems.push({
                    caption: 'Color Theme',
                    icon: 'rgb',
                    menuItems: [
                        {
                            caption: 'System',
                            checked: () => this.prefs.theme.value === 'system',
                            action: () => (this.prefs.theme.value = 'system'),
                        },
                        {
                            caption: 'Dark',
                            checked: () => this.prefs.theme.value === 'dark',
                            action: () => (this.prefs.theme.value = 'dark'),
                        },
                        {
                            caption: 'Light',
                            checked: () => this.prefs.theme.value === 'light',
                            action: () => (this.prefs.theme.value = 'light'),
                        },
                        null,
                        {
                            caption: 'High Contrast',
                            checked: () => this.prefs.highContrast.value,
                            action: () => (this.prefs.highContrast.value =
                                !this.prefs.highContrast.value),
                        },
                    ],
                });
                if (this.themePresets()) {
                    menuItems.push({
                        caption: 'Style',
                        icon: 'layers',
                        menuItems: DOC_THEME_PRESETS.map(({ name, label, theme }) => ({
                            caption: label,
                            // Original is the theme as it stands: no class at all.
                            checked: () => (this.prefs.style.value || 'original') === name,
                            action: () => (this.prefs.style.value = theme ? name : ''),
                        })),
                    });
                }
                popMenu({
                    target: event.target,
                    localized: true,
                    menuItems,
                });
            },
        }, icons.moreVertical());
    }
    // ---- Lifecycle -----------------------------------------------------------
    // Parse a declarative <ul class="..."> of <li><a href data-icon?>label</a> into
    // LinkItem[]. Returns [] when the list is absent.
    /** The site's `aliases`, which the build writes into the config attribute (board #3513). */
    configAliases() {
        try {
            const { aliases } = JSON.parse(this.config || '{}');
            return aliases && typeof aliases === 'object' ? aliases : undefined;
        }
        catch {
            return undefined;
        }
    }
    /** Whether the build put the style presets in the stylesheet (`themePresets`). */
    themePresets() {
        try {
            return JSON.parse(this.config || '{}').themePresets === true;
        }
        catch {
            return false;
        }
    }
    /** The site's `themeFile` and `theme`, which the build writes into the config attribute. */
    themeSite() {
        try {
            const { themeFile, theme } = JSON.parse(this.config || '{}');
            return typeof themeFile === 'string' && themeFile
                ? { file: themeFile, theme }
                : null;
        }
        catch {
            return null;
        }
    }
    parseLinks(selector) {
        const list = this.querySelector(selector);
        if (!list)
            return [];
        return [...list.querySelectorAll('a')].map((anchor) => ({
            href: anchor.getAttribute('href') || '',
            label: (anchor.textContent || '').trim(),
            icon: anchor.dataset.icon || undefined,
        }));
    }
    connectedCallback() {
        super.connectedCallback();
        // The site's borderless buttons show the theme's press; on an iPhone only after this.
        enablePressFeedback();
        // A doc page can demo the doc system itself. The page's browser (depth 0)
        // and one embedded demo (depth 1) are fine, but a demo INSIDE that demo
        // (depth ≥ 2) would recurse forever — so render an inert placeholder and
        // stop. (Don't even fetch the corpus.)
        if (this.nestingDepth() >= 2) {
            this.suppressed = true;
            this.replaceChildren(div({ class: 'doc-system-nested' }, '📖 nested doc-system preview (suppressed)'));
            return;
        }
        this.applyStyles();
        this.initPrefs();
        void this.initLocale();
        // Ask now, so the settings menu knows whether to offer the theme editor when it opens.
        const themeSite = this.themeSite();
        if (themeSite)
            void themeEditable(themeSite.file);
        // An agent's test checklist, on a page the dev server served (checklist-panel.ts).
        if (hasChecklistEndpoint())
            watchChecklist();
        // Async data source: fetch once, then let the normal render pipeline mount.
        if (this.corpus === undefined) {
            // Before the first navigation can move what it is relative to.
            this.rootUrl = new URL(this.siteRoot || '/', document.baseURI).href;
            const url = this.docs || '/docs.json';
            fetchCorpus(url)
                .then((corpus) => {
                this.corpus = corpus;
                // Redirect legacy ?filename query-param links (the old doc-browser's
                // routing) to the new /slug/ paths.
                const path = legacyQueryPath(location.search, buildSlugMap(corpus));
                if (path) {
                    const legacy = this.mount + path;
                    if (legacy !== location.pathname) {
                        // Different page — navigate to the real pre-rendered static page.
                        location.replace(legacy + location.hash);
                        return;
                    }
                    // Same page — just drop the stale legacy query, no reload.
                    history.replaceState(null, '', legacy + location.hash);
                }
                this.queueRender();
            })
                .catch((error) => console.error('<tosi-doc-system> could not load docs from', url, error));
        }
    }
    render() {
        super.render();
        if (this.suppressed || this.corpus === undefined)
            return;
        // Already mounted: the only live input is an external `route` change (memory
        // routing), which navigates the embedded browser. The appliedRoute guard
        // stops the browser's own write-back to `route` from re-navigating.
        if (this.browser !== undefined) {
            const navigate = this.browser.navigate;
            if (navigate && this.route && this.route !== this.appliedRoute) {
                this.appliedRoute = this.route;
                navigate(this.route);
            }
            return;
        }
        let config = {};
        if (this.config) {
            try {
                config = JSON.parse(this.config);
            }
            catch {
                console.warn('<tosi-doc-system> ignoring invalid config attribute');
            }
        }
        // Nested instances (a live demo of the doc system) must never drive the page
        // URL — force memory routing. A top-level instance opts in via the attribute.
        const nested = this.nestingDepth() >= 1;
        const memory = nested || this.routing === 'memory' || this.routing === 'internal';
        // Adopt the pre-rendered markdown for the landing page so it is hydrated in
        // place, never re-rendered. createDocBrowser grafts this node into its content
        // area; the static nav list (already crawled) is replaced by the reactive one.
        const contentElement = this.querySelector('.doc-content') || undefined;
        // Header-bar links are declared as a real, crawlable list in the static page.
        const navbarLinks = this.parseLinks('.doc-navbar');
        this.appliedRoute = this.route;
        this.browser = createDocBrowser({
            docs: this.corpus,
            routing: memory ? 'memory' : 'path',
            basePath: this.mount,
            aliases: memory ? undefined : this.configAliases(),
            initialRoute: memory ? this.route || undefined : undefined,
            onRouteChange: memory
                ? (slug) => {
                    // Record before reflecting so the resulting render() no-ops.
                    this.appliedRoute = slug;
                    this.route = slug;
                }
                : undefined,
            /*
            The iife sets `xinjs` / `xinjsui`; a site with its own `bundleEntry` has neither, and
            examples there used to get `undefined` for both with no word said (#210 item 4).
      
            `tosijs` falls back to the copy this module already imports — the same instance the
            page's components use, which is the one an example should share state with.
            `tosijs-ui` has no such fallback on purpose: importing the barrel here would put every
            component in every doc site's bundle (#133). A site that wants it in examples supplies
            it, and an example that imports it without one now fails with a sentence saying so
            (`assertContextProvided`).
            */
            context: this.context || {
                tosijs: globalThis.xinjs ?? tosijsModule,
                'tosijs-ui': globalThis.xinjsui,
            },
            projectName: config.projectName,
            projectLinks: config.projectLinks,
            logo: config.logo,
            navbarLinks: navbarLinks.length ? navbarLinks : undefined,
            searchPlaceholder: config.searchPlaceholder,
            accessibility: config.accessibility,
            fileLinks: config.fileLinks,
            contentElement,
        });
        // Add the settings (theme + language) menu — except in a nested demo, where
        // a gear that retints the whole host page would be surprising.
        if (!nested) {
            const header = this.browser.querySelector('header');
            if (header)
                header.append(this.settingsButton());
        }
        this.replaceChildren(this.browser);
        // (The `document.body.style.opacity = '1'` that used to live here is gone. It was
        // the other half of an opacity gate the generated <head> no longer emits — the page
        // is pre-rendered and readable before any JS runs, so there is nothing to reveal.
        // Setting opacity on a body that was never hidden did nothing but keep a stale
        // comment alive, claiming a behavior the release had already removed.)
    }
}
export const tosiDocSystem = TosiDocSystem.elementCreator();
// Register the import-resolver service worker when the build opted in — the config
// global is injected into the page head by orchestrator's importResolverHead (gated on
// SiteConfig.importResolver). Dynamic import keeps tjs-lang/import-resolver out of the
// bundle unless a site actually enables it, and out of a plain component consumer's
// graph entirely. Experimental; 1.7.0 ships with the flag off. See import-resolver-plan.md.
function initImportResolver() {
    if (typeof document === 'undefined')
        return;
    const cfg = globalThis
        .__TOSI_IMPORT_RESOLVER;
    if (!cfg)
        return;
    void import('tjs-lang/import-resolver')
        .then(({ registerImportResolver }) => registerImportResolver(cfg))
        .catch((e) => console.warn('import-resolver: registration failed', e));
}
initImportResolver();
