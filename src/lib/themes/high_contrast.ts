import type { Theme } from '../variable.ts';
import { HIGH_CONTRAST } from '../ramps.ts';

/**
 * A modifier to compose over any theme (`compose_themes`). It sets the `--contrast` knob to
 * `HIGH_CONTRAST`, and underlines links.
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
