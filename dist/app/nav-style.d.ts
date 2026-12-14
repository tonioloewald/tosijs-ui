export type NavStyle = 'ios' | 'material' | 'plain';
/** The platform conventions in force for an element (`--tosi-nav-style`), 'plain' if unset. */
export declare function navStyle(element: Element): NavStyle;
/** For an app control: re-read the style when `setNavStyle` changes it. */
export declare const followNavStyle: (control: {
    queueRender(): void;
}) => {
    start: () => void;
    stop: () => void;
};
/**
 * Say which platform's conventions the app controls follow, on the root or on part of the page;
 * `null` takes it off. Controls already showing re-read it.
 */
export declare function setNavStyle(style: NavStyle | null, root?: HTMLElement): void;
export declare function drawNow(control: HTMLElement & {
    render(): void;
}): void;
export declare const reducedMotion: () => boolean;
