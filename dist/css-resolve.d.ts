/** The units a length field offers. */
export declare const LENGTH_UNITS: string[];
/**
 * `16px` → `{ amount: 16, unit: 'px' }`; null for anything else: `calc(…)`, a `var()`, or a number
 * with no unit, which is a length only when it is 0.
 */
export declare function splitLength(value: string): {
    amount: number;
    unit: string;
} | null;
/**
 * What a colour value comes to inside `scope`, as `#rrggbb` (or `#rrggbbaa` when translucent):
 * variables substituted, `color-mix()` mixed, any colour space converted. Null for what isn't a
 * colour, and where the browser cannot tell (no canvas).
 */
export declare function resolveColor(scope: Element | ShadowRoot, value: string): string | null;
/** What a length value comes to inside `scope` (`calc(var(--h) / 2)` → `16px`), or null. */
export declare const resolveLength: (scope: Element | ShadowRoot, value: string) => string | null;
