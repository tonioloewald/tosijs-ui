import { ElementCreator, ElementPart } from 'tosijs';
type RowBinding = Extract<ElementPart<HTMLElement>, {
    onClick?: unknown;
}>['bind'];
export declare const textScale: () => number;
export declare const listRowHeight: (subtitle?: boolean, scale?: number, from?: Element) => number;
type Child = ElementPart;
export interface SwipeAction {
    label: string;
    icon?: () => Element;
    /** its colour (a CSS colour); the accent if none */
    color?: string;
    /** false: a long swipe does not run it (it must be tapped) */
    full?: boolean;
    /** given the row's bound list item (getListItem), when it has one, and the row */
    run: (item: any, row: HTMLElement) => unknown;
}
export interface Swipe {
    /** each action's label is a reference string for tosijs-ui's localize (./localized.ts) */
    localized?: boolean;
    leading?: SwipeAction[];
    trailing?: SwipeAction[];
}
/** a row's swipe, or a function of its bound list item and the row, asked as a swipe starts */
export type SwipeSource = Swipe | ((item: any, row: HTMLElement) => Swipe | null);
export declare function listRow({ icon, tile, title, subtitle, value, opens, onClick, swipe, localized, bind, }: {
    icon?: Child;
    tile?: string;
    title: Child;
    subtitle?: Child;
    value?: Child;
    opens?: boolean;
    onClick?: (event: Event) => void;
    swipe?: SwipeSource;
    /** A tosijs binding on the row itself (a list item's state as a class, say). */
    bind?: RowBinding;
    /** a string title and subtitle are reference strings for tosijs-ui's localize */
    localized?: boolean;
}): HTMLElement;
declare const TosiList_base: import("tosijs").WithAttributes<{
    inset: boolean;
    navStyle: string;
}>;
export declare class TosiList extends TosiList_base {
    #private;
    static preferredTagName: string;
    content: null;
    connectedCallback(): void;
    disconnectedCallback(): void;
    render(): void;
    static lightStyleSpec: {
        ':host': {
            display: string;
            margin: string;
            padding: string;
            _tosiListRowHeight: string;
            _tosiListRowHeightTwo: string;
        };
        ':host([nav-style="ios"])': {
            _tosiListRowHeight: string;
            _tosiListRowHeightTwo: string;
        };
        ':host([nav-style="material"])': {
            _tosiListRowHeight: string;
            _tosiListRowHeightTwo: string;
        };
        ':host([inset])': {
            margin: string;
            borderRadius: string;
            overflow: string;
            background: string;
            backdropFilter: string;
            WebkitBackdropFilter: string;
        };
        ':host([nav-style="ios"][inset])': {
            borderRadius: string;
        };
        ':host([nav-style="material"][inset])': {
            borderRadius: string;
        };
        ':host .tosi-list-row': {
            position: string;
            display: string;
            alignItems: string;
            gap: string;
            width: string;
            boxSizing: string;
            height: string;
            margin: string;
            padding: string;
            border: string;
            borderRadius: string;
            boxShadow: string;
            background: string;
            font: string;
            fontWeight: string;
            letterSpacing: string;
            color: string;
            textAlign: string;
            justifyContent: string;
            transform: string;
            filter: string;
            transition: string;
            WebkitTapHighlightColor: string;
        };
        ':host[inset] .tosi-list-row': {
            paddingLeft: string;
            paddingRight: string;
        };
        ':host .tosi-list-row.two': {
            height: string;
        };
        ':host button.tosi-list-row': {
            cursor: string;
        };
        ':host button.tosi-list-row:active, :host .tosi-list-row.tosi-list-row-tap:active': {
            transitionDuration: string;
            background: string;
            transform: string;
            filter: string;
        };
        ':host[nav-style="ios"] .tosi-list-row': {
            gap: string;
        };
        ':host .tosi-list-row.tosi-list-row-swipe': {
            touchAction: string;
            overflow: string;
        };
        ':host .tosi-list-row.tosi-list-row-swipe > :not(.tosi-list-row-actions)': {
            transform: string;
        };
        ':host .tosi-list-row.tosi-list-row-animate > :not(.tosi-list-row-actions), :host .tosi-list-row.tosi-list-row-animate > .tosi-list-row-actions': {
            transition: string;
        };
        ':host .tosi-list-row.tosi-list-row-swiping, :host button.tosi-list-row.tosi-list-row-swiping:active, :host .tosi-list-row.tosi-list-row-tap.tosi-list-row-swiping:active': {
            background: string;
        };
        ':host .tosi-list-row > button.tosi-list-row-main': {
            display: string;
            alignItems: string;
            justifyContent: string;
            gap: string;
            flex: string;
            minWidth: string;
            alignSelf: string;
            minHeight: string;
            margin: string;
            padding: string;
            border: string;
            borderRadius: string;
            boxShadow: string;
            background: string;
            font: string;
            fontSize: string;
            fontWeight: string;
            letterSpacing: string;
            color: string;
            textAlign: string;
            filter: string;
            opacity: string;
            transition: string;
            cursor: string;
            WebkitTapHighlightColor: string;
        };
        ':host .tosi-list-row > button.tosi-list-row-main:active, :host .tosi-list-row > button.tosi-list-row-main:hover': {
            transform: string;
            filter: string;
            opacity: string;
            boxShadow: string;
            background: string;
        };
        ':host .tosi-list-row > button.tosi-list-row-more': {
            position: string;
            top: string;
            insetInlineEnd: string;
            width: string;
            height: string;
            minHeight: string;
            margin: string;
            padding: string;
            border: string;
            overflow: string;
            whiteSpace: string;
            clip: string;
            clipPath: string;
            borderRadius: string;
            boxShadow: string;
            background: string;
            color: string;
            _tosiIconSize: string;
        };
        ':host .tosi-list-row > button.tosi-list-row-more:focus-visible': {
            width: string;
            height: string;
            marginTop: string;
            display: string;
            alignItems: string;
            justifyContent: string;
            clip: string;
            clipPath: string;
        };
        ':host .tosi-list-row-actions': {
            position: string;
            top: string;
            bottom: string;
            display: string;
            overflow: string;
        };
        ':host .tosi-list-row-actions.leading': {
            left: string;
            width: string;
        };
        ':host .tosi-list-row-actions.trailing': {
            right: string;
            width: string;
            flexDirection: string;
        };
        ':host .tosi-list-row-action': {
            flex: string;
            minWidth: string;
            display: string;
            flexDirection: string;
            alignItems: string;
            justifyContent: string;
            gap: string;
            overflow: string;
            color: string;
            fontSize: string;
            fontWeight: string;
            whiteSpace: string;
            transition: string;
            _tosiIconSize: string;
            _tosiIconStroke: string;
        };
        ':host .tosi-list-row-long .tosi-list-row-action:not(:first-child)': {
            flexGrow: string;
        };
        ':host .tosi-list-row-icon': {
            display: string;
            flex: string;
            alignItems: string;
            justifyContent: string;
            color: string;
            _tosiIconSize: string;
            _tosiIconStroke: string;
        };
        ':host[nav-style="ios"] .tosi-list-row-icon': {
            width: string;
            height: string;
            borderRadius: string;
            background: string;
            color: string;
            _tosiIconSize: string;
        };
        ':host .tosi-list-row-text': {
            flex: string;
            minWidth: string;
            display: string;
            gap: string;
        };
        ':host .tosi-list-row-title, :host .tosi-list-row-subtitle, :host .tosi-list-row-value': {
            overflow: string;
            whiteSpace: string;
            textOverflow: string;
        };
        ':host .tosi-list-row-title': {
            fontSize: string;
        };
        ':host .tosi-list-row-subtitle, :host .tosi-list-row-value': {
            fontSize: string;
            color: string;
        };
        ':host[nav-style="ios"] .tosi-list-row-title': {
            fontSize: string;
        };
        ':host[nav-style="ios"] .tosi-list-row-subtitle': {
            fontSize: string;
        };
        ':host[nav-style="ios"] .tosi-list-row-value': {
            fontSize: string;
        };
        ':host .tosi-list-row-value': {
            flex: string;
            maxWidth: string;
        };
        ':host .tosi-list-row-chevron': {
            display: string;
        };
        ':host[nav-style="ios"] .tosi-list-row-chevron': {
            display: string;
            flex: string;
            marginRight: string;
            color: string;
            opacity: string;
            _tosiIconSize: string;
            _tosiIconStroke: string;
        };
        ':host[nav-style="ios"] .tosi-list-row::after': {
            content: string;
            position: string;
            right: string;
            bottom: string;
            left: string;
            height: string;
            transform: string;
            transformOrigin: string;
            background: string;
        };
        ':host[nav-style="ios"] .tosi-list-row:has(.tosi-list-row-icon)::after': {
            left: string;
        };
        ':host[nav-style="ios"] .tosi-list-row:last-child::after, :host[nav-style="ios"] .tosi-list-row:has(+ :not(.tosi-list-row))::after': {
            display: string;
        };
        '.tosi-list-switch': {
            appearance: string;
            WebkitAppearance: string;
            position: string;
            flex: string;
            width: string;
            height: string;
            margin: string;
            borderRadius: string;
            background: string;
            boxShadow: string;
            cursor: string;
            transition: string;
        };
        '.tosi-list-switch::before': {
            content: string;
            position: string;
            top: string;
            left: string;
            width: string;
            height: string;
            borderRadius: string;
            background: string;
            transition: string;
        };
        '.tosi-list-switch:checked': {
            background: string;
            boxShadow: string;
        };
        '.tosi-list-switch:checked::before': {
            top: string;
            left: string;
            width: string;
            height: string;
            background: string;
            transform: string;
        };
        '[data-tosi-nav-style="ios"] .tosi-list-switch': {
            width: string;
            height: string;
            background: string;
            boxShadow: string;
        };
        '[data-tosi-nav-style="ios"] .tosi-list-switch::before': {
            top: string;
            left: string;
            width: string;
            height: string;
            background: string;
            boxShadow: string;
            transition: string;
        };
        '[data-tosi-nav-style="ios"] .tosi-list-switch:checked': {
            background: string;
        };
        '[data-tosi-nav-style="ios"] .tosi-list-switch:checked::before': {
            top: string;
            left: string;
            width: string;
            height: string;
            background: string;
            transform: string;
        };
        ':host .tosi-list-row-value:has(input)': {
            flex: string;
            maxWidth: string;
            display: string;
            justifyContent: string;
        };
        ':host .tosi-list-row-value:has(.tosi-list-switch)': {
            flex: string;
        };
        ':host .tosi-list-row input[type="range"]': {
            flex: string;
            minWidth: string;
        };
        ':host .tosi-list-row input.tosi-list-row-field': {
            flex: string;
            minWidth: string;
            padding: string;
            border: string;
            boxShadow: string;
            background: string;
            font: string;
            color: string;
            textAlign: string;
        };
        '.tosi-list-footer': {
            margin: string;
            fontSize: string;
            color: string;
        };
        '.tosi-list-heading': {
            margin: string;
            padding: string;
            fontSize: string;
            fontWeight: string;
            color: string;
        };
        '[data-tosi-nav-style="ios"] .tosi-list-heading': {
            padding: string;
            fontSize: string;
            fontWeight: string;
            textTransform: string;
            color: string;
        };
    };
}
export declare const tosiList: ElementCreator<TosiList>;
export {};
