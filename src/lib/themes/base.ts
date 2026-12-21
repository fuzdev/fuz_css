import type { Theme } from '../variable.ts';

/**
 * The default theme - inherits every base default variable.
 */
export const base_theme: Theme = {
	name: 'base',
	summary:
		'For most sites, and for starting your own theme: a blue accent, warm-tinted grays on an untinted page, serif headings over sans text - the defaults.',
	variables: [] // inherits base
};
