export interface BoundedResult {
    stdout: string;
    stderr: string;
    /** null when it was ended by a signal */
    code: number | null;
    timedOut: boolean;
}
export interface BoundedOptions {
    timeoutMs: number;
    cwd?: string;
    env?: Record<string, string | undefined>;
    /** how long it has to end by itself once told to, before it is killed (0: killed at once) */
    graceMs?: number;
    /** how long its output may be silent, once it has ended, before that is taken for all of it */
    lingerMs?: number;
    /** how much of each output to keep, in characters; the rest is read and dropped */
    maxOutput?: number;
    /** it is left to finish if this process ends: half a commit is worse than one nobody waits for */
    finishesAlone?: boolean;
}
export declare function runBounded(argv: string[], { timeoutMs, cwd, env, graceMs, lingerMs, maxOutput, finishesAlone, }: BoundedOptions): Promise<BoundedResult>;
/** What a command prints, or an error if it fails or takes too long: for `ps`, `lsof` and the like. */
export declare function outputOf(argv: string[], timeoutMs?: number): Promise<string>;
