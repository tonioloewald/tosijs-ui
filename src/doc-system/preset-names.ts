/*
The doc site's style presets by name, and the class each puts on `<html>` and `<body>`.

DOM-free, so the build can read them: the pre-paint script in every generated page applies the
reader's stored preset before hydration, and must apply only a preset this site knows (#5456).
`theme-presets.ts` pairs each name with its label and theme; it can't be imported by the build,
since its styles import tosijs, which needs a DOM.
*/

/** The doc site's presets, in menu order. */
export const DOC_PRESET_NAMES = ['original', 'glass', 'material'] as const

/** The class that selects a preset, on `<html>` and `<body>`. */
export const presetClass = (name: string): string => `tosi-style-${name}`
