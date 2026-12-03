export interface LockHolder {
    pid: number;
    role: 'dev-server' | 'build';
    /** epoch ms, for the message only — staleness is decided by liveness, never by age */
    startedAt: number;
    root: string;
    /** dev server only */
    port?: number;
    /**
     * Dev server only: the loopback tunnel listener, once it has tried to bind one. `error` is
     * set when the bind failed (usually: another process holds the port). Absent when the site
     * config has no `preview.tunnel`, in test mode, or under `DEV_NO_TUNNEL`.
     *
     * `tosijs-tunnel` forwards only to a port recorded here by a live holder. Probing the port
     * alone cannot tell this project's listener from a neighbour's: two projects on adjacent dev
     * ports collide on PORT + 1 by construction (board #4604, GitHub #254).
     */
    tunnel?: {
        port: number;
        error?: string;
    };
}
/** A stable per-project lock path. Two checkouts of one project lock independently. */
export declare function lockPathFor(root: string, dir?: string): string;
export type LockDecision = {
    action: 'take';
} | {
    action: 'reenter';
} | {
    action: 'refuse';
    holder: LockHolder;
};
/**
 * Who gets to write, given who currently holds the lock.
 *
 * Kept separate from the filesystem because every interesting case is a rule, not an I/O
 * result: a dead holder's lock must not wedge the project (a crashed server would otherwise
 * lock the repo until someone found a file they do not know exists), and a dev server
 * running its OWN rebuild must not deadlock against the lock it is holding.
 */
export declare function lockDecision(existing: LockHolder | null, self: {
    pid: number;
}, isAlive: (pid: number) => boolean): LockDecision;
/**
 * The message the refused build prints. Names the holder, and what to do about it.
 *
 * Accepts `null`/`undefined` because the natural way to use this is
 * `describeHolder(currentHolder(root))`, and `currentHolder` returns `null` when nothing
 * holds the lock — which is the ordinary, healthy case. Rendering the alarm template with
 * the fields unfilled ("pid undefined … building in undefined") reported a scary problem
 * that did not exist, in a reader whose entire purpose is answering "who holds this?"
 * (tosijs-ui#123).
 */
export declare function describeHolder(holder: LockHolder | null | undefined): string;
export declare function isProcessAlive(pid: number): boolean;
/**
 * Who, if anyone, holds this project's lock right now — or `null` if nobody live does.
 *
 * Exported so a `--stop` can target THIS project's dev server by pid instead of by argv
 * pattern. `pkill -f 'bun bin/site.ts'` matches every dev server on the machine, because every
 * project on this pipeline runs an identical command line — so a sibling checkout, a worktree
 * or another agent's session dies to a command that reads as "restart mine" (tosijs-ui#117).
 * Observed five times in one working day, twice while a tunnel link was in use by a remote
 * reviewer.
 *
 * The record already existed for the build lock; only a reader and a command were missing.
 */
export declare function currentHolder(root?: string, opts?: {
    dir?: string;
    isAlive?: (pid: number) => boolean;
}): LockHolder | null;
/**
 * Add facts to the record this process holds, such as the dev server's tunnel listener.
 * Writes only when the lock is still ours, so a late call cannot overwrite a holder that took
 * over a stale lock. Returns whether it wrote.
 */
export declare function recordInLock(root: string, facts: Pick<LockHolder, 'tunnel'>, opts?: {
    dir?: string;
    pid?: number;
}): boolean;
export interface AcquiredLock {
    ok: boolean;
    holder?: LockHolder;
    release: () => void;
}
/**
 * Claim the output tree, or report who has it.
 *
 * `release` is always safe to call — including after a re-entrant acquire, where it
 * deliberately does nothing so an inner build cannot release the dev server's lock.
 */
export declare function acquireBuildLock(root: string, role: LockHolder['role'], opts?: {
    port?: number;
    dir?: string;
    isAlive?: (pid: number) => boolean;
    pid?: number;
}): AcquiredLock;
