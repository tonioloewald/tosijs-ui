import { ElementCreator } from 'tosijs';
import type { FloatPosition } from './pop-float.js';
/** What a scroll that moves a float's anchor does to it. `follow` re-positions it beside the anchor. */
export type RemainOnScroll = 'hide' | 'remove' | 'remain' | 'follow';
declare const TosiFloat_base: import("tosijs").WithAttributes<{
    drag: boolean;
    remainOnResize: "hide" | "remove" | "remain";
    remainOnScroll: RemainOnScroll;
}>;
export declare class TosiFloat extends TosiFloat_base {
    static preferredTagName: string;
    static floats: Set<TosiFloat>;
    /**
     * The element this float was popped from (set by `popFloat`). Only a scroll that moves it
     * (the page, or a scroller containing it) triggers `remainOnScroll`. `null`: any scroll does.
     */
    anchor: Element | null;
    /**
     * The position it was asked for against its anchor (set by `positionFloat`), so it can be
     * re-fitted when the visible viewport changes. `null`: never positioned against an anchor.
     */
    anchorPosition: FloatPosition | null;
    /** @internal Called when it leaves the page, by whatever hand; not when it is moved. */
    whenRemoved: (() => void) | null;
    content: HTMLSlotElement;
    static shadowStyleSpec: {
        ':host': {
            position: string;
        };
        ':host([popover])': {
            inset: string;
            width: string;
            height: string;
            margin: number;
            border: number;
            padding: number;
            overflow: string;
            color: string;
            background: string;
        };
    };
    reposition: (event: Event) => void;
    connectedCallback(): void;
    disconnectedCallback(): void;
}
export declare const tosiFloat: ElementCreator<TosiFloat>;
/** @internal Exported for pop-float's `follow`; not supported API. */
export declare function scrollMovesAnchor(scrolled: EventTarget | null, anchor: Element | null): boolean;
export {};
