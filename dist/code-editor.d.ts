import { ElementCreator, PartsMap } from 'tosijs';
import type { Extension } from '@codemirror/state';
import type { CmHandle, TjsAutocompleteConfig } from './code-editor-cm.js';
export type { TjsAutocompleteConfig } from './code-editor-cm.js';
interface CodeEditorParts extends PartsMap {
    host: HTMLDivElement;
    diffHost: HTMLDivElement;
}
/** Gives a CodeMirror extension, or a promise of one: a language, and its completion if it has any. */
export type EditorModeLoader = () => Extension | Promise<Extension>;
/**
 * Add a language to `<tosi-code>`, as the `mode` of this name, or replace one it has.
 *
 * `load` is called when an editor opens in that mode, once for each editor. What it gives takes the
 * place of the editor's language and completion. Call this before the page has an editor in it.
 */
export declare function registerEditorMode(mode: string, load: EditorModeLoader): void;
/** @internal The registry is module state, which Bun shares between test files. */
export declare function unregisterEditorModesForTests(): void;
declare const CodeEditor_base: import("tosijs").WithAttributes<{
    mode: string;
    disabled: boolean;
}>;
export declare class CodeEditor extends CodeEditor_base<CodeEditorParts> {
    static preferredTagName: string;
    private source;
    private _handle;
    private _loadPromise;
    private _loadGeneration;
    private _appliedMode;
    private _appliedDisabled;
    private _tjsAutocomplete;
    /**
     * Runtime-introspection hooks for tjs autocomplete (`getLiveBindings` /
     * `getMembers`) — lets completion suggest the REAL members of live values (e.g.
     * a tosijs proxy or a DOM element) that static analysis can't see. Only used in
     * tjs mode; setting it re-applies the tjs extension so it takes effect live.
     *
     * @deprecated Goes with the built-in `tjs` mode in 1.23. A mode of your own closes over what its
     * completion needs (`registerEditorMode`).
     */
    get tjsAutocomplete(): TjsAutocompleteConfig | null;
    set tjsAutocomplete(config: TjsAutocompleteConfig | null | undefined);
    get value(): string;
    set value(text: string);
    private _original;
    get original(): string;
    set original(text: string);
    private diffOverlay;
    private _pendingDiff;
    get showingDiff(): boolean;
    diffResolvable: boolean;
    diffOriginalLabel: string;
    diffModifiedLabel: string;
    showDiff(on: boolean): void;
    /**
     * The underlying CodeMirror `EditorView` (undefined until loaded).
     *
     * **Changed in 1.7 (ACE → CodeMirror 6).** In 1.6 this was an ACE editor, and
     * `editor.session.getUndoManager()` was documented public API. `^1.6.x` resolves
     * 1.7.0, so an app that never changed a line auto-upgrades into a `TypeError` on the
     * next install — and this is the ONE break the warn-once shims below cannot catch,
     * because the property still exists and still returns an object; it is simply a
     * different object. TS consumers get a compile error (1.6 typed this `any`); vanilla
     * JS and CDN consumers — the audience this component's own docs court — would get the
     * bare TypeError with no explanation at all.
     *
     * So: one neutral note on first access. `editor` is NOT deprecated — it is the
     * supported CM6 accessor — so this is `console.info` (not `warn`) and leads with that,
     * to help a 1.6→1.7 migrator without scolding correct CM6 use. Use
     * `undo()`/`redo()`/`canUndo()`/`canRedo()` for history — they survived the migration.
     */
    get editor(): CmHandle['view'] | undefined;
    /** @deprecated Removed in 1.7 — CodeMirror themes via `--code-bg`/`--text-color`. */
    get theme(): string;
    set theme(_: string);
    /** @deprecated Removed in 1.7 — ACE-shaped options have no CodeMirror equivalent. */
    get options(): Record<string, unknown>;
    set options(_: Record<string, unknown>);
    /** @deprecated Removed in 1.7 — there is no ACE global; use `editor` (an EditorView). */
    get ace(): undefined;
    undo(): void;
    redo(): void;
    canUndo(): boolean;
    canRedo(): boolean;
    content: () => HTMLDivElement[];
    static shadowStyleSpec: {
        ':host': {
            display: string;
            position: string;
            width: string;
            height: string;
        };
        '[part="host"]': {
            height: string;
        };
        '[part="diffHost"]': {
            position: string;
            inset: string;
            zIndex: string;
            overflow: string;
            _background: string;
            background: string;
        };
        '.cm-editor': {
            height: string;
        };
        '.cm-scroller': {
            outline: string;
            fontFamily: string;
        };
    };
    handleResize(): void;
    connectedCallback(): void;
    disconnectedCallback(): void;
    /** What the text is highlighted as before the mode's own extension is there. */
    private get highlightMode();
    private isTjsMode;
    private applyModeExtension;
    /** True once tjs-lang's CM language+autocomplete is actually live (test seam). */
    get tjsExtensionApplied(): boolean;
    private _extensionMode;
    render(): void;
}
export declare const codeEditor: ElementCreator<CodeEditor>;
