import type { Theme } from '../variable.ts';

/**
 * Public signage, built to be read at a distance and in passing. It's the one shipped theme
 * whose accent changes between schemes, so check a change to it in both.
 */
export const signage_theme: Theme = {
	name: 'signage',
	summary:
		"For public sites, older readers, and kiosks: larger body text, bold headings at normal tracking, roomy controls, underlined links, and a focus ring you can't miss - the transit sign.",
	variables: [
		// enamel white and board black: barely any cast
		{ name: 'hue_neutral', base: 'var(--hue_a)' },
		{ name: 'neutral_chroma', base: '0.006' },
		// wayfinding blue by day, departure-board yellow by night
		{ name: 'hue_accent', base: 'var(--hue_a)', dark: 'var(--hue_e)' },
		// text pulled toward its contrast end across the whole ramp
		{ name: 'text_lightness_curve', base: '0.8', dark: '0.6' },
		// read at a distance: everything gets room, and body text grows a size
		// (18px at the browser default), small text with it
		{ name: 'space_scale', base: '1.2' },
		{ name: 'font_size_scale', base: '1.125' },
		// a medium body weight where the system font has one, under bold
		// grotesque headings tracked normally -
		// tight tracking is a display move that costs legibility
		{ name: 'font_weight', base: '500' },
		{ name: 'heading_font_family', base: 'var(--font_family_sans)' },
		{ name: 'heading_font_weight', base: '700' },
		// and bigger: the type scale opens up so headings carry from across a hall
		{ name: 'type_scale_ratio', base: '1.3' },
		// thick rules on flat fields
		{ name: 'border_width', base: 'var(--border_width_2)' },
		{ name: 'shadow_alpha_scale', base: '0' },
		// links are underlined at rest, never marked by color alone
		{ name: 'link_decoration', base: 'underline' },
		// a focus ring too wide to miss, set off from the control
		{ name: 'outline_width_focus', base: 'var(--border_width_4)' },
		{ name: 'outline_offset', base: '2px' }
	]
};
