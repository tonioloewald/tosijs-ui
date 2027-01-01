/*
The links of the built site, followed (#6377).

The other checks read what an author wrote; this one reads what the build made of it, from both
addresses a page has. `/menu` and `/menu/` are one page, and a relative link means something else
on each: four links on ui.tosijs.net were dead on the first and not on the second, until 1.22.5,
and nothing said so.

Only the pages the build makes are read (an app in a static folder is its author's), and only links
and images within the site.
*/
import { existsSync, readdirSync, statSync } from 'fs';
import { anchorOf, isScriptedAnchor, pageLinks } from './build-warnings.js';
import { isRelativeMarkdownLink } from '../routing.js';
/** Links with a check of their own, by what the author wrote: bare names and `.md` files. */
const isReportedElsewhere = (href) => /^[\w-]+\/?$/.test(href) || isRelativeMarkdownLink(href);
/** The dead links and images of each page, by its address. None: an empty map. */
export async function deadSiteLinks(outputDir, basePath = '/') {
    const base = basePath.replace(/\/$/, '');
    const isFile = (path) => {
        const file = outputDir + path;
        return existsSync(file) && statSync(file).isFile();
    };
    // What a host answers a path with, and for most paths it has been asked before.
    const answers = new Map();
    const fileAt = (path) => {
        let file = answers.get(path);
        if (file === undefined) {
            const tries = path.endsWith('/')
                ? [`${path}index.html`]
                : [path, `${path}.html`, `${path}/index.html`];
            file = tries.find(isFile) ?? null;
            answers.set(path, file);
        }
        return file;
    };
    const pages = new Map();
    for (const name of readdirSync(outputDir, { recursive: true })) {
        if (!name.endsWith('.html'))
            continue;
        const html = await Bun.file(`${outputDir}/${name}`).text();
        if (html.includes('<tosi-doc-system'))
            pages.set(`/${name.replaceAll('\\', '/')}`, pageLinks(html));
    }
    const dead = new Map();
    // `/menu/` before `/menu`, so a link dead on both is shown as it is written on the first.
    const inOrder = [...pages].sort(([a], [b]) => +b.endsWith('/index.html') - +a.endsWith('/index.html'));
    for (const [file, { links }] of inOrder) {
        const at = file.replace(/(?:index)?\.html$/, '');
        const page = at.replace(/(.)\/$/, '$1');
        for (const { href, image } of links) {
            if (!href || /^(?:[a-z][a-z\d+.-]*:|\/\/|#|\?)/i.test(href))
                continue;
            const url = new URL(href, `https://x${base}${at}`);
            let path = url.pathname;
            try {
                path = decodeURIComponent(path);
            }
            catch {
                // a stray % — look it up as written
            }
            if (base && (path === base || path.startsWith(`${base}/`)))
                path = path.slice(base.length) || '/';
            const reached = fileAt(path);
            const anchor = anchorOf(url.hash);
            const ids = reached && !image && pages.get(reached)?.ids;
            if (reached && (!ids || isScriptedAnchor(anchor) || ids.has(anchor)))
                continue;
            const found = dead.get(page) ?? new Map();
            const target = reached ? `${path}#${anchor}` : path;
            if (!found.has(target))
                found.set(target, !reached && isReportedElsewhere(href) ? '' : href);
            dead.set(page, found);
        }
    }
    return new Map([...dead].flatMap(([page, found]) => {
        const hrefs = [...found.values()].filter(Boolean);
        return hrefs.length ? [[page, hrefs]] : [];
    }));
}
const SHOWN = 30;
/** What the build says of them, or null when every link arrives. */
export function deadLinksWarning(dead) {
    if (!dead.size)
        return null;
    const lines = [...dead].map(([page, hrefs]) => `    ${page}: ${hrefs.join(', ')}`);
    const more = lines.length - SHOWN;
    return (`\n⚠️  Links that reach nothing on the built site. Correct them, or write one to something\n` +
        `    only the host serves in full (https://…). With your GitHub address in\n` +
        `    projectLinks.github, one to a file git tracks goes to it there:\n` +
        lines.slice(0, SHOWN).join('\n') +
        (more > 0 ? `\n    … and ${more} more page(s)` : '') +
        '\n');
}
