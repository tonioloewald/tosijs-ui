import { Component } from 'tosijs';
interface NotificationSpec {
    message: string;
    type?: 'success' | 'info' | 'log' | 'warn' | 'error' | 'progress';
    icon?: SVGElement | string;
    duration?: number;
    progress?: () => number;
    close?: () => void;
    color?: string;
}
type callback = () => void;
export declare class TosiNotification extends Component {
    static preferredTagName: string;
    private static singleton?;
    static shadowStyleSpec: {
        ':host, :host > *': {
            touchAction: string;
        };
        ':host': {
            _notificationSpacing: number;
            _notificationWidth: number;
            _notificationPadding: string;
            _notificationBg: string;
            _notificationTextColor: string;
            _notificationAccentColor: string;
            _notificationIconSize: string;
            _notificationButtonSize: number;
            _notificationMaxLines: string;
            _notificationBorderRadius: string;
            _notificationShadow: string;
            position: string;
            left: string;
            right: string;
            bottom: string;
            paddingBottom: string;
            width: string;
            maxWidth: string;
            zIndex: string;
            display: string;
            flexDirection: string;
            margin: string;
            gap: string;
            boxShadow: string;
            color: string;
        };
        ':host([popover])': {
            textAlign: string;
            textTransform: string;
            letterSpacing: string;
            whiteSpace: string;
            cursor: string;
            top: string;
            height: string;
            paddingTop: number;
            paddingLeft: number;
            paddingRight: number;
            border: string;
            overflow: string;
            background: string;
        };
        ':host([placement="top"])': {
            top: string;
            bottom: string;
            flexDirection: string;
            paddingBottom: number;
            paddingTop: string;
        };
        ':host .note': {
            display: string;
            background: string;
            padding: string;
            gridTemplateColumns: string;
            gap: string;
            alignItems: string;
            borderRadius: string;
            backdropFilter: string;
            boxShadow: string;
            borderWidth: string;
            borderStyle: string;
            borderColor: string;
            animation: string;
            zIndex: number;
        };
        ':host .note.stacked': {
            position: string;
            left: number;
            right: number;
            pointerEvents: string;
            boxSizing: string;
        };
        ':host .note > *': {
            transition: string;
        };
        ':host .note.stacked > *': {
            opacity: number;
            transitionDuration: string;
        };
        ':host .note.buried': {
            visibility: string;
        };
        ':host .dismiss-all': {
            backgroundImage: string;
            transition: string;
            alignSelf: string;
            position: string;
            zIndex: number;
            display: string;
            alignItems: string;
            gap: string;
            _tosiIconSize: string;
            font: string;
            fontSize: string;
            color: string;
            background: string;
            border: string;
            borderRadius: number;
            padding: string;
            backdropFilter: string;
            boxShadow: string;
            cursor: string;
        };
        ':host .dismiss-all svg': {
            color: string;
            pointerEvents: string;
        };
        ':host .dismiss-all:active': {
            _tosiPressAmount: string;
            opacity: string;
            transitionDuration: string;
        };
        ':host .dismiss-all[hidden]': {
            display: string;
        };
        ':host .note button': {
            backgroundImage: string;
            transition: string;
            display: string;
            lineHeight: string;
            padding: number;
            margin: number;
            height: string;
            width: string;
            background: string;
            alignItems: string;
            justifyContent: string;
            boxShadow: string;
            border: string;
            borderRadius: number;
            position: string;
            color: string;
            cursor: string;
        };
        ':host .note button:active': {
            _tosiPressAmount: string;
            opacity: string;
            transitionDuration: string;
        };
        ':host .note svg': {
            height: string;
            width: string;
            pointerEvents: string;
        };
        ':host .note > svg, :host .note > .tosi-icon-composite': {
            color: string;
        };
        ':host .message': {
            display: string;
            flexDirection: string;
            alignItems: string;
            gap: string;
            minWidth: number;
        };
        ':host progress': {
            accentColor: string;
            width: string;
        };
        ':host .text': {
            display: string;
            WebkitBoxOrient: string;
            WebkitLineClamp: string;
            overflow: string;
            overflowWrap: string;
            maxWidth: string;
        };
        ':host .note.closing': {
            opacity: number;
            zIndex: number;
            pointerEvents: string;
            transition: string;
        };
        '@keyframes tosi-note-in': {
            from: {
                opacity: string;
            };
            to: {
                opacity: string;
            };
        };
    };
    /** How many notes are shown in full; older ones stack behind them. */
    static maxVisible: number;
    /**
     * How far (px) each stacked note peeks out below the one in front of it. Notes beyond the last
     * offset are hidden.
     */
    static stackOffsets: number[];
    /**
     * Which edge the notifications come from: `'bottom'`, as a Material snackbar does, or
     * `'top'`, as an iOS banner does. A platform matter, so the app sets it, not a theme.
     */
    static placement: 'bottom' | 'top';
    private static closers;
    private static leaving;
    static removeNote(note: HTMLElement): void;
    private over;
    private following;
    private place;
    private modals;
    private focused;
    private fullScreen;
    private follow;
    disconnectedCallback(): void;
    /**
     * Apply `change`, lay out, and animate every note (and the Dismiss all button) from where it
     * was to where it now is. A note coming out of hiding fades in.
     */
    moveTo(change: () => void): void;
    /** Close every open notification, as if the user had closed each one. */
    static dismissAll(): void;
    /**
     * Lay out the open notes. They are in the DOM oldest first, which `column-reverse` puts at
     * the bottom, so the newest is on top. The newest `maxVisible` sit in a column; the lowest of
     * them is the front of a stack, with every older note behind it, newest first. With
     * `placement` top, all of it is mirrored: the front card is the highest, the stack peeks out
     * above it.
     */
    layout(): void;
    static post(spec: NotificationSpec | string): callback;
    content: null;
}
export declare const tosiNotification: import("tosijs").ElementCreator<TosiNotification>;
export declare function postNotification(spec: NotificationSpec | string): callback;
export {};
