/**
 * Calls `changed` with the path of whatever is written, made, moved, or deleted under `paths`.
 * Each may be a folder, a file, or something that isn't there yet.
 */
export declare function watchTree(paths: string[], changed: (file: string) => void): () => void;
