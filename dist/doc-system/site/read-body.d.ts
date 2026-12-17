/** The body's bytes, or `null` once it is over `maxBytes`. */
export declare function readBodyCapped(request: Request, maxBytes: number): Promise<Uint8Array | null>;
/**
 * A stream's bytes, or `null` once it is over `maxBytes`, cancelling it there. One copy: the
 * checklist's gzip reader had its own, whose unguarded cancel turned an over-size answer into
 * "not valid gzip" (400) rather than 413 when the decompressor rejected the cancel (#5455).
 */
export declare function readStreamCapped(stream: ReadableStream<Uint8Array>, maxBytes: number): Promise<Uint8Array | null>;
/** The body as UTF-8 text, or `null` once it is over `maxBytes`. */
export declare function readTextCapped(request: Request, maxBytes: number): Promise<string | null>;
/**
 * The body parsed as JSON: `{ value }`, `{ tooLarge: true }`, or `{ invalid: true }` when it is
 * not JSON.
 */
export declare function readJsonCapped(request: Request, maxBytes: number): Promise<{
    value: unknown;
} | {
    tooLarge: true;
} | {
    invalid: true;
}>;
