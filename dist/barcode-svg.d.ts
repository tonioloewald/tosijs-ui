/**
 * The Code 128 symbol values for `text`: a start, the data, the check symbol, the stop. Runs of
 * digits are packed two to a symbol (set C) where that is shorter (at the start or end of the
 * text, four or more; in the middle, six or more); everything else is set B. Throws for a
 * character outside printable ASCII (space to `~`).
 */
export declare function code128Symbols(text: string): number[];
/** The modules from the first bar to the last: `1` a bar, `0` a space. */
export declare function code128Modules(text: string): string;
/**
 * The bars as `[start, width]` runs in modules, for drawing (SVG, PDF), with `quiet` modules of
 * space before the first bar.
 */
export declare function barRuns(modules: string, quiet?: number): Array<[number, number]>;
export interface BarcodeSvgOptions {
    /** Turn it a quarter, the bars running across, to fill a phone held upright. */
    vertical?: boolean;
    /** Modules of space on each side (default 10, the least Code 128 asks for). */
    quiet?: number;
    /** How deep the bars are, as a fraction of the barcode's length (default 0.15). */
    depth?: number;
}
/**
 * `text` as a Code 128 barcode in SVG: black bars on white, edges crisp, stretching to whatever
 * box it is given (`preserveAspectRatio="none"`).
 */
export declare function barcodeSvg(text: string, options?: BarcodeSvgOptions): string;
