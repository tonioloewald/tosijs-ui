export interface LastGood {
    /** Where the copy is, or null when there was no folder to keep. */
    readonly path: string | null;
    /** The build passed: the copy can go. */
    drop(): void;
    /** The build failed: the folder is what it was, or gone if there was none. Throws if it can't be. */
    restore(): void;
}
/** Move `dir` aside, as `<dir>.last-good`. Nothing is there until the build makes it again. */
export declare function keepLastGood(dir: string): LastGood;
