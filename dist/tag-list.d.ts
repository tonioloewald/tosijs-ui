import { ElementCreator, XinStyleSheet } from 'tosijs';
export { TosiTag, tosiTag } from './tag.js';
interface Tag {
    value: string;
    caption?: string;
    color?: string;
    background?: string;
    icon?: string | HTMLElement;
}
type TagList = (string | Tag | null)[];
declare const TosiTagList_base: import("tosijs").WithAttributes<{
    name: string;
    textEntry: boolean;
    editable: boolean;
    placeholder: string;
    disabled: boolean;
    required: boolean;
}>;
export declare class TosiTagList extends TosiTagList_base {
    #private;
    static preferredTagName: string;
    static lightStyleSpec: XinStyleSheet;
    static formAssociated: boolean;
    value: string;
    get tags(): string[];
    set tags(v: string[]);
    private _availableTags;
    get availableTags(): TagList;
    set availableTags(v: TagList | string);
    private static parseAvailableTagsString;
    connectedCallback(): void;
    pressTag: (event: Event) => void;
    formDisabledCallback(disabled: boolean): void;
    formResetCallback(): void;
    addTag: (tag: string) => void;
    toggleTag: (toggled: string) => void;
    enterTag: (event: KeyboardEvent) => void;
    popSelectMenu: () => void;
    content: () => (HTMLButtonElement | HTMLDivElement)[];
    removeTag: (event: Event) => void;
    render(): void;
}
export declare const tosiTagList: ElementCreator<TosiTagList>;
