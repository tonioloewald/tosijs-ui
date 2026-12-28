import type { InlineTestResult } from './browser.js';
export declare function inlineTestOf(name: string): unknown;
/** One at a time: they share the page, its focus and its layout. */
export declare function runGroups(): Promise<InlineTestResult[]>;
