import type { XinStyleSheet } from 'tosijs';
import { type ThemePreset } from '../theme-data.js';
import { presetClass } from './preset-names.js';
import { type DocSystemTheme } from './doc-system-styles.js';
export type { ThemePreset };
/** The presets the doc site offers, named in preset-names.ts (which the build reads). */
export declare const DOC_THEME_PRESETS: ThemePreset[];
export { presetClass };
/**
 * Every preset's CSS, each scoped to its class. A preset's base colours start from the site's
 * `theme`, as an edited theme's do.
 */
export declare function presetStyleSheet(presets?: ThemePreset[], base?: DocSystemTheme): XinStyleSheet;
