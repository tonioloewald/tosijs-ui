import { ElementCreator } from 'tosijs';
import type { ExampleTab, ExampleView } from '../doc-system/example-policy.js';
import { ExampleContext } from './types.js';
import type { LiveExample } from './component.js';
/**
 * Find and replace sequences of code blocks with live examples
 */
/**
 * How fences are treated when no per-fence mode says otherwise.
 *
 * `'auto'` (default) — the five executable languages run, which is every corpus written
 * before 1.15 and stays correct for a component library's docs.
 * `'opt-in'` — nothing runs unless its fence asks, via `:inline` / `:iframe` / `:ide`.
 */
import type { ExamplePolicy } from '../doc-system/example-policy.js';
export type { ExamplePolicy };
/** The subset valid for `SiteConfig.liveExamples` — `'none'` is a build target, not a site. */
export type SiteExamplePolicy = Exclude<ExamplePolicy, 'none'>;
export declare function examplePolicy(): ExamplePolicy;
export declare function siteExampleTabs(): ExampleTab[] | undefined;
/** Set the tabs every example's code panel shows; `undefined` restores the default. */
export declare function setExampleTabs(tabs: ExampleTab[] | undefined): void;
export declare function siteExampleView(): ExampleView | undefined;
/** Set the view every example opens in; `undefined` restores the default. */
export declare function setExampleView(view: ExampleView | undefined): void;
export declare function setExamplePolicy(policy: ExamplePolicy): void;
export declare function insertExamples(element: HTMLElement, context: ExampleContext, liveExampleCreator: ElementCreator<LiveExample>, liveExampleTagName: string, sourceFile?: string): void;
