/** What the process that keeps the tunnel open is told (bin/tunnel-auto.ts). */
export interface TunnelFacts {
    host: string;
    projectName: string;
    /** the folder this dev server was started in */
    checkout: string;
    /** its tunnel listener, and what it answers to (reachAnswer) */
    server: {
        port: number;
        id: string;
    };
    url?: string;
    remotePort?: number;
    staticUrl?: string;
    path?: string;
    caddySitesDir?: string;
    /** PREVIEW_TUNNEL_OPENED: a command to run once it is open */
    opened?: string;
}
export type AutoTunnel = {
    open: true;
    host: string;
    opened?: string;
}
/** `why` is for the terminal; without it there is nothing to say */
 | {
    open: false;
    why?: string;
};
/** Should this dev server open its tunnel? */
export declare function autoTunnel(of: {
    hasTunnel: boolean;
    /** the config's own `preview.host` */
    projectHost?: string;
    /** a session is needed even to look, as by default */
    requireToken: boolean;
    testMode?: boolean;
    env: Record<string, string | undefined>;
    readSecret: (name: string) => string | undefined;
}): AutoTunnel;
/** Split into words, keeping what is in double quotes whole. There is no shell. */
export declare const words: (command: string) => string[];
/**
 * Tell a service of the machine's own that the address is live: a board that links to it, say.
 * `{name}` and `{url}` are the project's. Null when it went well, or there is nothing to run.
 */
export declare function runOpened(command: string | undefined, name: string, url: string, timeoutMs?: number): Promise<string | null>;
/** What the terminal says about an address once it is open: who gets in, and how the rest do. */
export declare function openLines(of: {
    url: string;
    /** a visitor check is set up (visitor-check.ts) */
    visitors: boolean;
    /** where its people sign in */
    signIn?: string;
}): string[];
export declare const CHECKLIST_LINE = "To have a person check something here: `tosijs-checklist post` (--help shows a list). They answer on the page.";
/** How that process ends: closed, and no more to say, or */
export declare const TUNNEL_CLOSED = 0;
/** somebody else has this checkout's tunnel open, and has been named. */
export declare const TUNNEL_NOT_OURS = 3;
/** Start the process that keeps the tunnel open. `onUp` gets the address, once. */
export declare function openTunnel(facts: TunnelFacts, onUp: (url: string) => void): void;
