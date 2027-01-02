import { ElementCreator } from 'tosijs';
declare const TosiCarousel_base: import("tosijs").WithAttributes<{
    dots: boolean;
    arrows: boolean;
    maxVisibleItems: number;
    snapDuration: number;
    snapDelay: number;
    loop: boolean;
    auto: number;
    inertOthers: boolean;
}>;
export declare class TosiCarousel extends TosiCarousel_base {
    #private;
    static preferredTagName: string;
    private lastAutoAdvance;
    private interval?;
    private hovered;
    private focusedVisibly;
    private touched;
    private resizeObserver?;
    get autoPaused(): boolean;
    private autoAdvance;
    private handlePointerEnter;
    private handlePointerLeave;
    private handleTouch;
    private handleFocusIn;
    private handleFocusOut;
    private realign;
    private _page;
    get page(): number;
    set page(p: number);
    /**
     * The page it is on, from 0, as an `<input>` has a value: set it to go there, bind it with
     * `bindValue`, and `change` says it is on another.
     */
    get value(): number;
    set value(value: number | string);
    get visibleItems(): HTMLElement[];
    get lastPage(): number;
    static shadowStyleSpec: {
        ':host': {
            _carouselIconSize: number;
            _carouselButtonColor: string;
            _carouselButtonHoverColor: string;
            _carouselButtonActiveColor: string;
            _carouselButtonWidth: string;
            _carouselDotCurrentColor: string;
            _carouselDotSize: number;
            _carouselDotSpacing: number;
            _carouselDotHitSize: number;
            _carouselProgressPadding: number;
            _carouselDotTransition: string;
            display: string;
            flexDirection: string;
            position: string;
        };
        ':host:focus': {
            outline: string;
            boxShadow: string;
        };
        ':host svg': {
            height: string;
        };
        ':host button': {
            outline: string;
            border: string;
            boxShadow: string;
            background: string;
            color: string;
            padding: number;
            touchAction: string;
        };
        ':host::part(back), :host::part(forward)': {
            position: string;
            top: number;
            bottom: number;
            width: string;
            zIndex: number;
            touchAction: string;
        };
        ':host::part(back)': {
            insetInlineStart: number;
        };
        ':host::part(forward)': {
            insetInlineEnd: number;
        };
        ':host button:dir(rtl) svg': {
            scale: string;
        };
        ':host button:disabled': {
            opacity: number;
            pointerEvents: string;
        };
        '@media (hover: hover)': {
            ':host button:hover': {
                color: string;
            };
            ':host .dot:not(.current):hover::before': {
                background: string;
                height: string;
                width: string;
            };
        };
        ':host button:active': {
            color: string;
        };
        ':host::part(pager)': {
            position: string;
        };
        ':host::part(scroller)': {
            overflow: string;
            position: string;
            scrollSnapType: string;
        };
        ':host::part(stops)': {
            position: string;
            top: number;
            insetInlineStart: number;
            height: number;
            display: string;
            pointerEvents: string;
        };
        ':host .stop': {
            flex: string;
            scrollSnapAlign: string;
            scrollSnapStop: string;
        };
        ':host::part(grid)': {
            display: string;
            justifyItems: string;
        };
        ':host *::-webkit-scrollbar, *::-webkit-scrollbar-thumb': {
            display: string;
        };
        ':host .dot': {
            position: string;
            zIndex: number;
            display: string;
            placeItems: string;
            flex: string;
            width: string;
            height: string;
            margin: string;
            background: string;
        };
        ':host .dot, :host .dot:hover, :host .dot:active': {
            color: string;
        };
        ':host .dot::before': {
            content: string;
            display: string;
            background: string;
            borderRadius: string;
            height: string;
            width: string;
            transition: string;
        };
        ':host .dot:not(.current):active::before': {
            background: string;
        };
        ':host .dot.current::before': {
            background: string;
        };
        ':host::part(scroller):focus-visible': {
            outline: string;
            outlineOffset: string;
        };
        ':host .dot:focus-visible::before': {
            boxShadow: string;
        };
        ':host::part(progress)': {
            display: string;
            gap: number;
            justifyContent: string;
            padding: string;
        };
    };
    easing: (t: number) => number;
    indicateCurrent: () => void;
    snapPosition: () => void;
    private handleKey;
    private keepKeys;
    back: () => void;
    forward: () => void;
    handleDotClick: (event: Event) => void;
    animateScroll(position: number): void;
    private handleSwipe;
    content: () => HTMLDivElement[];
    connectedCallback(): void;
    disconnectedCallback(): void;
    render(): void;
}
export declare const tosiCarousel: ElementCreator<TosiCarousel>;
export {};
