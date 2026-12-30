/** Disabled, by its own attribute or by a fieldset it is in. */
export declare const isDisabled: (control: HTMLElement & {
    disabled?: boolean;
}) => boolean;
/** What a reset goes back to: the value in the markup, as for a native control. */
export declare const markupValue: (control: HTMLElement) => string;
