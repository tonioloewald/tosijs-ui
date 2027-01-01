import { ElementCreator } from 'tosijs';
import type { JSONSchema } from './schema-form/json-schema.js';
import { type ColumnOptions, type TosiTable } from './data-table.js';
import { type TosiSchemaForm } from './schema-form.js';
export interface CrudQuery {
    search?: string;
    [key: string]: unknown;
}
/**
 * Everything the component needs from your data layer.
 *
 * Three promise-returning methods and no transport: the point is that REST, a DocStore,
 * IndexedDB, an in-memory array and a mock all satisfy this without the component learning
 * anything about any of them.
 */
export interface CrudStore {
    list(query: CrudQuery): Promise<any[]>;
    /** returns the saved record — the server usually knows the id, the timestamp, the rest */
    save?(record: any): Promise<any>;
    delete?(record: any): Promise<void>;
}
interface CrudParts {
    search: HTMLInputElement;
    clearSearch: HTMLButtonElement;
    table: TosiTable;
    form: TosiSchemaForm;
    detail: HTMLElement;
    status: HTMLElement;
    reason: HTMLElement;
    saveButton: HTMLButtonElement;
    deleteButton: HTMLButtonElement;
    newButton: HTMLButtonElement;
    closeButton: HTMLButtonElement;
}
export declare function columnsFromSchema(schema: JSONSchema): ColumnOptions[];
declare const TosiCrud_base: import("tosijs").WithAttributes<{
    idPath: string;
    hashNamespace: string;
    hashMode: string;
    /** ms to wait after a keystroke before querying — a remote store is not free */
    searchDelay: number;
    /** leave a record with unsaved edits without asking, as before 1.21.0 */
    noUnsavedPrompt: boolean;
}>;
export declare class TosiCrud extends TosiCrud_base<CrudParts> {
    static preferredTagName: string;
    static lightStyleSpec: {
        ':host': {
            display: string;
            gridTemplateRows: string;
            gap: string;
            minHeight: string;
            height: string;
            boxSizing: string;
        };
        ':host button[hidden]': {
            display: string;
        };
        ':host button': {
            touchAction: string;
        };
        ':host .crud-toolbar': {
            display: string;
            gap: string;
            alignItems: string;
        };
        ':host .crud-search-box': {
            flex: string;
            minWidth: string;
            position: string;
            display: string;
        };
        ':host .crud-search': {
            flex: string;
            minWidth: string;
            paddingInlineEnd: string;
        };
        ':host .crud-search::-webkit-search-cancel-button': {
            display: string;
        };
        ':host .crud-clear-search': {
            position: string;
            insetBlock: string;
            insetInlineEnd: string;
            width: string;
            minWidth: string;
            minHeight: string;
            display: string;
            alignItems: string;
            justifyContent: string;
            padding: string;
            margin: string;
            border: string;
            boxShadow: string;
            background: string;
            color: string;
            opacity: string;
        };
        ':host .crud-clear-search:focus-visible': {
            opacity: string;
        };
        '@media (hover: hover)': {
            ':host .crud-clear-search:hover': {
                opacity: string;
            };
        };
        ':host .crud-body': {
            display: string;
            gridTemplateColumns: string;
            gap: string;
            minHeight: string;
        };
        ':host .crud-detail': {
            display: string;
            gridTemplateRows: string;
            gridAutoRows: string;
            gap: string;
            overflow: string;
        };
        ':host .crud-detail[hidden]': {
            display: string;
        };
        ':host .crud-reason': {
            fontSize: string;
        };
        ':host .crud-reason:empty': {
            position: string;
        };
        ':host .crud-detail > tosi-schema-form': {
            minHeight: string;
            overflow: string;
        };
        ':host.-narrow .crud-body': {
            gridTemplateColumns: string;
        };
        ':host.-narrow.-detail-open tosi-table': {
            display: string;
        };
        ':host.-narrow.-detail-open .crud-search-box': {
            display: string;
        };
        ':host.-narrow.-detail-open .crud-status:not(.-error)': {
            display: string;
        };
        ':host .crud-new': {
            marginInlineStart: string;
        };
        ':host .crud-actions': {
            display: string;
            gap: string;
        };
        ':host .crud-status': {
            fontSize: string;
            opacity: string;
        };
        ':host .crud-status.-error': {
            color: string;
            opacity: string;
        };
        ':host tosi-table': {
            minHeight: string;
        };
        ':host .crud-actions .elastic': {
            flex: string;
        };
    };
    private _store;
    private _schema;
    private _rows;
    private _selected;
    /** True between `createNew()` and the next save/select — see `syncSelectionFromHash`. */
    private _creating;
    private _loaded;
    private _error;
    private _refused;
    private _pending;
    private _listSeq;
    private _idle;
    private _hash;
    private _stopHash;
    private _searchTimer;
    private _pendingSearch;
    /** The last term this crud put in the URL, so a change it didn't make can be told apart. */
    private _committedSearch;
    get store(): CrudStore | null;
    set store(store: CrudStore | null);
    get schema(): JSONSchema | null;
    set schema(schema: JSONSchema | null);
    get rows(): any[];
    /** The selected record — the form's live model, so it includes unsaved edits. */
    get value(): any;
    get table(): TosiTable | null;
    get form(): TosiSchemaForm | null;
    get search(): string;
    set search(term: string);
    private commitSearch;
    private handleHashChange;
    private renderOnFormChange;
    /**
     * Resolves when no store operation is in flight AND the DOM has caught up.
     *
     * Both halves matter to a caller: rendering is queued for the next frame, so "the store
     * answered" and "the list shows the answer" are different moments.
     */
    whenIdle(): Promise<void>;
    private settle;
    private run;
    private reportError;
    private reload;
    refresh(): Promise<void>;
    select(record: any): void;
    /**
     * Close the open record and go back to the list. Unsaved edits are dropped; to ask first,
     * await `confirmLeave()`.
     */
    close(): void;
    /** The open record has edits that aren't saved. */
    get dirty(): boolean;
    private _asking;
    private _question;
    private _saving;
    confirmLeave(): Promise<boolean>;
    private askToLeave;
    private problems;
    /** The reason the open record can't be saved, or `''`. */
    private refusal;
    private problem;
    private fieldLabel;
    private current;
    /** Narrow enough that the list and the record cannot sit side by side. */
    static NARROW_WIDTH: number;
    private _resize;
    private measure;
    private blankRecord;
    /** Start a blank record. Nothing is stored until `save()`. */
    createNew(): void;
    save(): Promise<any>;
    private saveRecord;
    /**
     * Is the selected record something the store could delete?
     *
     * ONE rule, used by both the button and the method. They disagreed: `render()` disabled the
     * button for a record with no id, while the method only checked that *something* was
     * selected — so `createNew()` followed by a delete sent `store.delete({})`, which for a
     * REST adapter is `DELETE /records/undefined`. A guard the UI enforces and the API does not
     * is not a guard.
     */
    private get deletable();
    deleteRecord(): Promise<void>;
    private handleSearchInput;
    private showSearch;
    private syncClearSearch;
    private clearSearch;
    private handleSearchKey;
    private handleSelectionChanged;
    private _discardCaption;
    private _closeCaption;
    private get saysDiscard();
    private syncCloseButton;
    content: () => HTMLDivElement[];
    connectedCallback(): void;
    disconnectedCallback(): void;
    private _applyingSelection;
    private _tableSelection;
    private syncTableSelection;
    /** Put the selected record into the form. Idempotent, so render can call it too. */
    private showSelected;
    private syncSelectionFromHash;
    private leavesEditsBehind;
    private _columnsFor;
    private _schemaColumns;
    private takeColumns;
    render(): void;
}
export declare const tosiCrud: ElementCreator<TosiCrud>;
export {};
