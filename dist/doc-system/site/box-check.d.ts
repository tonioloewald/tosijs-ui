export interface BoxMistake {
    /** As the program names it: an absolute path. */
    file: string;
    line: number;
    column: number;
    message: string;
}
export interface BoxCheck {
    mistakes: BoxMistake[];
    /** Why nothing was checked: no mistakes must not read as "nobody looked". */
    skipped?: string;
}
/** Checks the files of a tsconfig, with the `typescript` and the tosijs of the project at `root`. */
export declare function checkBoxes(root: string, tsconfig?: string): Promise<BoxCheck>;
/** Whether the project has tosijs of its own, and not only under tosijs-ui: if not, it has no boxes. */
export declare function usesTosijs(root: string): boolean;
