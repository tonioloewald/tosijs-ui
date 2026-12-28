/** The TypeScript files under `dir`, tests and declarations left out. */
export declare function sourceFiles(dir: string): string[];
export declare const loaderOf: (file: string) => "ts" | "tsx";
/** The JavaScript, with the names nothing uses gone from its imports. */
export declare function transpile(source: string, loader: 'ts' | 'tsx', guard?: string): string;
/**
 * A file's code if it uses the guard, or null: a comment or a string that names it doesn't count.
 * The code comes without its comments. A file that imports `bun:test` runs tests, and has none to
 * be collected.
 */
export declare function guardIn(file: string, source: string): string | null;
/** Whether an expression parses. */
export declare function isValid(expression: string): boolean;
