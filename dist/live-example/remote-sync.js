import { storageGet, storageSet } from '../safe-storage.js';
export const STORAGE_KEY = 'live-example-payload';
/**
 * A random v4 UUID. `crypto.randomUUID` exists only in a secure context (https or
 * localhost); over plain http it is missing, and calling it in a class field stopped every
 * live example constructing, so the doc site never hydrated (#3764). `getRandomValues` is
 * available everywhere.
 */
export function randomId() {
    if (typeof crypto.randomUUID === 'function')
        return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
export function createRemoteKey(prefix, uuid, remoteId) {
    return remoteId !== '' ? `${prefix}-${remoteId}` : `${prefix}-${uuid}`;
}
export function sendPayload(storageKey, payload) {
    if (!storageSet(storageKey, JSON.stringify(payload))) {
        console.warn('live-example: could not write to localStorage');
    }
}
export function parsePayload(data) {
    if (data === null)
        return null;
    try {
        return JSON.parse(data);
    }
    catch {
        return null;
    }
}
export function openEditorWindow(prefix, uuid, storageKey, remoteKey, code, 
// Passed through so the pop-out window can offer the full menu (Save / View
// changes): the source↔doc key rides the URL; the pristine snapshot the payload.
meta) {
    const params = new URLSearchParams({ [prefix]: uuid });
    if (meta?.sourceFile && meta.ordinal != null) {
        params.set('sf', meta.sourceFile);
        params.set('ord', meta.ordinal);
    }
    const url = new URL(window.location.href);
    url.hash = '';
    url.search = params.toString();
    const href = url.toString();
    sendPayload(storageKey, {
        remoteKey,
        sentAt: Date.now(),
        ...code,
        original: meta?.original,
    });
    window.open(href);
}
export function sendCloseSignal(storageKey, remoteKey) {
    sendPayload(storageKey, {
        remoteKey,
        sentAt: Date.now(),
        css: '',
        html: '',
        js: '',
        close: true,
    });
}
const hasBroadcastChannel = typeof BroadcastChannel !== 'undefined';
/**
 * Manager for remote window synchronization.
 *
 * Primary transport: BroadcastChannel (reliable, instant, works when
 * tabs close). Falls back to localStorage polling for environments
 * that lack BroadcastChannel (e.g. older Quest 3 browser builds).
 *
 * localStorage is still used for the initial payload (persisted so the
 * new window can read it on first render).
 */
export class RemoteSyncManager {
    storageKey;
    remoteKey;
    lastUpdate = 0;
    interval;
    channel;
    listening = false;
    onReceive;
    constructor(storageKey, remoteKey, onReceive) {
        this.storageKey = storageKey;
        this.remoteKey = remoteKey;
        this.onReceive = onReceive;
    }
    handlePayload = (payload) => {
        if (payload.sentAt <= this.lastUpdate)
            return;
        if (payload.remoteKey !== this.remoteKey)
            return;
        this.lastUpdate = payload.sentAt;
        this.onReceive(payload);
    };
    /** Handle incoming BroadcastChannel messages */
    handleMessage = (event) => {
        const payload = event.data;
        if (payload)
            this.handlePayload(payload);
    };
    /** Polling fallback — reads from localStorage */
    handlePoll = () => {
        const payload = parsePayload(storageGet(this.storageKey));
        if (payload)
            this.handlePayload(payload);
    };
    startListening() {
        if (this.listening)
            return;
        this.listening = true;
        /*
        A sandboxed iframe or blocked site data refuses the channel with a SecurityError, which
        threw out of a live example's connectedCallback (#5458). Polling below still works there.
        */
        if (hasBroadcastChannel) {
            try {
                this.channel = new BroadcastChannel(this.storageKey);
                this.channel.onmessage = this.handleMessage;
            }
            catch {
                this.channel = undefined;
            }
        }
        // Polling fallback — covers environments without BroadcastChannel
        // and catches the initial localStorage payload written before the
        // remote window's BroadcastChannel is ready.
        this.interval = setInterval(this.handlePoll, 500);
    }
    stopListening() {
        if (!this.listening)
            return;
        this.listening = false;
        if (this.channel) {
            this.channel.close();
            this.channel = undefined;
        }
        if (this.interval) {
            clearInterval(this.interval);
            this.interval = undefined;
        }
    }
    send(code) {
        const payload = {
            remoteKey: this.remoteKey,
            sentAt: Date.now(),
            ...code,
        };
        // Write to localStorage (persistence for initial load + fallback)
        sendPayload(this.storageKey, payload);
        // Broadcast for instant delivery
        if (this.channel) {
            this.channel.postMessage(payload);
        }
    }
    sendClose() {
        const payload = {
            remoteKey: this.remoteKey,
            sentAt: Date.now(),
            css: '',
            html: '',
            js: '',
            close: true,
        };
        sendPayload(this.storageKey, payload);
        if (this.channel) {
            this.channel.postMessage(payload);
        }
    }
}
