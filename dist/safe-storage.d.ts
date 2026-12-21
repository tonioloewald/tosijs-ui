/** Which storage: `localStorage` (the default) or this tab's `sessionStorage`. */
export type StorageArea = 'local' | 'session';
/** The stored value, or `null` when there is none or storage is unavailable. */
export declare function storageGet(key: string, which?: StorageArea): string | null;
/** Store a value; false when storage is unavailable or full. */
export declare function storageSet(key: string, value: string, which?: StorageArea): boolean;
/** Remove a value; false when storage is unavailable. */
export declare function storageRemove(key: string, which?: StorageArea): boolean;
