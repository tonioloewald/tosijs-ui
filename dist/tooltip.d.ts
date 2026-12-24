export interface TooltipOptions {
    convertTitles?: boolean;
    delay?: number;
    localize?: boolean;
}
/**
 * Show tooltips on this page. Call it once; calling it again changes the options.
 */
export declare function initTooltips({ convertTitles, delay, localize, }?: TooltipOptions): void;
