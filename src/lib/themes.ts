import type { Theme } from './variable.ts';
import { base_theme } from './themes/base.ts';
import { ledger_theme } from './themes/ledger.ts';

/**
 * The curated theme registry that theme pickers enumerate: the plain working
 * themes, the ones a picker can offer in any app whatever it's for. The first
 * is the default, the theme an app renders before one is picked.
 *
 * A registry theme sets no palette knob (`is_palette_knob`), so the letters
 * stay a stable vocabulary across all of them. That is required but isn't what
 * puts a theme here: most of the shipped themes outside the registry set none
 * either, and stay out because each is a strong look for a particular kind of
 * app. Those are `exemplar_themes` in `exemplar_themes.ts`. Every theme has its
 * own module under `themes/`, which says what it's for.
 *
 * High contrast isn't a theme to pick but a modifier composed over any of them:
 * `compose_themes(theme, high_contrast_theme)`, from `themes/high_contrast.ts`.
 */
export const default_themes: Array<Theme> = [base_theme, ledger_theme];
