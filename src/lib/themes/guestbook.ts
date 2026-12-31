import type { Theme } from '../variable.ts';

/**
 * The guestbook of a 90s homepage. Relief carries the structure in place of shadows: sunken
 * `inset` fields, and `outset` buttons that press to `inset`.
 */
export const guestbook_theme: Theme = {
	name: 'guestbook',
	summary:
		'For personal sites and the fun of it: colorless system chrome, serif everything, square corners, underlined links, beveled buttons that press in, a dotted focus ring - the 90s guestbook.',
	variables: [
		// system chrome is colorless - the neutral drops its tint entirely
		{ name: 'neutral_chroma', base: '0' },
		// the desktop, not the page: the ground steps off the extreme in both
		// schemes
		{ name: 'shade_lightness_00', base: '0.923', dark: '0.24' },
		// text is tuned for the default page; on a gray ground the mid stops wash,
		// so a lower curve moves them toward `text_100`
		{ name: 'text_lightness_curve', base: '0.76', dark: '0.67' },
		// the palette is tuned for the default page too, so by day its mid stops
		// step down; the dark slot restates the default, which `base` alone would replace
		{ name: 'palette_lightness_curve', base: '1', dark: '0.76' },
		// one family for everything, headings included by default
		{ name: 'font_family', base: 'var(--font_family_serif)' },
		// bold headings at every tier, the era's default
		{ name: 'heading_font_weight', base: '700' },
		// the era's default heading sizes: an h1 about twice the body text
		{ name: 'type_scale_ratio', base: '1.2' },
		// beveled chrome: raised buttons that press in, over sunken fields
		{ name: 'border_style', base: 'inset' },
		{ name: 'button_border_style', base: 'outset' },
		{ name: 'button_border_style_active', base: 'inset' },
		{ name: 'border_width', base: 'var(--border_width_2)' },
		// the bevel is the depth, so the corners square off and shadows go flat
		{ name: 'border_radius_scale', base: '0' },
		{ name: 'shadow_alpha_scale', base: '0' },
		// desktop density: packed tighter than the default (leading is decoupled
		// from space_scale, so the body leading pin is the theme's own)
		{ name: 'space_scale', base: '0.9' },
		{ name: 'line_height_md', base: '1.45' },
		// links are underlined at rest, not only on hover
		{ name: 'link_decoration', base: 'underline' },
		// the era's dotted focus rectangle, kept at the default width - at 1px
		// the dots blur into the bevel and the ring stops reading
		{ name: 'outline_style', base: 'dotted' }
	]
};
