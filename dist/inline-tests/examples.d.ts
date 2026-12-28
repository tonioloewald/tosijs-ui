export interface InlineExample {
    /** 1-based line in the source. */
    line: number;
    /** The expression, as written. */
    call: string;
    /** The literal it should equal, as written. */
    expected: string;
}
/** Whether text is a literal: strings, numbers, constants, and arrays and objects of them. */
export declare function isLiteral(text: string): boolean;
/** The one-line examples in a source file's doc comments. */
export declare function inlineExamples(source: string): InlineExample[];
/**
 * The source with its examples run at the end of it, where they can reach what the file keeps
 * private. Nothing above moves, so every line number stays right. `isValid` says whether an
 * expression parses: one that doesn't would stop the whole file loading.
 */
export declare function withExamplesRun(source: string, isValid: (expression: string) => boolean): string;
