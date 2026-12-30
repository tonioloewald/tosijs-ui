/**
 * Whether this server starts the channel, by which an agent drives the page: what the config says,
 * unless `HALTIJA_DEV` says otherwise. Never in CI, where there is no agent at the other end.
 */
export declare function haltijaWanted(config: boolean | 'tunnel' | undefined, env: Record<string, string | undefined>): boolean;
/** What the relay needs of the upstream socket: the browser WebSocket's surface. */
export interface RelayUpstream {
    send(frame: string | Uint8Array<ArrayBuffer>): void;
    close(): void;
    onopen: (() => void) | null;
    onmessage: ((event: {
        data: unknown;
    }) => void) | null;
    onclose: (() => void) | null;
    onerror: (() => void) | null;
}
/** What the relay needs of the page's socket (Bun's ServerWebSocket). */
export interface RelayClient {
    send(data: any): void;
    close(code?: number, reason?: string): void;
}
/**
 * How much a page may send before haltija's channel answers. Haltija's handshake is a few
 * hundred bytes; a page that queues a megabyte is looping, and the dev server lives for days.
 */
export declare const RELAY_QUEUE_MAX_BYTES: number;
/** Bun `websocket` handlers that relay each page socket to its own upstream from `connect`. */
export declare function haltijaRelayHandlers(connect: () => RelayUpstream, onUnreachable?: () => void): {
    open(ws: RelayClient): void;
    message(ws: RelayClient, message: string | Uint8Array<ArrayBuffer>): void;
    close(ws: RelayClient): void;
};
