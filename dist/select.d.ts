import { ElementCreator, ElementProps, PartsMap } from 'tosijs';
import { MenuItem } from './menu.js';
type OptionRequest = () => Promise<string | undefined>;
export interface SelectOption {
    icon?: string | HTMLElement;
    caption: string;
    value: string | OptionRequest;
    /** A keyboard shortcut (menu syntax, e.g. `^1`), shown in the popup; picks the option (#188). */
    shortcut?: string;
    tooltip?: string;
    properties?: ElementProps;
}
export interface SelectOptionSubmenu {
    icon?: string | HTMLElement;
    caption: string;
    options: SelectOptions;
    tooltip?: string;
    properties?: ElementProps;
}
export type SelectOptions = Array<string | null | SelectOption | SelectOptionSubmenu>;
interface SelectParts extends PartsMap {
    button: HTMLButtonElement;
    caption: HTMLSpanElement;
    field: HTMLDivElement;
    value: HTMLInputElement;
}
declare const TosiSelect_base: import("tosijs").WithAttributes<{
    editable: boolean;
    placeholder: string;
    showIcon: boolean;
    hideCaption: boolean;
    localized: boolean;
    disabled: boolean;
    required: boolean;
    name: string;
    menuClass: string;
    placeholderIcon: string;
}>;
export declare class TosiSelect extends TosiSelect_base<SelectParts> {
    static preferredTagName: string;
    static formAssociated: boolean;
    static lightStyleSpec: {
        ':host': {
            '--gap': string;
            '--touch-size': string;
            '--padding': string;
            '--value-padding': string;
            '--icon-width': string;
            '--fieldWidth': string;
            display: string;
            position: string;
        };
        ':host button': {
            display: string;
            alignItems: string;
            justifyItems: string;
            gap: string;
            textAlign: string;
            height: string;
            padding: string;
            position: string;
            width: string;
        };
        ':host:not([show-icon]) button > :first-child': {
            display: string;
        };
        ':host[show-icon] button, :host[show-icon] [part="field"]': {
            paddingInlineStart: string;
        };
        ':host[show-icon] button > span:first-child:empty, :host[show-icon] [part="field"] > span:first-child:empty': {
            width: string;
            flexShrink: string;
        };
        ':host button > .-placeholder:first-child, :host [part="field"] > .-placeholder:first-child': {
            opacity: string;
        };
        ':host button > :first-child, :host button > svg:last-child, :host [part="field"] > :first-child, :host [part="field"] > svg:last-child': {
            color: string;
        };
        ':host[hide-caption] button > :nth-child(2)': {
            display: string;
        };
        ':host[show-icon][hide-caption] button': {
            gap: string;
        };
        ':host [part="caption"]': {
            width: string;
            padding: string;
            flex: string;
            overflow: string;
            textOverflow: string;
            whiteSpace: string;
        };
        ':host [part="caption"].-placeholder': {
            opacity: string;
        };
        ':host [part="field"]': {
            display: string;
            alignItems: string;
            gap: string;
            height: string;
            padding: string;
            width: string;
            borderRadius: string;
            boxShadow: string;
        };
        ':host:not([show-icon]) [part="field"] > :first-child': {
            display: string;
        };
        ':host [part="field"][hidden], :host [part="button"][hidden]': {
            display: string;
        };
        ':host [part="field"] > svg': {
            cursor: string;
        };
        ':host [part="value"]': {
            width: string;
            padding: string;
            height: string;
            lineHeight: string;
            boxShadow: string;
            whiteSpace: string;
            outline: string;
            background: string;
            flex: string;
        };
        ':host [part="value"]:not(:focus)': {
            overflow: string;
            textOverflow: string;
            background: string;
        };
    };
    private _options;
    get options(): SelectOptions;
    set options(v: SelectOptions | string);
    private static parseOptionsString;
    value: string;
    filter: string;
    private isExpanded;
    formDisabledCallback(disabled: boolean): void;
    formResetCallback(): void;
    private setValue;
    private getValue;
    get selectOptions(): SelectOptions;
    private buildOptionMenuItem;
    poppedOptions: MenuItem[];
    get optionsMenu(): MenuItem[];
    handleChange: (event: Event) => void;
    handleKey: (event: KeyboardEvent) => void;
    private accessibleName;
    filterMenu: (...args: any[]) => void;
    popOptions: (event?: Event) => void;
    private updateAriaExpanded;
    content: () => (HTMLDivElement | HTMLButtonElement)[];
    get allOptions(): SelectOption[];
    findOption(): SelectOption;
    localeChanged: () => void;
    handleShortcut: (event: KeyboardEvent) => void;
    connectedCallback(): void;
    disconnectedCallback(): void;
    render(): void;
}
/** @deprecated Use TosiSelect instead */
export type XinSelect = TosiSelect;
/** @deprecated Use TosiSelect instead */
export declare const XinSelect: typeof TosiSelect;
export declare const tosiSelect: ElementCreator<TosiSelect>;
/** @deprecated Use tosiSelect instead (tag is now tosi-select) */
export declare const xinSelect: ElementCreator<TosiSelect>;
export {};
