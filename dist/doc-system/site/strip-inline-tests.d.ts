import type * as TypeScript from 'typescript';
/** For every `bun build` of something that ships. In `Bun.build`, the same as a `define`. */
export declare const NO_INLINE_TESTS = "--define=import.meta.inlineTest=false";
/**
 * Whether a bundle still has inline tests in it, because its build forgot the define. The second
 * name is what the first becomes when `bun build` reads the define in bunfig.toml.
 */
export declare const shipsInlineTests: (js: string) => boolean;
/** `js` with its guarded statements gone, and the lines of any guard that couldn't go. */
export declare function withoutInlineTests(js: string, ts: typeof TypeScript): {
    js: string;
    left: number[];
};
/**
 * Cut the inline tests out of the .js files that `tsc` wrote in `dir`. Returns the guards it had
 * to leave, as `file:line`: one inside a function, or with an `else`, is part of the program.
 * Needs the project's own `typescript`.
 */
export declare function stripInlineTests(dir: string): string[];
