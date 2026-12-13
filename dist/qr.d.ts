import { ElementCreator } from 'tosijs';
import { type QrErrorCorrection } from './qr-svg.js';
declare const TosiQr_base: import("tosijs").WithAttributes<{
    errorCorrection: QrErrorCorrection | "";
    quiet: number;
    label: string;
    logo: number;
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
        ':host > *': {
            gridArea: string;
        };
        ":host > .tosi-qr-code > svg": {
            display: string;
            width: string;
            height: string;
        };
        ":host > :not(.tosi-qr-code)": {
            placeSelf: string;
            width: string;
            height: string;
            aspectRatio: string;
            objectFit: string;
            boxSizing: string;
        };
        ':host .light': {
            fill: string;
        };
        ':host .dark': {
            fill: string;
        };
        ':host .finder': {
            fill: string;
        };
    };
    content: null;
    connectedCallback(): void;
    disconnectedCallback(): void;
    render(): void;
}
export declare const tosiQr: ElementCreator<TosiQr>;
export {};
