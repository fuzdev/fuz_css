import type { Theme } from '../variable.ts';

/**
 * The theater marquee at night. Its color goes past sRGB on purpose, so `gate_theme` reports
 * gamut failures, and a build that bakes it warns with them unless `theme_waivers` lists them.
 *
 * Dark only (`Theme.scheme`). It's the one exemplar that sets a palette knob
 * (`is_palette_knob`), which keeps it out of `default_themes`.
 */
export const marquee_theme: Theme = {
	name: 'marquee',
	summary:
		'For events and nightlife: a magenta accent on purple-cast surfaces, colored glows, rounded corners, color pushed past the gamut - the marquee lit for opening night. Dark only.',
	scheme: 'dark',
	variables: [
		// night cast: the neutral binds to the purple slot
		{ name: 'hue_neutral', base: 'var(--hue_d)' },
		{ name: 'neutral_chroma', base: '0.085' },
		// the night itself is purple, not only the surfaces raised off it
		{ name: 'shade_chroma_00', base: '0.03' },
		// magenta accent: links/focus/selection glow hot pink
		{ name: 'hue_accent', base: 'var(--hue_g)' },
		// vivid, knowingly clipping past sRGB
		{ name: 'chroma_scale', base: '1.25' },
		// a palette knob: the yellow slot turns to bulb amber - the letter hue
		// itself moves
		{ name: 'hue_e', base: '78' },
		// glow depth: shadows are cyan/magenta halos instead of neutral light
		{ name: 'shadow_color_umbra', base: 'oklch(0.7 0.15 var(--hue_i))' },
		{ name: 'shadow_color_glow', base: 'oklch(0.72 0.18 var(--hue_accent))' },
		// the dialog backdrop dims to night-purple instead of neutral black
		{ name: 'backdrop_color', base: 'oklch(0.15 0.05 var(--hue_neutral) / 60%)' },
		// tube bends: the small tiers lift onto a rounded floor and the ladder
		// above it compresses to about half, so no corner is sharp
		{ name: 'border_radius_min', base: '0.5rem' },
		{ name: 'radius_scale', base: '0.54' }
	]
};
