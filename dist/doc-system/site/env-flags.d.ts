/**
 * On, off, or undefined where it isn't set (or set to nothing). Anything but a word for off is on:
 * who sets `DEV_NO_WATCH=yes` means it.
 */
export declare function envFlag(value: string | undefined): boolean | undefined;
/**
 * The same for a setting that opens something to the network: on only for a word that says so.
 * `HALTIJA_DEV=none` was on, by the rule above (1.22.0 security review).
 */
export declare function envOpens(value: string | undefined): boolean | undefined;
/** Is this a CI runner? Most set `CI=true`, some `CI=1` or their own name. */
export declare const inCI: (env?: Record<string, string | undefined>) => boolean;
