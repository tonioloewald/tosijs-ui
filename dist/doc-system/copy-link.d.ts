/** Copy a link's full address, and say so. */
export declare function copyLink(href: string): Promise<void>;
/** The click handler of a link that copies itself. */
export declare const copyClickedLink: (event: MouseEvent) => void;
