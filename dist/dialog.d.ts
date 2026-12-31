import { Component, PartsMap } from 'tosijs';
interface DialogParts extends PartsMap {
    dialog: HTMLDialogElement;
    ok: HTMLButtonElement;
}
/** Options for `TosiDialog.alert`, `confirm` and `prompt`. */
export interface DialogOptions {
    /** The heading. Default: Alert, Confirm or Prompt, localized. */
    title?: string;
    /** The OK button's caption. Name what it does ("Delete request"). Default: OK, localized. */
    ok?: string;
    /** The Cancel button's caption (`confirm` and `prompt`). Default: Cancel, localized. */
    cancel?: string;
    /** A destructive action: the OK button looks it, and Cancel takes the first focus. */
    danger?: boolean;
    /** The message, title and captions are keys in your localization table: translate them. */
    localized?: boolean;
    /**
     * The language to show it in, when not the app's: sets `lang` on the dialog, so its words and
     * anything localized inside it follow. A payer's confirmation beside a seller's UI.
     */
    lang?: string;
}
/** Options for `TosiDialog.prompt`. */
export interface PromptOptions extends DialogOptions {
    /** What the field starts with. */
    value?: string;
}
export declare class TosiDialog extends Component<DialogParts> {
    #private;
    static preferredTagName: string;
    static lightStyleSpec: {
        ':host > dialog::backdrop': {
            backdropFilter: string;
        };
        ':host > dialog:not([open])': {
            display: string;
        };
        ':host > dialog[open]': {
            minWidth: number;
            border: number;
            borderRadius: string;
            overflow: string;
            maxHeight: string;
            padding: number;
            display: string;
            flexDirection: string;
            gap: number;
            _dialogShadow: string;
            _dialogBackground: string;
            backdropFilter: string;
            _dialogColor: string;
            boxShadow: string;
            background: string;
            color: string;
        };
        ':host > dialog > :where(:not(tosi-float, tosi-notification))': {
            padding: string;
        };
        ':host > dialog > header': {
            display: string;
            justifyContent: string;
            gap: number;
        };
        ':host > dialog > footer': {
            display: string;
            justifyContent: string;
            gap: number;
            paddingBottom: number;
        };
        ':host > dialog > footer > tosi-slot': {
            display: string;
        };
        ':host > dialog > footer > button.danger': {
            background: string;
            color: string;
        };
    };
    static alert(message: string, options?: string | DialogOptions): Promise<void>;
    static confirm(message: string, options?: string | DialogOptions): Promise<boolean>;
    static prompt(message: string, options?: string | PromptOptions, currentValue?: string): Promise<string | null>;
    removeOnClose: boolean;
    closeOnBackgroundClick: boolean;
    constructor();
    /**
    Called before the dialog closes, with the reason (`'confirm'`, `'cancel'`, or whatever was
    passed to `close()`). Return `false` — or a Promise resolving to `false` — to refuse the
    close, e.g. while an async save is in flight: a dialog that cannot be cancelled must not
    look as though it was.
    */
    dialogWillClose: (_reason?: string) => void | boolean | Promise<void | boolean>;
    initialFocus(): void;
    showModal: () => Promise<string | null>;
    describedBy: Element | null;
    /**
    Close the dialog unless `dialogWillClose` vetoes it. Returns whether it closed — a Promise
    of that when `dialogWillClose` is async.
    */
    close: (reason?: string) => boolean | Promise<boolean>;
    handleCancel: (event: Event) => void;
    handleNativeClose: () => void;
    disconnectedCallback(): void;
    ok: () => void;
    content: () => HTMLDialogElement;
}
export declare const tosiDialog: import("tosijs").ElementCreator<TosiDialog>;
export {};
