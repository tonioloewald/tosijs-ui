import { type ExamplePolicy } from '../example-policy.js';
import type { BoxCheck } from './box-check.js';
import type { Doc } from './docs.js';
export interface ExampleTypeProblem {
    /** The file, relative to the project. */
    file: string;
    /** 1-based, in that file. Absent when the block can't be placed in it (inside a blockquote, say). */
    line?: number;
    /** `js`, `ts` or `test`; `@example` for a one-line example. */
    lang: string;
    message: string;
    /** The line of code. */
    code: string;
}
export interface ExampleTypeCheck {
    problems: ExampleTypeProblem[];
    /** Where one uses a tosijs box as if it were its value, with `boxes`. */
    boxes: ExampleTypeProblem[];
    /** What wasn't checked, and why: "nobody looked" must not read as "nothing is wrong". */
    unchecked: string[];
    /** Why `tsc` never got to the end, if it didn't: then nothing here says that all is well. */
    stopped?: string;
}
/** The project's `tsc`, or null when it has no `typescript`. */
export declare function projectTsc(root: string): string | null;
export declare function typeCheckExamples(docs: Doc[], { root: project, tsc, contextKeys, liveExamples, overriddenDialects, limitMs, boxes: checkBoxes, }: {
    /** The project: imports resolve from here, and its tsconfig.json has the options. */
    root: string;
    tsc: string;
    /** The modules a page provides beside `tosijs` and `tosijs-ui`. */
    contextKeys?: string[];
    liveExamples?: ExamplePolicy;
    /** Built-ins the site gives a meaning of its own: not ours to check. */
    overriddenDialects?: string[];
    /** How long each run of `tsc` may take. */
    limitMs?: number;
    /** Looks for misused boxes, in the files of a tsconfig: in the examples that are only shown, too. */
    boxes?: (root: string, tsconfig: string) => Promise<BoxCheck>;
}): Promise<ExampleTypeCheck>;
export declare const formatTypeProblems: (problems: ExampleTypeProblem[]) => string;
