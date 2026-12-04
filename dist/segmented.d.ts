import { ElementCreator } from 'tosijs';
import type { IconElement } from './icon-types.js';
interface Choice {
    icon?: string | IconElement;
    value: string;
    caption: string;
}
declare const TosiSegmented_base: import("tosijs").WithAttributes<{
    direction: string;
    other: string;
    multiple: boolean;
    name: string;
    placeholder: string;
    localized: boolean;
    required: boolean;
}>;
export declare class TosiSegmented extends TosiSegmented_base {
    static preferredTagName: string;
    static formAssociated: boolean;
    private _choices;
    get choices(): Choice[];
    set choices(v: Choice[] | string);
    private static parseChoicesString;
    value: string;
    formDisabledCallback(disabled: boolean): void;
    formResetCallback(): void;
    get values(): string[];
    content: () => (HTMLSlotElement | HTMLDivElement)[];
    static shadowStyleSpec: {
        ':host': {
            display: string;
            gap: string;
            alignItems: string;
        };
        ':host, :host::part(options)': {
            flexDirection: string;
        };
        ':host label': {
            backgroundImage: string;
            transition: string;
            display: string;
            alignItems: string;
            gap: string;
            gridTemplateColumns: string;
            padding: string;
            font: string;
        };
        ':host label:active': {
            _tosiPressAmount: string;
            opacity: string;
            transitionDuration: string;
        };
        ':host label:focus': {
            outline: string;
            boxShadow: string;
            borderRadius: string;
        };
        ':host label.current': {
            color: string;
            backgroundColor: string;
        };
        ':host label.current:focus': {
            boxShadow: string;
        };
        ':host svg': {
            height: string;
            stroke: string;
        };
        ':host label.no-icon': {
            gap: number;
            gridTemplateColumns: string;
        };
        ':host input[type="radio"], :host input[type="checkbox"]': {
            visibility: string;
        };
        ':host::part(options)': {
            display: string;
            borderRadius: string;
            background: string;
            color: string;
            overflow: string;
            alignItems: string;
        };
        ':host::part(custom)': {
            padding: string;
            color: string;
            background: string;
            font: string;
            border: string;
            outline: string;
        };
        ':host::part(custom)::placeholder': {
            color: string;
            opacity: string;
        };
    };
    private syncCurrent;
    handleChange: () => void;
    handleKey: (event: KeyboardEvent) => void;
    connectedCallback(): void;
    private get _choicesWithOther();
    get isOtherValue(): boolean;
    render(): void;
}
/** @deprecated Use TosiSegmented instead */
export type XinSegmented = TosiSegmented;
/** @deprecated Use TosiSegmented instead */
export declare const XinSegmented: typeof TosiSegmented;
export declare const tosiSegmented: ElementCreator<TosiSegmented>;
/** @deprecated Use tosiSegmented instead (tag is now tosi-segmented) */
export declare const xinSegmented: ElementCreator<TosiSegmented>;
export {};
