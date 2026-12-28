type BunTest = typeof import('bun:test');
/** What `import.meta.inlineTest` is while the tests run. Anywhere else it is undefined. */
export type InlineTest = Pick<BunTest, 'test' | 'describe' | 'expect' | 'beforeAll' | 'beforeEach' | 'afterAll' | 'afterEach'> & {
    /** A test that needs a real browser: `tosijs-ui/inline-tests/browser` runs it, `bun test` skips it. */
    browserTest: (name: string, fn: () => void | Promise<void>) => void;
};
declare global {
    interface ImportMeta {
        readonly inlineTest?: InlineTest;
    }
}
/**
 * Run every inline test and one-line example in these folders (default `src`). Await it at the
 * top of one test file, and `bun test` finds the rest.
 */
export declare function collectInlineTests(folders?: string | string[]): Promise<void>;
export {};
