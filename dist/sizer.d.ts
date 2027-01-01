import { Component as XinComponent, ElementCreator } from 'tosijs';
export declare class TosiSizer extends XinComponent {
    static preferredTagName: string;
    target?: HTMLElement | null;
    static shadowStyleSpec: {
        ':host': {
            _resizeIconFill: string;
            display: string;
            position: string;
            bottom: number;
            right: number;
            padding: number;
            width: number;
            height: number;
            opacity: number;
            transition: string;
        };
        '@media (hover: hover)': {
            ':host(:hover)': {
                opacity: number;
            };
        };
        ':host svg': {
            width: number;
            height: number;
            stroke: string;
        };
    };
    content: import("./icon-types.js").IconElement;
    get minSize(): {
        width: number;
        height: number;
    };
    resizeTarget: (event: Event) => void;
    connectedCallback(): void;
}
export declare const tosiSizer: ElementCreator<TosiSizer>;
