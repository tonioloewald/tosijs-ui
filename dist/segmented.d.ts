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
    disabled: boolean;
}>;
export declare class TosiSegmented extends TosiSegmented_base {
    #private;
    static preferredTagName: string;
    static formAssociated: boolean;
    private _choices;
    get choices(): Choice[];
    set choices(v: Choice[] | string);
    value: string;
    formDisabledCallback(): void;
    formResetCallback(): void;
    get values(): string[];
    content: () => (HTMLDivElement | HTMLSlotElement)[];
    static shadowStyleSpec: {
        ':host, :host > *': {
            touchAction: string;
        };
        ':host': {
            display: string;
            gap: string;
            alignItems: string;
        };
        ':host, :host::part(options)': {
            flexDirection: string;
        };
        ':host(:disabled)': {
            pointerEvents: string;
            opacity: string;
        };
        ':host .option': {
            backgroundImage: string;
            transition: string;
            display: string;
            alignItems: string;
            gap: string;
            gridTemplateColumns: string;
            padding: string;
            font: string;
        };
        ':host .option:active': {
            _tosiPressAmount: string;
            opacity: string;
            transitionDuration: string;
        };
        ':host .option:focus': {
            outline: string;
            boxShadow: string;
            borderRadius: string;
        };
        ':host .option.current': {
            color: string;
            backgroundColor: string;
        };
        ':host .option.current:focus': {
            boxShadow: string;
        };
        ':host svg': {
            height: string;
            stroke: string;
        };
        ':host .option.no-icon': {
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
    handleChange: (event?: Event) => void;
    handleClick: (event: Event) => void;
    handleKey: (event: KeyboardEvent) => void;
    focusChosen: (event: Event) => void;
    attachShadow(init: ShadowRootInit): ShadowRoot;
    focus(options?: FocusOptions): void;
    connectedCallback(): void;
    private get _choicesWithOther();
    get isOtherValue(): boolean;
    render(): void;
}
export declare const tosiSegmented: ElementCreator<TosiSegmented>;
export {};
