/** What of a `KeyboardEvent` is read here. */
interface Keydown {
    key?: string;
    code?: string;
    ctrlKey?: boolean;
    metaKey?: boolean;
    altKey?: boolean;
    shiftKey?: boolean;
}
/** @internal */
export declare const isMac: () => boolean;
/** @internal Is this something people type in? */
export declare const isTextEntry: (el: unknown) => boolean;
/** @internal */
export declare function isTyping(event: Keydown, mac?: boolean): boolean;
/** @internal Is it this key, by the name a shortcut gives it, in lower case? */
export declare function isKey(event: Keydown, name: string): boolean;
export {};
