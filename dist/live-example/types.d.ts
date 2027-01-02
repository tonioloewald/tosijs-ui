import { PartsMap } from 'tosijs';
import { TosiTabs } from '../tab-selector.js';
import { CodeEditor } from '../code-editor.js';
export interface ExampleContext {
    [key: string]: any;
}
export type Dialect = 'js' | 'ts';
export interface ExampleParts extends PartsMap {
    codeEditors: HTMLElement;
    undo: HTMLButtonElement;
    redo: HTMLButtonElement;
    exampleWidgets: HTMLElement;
    testsCheckbox: HTMLInputElement;
    permalink: HTMLAnchorElement;
    editors: TosiTabs;
    code: HTMLElement;
    sources: HTMLElement;
    style: HTMLStyleElement;
    example: HTMLElement;
    testResults: HTMLElement;
    running: HTMLElement;
    output: HTMLElement;
    js: CodeEditor;
    html: CodeEditor;
    css: CodeEditor;
    test: CodeEditor;
}
export interface RemotePayload {
    remoteKey: string;
    sentAt: number;
    css: string;
    html: string;
    js: string;
    test?: string;
    close?: boolean;
    original?: {
        js?: string;
        html?: string;
        css?: string;
        test?: string;
    };
}
export type TransformFn = (code: string, options?: {
    transforms: ('jsx' | 'typescript' | 'flow' | 'imports')[];
}) => TransformResult | Promise<TransformResult>;
/** What a source's own tests came to (`TransformResult.testRunner`). */
export interface InlineTestResults {
    passed: number;
    failed: number;
    results: {
        description: string;
        passed: boolean;
        error?: string;
    }[];
}
export interface TransformResult {
    code: string;
    /**
     * For a dialect whose source can hold its own tests: an expression that runs them, and gives
     * an `InlineTestResults` or a promise of one. It is evaluated after `code`, in its scope, so it
     * can call what the source declares. It has `expect` as a `test` block does, and anything else it
     * needs it brings: `(() => { ${helpers}; return ${runner} })()`.
     */
    testRunner?: string;
    /**
     * `code` in two parts, from a transform that can separate them:
     * `prelude` is the runtime setup the dialect puts in front (`''` when it needs none), and
     * `body` is what the source itself became. The console needs the split to evaluate one
     * line for its own value, and `body` is what it shows as the JavaScript for that line.
     * Give both or neither.
     */
    prelude?: string;
    body?: string;
}
