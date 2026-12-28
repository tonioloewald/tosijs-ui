import { ExampleContext, TransformFn } from './types.js';
export interface TestResult {
    name: string;
    passed: boolean;
    error?: string;
}
export interface TestResults {
    passed: number;
    failed: number;
    tests: TestResult[];
}
export declare const EDITED_RESULT_NOTE = "(ran an edit saved in this browser, not the source)";
export declare function labelEditedResults(results: TestResults, edited: boolean): TestResults;
/**
 * The block a matcher is in, so that a failure can quote its line. Handed to each block's own
 * `expect`, and read when it fails: blocks run at the same time, and one held for all of them had
 * a failure quoting another block's source (#4349).
 */
type SourceOf = () => string | null;
interface Matchers {
    toBe: (expected: unknown) => void;
    toEqual: (expected: unknown) => void;
    toBeTruthy: () => void;
    toBeFalsy: () => void;
    toBeNull: () => void;
    toBeUndefined: () => void;
    toBeDefined: () => void;
    toContain: (item: unknown) => void;
    toHaveLength: (length: number) => void;
    toMatch: (pattern: RegExp) => void;
    toBeGreaterThan: (n: number) => void;
    toBeGreaterThanOrEqual: (n: number) => void;
    toBeLessThan: (n: number) => void;
    toBeLessThanOrEqual: (n: number) => void;
    /** Floating-point comparison. `digits` is decimal places, default 2 — jest's semantics. */
    toBeCloseTo: (n: number, digits?: number) => void;
    toBeInstanceOf: (cls: new (...args: unknown[]) => unknown) => void;
    not: Matchers;
}
/** Default timeout for individual tests (ms) */
export declare const TEST_TIMEOUT = 5000;
export declare function expect(value: unknown): Matchers;
/**
 * Wait for a specified number of milliseconds
 */
export declare function waitMs(ms: number): Promise<void>;
/**
 * Wait for an element matching the selector to appear in the preview
 * @param preview - The preview element to search within
 * @param selector - CSS selector to find
 * @param timeout - Maximum time to wait in ms (default: 1000)
 */
export declare function waitFor(preview: HTMLElement, selector: string, timeout?: number): Promise<Element>;
export interface TestContext {
    expect: typeof expect;
    test: (name: string, fn: () => void | Promise<void>) => void;
    describe: (name: string, fn: () => void) => void;
}
/**
 * Create a test context that collects results.
 * Returns the context and a `pending` promise array that must be awaited
 * to capture async test results.
 */
export declare function createTestContext(results: TestResult[], timeout?: number, sourceOf?: SourceOf): TestContext & {
    pending: Promise<void>[];
};
/**
 * Run test code and collect results
 */
export declare function runTests(testCode: string, preview: HTMLElement, context: ExampleContext, transform: TransformFn): Promise<TestResults>;
export {};
