import type { Theme } from '../variable.ts';
import { render_shadow_css } from '../shadow_css.ts';

/**
 * The river pebble.
 *
 * At the default `--input_height`, a button or field is a pill only while `border_radius_scale` is at
 * least `space_scale`, because its corner radius and half its height are the same length before
 * scaling.
 */
export const pebble_theme: Theme = {
	name: 'pebble',
	summary:
		'For consumer apps that should feel soft: pill-shaped controls on rounded panels, buttons raised on drop shadows that press in, airy spacing, a cool gray cast - the smooth river pebble.',
	variables: [
		// cool stone: the neutral binds to the blue slot at a whisper
		{ name: 'hue_neutral', base: 'var(--hue_a)' },
		{ name: 'neutral_chroma', base: '0.012', dark: '0.016' },
		// worn round, the controls most of all: surfaces soften a step past the
		// default while buttons and fields take a tier up the ladder, which at
		// their height is a pill
		{ name: 'border_radius_scale', base: '1.25' },
		{ name: 'control_radius', base: 'var(--border_radius_md)' },
		// deeper than the default (the alpha steps below stay under the point
		// where this scale would saturate them)
		{ name: 'shadow_alpha_scale', base: '1.3' },
		// raised buttons: a drop shadow at rest that grows on hover and turns
		// inward when pressed
		{
			name: 'button_shadow',
			base: render_shadow_css('shadow_bottom', 'sm', 'umbra', '30'),
			dark: [
				render_shadow_css('shadow_bottom', 'sm', 'shroud', '50'),
				render_shadow_css('shadow_inset_top', 'xs', 'umbra', '20')
			].join(', ')
		},
		{
			name: 'button_shadow_hover',
			base: render_shadow_css('shadow_bottom', 'md', 'umbra', '40'),
			dark: [
				render_shadow_css('shadow_bottom', 'md', 'shroud', '60'),
				render_shadow_css('shadow_inset_top', 'xs', 'umbra', '30')
			].join(', ')
		},
		{
			name: 'button_shadow_active',
			base: render_shadow_css('shadow_inset_top', 'sm', 'umbra', '40'),
			dark: render_shadow_css('shadow_inset_top', 'sm', 'shroud', '50')
		},
		// embedded panels lift a little too, so depth separates surfaces as well
		// as buttons
		{
			name: 'panel_shadow',
			base: render_shadow_css('shadow_bottom', 'xs', 'umbra', '20'),
			dark: render_shadow_css('shadow_bottom', 'sm', 'shroud', '40')
		},
		{ name: 'space_scale', base: '1.15' },
		{ name: 'heading_font_family', base: 'var(--font_family_sans)' },
		{ name: 'heading_font_weight', base: '600' }
	]
};
