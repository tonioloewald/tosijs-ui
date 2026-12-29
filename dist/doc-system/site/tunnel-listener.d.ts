import { type LockHolder } from './build-lock.js';
/**
 * What a dev server answers when `/__alive?reach=<nonce>` asks which one it is: something only
 * the server with this id can say, and nobody can repeat, since each asker brings a nonce of its
 * own. Servers before 1.21.4 answer any question there with an empty 204.
 */
export declare const reachAnswer: (id: string, nonce: string) => string;
export interface TunnelListenerFacts {
    /** this project's lock holder, or null when nothing live holds it */
    holder: LockHolder | null;
    /** where the lock was looked up, for the message */
    root: string;
    /** the dev port the bin resolved (it asks this port for links) */
    devPort: number;
    /** the loopback port the bin would forward */
    tunnelLocalPort: number;
    /** the site config has a `preview.tunnel` block (the dev server opens a listener only then) */
    hasTunnelConfig: boolean;
}
/**
 * The first live holder among `roots` (the config's directory, then the cwd), or null. One that says
 * it is another project's is passed over: with `--config` for a project elsewhere, the cwd's own
 * dev server isn't the one that was asked for.
 */
export declare function findProjectHolder(roots: string[], lookup?: (root: string) => LockHolder | null, projectName?: string): {
    holder: LockHolder | null;
    root: string;
};
/**
 * Why asking `devPort` would not reach this project's dev server, or null when it would.
 * `--link` asks the dev server for a token, so a neighbour on that port would mint ITS link.
 */
export declare function devServerProblem(facts: Pick<TunnelListenerFacts, 'holder' | 'root' | 'devPort'>): string | null;
/**
 * Why forwarding `tunnelLocalPort` would not reach this project's tunnel listener, or null when
 * it would. The bin refuses on any answer but null, unless `--local-port` names the port
 * explicitly (a site served by something other than `devServer`, GitHub #254).
 */
export declare function tunnelListenerProblem(facts: TunnelListenerFacts): string | null;
