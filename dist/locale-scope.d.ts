/**
 * The language set by `lang` on a node or its nearest ancestor below `<html>`, looking through
 * shadow roots to their hosts. `undefined` when nothing sets one (or the nearest is `lang=""`),
 * meaning the app's locale applies.
 */
export declare function scopedLocale(node: Node | null | undefined): string | undefined;
/** `localize`, in the language of the part of the page `node` is in. */
export declare const localizeAt: (node: Node, ref: string, values?: Record<string, unknown> | null) => string;
export declare const onLanguageChange: WeakMap<Element, () => void>;
/** Whether `node` is `root` or inside it, looking through shadow roots to their hosts. */
export declare function isWithin(node: Node, root: Node): boolean;
