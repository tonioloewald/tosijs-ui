/**
 * The DOM classes the preload copies from happy-dom on top of the list above.
 *
 * The list alone left out 50 of happy-dom's 66 element classes, and the first library to check
 * one threw: tosijs 1.10.13's StyleSheet() checks `instanceof HTMLStyleElement` (#4542, from
 * tosijs-virta, whose fix this is). Only what globalThis lacks is added, so Bun's own globals
 * keep winning wherever the list above does not say otherwise.
 */
export declare const DOM_CONSTRUCTOR: RegExp;
