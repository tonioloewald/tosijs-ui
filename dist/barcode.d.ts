import { ElementCreator } from 'tosijs';
declare const TosiBarcode_base: import("tosijs").WithAttributes<{
    vertical: boolean;
    quiet: number;
    label: string;
}>;
export declare class TosiBarcode extends TosiBarcode_base {
    #private;
    value: string;
    static preferredTagName: string;
    static lightStyleSpec: {
        ':host': {
            display: string;
            lineHeight: string;
        };
        ':host > svg': {
            display: string;
            width: string;
            height: string;
        };
        ':host([vertical])': {
            height: string;
            width: string;
        };
        ':host([vertical]) > svg': {
            width: string;
            height: string;
        };
        ':host .light': {
            fill: string;
        };
        ':host .dark': {
            fill: string;
        };
    };
    content: null;
    render(): void;
}
export declare const tosiBarcode: ElementCreator<TosiBarcode>;
export {};
