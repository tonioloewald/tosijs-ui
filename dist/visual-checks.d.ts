/**
 * What is wrong with this page's layout, one line for each thing; empty when nothing is, or when the
 * page isn't drawn yet, so wait for something it draws first.
 *
 *     expect(await page.evaluate(layoutProblems)).toEqual([])
 */
export declare function layoutProblems(): string[];
