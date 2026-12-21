import type { Theme } from '#lib/variable.ts';
import { default_themes } from '#lib/themes.ts';
import { exemplar_themes } from '#lib/exemplar_themes.ts';

/**
 * The docs site's theme registry: the registry and the shipped exemplars as
 * one gallery - registry membership is policy for consumer pickers, not UX.
 * The themes page's editor bases drafts on it, and the root layout's
 * `ThemeRoot` takes it so a picked theme persists by name.
 *
 * Lives in its own leaf module, like `theme_draft.ts`, so the root layout
 * doesn't pull the editor-state module into every page's bundle. The theme
 * modules are plain data, so importing them costs only their variables.
 */
export const site_themes: Array<Theme> = [...default_themes, ...exemplar_themes];
