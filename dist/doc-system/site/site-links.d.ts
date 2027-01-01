/** The dead links and images of each page, by its address. None: an empty map. */
export declare function deadSiteLinks(outputDir: string, basePath?: string): Promise<Map<string, string[]>>;
/** What the build says of them, or null when every link arrives. */
export declare function deadLinksWarning(dead: Map<string, string[]>): string | null;
