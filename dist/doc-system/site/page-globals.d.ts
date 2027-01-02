import type { ExampleTab, ExampleView } from '../example-policy.js';
import type { ImportResolver } from '../../live-example/import-url.js';
export interface PageGlobalsConfig {
    liveExamples?: 'auto' | 'opt-in' | 'no-code';
    exampleConsole?: boolean;
    exampleTabs?: ExampleTab[];
    exampleView?: ExampleView;
    dialects?: string[];
    importResolver?: boolean | ImportResolver;
}
/**
 * A site config switch set to a value nothing reads, or null. Each silently fell back to its
 * default: `liveExamples: 'nocode'` ran every example on a site meant to run none (under a CSP
 * that was the point), and `kind: 'Book'` built a documentation site (1.17.0 review).
 */
export declare function siteSwitchProblem(config: {
    liveExamples?: string;
    kind?: string;
    exampleView?: string;
    importResolver?: boolean | {
        defaultCdn?: string;
    };
}): string | null;
export declare function pageGlobalsHead(config: PageGlobalsConfig): string;
