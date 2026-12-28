export interface VisitorSettings {
    /** The command and its first arguments. */
    check: string[];
    signIn?: string;
}
export declare function resolveVisitorSettings(read: (name: string) => string | undefined): {
    settings: VisitorSettings | null;
    problems: string[];
};
/** Where somebody without a session can sign in, to come back to `url`. */
export declare const visitorSignInUrl: ({ signIn }: VisitorSettings, url: string) => string | undefined;
/**
 * Who is asking, from `X-Forwarded-For`: the last address, which the tunnel's proxy wrote. A visitor
 * can write the ones before it. An IPv6 connection has a whole /64 to ask from, so that is the name.
 */
export declare function visitorAddress(forwardedFor: string | null): string | undefined;
/** `'refused'`: without asking. */
export type VisitorAnswer = {
    name: string;
} | {
    refused: string;
} | 'refused' | 'busy';
/** Asks the command, a few at a time and one for each visitor. */
export declare function visitorCheck(command: string[], { timeoutMs, refusedMs, badKeysMs, }?: {
    timeoutMs?: number | undefined;
    refusedMs?: number | undefined;
    badKeysMs?: number | undefined;
}): (key: string, origin: string, visitor?: string) => Promise<VisitorAnswer>;
