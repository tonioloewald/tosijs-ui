import { ElementCreator } from 'tosijs';
export type OtpCharset = 'numeric' | 'alphanumeric';
/**
 * The characters of `text` that a code of `charset` may hold: digits, or letters (upper-cased)
 * and digits. Full-width digits, which some keyboards type, count as digits.
 *
 * @example cleanCode('12-34 56') // '123456'
 * @example cleanCode('１２３') // '123'
 * @example cleanCode('ab-1c', 'alphanumeric') // 'AB1C'
 */
export declare function cleanCode(text: string, charset?: OtpCharset): string;
/**
 * The code a piece of text holds, or `null`: the text itself with spaces, dashes and dots
 * between its characters dropped (`123 456`, `123-456`), or the one code of `length` in a
 * message (`Your code is 123456`). Two different codes in one text is no code.
 */
export declare function codeInText(text: string, length: number, charset?: OtpCharset): string | null;
/**
 * What typing or pasting `text` over the selection `[start, end)` makes of `value`, and where
 * the caret goes. Over a collapsed caret it replaces as many characters as it brings, as
 * typing over a filled box does; the result is cut to `length`.
 */
export declare function insertCode(value: string, start: number, end: number, text: string, length: number): {
    value: string;
    caret: number;
};
declare const TosiOtp_base: import("tosijs").WithAttributes<{
    length: number;
    charset: OtpCharset;
    groups: string;
    masked: boolean;
    label: string;
    error: string;
    invalid: boolean;
    disabled: boolean;
    required: boolean;
    name: string;
    webOtp: boolean;
}>;
export declare class TosiOtp extends TosiOtp_base {
    #private;
    static preferredTagName: string;
    static formAssociated: boolean;
    value: string;
    static shadowStyleSpec: {
        ':host': {
            display: string;
            position: string;
        };
        ':host [part="field"]': {
            position: string;
            display: string;
        };
        ':host [part="boxes"]': {
            display: string;
            gap: string;
            pointerEvents: string;
        };
        ':host .box': {
            display: string;
            alignItems: string;
            justifyContent: string;
            boxSizing: string;
            width: string;
            height: string;
            fontSize: string;
            fontVariantNumeric: string;
            borderRadius: string;
            background: string;
            boxShadow: string;
            transition: string;
        };
        ':host .box.active': {
            boxShadow: string;
        };
        ':host .separator': {
            width: string;
        };
        ':host .invalid .box': {
            boxShadow: string;
        };
        ':host .invalid .box.active': {
            boxShadow: string;
        };
        ':host .box.caret::after': {
            content: string;
            width: string;
            height: string;
            background: string;
            animation: string;
        };
        '@keyframes tosi-otp-blink': {
            '50%': {
                opacity: number;
            };
        };
        ':host .shake': {
            animation: string;
        };
        '@keyframes tosi-otp-shake': {
            '0%, 100%': {
                transform: string;
            };
            '20%, 60%': {
                transform: string;
            };
            '40%, 80%': {
                transform: string;
            };
        };
        '@media (prefers-reduced-motion: reduce)': {
            ':host .shake, :host .box.caret::after': {
                animation: string;
            };
        };
        ':host input': {
            position: string;
            inset: number;
            width: string;
            height: string;
            boxSizing: string;
            margin: number;
            padding: number;
            border: string;
            outline: string;
            boxShadow: string;
            background: string;
            color: string;
            caretColor: string;
            fontSize: string;
            cursor: string;
            appearance: string;
        };
        ':host input::selection': {
            background: string;
            color: string;
        };
        ':host input.masked': {
            '-webkit-text-security': string;
        };
        ':host(:disabled) [part="field"]': {
            opacity: number;
        };
        ':host [part="error"]': {
            marginTop: string;
            fontSize: string;
            color: string;
        };
        ':host [part="error"]:empty': {
            display: string;
        };
    };
    private boxes;
    private layout;
    private completed;
    private wasInvalid;
    private focusedAtPointerDown;
    private smsAbort?;
    private smsAsked;
    private get size();
    private commit;
    private insert;
    handleBeforeInput: (event: InputEvent) => void;
    handleInput: () => void;
    private selecting;
    private select;
    handleFocus: () => void;
    handleBlur: () => void;
    handlePointerDown: () => void;
    handleClick: (event: MouseEvent) => void;
    drawBoxes: () => void;
    content: () => HTMLDivElement[];
    private accessibleName;
    validateValue(): void;
    private listenForSms;
    private stopListeningForSms;
    attachShadow(init: ShadowRootInit): ShadowRoot;
    connectedCallback(): void;
    formDisabledCallback(): void;
    disconnectedCallback(): void;
    render(): void;
}
export declare const tosiOtp: ElementCreator<TosiOtp>;
export {};
