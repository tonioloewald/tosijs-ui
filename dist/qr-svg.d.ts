/** How much of the code can be lost and still read: about 7%, 15%, 25% or 30%. */
export type QrErrorCorrection = 'L' | 'M' | 'Q' | 'H';
/** The most bytes of text a QR code of `version` (1–40) holds at an error correction level. */
export declare function qrByteCapacity(version: number, errorCorrection?: QrErrorCorrection): number;
export interface QrOptions {
    /** How much can be lost and still read (default `'M'`, as a European payment QR asks). */
    errorCorrection?: QrErrorCorrection;
    /** One of the eight masks, rather than the one that reads best. For tests. */
    mask?: number;
}
/** The QR code for `text` as rows of modules, `true` for dark, without the quiet zone. */
export declare function qrMatrix(text: string, options?: QrOptions): boolean[][];
/** Each row's dark runs as `[x, y, width]`, for drawing (SVG, PDF). */
export declare function qrRuns(matrix: boolean[][]): Array<[number, number, number]>;
export interface QrSvgOptions extends QrOptions {
    /** Modules of light margin around the code (default 4, which scanners need). */
    quiet?: number;
}
/** `text` as a QR code in SVG: black on white, edges crisp, with its quiet zone. */
export declare function qrSvg(text: string, options?: QrSvgOptions): string;
