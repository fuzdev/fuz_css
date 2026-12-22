import type { Theme } from './variable.ts';
import { base_theme } from './themes/base.ts';
import { ledger_theme } from './themes/ledger.ts';

/**
 * The themes a picker offers, plain working ones that suit any app. The first is the default.
 *
 * A theme here sets no palette knob (`is_palette_knob`). Most of `exemplar_themes` set none
 * either, and stay out because each is a strong look for a particular kind of app.
 *
 * High contrast isn't in the list because it's a modifier, composed over any theme:
 * `compose_themes(theme, high_contrast_theme)`, from `themes/high_contrast.ts`.
 */
export const default_themes: Array<Theme> = [base_theme, ledger_theme];
