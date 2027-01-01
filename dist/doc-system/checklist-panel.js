/*
The doc site's test checklist (#4147): a badge on every page the dev server serves while an
agent's list is waiting, and a floating panel to answer it in.

Each 👍 or 👎 sends the answer with a schematic of the page as it is at that moment (see
page-schematic.ts), so the agent sees what the reader saw. Comments are sent as they change,
without a new schematic. Answers are saved on the server as they are given, so a closed tab
loses nothing, and the panel reopens after a navigation that reloads the page.

A deployed site has no endpoint, so nothing here runs there; a reader the server does not
admit (over the tunnel without an edit session) gets no badge.

Outside the doc site, import it from `tosijs-ui/checklist-panel` and call `watchChecklist()`
on pages served by a server that mounts `checklistHandler` (`tosijs-ui/site`).
*/
import { StyleSheet, elements } from 'tosijs';
import { tosiFloat } from '../float.js';
import { tosiChecklist, } from '../checklist.js';
import { pageSchematic } from '../page-schematic.js';
import { checklistSections, fetchChecklist, sendChecklistAnswer, setChecklistEndpoint, } from './checklist-client.js';
import { storageGet, storageRemove, storageSet } from '../safe-storage.js';
const { div, span, button } = elements;
/** Left out of the schematic: the panel and the badge are not the page under test. */
const SKIP = '[data-schematic-skip]';
const OPEN_KEY = 'tosi-checklist-open';
const ITEM_KEY = 'tosi-checklist-item';
const POLL_MS = 15_000;
const COMMENT_PAUSE_MS = 600;
let state = null;
let panel = null;
let badge = null;
let started = false;
// Answers given here whose save has not landed yet (waiting out the pause, or in flight).
const unsaved = new Map();
// Saves any comment still waiting out its pause (closing, or leaving the page).
let flushComments = () => { };
// With storage blocked, the panel just won't reopen by itself.
const remember = (open) => {
    if (open)
        storageSet(OPEN_KEY, '1', 'session');
    else
        storageRemove(OPEN_KEY, 'session');
};
const remembered = () => storageGet(OPEN_KEY, 'session') === '1';
/*
The item on show, while the panel is open. An item's link loads its page, and the panel that comes
back there has to be on that item, answered or not. Closed and opened again, it starts on the
first one still to check.
*/
const rememberItem = (listId, itemId) => storageSet(ITEM_KEY, JSON.stringify([listId, itemId]), 'session');
const rememberedItem = (listId) => {
    try {
        const [list, item] = JSON.parse(storageGet(ITEM_KEY, 'session') ?? '[]');
        return list === listId && typeof item === 'string' ? item : null;
    }
    catch {
        return null;
    }
};
// Where the panel opens, and the gap it keeps from the edges of the screen.
const TOP = 64;
const EDGE = 16;
/*
The room below a panel whose top is at `top`. Mobile Safari's 100vh is the height with its
toolbars HIDDEN, so with them showing the bottom of the panel sat under the toolbar: the reader
dragged it up to reach the last item and lost the title bar off the top. 100svh is the height
with the toolbars showing, the least the screen ever gives.
*/
const roomBelow = (top) => `calc(100svh - ${top + EDGE}px - env(safe-area-inset-bottom, 0px))`;
// Fixed colours, like the theme editor's panel: the page's theme cannot make it unreadable.
const panelStyles = {
    '.checklist-panel': {
        position: 'fixed',
        top: `${TOP}px`,
        right: `${EDGE}px`,
        zIndex: '1000',
        width: `min(420px, calc(100vw - ${2 * EDGE}px))`,
        // for a browser without svh
        maxHeight: `calc(100vh - ${TOP + EDGE}px)`,
        display: 'flex',
        flexDirection: 'column',
        background: '#ffffff',
        color: '#222222',
        borderRadius: '10px',
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.25)',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '16px',
        colorScheme: 'light',
    },
    '@supports (height: 100svh)': {
        '.checklist-panel': { maxHeight: roomBelow(TOP) },
    },
    '.checklist-panel tosi-checklist': {
        overflowY: 'auto',
        // Scrolling past the end of the list does not scroll the page behind it, which on a phone
        // also slides the browser's toolbars in and out under the reader's thumb.
        overscrollBehavior: 'contain',
        minHeight: '0',
        padding: '8px 12px',
    },
    '.checklist-panel-title, .checklist-panel-status': {
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        padding: '8px 12px',
    },
    '.checklist-panel-title': {
        cursor: 'move',
        fontWeight: '600',
        borderBottom: '1px solid #e4e4e4',
    },
    '.checklist-panel-title span': { flex: '1' },
    '.checklist-panel-status': {
        borderTop: '1px solid #e4e4e4',
        color: '#555',
        minHeight: '1.4em',
    },
    '.checklist-panel-status:empty': { display: 'none' },
    '.checklist-panel button.close': {
        padding: '2px 10px',
        border: '1px solid #bbb',
        borderRadius: '4px',
        background: '#f5f5f5',
        color: '#222',
        font: 'inherit',
        cursor: 'pointer',
    },
    '.checklist-badge': {
        position: 'fixed',
        left: '16px',
        bottom: '16px',
        zIndex: '1000',
        padding: '8px 14px',
        border: 'none',
        borderRadius: '999px',
        background: '#0064d2',
        color: '#ffffff',
        font: '600 14px system-ui, -apple-system, sans-serif',
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.25)',
        cursor: 'pointer',
    },
    '.checklist-badge:focus-visible, .checklist-panel button:focus-visible': {
        outline: '2px solid #222',
        outlineOffset: '2px',
    },
};
let styled = false;
const ensureStyles = () => {
    if (styled)
        return;
    StyleSheet('tosi-checklist-panel', panelStyles);
    styled = true;
};
function updateBadge() {
    const waiting = state && state.open > 0 && !panel?.isConnected;
    if (!waiting) {
        badge?.remove();
        return;
    }
    ensureStyles();
    if (!badge) {
        badge = button({
            class: 'checklist-badge',
            dataSchematicSkip: '',
            onClick: () => void openChecklist(),
        });
    }
    const open = state.open;
    badge.textContent = `${open} ${open === 1 ? 'check' : 'checks'} waiting`;
    badge.setAttribute('aria-label', `Test checklist: ${badge.textContent}`);
    if (!badge.isConnected)
        document.body.append(badge);
}
/** Whether there is a list to answer (for the settings menu). */
export const checklistWaiting = () => state !== null;
async function refresh() {
    const next = await fetchChecklist();
    const replaced = next?.list?.id !== state?.list?.id;
    state = next;
    const editor = panel?.querySelector('tosi-checklist');
    if (editor) {
        if (!state) {
            closeChecklist();
            return;
        }
        if (replaced) {
            unsaved.clear();
            editor.value = state.list;
            editor.answers = state.answers;
        }
        else {
            // What this reader has given and not yet seen saved wins over the server's copy.
            editor.answers = { ...state.answers, ...Object.fromEntries(unsaved) };
        }
    }
    updateBadge();
}
const clamp = (value, low, high) => Math.round(Math.max(low, Math.min(value, high)));
/*
After a drag, put the panel back on screen with its title bar where it can be grabbed again, and
fit it to the room below wherever it was put, so its last item can still be scrolled to.
*/
function keepInView() {
    if (!panel?.isConnected || !panel.style.top)
        return; // never dragged: the stylesheet places it
    const vv = window.visualViewport;
    const visible = vv
        ? {
            top: vv.offsetTop,
            left: vv.offsetLeft,
            bottom: vv.offsetTop + vv.height,
            right: vv.offsetLeft + vv.width,
        }
        : { top: 0, left: 0, bottom: innerHeight, right: innerWidth };
    const title = panel.querySelector('.checklist-panel-title');
    const top = clamp(panel.offsetTop, visible.top + EDGE, visible.bottom - (title?.offsetHeight ?? 0) - EDGE);
    const left = clamp(panel.offsetLeft, visible.left + EDGE, visible.right - panel.offsetWidth - EDGE);
    panel.style.top = `${top}px`;
    panel.style.left = `${left}px`;
    panel.style.maxHeight = roomBelow(top);
}
/** Close the panel; the badge comes back while there is something left to check. */
export function closeChecklist() {
    flushComments();
    window.removeEventListener('mouseup', keepInView);
    panel?.remove();
    panel = null;
    remember(false);
    storageRemove(ITEM_KEY, 'session');
    updateBadge();
}
/** Open the panel, or bring it forward. */
export async function openChecklist() {
    if (panel?.isConnected) {
        panel.querySelector('tosi-checklist')?.focus();
        return;
    }
    if (!state)
        await refresh();
    if (!state?.list)
        return;
    ensureStyles();
    const status = span({ class: 'checklist-panel-status', role: 'status' });
    const editor = tosiChecklist({
        class: 'no-drag',
        paged: true,
        value: state.list,
        answers: state.answers,
        shown: rememberedItem(state.list.id),
    });
    editor.addEventListener('item-shown', (event) => {
        if (state?.list)
            rememberItem(state.list.id, event.detail.itemId);
    });
    // One send at a time, so an older comment never lands after a newer one.
    let sending = Promise.resolve();
    // The list is the one answered when the change was made, so a replaced list is a 409.
    const send = (change, listId) => (sending = sending.then(async () => {
        const problem = await sendChecklistAnswer({
            listId,
            itemId: change.itemId,
            verdict: change.verdict,
            comment: change.comment,
            page: location.href,
            ...(change.changed === 'verdict'
                ? { schematic: pageSchematic({ skip: SKIP }) }
                : {}),
        });
        // Problems only. A "Saving…" line showed and hid itself on every pause in typing, and
        // the panel jumped a line each time under the reader's thumb.
        status.textContent = problem ?? '';
        if (problem) {
            // Keep unsaved entry intact so refresh() does not wipe user input on transient errors (#5408).
            await refresh();
        }
        else {
            const sent = unsaved.get(change.itemId);
            if (!pending.has(change.itemId) &&
                sent?.verdict === change.verdict &&
                sent?.comment === change.comment) {
                unsaved.delete(change.itemId);
            }
            if (state) {
                state.answers = {
                    ...state.answers,
                    [change.itemId]: {
                        verdict: change.verdict,
                        comment: change.comment,
                    },
                };
                state.open = editorOpenCount(editor);
            }
        }
    }));
    // Comments save as they are typed, once typing pauses; a verdict saves at once.
    const typed = new Map();
    const pending = new Map();
    const flush = (itemId) => {
        clearTimeout(typed.get(itemId));
        typed.delete(itemId);
        const queued = pending.get(itemId);
        pending.delete(itemId);
        if (queued)
            send(queued.change, queued.listId);
    };
    flushComments = () => [...pending.keys()].forEach(flush);
    editor.addEventListener('change', (event) => {
        const change = event.detail;
        if (!change?.itemId || !state?.list)
            return;
        const listId = state.list.id;
        unsaved.set(change.itemId, {
            verdict: change.verdict,
            comment: change.comment,
        });
        if (change.changed === 'comment') {
            pending.set(change.itemId, { change, listId });
            clearTimeout(typed.get(change.itemId));
            typed.set(change.itemId, setTimeout(() => flush(change.itemId), COMMENT_PAUSE_MS));
            return;
        }
        // A verdict carries the comment as it stands, so a pending one is superseded.
        clearTimeout(typed.get(change.itemId));
        typed.delete(change.itemId);
        pending.delete(change.itemId);
        send(change, listId);
    });
    panel = tosiFloat({
        drag: true,
        remainOnResize: 'remain',
        remainOnScroll: 'remain',
        class: 'checklist-panel',
        role: 'dialog',
        ariaLabel: 'Test checklist',
        dataSchematicSkip: '',
    }, div({ class: 'checklist-panel-title' }, span('Test checklist'), button({
        class: 'close no-drag',
        ariaLabel: 'Close the test checklist',
        onClick: closeChecklist,
    }, '×')), editor, status);
    // A touch drag ends on the panel; a mouse drag ends on the overlay that tracks it.
    panel.addEventListener('touchend', keepInView, { passive: true });
    panel.addEventListener('touchcancel', keepInView, { passive: true });
    window.addEventListener('mouseup', keepInView);
    document.body.append(panel);
    remember(true);
    updateBadge();
}
// From the list and answers in hand, not the editor's shadow DOM (#5455).
function editorOpenCount(editor) {
    return checklistSections(editor.value)
        .flatMap((section) => section.items)
        .filter((item) => !editor.answers[item.id]?.verdict).length;
}
/**
 * Show a badge while a list is waiting, and the panel to answer it. Call it once, on pages
 * served by a server with the endpoints; only in development, since anyone the server admits
 * sees the list. The doc site calls it for you.
 */
export function watchChecklist(options = {}) {
    // A test runner's hidden frame or an embedded example is not where anyone answers.
    if (started || window.top !== window)
        return;
    if (options.endpoint)
        setChecklistEndpoint(options.endpoint);
    started = true;
    void refresh().then(() => {
        if (state && remembered())
            void openChecklist();
    });
    // A list posted after the page loaded shows up within POLL_MS, or when the tab comes back.
    setInterval(() => {
        if (document.visibilityState === 'visible')
            void refresh();
    }, POLL_MS);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible')
            void refresh();
        else
            flushComments();
    });
    window.addEventListener('pagehide', () => flushComments());
}
export { setChecklistEndpoint } from './checklist-client.js';
