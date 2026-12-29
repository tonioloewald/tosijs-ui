export interface LockHolder {
    pid: number;
    /** `tunnel`: in a folder of their own, what keeps a tunnel open (bin/open-tunnel.ts) */
    role: 'dev-server' | 'build' | 'tunnel';
    /** epoch ms. A lock is never stale for being old, only for its process being gone. */
    startedAt: number;
    /**
     * Which run of `pid` took the lock (`processStart().id`), since the system gives a dead
     * process's pid to another. Absent where it can't be read, and in locks from before 1.21.0.
     */
    processStart?: string;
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
        /** the project's name in its site config, since 1.21.4: a folder can hold two */
        project?: string;
        error?: string;
        /** what this server proves it knows, when `/__alive?reach=` asks (reachAnswer), since 1.21.4 */
        id?: string;
        /** in a tunnel's own record: its address, while it is open, and whether that leads here */
        url?: string;
        confirmed?: boolean;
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
}, isAlive: HolderCheck): LockDecision;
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
/** Is the process that took this lock still running? */
export type HolderCheck = (pid: number, holder: LockHolder) => boolean;
/**
 * When the process now at `pid` started: `id` names that run and can only be compared for
 * equality, `at` is epoch ms to the second. Null when the system won't say (no `ps`, a sandbox).
 *
 * On Linux `at` moves with the clock, which a virtual machine sets forward after a sleep, so a
 * server then looks younger than its own lock. `id` there is the kernel's count of ticks since
 * boot, which doesn't move.
 */
export declare function processStart(pid: number): {
    id: string;
    at: number | null;
} | null;
/**
 * The process that took the lock is still running, and it isn't another that got its pid.
 *
 * Alive wasn't enough (#5861): a test lane's server was killed and left its lock, a git helper
 * got its pid three days later, and every build was refused, with advice to stop the helper.
 * `--stop` would have done it.
 */
export declare function isHolderRunning(pid: number, holder: LockHolder, start?: typeof processStart): boolean;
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
    isAlive?: HolderCheck;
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
    isAlive?: HolderCheck;
    pid?: number;
}): AcquiredLock;
