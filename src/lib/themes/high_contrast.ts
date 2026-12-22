import type { Theme } from '../variable.ts';
import { HIGH_CONTRAST } from '../ramps.ts';

/**
 * A modifier that strengthens any theme it's composed over (`compose_themes`), by setting its
 * `--contrast` knob to `HIGH_CONTRAST`.
 *
 * Composition is last-wins, so it replaces the theme's own `contrast`, even a higher one. The
 * OS `prefers-contrast: more` preference has an input of its own, and only raises contrast.
 */
export const high_contrast_theme: Theme = {
	name: 'high contrast',
	variables: [
		{ name: 'contrast', base: String(HIGH_CONTRAST) },
		// in light a link ends up closer to the body text around it, so it's underlined too
		{ name: 'link_decoration', base: 'underline' }
	]
};
