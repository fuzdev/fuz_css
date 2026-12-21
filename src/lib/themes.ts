import type { Theme } from './variable.ts';
import { base_theme } from './themes/base.ts';
import { ledger_theme } from './themes/ledger.ts';
import { high_contrast_theme } from './themes/high_contrast.ts';

/**
 * The registry's default: the first of `default_themes`, the theme an app
 * renders before one is picked. It names a policy rather than aliasing
 * `base_theme` - the registry could make another theme its default while
 * `themes/base.ts` stays the theme of the shipped defaults - so the two stay
 * separate exports.
 */
export const DEFAULT_THEME: Theme = base_theme;

/**
 * The curated theme registry that theme pickers enumerate: the plain working
 * themes, the ones a picker can offer in any app whatever it's for.
 *
 * A registry theme sets no palette knob (`is_palette_knob`), so the letters
 * stay a stable vocabulary across all of them. That is required but isn't what
 * puts a theme here: most of the shipped themes outside the registry set none
 * either, and stay out because each is a strong look for a particular kind of
 * app. Those are `exemplar_themes` in `exemplar_themes.ts`. Every theme has its
 * own module under `themes/`, which says what it's for.
 */
export const default_themes: Array<Theme> = [DEFAULT_THEME, ledger_theme];

/**
 * The contrast modifiers: axis fragments composed over any theme via
 * `compose_themes` rather than picked as themes themselves. The one modifier
 * is `high_contrast_theme`, which sets the `--contrast` knob and underlines
 * links - its module says what that does and how it composes.
 */
export const contrast_modifiers: ContrastModifiers = {
	high: high_contrast_theme
};

/**
 * The contrast modifiers, keyed by the name a contrast picker selects.
 */
export interface ContrastModifiers {
	/** Strengthens text, links, and the control borders against the ground. */
	high: Theme;
}
