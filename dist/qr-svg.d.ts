/** How much of the code can be lost and still read: about 7%, 15%, 25% or 30%. */
export type QrErrorCorrection = 'L' | 'M' | 'Q' | 'H';
/** The most bytes of text a QR code of `version` (1–40) holds at an error correction level. */
export declare function qrByteCapacity(version: number, errorCorrection?: QrErrorCorrection): number;
export interface QrOptions {
    /**
     * How much can be lost and still read: default `'M'`, as a European payment QR asks, or
     * `'H'` with a logo.
     */
    errorCorrection?: QrErrorCorrection;
    /** One of the eight masks, rather than the one that reads best. For tests. */
    mask?: number;
    /**
     * Clear a square in the middle for a logo, as a fraction of the code's width (not counting
     * the quiet zone): `0.25` for a quarter. Throws if the square would hide more than the code
     * can spare, naming the largest that fits.
     */
    logo?: number;
}
/** The square a logo clears: modules from the code's top-left corner (no quiet zone). */
export interface QrLogoArea {
    x: number;
    y: number;
    size: number;
}
/**
 * Where a logo `logo` wide (a fraction of the width) sits in a code `modules` wide: whole
 * modules, an odd number of them, so it is centred.
 */
export declare function qrLogoArea(modules: number, logo: number): QrLogoArea;
/** The QR code for `text` as rows of modules, `true` for dark, without the quiet zone. */
export declare function qrMatrix(text: string, options?: QrOptions): boolean[][];
/** Each row's dark runs as `[x, y, width]`, for drawing (SVG, PDF). */
export declare function qrRuns(matrix: boolean[][]): Array<[number, number, number]>;
/** Whether a module is part of one of the three finders (the corner "eyes"), 7 by 7. */
export declare function isQrFinder(x: number, y: number, modules: number): boolean;
export interface QrSvgOptions extends QrOptions {
    /** Modules of light margin around the code (default 4, which scanners need). */
    quiet?: number;
    /** An image to draw in the logo's square (needs `logo`), a module in from its edges. */
    logoHref?: string;
}
/**
 * `text` as a QR code in SVG: dark on light, edges crisp, with its quiet zone. The finders (the
 * corner "eyes") are a path of their own, `class="finder"`, so a brand can colour them; the rest
 * is `class="dark"`, and the background `class="light"`.
 */
export declare function qrSvg(text: string, options?: QrSvgOptions): string;
