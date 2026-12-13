import { ElementCreator } from 'tosijs';
import { type QrErrorCorrection } from './qr-svg.js';
declare const TosiQr_base: import("tosijs").WithAttributes<{
    errorCorrection: QrErrorCorrection;
    quiet: number;
    label: string;
}>;
export declare class TosiQr extends TosiQr_base {
    #private;
    value: string;
    static preferredTagName: string;
    static lightStyleSpec: {
        ':host': {
            display: string;
            width: string;
            lineHeight: string;
            verticalAlign: string;
        };
        ':host > svg': {
            display: string;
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
export declare const tosiQr: ElementCreator<TosiQr>;
export {};
