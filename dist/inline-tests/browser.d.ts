export interface InlineTestResult {
    /** The file, the `describe`s around it, and the test's own name. */
    name: string;
    /** What went wrong, if it did. */
    error?: string;
}
/** The part of a Playwright `Page` this uses, so there is no version of Playwright to agree with. */
export interface TestPage {
    route(url: string, handler: (route: {
        fulfill(response: {
            contentType: string;
            body: string;
        }): Promise<void>;
    }) => unknown): Promise<unknown>;
    goto(url: string): Promise<unknown>;
    addScriptTag(options: {
        content: string;
    }): Promise<unknown>;
    evaluate<T>(script: string): Promise<T>;
}
/**
 * Run every `browserTest` in these folders (default `src`) in the page, one at a time. Throws if
 * one fails, or if there are none; otherwise returns what ran.
 */
export declare function runBrowserTests(page: TestPage, folders?: string | string[]): Promise<InlineTestResult[]>;
