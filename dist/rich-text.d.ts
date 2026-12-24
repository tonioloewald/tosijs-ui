import { ElementCreator, PartsMap, XinStyleSheet } from 'tosijs';
import type { IconElement } from './icon-types.js';
import { TosiSelect } from './select.js';
export declare function blockStyle(options?: {
    caption: string;
    tagType: string;
}[]): TosiSelect;
export declare function commandButton(title: string, dataCommand: string, icon: IconElement): HTMLButtonElement;
export declare const richTextWidgets: () => HTMLSpanElement[];
interface EditorParts extends PartsMap {
    toolbar: HTMLElement;
    doc: HTMLElement;
    content: HTMLElement;
}
declare const RichText_base: import("tosijs").WithAttributes<{
    widgets: "none" | "minimal" | "default";
    name: string;
    required: boolean;
}>;
export declare class RichText extends RichText_base<EditorParts> {
    #private;
    static preferredTagName: string;
    static lightStyleSpec: XinStyleSheet;
    static formAssociated: boolean;
    private isInitialized;
    private savedValue;
    formDisabledCallback(disabled: boolean): void;
    formResetCallback(): void;
    private _value;
    get value(): string;
    set value(docHtml: string);
    blockElement(elt: Node): Element | undefined;
    get selectedBlocks(): any[];
    get selectedText(): string;
    selectionChange: (event: Event, editor: RichText) => void;
    private _updatingBlockStyle;
    handleSelectChange: (event: Event) => void;
    handleButtonClick: (event: Event) => void;
    content: any[];
    doCommand(command?: string): void;
    updateBlockStyle(): void;
    /** Says on each toggle button whether it is on for the selection. */
    private updateToggles;
    private hasContent;
    handleInput: () => void;
    private updateValidity;
    connectedCallback(): void;
    disconnectedCallback(): void;
    private handleSelectionChange;
    render(): void;
}
export declare const tosiRichText: ElementCreator<RichText>;
/** @deprecated Use tosiRichText instead (tag is now <tosi-rich-text>) */
export declare const richText: ElementCreator<RichText>;
export {};
