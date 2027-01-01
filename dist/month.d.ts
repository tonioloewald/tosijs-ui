import { PartsMap } from 'tosijs';
import { TosiSelect } from './select.js';
import { MenuItem } from './menu.js';
interface MonthParts extends PartsMap {
    jump: HTMLButtonElement;
    month: TosiSelect;
    year: TosiSelect;
    previous: HTMLButtonElement;
    next: HTMLButtonElement;
    calendar: HTMLElement;
    week: HTMLElement;
    days: HTMLElement;
    spoken: HTMLElement;
}
declare const TosiMonth_base: import("tosijs").WithAttributes<{
    month: number;
    year: number;
    weekStart: number;
    minDate: string;
    maxDate: string;
    selectable: boolean;
    multiple: boolean;
    range: boolean;
    disabled: boolean;
    readonly: boolean;
    required: boolean;
    name: string;
}>;
export declare class TosiMonth extends TosiMonth_base<MonthParts> {
    #private;
    static preferredTagName: string;
    static lightStyleSpec: {
        ':host': {
            touchAction: string;
            display: string;
        };
        ':host [part=header]': {
            display: string;
            alignItems: string;
            justifyContent: string;
        };
        ':host:disabled': {
            pointerEvents: string;
            opacity: string;
        };
        ':host [part="month"], :host [part="year"]': {
            _tosiSelectFieldWidth: string;
            flex: string;
            minWidth: string;
        };
        ':host [part=week], :host [part=days]': {
            display: string;
            gridTemplateColumns: string;
            justifyItems: string;
        };
        ':host [part=days] > [role=row]': {
            display: string;
        };
        ':host [part=days] :focus-visible': {
            outline: string;
            outlineOffset: string;
        };
        ':host [part=spoken]': {
            position: string;
            width: string;
            height: string;
            overflow: string;
            clipPath: string;
            whiteSpace: string;
        };
        ':host .today': {
            background: string;
            boxShadow: string;
            backdropFilter: string;
            fontWeight: string;
        };
        ':host .day, :host .date': {
            padding: number;
            display: string;
            justifyContent: string;
            userSelect: string;
        };
        ':host .day': {
            color: string;
            background: string;
            fontWeight: string;
        };
        ':host .date': {
            cursor: string;
        };
        ':host .weekend': {
            background: string;
        };
        ':host .date:not(.in-month)': {
            opacity: string;
        };
        ':host .date.checked': {
            color: string;
            background: string;
        };
        ':host:not([range]) .date.checked': {
            borderRadius: string;
        };
        ':host .range-start': {
            borderTopLeftRadius: string;
            borderBottomLeftRadius: string;
        };
        ':host .range-end': {
            borderTopRightRadius: string;
            borderBottomRightRadius: string;
        };
    };
    static formAssociated: boolean;
    selectedDays: string[];
    value: string;
    formDisabledCallback(): void;
    formResetCallback(): void;
    get endDay(): number;
    get months(): {
        caption: string;
        value: string;
    }[];
    get years(): string[];
    monthChanged: (_year: number, _month: number) => void;
    gotoMonth(year: number, month: number): void;
    setMonth: () => void;
    get to(): string;
    set to(dateString: string);
    get from(): string;
    set from(dateString: string);
    clickDate: (event: Event) => void;
    keyDate: (event: KeyboardEvent) => void;
    private focusDay;
    private placeTabStop;
    selectDate: (dateString: string) => void;
    nextMonth: () => void;
    previousMonth: () => void;
    checkDay: (dateString: string) => boolean | "";
    dateMenuItem: (dateString: string, caption?: string) => MenuItem;
    jumpMenu: () => void;
    content: () => HTMLDivElement[];
    gotoDate(dateString: string): void;
    connectedCallback(): void;
    days: Array<{
        date: Date;
        selected: boolean;
        inRange: boolean;
        inMonth: boolean;
        isWeekend: boolean;
        isToday: boolean;
    }>;
    render(): void;
}
export declare const tosiMonth: import("tosijs").ElementCreator<TosiMonth>;
export {};
