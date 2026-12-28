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
export type VisitorAnswer = {
    name: string;
} | {
    refused: string;
} | 'busy';
/** Asks the command, a few at a time. */
export declare function visitorCheck(command: string[], { timeoutMs, refusedMs }?: {
    timeoutMs?: number | undefined;
    refusedMs?: number | undefined;
}): (key: string, origin: string) => Promise<VisitorAnswer>;
