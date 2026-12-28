export interface TestOnlyImport {
    file: string;
    /** What it imports, as the file spells it. */
    from: string;
    /** The same import, written for the inside of a test. */
    instead: string;
}
/** What one adds to a minified bundle of its file, in bytes. Null when it can't be bundled. */
type Cost = number | null;
/**
 * The imports only a file's inline tests use: without the tests, none of their names is left.
 * `guarded` is the file's code with them, from `guardIn`.
 */
export declare function testOnlyImports(file: string, source: string, guarded: string): TestOnlyImport[];
/** What each of them costs. In a process of its own: `Bun.build` never gives its memory back. */
export declare function costsOf(imports: TestOnlyImport[]): Promise<Cost[]>;
/** Says which of these imports make what ships bigger, by how much, and what to write instead. */
export declare function warnOfCosts(all: TestOnlyImport[], root: string): Promise<void>;
export {};
