export interface ChecklistHandlerOptions {
    /** The folder `tosijs-checklist` posts to: `checklistDirFor(projectRoot)`. */
    dir: string;
    /**
     * Who may read the list and answer it. `true` admits, `false` refuses with a 403, and a
     * `Response` is sent as it is (a redirect to a login page, say). On this machine only, and over
     * plain http: `loopbackHost`, not `() => true`.
     */
    admit: (request: Request) => boolean | Response | Promise<boolean | Response>;
    /** Where the endpoints live. Default `/__checklist`, which is where the panel looks. */
    endpoint?: string;
}
/**
 * For `admit`, on a server for this machine only: was it asked for by this machine's own name?
 *
 * Listening on 127.0.0.1 is not enough over plain http. Another site can have its name lead to your
 * machine, and its pages are then your server's own origin, as far as the browser can tell. Over
 * https the certificate doesn't have that name, and the browser refuses.
 */
export declare function loopbackHost(request: Request): boolean;
export declare function checklistHandler(options: ChecklistHandlerOptions): (request: Request) => Promise<Response | null>;
