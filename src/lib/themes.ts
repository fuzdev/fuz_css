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
 * The curated theme registry that theme pickers enumerate.
 *
 * Registry themes are semantic-tier by policy: they move intent bindings
 * (which palette letter a meaning points at) and levers (chroma scale,
 * curves, form knobs) but never the palette hues themselves, so the letters
 * stay a stable vocabulary across every registered theme.
 *
 * Themes live one module per theme under `themes/` and every module ships as
 * an importable export - registry membership, not file location, is what
 * separates registered themes from shipped exemplars. The registry holds the
 * plain working themes: the base and `themes/ledger.ts` (compact, cool, for
 * tools used all day).
 *
 * The exemplars deliberately stay out of this list. Each takes one channel
 * to carry the structure and quiets the rest, and is named for the artifact
 * that already looks that way: `themes/zine.ts` (line and weight),
 * `themes/pebble.ts` (depth and softness), `themes/parchment.ts` (type and
 * ruling), `themes/phosphor.ts` (packing, dark-only), `themes/guestbook.ts`
 * (controls as beveled objects), `themes/marquee.ts` (color, dark-only and
 * the one palette-tier exemplar), and `themes/signage.ts` (scale and weight,
 * for legibility).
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
