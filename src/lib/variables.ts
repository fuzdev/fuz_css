/**
 * The default style variables - the `base` theme's values, and the only
 * declaration of what variable names exist.
 *
 * The module exports a single array, and holds no data of its own: families
 * whose members follow one template are built by loop from the variant lists
 * and value tables in `variable_data.ts` and the emitters in `ramps.ts`, then
 * spread into `default_variables` in place - array order is the order the CSS
 * renders in, so a family's spread sits where its members belong in the
 * cascade. What lives here is the assembly: the loop templates, the units
 * and `calc()` wrappers the tables' unitless numbers get dressed in, and the
 * one-off variables that belong to no family.
 *
 * @module
 */

import type { StyleVariable } from './variable.ts';
import { render_shadow_css } from './shadow_css.ts';
import {
	BORDER_RADII,
	DISTANCES,
	DURATIONS,
	FONT_SIZES,
	TYPE_SCALE_RATIO,
	ICON_SIZES,
	LINE_HEIGHTS,
	OVERLAY_ALPHAS,
	SHADOW_ALPHAS,
	SHADOW_GEOMETRY,
	SPACE_SIZES,
	numeric_scale_variants,
	palette_variants,
	palette_glosses,
	intent_variants,
	intent_hue_defaults,
	font_size_variants,
	line_height_variants,
	space_variants,
	distance_variants,
	border_radius_variants,
	border_width_variants,
	icon_size_variants,
	shadow_size_variants,
	duration_variants,
	type ColorScheme,
	type IntentVariant,
	type NumericScaleVariant,
	type PaletteVariant,
	type ShadowSizeVariant
} from './variable_data.ts';
import {
	NEUTRAL_CHROMA,
	SHADE_CHROMA_00,
	BORDER_CHROMA_MULTIPLIER,
	BORDER_COLOR_LIGHTNESS,
	PALETTE_CHROMA_KNOBS,
	PALETTE_CHROMA_MULTIPLIERS,
	PALETTE_HUES,
	LIGHTNESS_KNOBS,
	render_border_color_stop_css,
	render_border_color_css,
	render_chroma_shape_css,
	render_chroma_stop_css,
	render_shadow_tint_css,
	overlay_alpha,
	render_lightness_stop_css,
	render_floored_lightness_stop_css,
	render_lightness_bound_css,
	render_surface_luminance_css,
	render_nested_surface_luminance_css,
	render_neutral_stop_css,
	render_ramp_color_css,
	render_shade_ground_chroma_css,
	render_contrast_css,
	render_contrast_curve_css,
	render_contrast_ground_end_css,
	render_contrast_ground_lightness_css,
	SHADE_GROUND_CHROMA_NAME,
	CONTRAST,
	CONTRAST_GROUND_END_NAME,
	CONTRAST_NAME,
	CONTRAST_PREFERENCE_NAME,
	to_lightness_curve_name,
	to_chroma_shape_name,
	to_lightness_stop_name,
	to_lightness_bound_name,
	to_surface_luminance_name,
	to_palette_chroma_name,
	type RampFamily
} from './ramps.ts';

/*

TODO lots of things here to address:

- the alpha families (`border_color_*`, `ink_*`/`paper_*`, `darken_*`/`lighten_*`, shadows)
	are alpha by design, but the base-case compositing cost is unmeasured
	- maybe move all shadows out of the base theme?
- lots of inconsistencies, like the relationship between base and modified values
	- in some cases the base value is just a value, in other cases it's the "current" value


*/

/*

family builders - the loop templates the uniform families are built from

*/

// the stops between a ramp's endpoints; 00/100 are the endpoint knobs themselves
const derived_lightness_stops: Array<NumericScaleVariant> = numeric_scale_variants.slice(1, -1);

// a variable rendered per scheme, with a dark slot only when it differs
const scheme_variable = (name: string, render: (scheme: ColorScheme) => string): StyleVariable => {
	const base = render('light');
	const dark = render('dark');
	return dark === base ? { name, base } : { name, base, dark };
};

// a neutral ramp's contrast intermediates: the shade ground moved toward its
// end, and the curve bent, by the effective contrast (see `contrast_lightness_knobs`)
const contrast_intermediate_variables = (family: RampFamily): Array<StyleVariable> =>
	family === 'palette'
		? []
		: [
				...(family === 'shade'
					? [
							{
								name: to_lightness_stop_name('shade', '00'),
								base: render_contrast_ground_lightness_css()
							}
						]
					: []),
				{ name: to_lightness_curve_name(family), base: render_contrast_curve_css(family) }
			];

// a lightness ramp's endpoint/curve knobs, its contrast intermediates, then
// its derived stops
const lightness_ramp_variables = (family: RampFamily): Array<StyleVariable> => {
	const knobs = LIGHTNESS_KNOBS[family];
	return [
		{
			name: `${family}_lightness_00`,
			base: String(knobs.light.lightness_00),
			dark: String(knobs.dark.lightness_00)
		},
		{
			name: `${family}_lightness_100`,
			base: String(knobs.light.lightness_100),
			dark: String(knobs.dark.lightness_100)
		},
		{
			name: `${family}_lightness_curve`,
			base: String(knobs.light.curve),
			dark: String(knobs.dark.curve)
		},
		...contrast_intermediate_variables(family),
		...(family === 'shade'
			? derived_lightness_stops.map((stop) => ({
					name: to_lightness_stop_name(family, stop),
					base: render_lightness_stop_css(family, stop)
				}))
			: [
					scheme_variable(to_lightness_bound_name(family), (scheme) =>
						render_lightness_bound_css(family, scheme)
					),
					...derived_lightness_stops.map((stop) =>
						scheme_variable(to_lightness_stop_name(family, stop), (scheme) =>
							render_floored_lightness_stop_css(family, stop, scheme)
						)
					)
				])
	];
};

// the full stop scale for one hue slot - a palette letter's stops take the
// `palette_` prefix (`palette_a_50`), an intent's are bare (`accent_50`)
const ramp_color_variables = (slot: PaletteVariant | IntentVariant): Array<StyleVariable> => {
	const prefix = (palette_variants as ReadonlyArray<string>).includes(slot) ? 'palette_' : '';
	return numeric_scale_variants.map((stop) => ({
		name: `${prefix}${slot}_${stop}`,
		base: render_ramp_color_css(slot, stop)
	}));
};

// whether a font size is a fitted literal in `FONT_SIZES`, rather than a step
// above `md` the CSS derives
const is_fitted_font_size = (size: string): size is keyof typeof FONT_SIZES =>
	Object.hasOwn(FONT_SIZES, size);

// a neutral (shade/text) scale, riding the palette's chroma shape
const neutral_scale_variables = (family: Exclude<RampFamily, 'palette'>): Array<StyleVariable> =>
	numeric_scale_variants.map((stop) => ({
		name: `${family}_${stop}`,
		base: render_neutral_stop_css(family, stop)
	}));

/*

colors

The color system is derived: the hue knobs plus a handful of curve knobs
produce every palette/shade/text stop at computed-value time in pure CSS.
The fitted default knob values, the formulas, and the CSS emitters live in
`ramps.ts`; tests gate the
defaults for gamut, ramp monotonicity, and contrast.

Layers, each derivable from the one above: curve knobs → private ramp
intermediates (`--_palette_lightness_50`, `--_palette_chroma_50`) → color
stops (`--palette_a_50`) → utility classes (`.color_a_50`). A theme sets
the knobs and may pin a color stop; the intermediates aren't settable.

*/

// what each intent hue colors, the summary its knob carries
const intent_hue_summaries: Record<IntentVariant, string> = {
	accent: 'links, focus, selection, selected states',
	positive: 'success affordances',
	negative: 'errors, destructive actions',
	caution: 'warnings',
	info: 'informational callouts'
};

const slot_chroma_summary = "the slot's chroma multiplier under the global chroma_scale";
const intent_chroma_summary =
	"the intent's chroma multiplier; set it when binding the intent to a muted palette slot";

/*

darken/lighten - non-adaptive alpha overlays

Color-scheme-agnostic overlays for consistent darkening/lightening regardless of
light or dark mode. Use for backdrops, overlays, and demo backgrounds that need
consistent contrast. Unlike the adaptive shade scale, these don't flip.

*/

const overlay_variables = (family: 'darken' | 'lighten', rgb: string): Array<StyleVariable> =>
	numeric_scale_variants.map((stop) => ({
		name: `${family}_${stop}`,
		base: rgb + OVERLAY_ALPHAS[stop],
		// the alpha as a whole percentage, for display
		summary: `${Math.round(overlay_alpha(stop) * 100)}%`
	}));

/*

ink/paper - adaptive alpha overlays

Color-scheme-adaptive overlays that swap direction per color scheme:
- ink = a wash toward the text color (darkens in light mode, lightens in dark mode)
- paper = a wash toward the ground (lightens in light mode, darkens in dark mode)

Use for subtle backgrounds that work in both color schemes without explicit conditionals.
These stack when nested (alpha accumulates), unlike the opaque shade scale.

*/

const adaptive_overlay_variables = (family: 'ink' | 'paper'): Array<StyleVariable> => {
	const toward = family === 'ink' ? 'darken' : 'lighten';
	const away = family === 'ink' ? 'lighten' : 'darken';
	return numeric_scale_variants.map((stop) => ({
		name: `${family}_${stop}`,
		base: `var(--${toward}_${stop})`,
		dark: `var(--${away}_${stop})`
	}));
};

/*

shadows

*/

// TODO these shouldn't use tint, use lighten/darken instead,
// but ideally we'd have a blend mode make the colors right,
// which would require a pseduo-element,
// but that's heavier and requires the element to be positioned (I think?)

// TODO maybe:
// - make shadow and glow color-scheme-agnostic?
// - lift and depth that have both shadow and glow, color-scheme-aware

const shadow_variables = (size: ShadowSizeVariant): Array<StyleVariable> => {
	const { offset, blur, spread } = SHADOW_GEOMETRY[size];
	const tail = `${blur}px ${spread}px`;
	return [
		{ name: `shadow_${size}`, base: `0 0 ${tail}` },
		{ name: `shadow_top_${size}`, base: `0 -${offset}px ${tail}` },
		{ name: `shadow_bottom_${size}`, base: `0 ${offset}px ${tail}` },
		{ name: `shadow_inset_${size}`, base: `inset 0 0 ${tail}` },
		{ name: `shadow_inset_top_${size}`, base: `inset 0 ${offset}px ${tail}` },
		{ name: `shadow_inset_bottom_${size}`, base: `inset 0 -${offset}px ${tail}` }
	];
};

// the inset direction flips per color scheme so the highlight always reads as
// lit from above; `active` is `hover` inverted, pressing the button inward
const button_shadow_slots = (
	size: ShadowSizeVariant,
	alpha: NumericScaleVariant
): { base: string; dark: string } => {
	const umbra = (edge: 'top' | 'bottom') =>
		render_shadow_css(`shadow_inset_${edge}`, size, 'umbra', alpha);
	const highlight = (edge: 'top' | 'bottom') =>
		render_shadow_css(`shadow_inset_${edge}`, size, 'highlight', alpha);
	return {
		base: `${umbra('bottom')}, ${highlight('top')}`,
		dark: `${umbra('top')}, ${highlight('bottom')}`
	};
};

const button_shadow_hover_slots = button_shadow_slots('sm', '40');

/**
 * These are implicitly the variables for the `base` theme.
 * See also the empty `variables` array of the `base` theme in `themes/base.ts`.
 */
export const default_variables: Array<StyleVariable> = [
	// hue knobs - OKLCH hue angles; equal lightness/chroma across hues makes rotation safe
	...palette_variants.map((letter) => ({
		name: `hue_${letter}`,
		base: String(PALETTE_HUES[letter]),
		summary: palette_glosses[letter]
	})),

	// per-slot chroma-character knobs - each multiplies its slot's chroma under
	// the global chroma_scale, so the slot's character holds at any global
	// setting; at or below 1 stays inside sRGB, above 1 knowingly clips
	...palette_variants.map((letter) => ({
		name: `palette_${letter}_chroma_scale`,
		base: String(PALETTE_CHROMA_MULTIPLIERS[letter]),
		summary:
			letter === 'f'
				? 'mutes the brown slot - brown is low-chroma orange, unreachable by hue alone'
				: slot_chroma_summary
	})),

	// global color-character knobs
	{
		name: 'chroma_scale',
		base: '1',
		summary:
			'0 makes the palette grayscale (the neutral scales have their own knob), above 1 is vivid and can clip past the sRGB gamut'
	},

	/*

	neutral intent knobs - the temperature of every surface, text, border, and
	shadow; the neutral is an intent whose scales are shade_* and text_* rather
	than a neutral_00-100 family

	*/
	{ name: 'hue_neutral', base: `var(--hue_${intent_hue_defaults.neutral})` },
	{
		name: 'neutral_chroma',
		base: String(NEUTRAL_CHROMA.light),
		dark: String(NEUTRAL_CHROMA.dark),
		summary: 'peak chroma of the neutral scales, applied through the shared chroma shape'
	},
	{
		name: 'shade_chroma_00',
		base: String(SHADE_CHROMA_00),
		summary:
			'the page ground chroma, fading over the near-ground shade stops - the shared chroma shape is 0 at the ground, so this tints it and the surfaces raised off it; held to sRGB at the ground lightness'
	},

	/*

	contrast - one knob over the neutral ramps: the ground stretches toward its
	end and the shade and text curves bend, by the larger of the theme's
	`--contrast` and the OS preference input the `prefers-contrast: more`
	mapping sets; the palette is untouched (see `contrast_lightness_knobs`)

	*/
	{
		name: 'contrast',
		base: String(CONTRAST),
		summary:
			'0 to 1, the fraction of the way the ground moves from its lightness toward white in light and near-black in dark, bending the shade and text curves with it and raising the contrast floors under text; the high-contrast modifier sets 0.5'
	},
	// the OS preference input, set only by `style.css`'s `prefers-contrast` mapping
	{ name: CONTRAST_PREFERENCE_NAME, base: '0' },
	// the effective contrast the neutral lightness intermediates read
	{ name: CONTRAST_NAME, base: render_contrast_css() },
	// the ground lightness full contrast reaches, clamped to the ground so the
	// stretch only moves toward the scheme's extreme
	{
		name: CONTRAST_GROUND_END_NAME,
		base: render_contrast_ground_end_css('light'),
		dark: render_contrast_ground_end_css('dark')
	},

	/*

	semantic color intents - meaning-first aliases over the palette letters

	Intent hues retarget what a color communicates without touching the palette:
	rotating --hue_accent recolors links, focus, selection, and selected states
	in one move. The letters stay abstract palette slots. Intent stops derive
	through the same ramps as the palette, so they respond to every curve knob;
	full stop scales derive per intent, mirroring the palette
	scales, and tree-shake like everything else - unused stops cost nothing.

	*/
	...intent_variants.map((intent) => ({
		name: `hue_${intent}`,
		base: `var(--hue_${intent_hue_defaults[intent]})`,
		summary: intent_hue_summaries[intent]
	})),
	// intent chroma-character twins - an intent hue binding shares only the
	// angle, so binding an intent to a muted palette slot needs the twin set too
	...intent_variants.map((intent) => ({
		name: `${intent}_chroma_scale`,
		base: '1',
		summary: intent_chroma_summary
	})),
	// intent stops - the full scales derive through the shared ramps
	...intent_variants.flatMap((intent) => ramp_color_variables(intent)),

	/*

	palette lightness ramp - endpoint knobs (the 00/100 stops themselves) + curve,
	then the derived intermediate stops

	*/
	...lightness_ramp_variables('palette'),

	/*

	palette chroma - request knobs + the shared normalized shape, with the derived
	stops held to the chroma every hue has at their lightness (see ramps.ts);
	chroma_scale multiplies outside the clamp at the color stops

	*/
	{
		name: 'palette_chroma_min',
		base: String(PALETTE_CHROMA_KNOBS.light.chroma_min),
		dark: String(PALETTE_CHROMA_KNOBS.dark.chroma_min)
	},
	{
		name: 'palette_chroma_max',
		base: String(PALETTE_CHROMA_KNOBS.light.chroma_max),
		dark: String(PALETTE_CHROMA_KNOBS.dark.chroma_max)
	},
	{
		name: 'chroma_curve',
		base: String(PALETTE_CHROMA_KNOBS.light.curve),
		dark: String(PALETTE_CHROMA_KNOBS.dark.curve),
		summary: 'falloff of the chroma peak, shared by the palette ramp and the neutral scales'
	},

	// normalized chroma shape per stop - 0 at the endpoints, 1 at the midpoint;
	// shared by the palette chroma ramp and the neutral scales
	...numeric_scale_variants.map((stop) => ({
		name: to_chroma_shape_name(stop),
		base: render_chroma_shape_css(stop)
	})),

	// gamut-clamped palette chroma stops - one definition per stop, since the
	// clamp follows the stop's lightness
	...numeric_scale_variants.map((stop) => ({
		name: to_palette_chroma_name(stop),
		base: render_chroma_stop_css(stop)
	})),

	// palette color stops - one definition per stop; the scheme flip lives in the knobs
	...palette_variants.flatMap((letter) => ramp_color_variables(letter)),

	/*

	shade scale - the primary system for backgrounds and surfaces

	Derived from the shade lightness knobs (see ramps.ts): a pow ramp, since
	uniform OKLCH lightness steps are perceptually even and need no
	compositing compensation.

	*/
	// Untinted adaptive extremes
	{ name: 'shade_min', base: '#fff', dark: '#000' },
	{ name: 'shade_max', base: '#000', dark: '#fff' },
	...lightness_ramp_variables('shade'),
	// the ground tint the near-ground stops read: `shade_chroma_00` held to
	// sRGB at the ground's lightness (see `shade_ground_chroma`)
	{ name: SHADE_GROUND_CHROMA_NAME, base: render_shade_ground_chroma_css() },
	// the hardest surfaces text sits on, which the text ramps' floors read
	scheme_variable(to_surface_luminance_name(false), render_surface_luminance_css),
	scheme_variable(to_surface_luminance_name(true), render_nested_surface_luminance_css),

	// Tinted shade scale (00-100)
	...neutral_scale_variables('shade'),

	// non-adaptive alpha overlays (see `OVERLAY_ALPHAS`)
	...overlay_variables('darken', '#000000'),
	...overlay_variables('lighten', '#ffffff'),

	// adaptive alpha overlays (see `adaptive_overlay_variables`)
	...adaptive_overlay_variables('ink'),
	...adaptive_overlay_variables('paper'),

	/*

	border_color alpha - tinted alpha borders for accessibility

	Theme-integrated borders with alpha transparency, colored by the neutral
	intent: the hue is `--hue_neutral` and the chroma derives from
	`--neutral_chroma` (borders carry a stronger tint than surfaces, hence the
	multiplier), so grayscale and retinted themes reshape borders in the same
	move as everything else. The lightness sits mid-ramp as its own pinnable
	knob. Higher alpha in dark mode compensates for lower perceived contrast.

	*/
	{
		name: 'border_color_lightness',
		base: String(BORDER_COLOR_LIGHTNESS.light),
		dark: String(BORDER_COLOR_LIGHTNESS.dark),
		summary: 'OKLCH lightness of the border color family'
	},
	{
		name: 'border_color_chroma',
		// stronger tint than the surfaces so borders read at low alpha
		base: `calc(var(--neutral_chroma) * ${BORDER_CHROMA_MULTIPLIER.light})`,
		dark: `calc(var(--neutral_chroma) * ${BORDER_CHROMA_MULTIPLIER.dark})`,
		summary: "the border family's chroma, derived from the neutral's"
	},
	// the color part is scheme-agnostic (the flip lives in the knobs), so stops
	// whose alpha matches across schemes define a single slot
	...numeric_scale_variants.map((stop) =>
		scheme_variable(`border_color_${stop}`, (scheme) => render_border_color_stop_css(stop, scheme))
	),

	/*

	text colors - flipped scale where low numbers = subtle, high numbers = bold

	Derived from the text lightness knobs (see ramps.ts).

	*/
	/* text colors don't use alpha because it affects performance too much */

	// Untinted text extremes (parallel to shade_min/shade_max)
	{ name: 'text_min', base: '#fff', dark: '#000' },
	{ name: 'text_max', base: '#000', dark: '#fff' },

	{ name: 'text_color', base: 'var(--text_80)' },
	...lightness_ramp_variables('text'),
	...neutral_scale_variables('text'),
	{ name: 'text_disabled', base: 'var(--text_40)' },

	/* decoration */
	// hook on the page background (`:root`) for gradient skies, vignettes, and
	// textures - the minimal decoration channel themes kept hitting walls on
	{ name: 'background_image', base: 'none' },

	/* fonts */
	{
		name: 'font_family_sans',
		base: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol', 'Noto Color Emoji'"
	},
	{ name: 'font_family_serif', base: 'Georgia, serif' },
	{ name: 'font_family_mono', base: 'ui-monospace, monospace' },
	// the body font, kept apart from the three stacks so retargeting it doesn't
	// make one of them mean something it isn't; headings read
	// `heading_font_family` instead, so one family everywhere is two knobs
	{ name: 'font_family', base: 'var(--font_family_sans)', summary: 'the body font' },
	{ name: 'font_weight', base: '400', summary: 'base body font weight' },
	{ name: 'heading_font_family', base: 'var(--font_family_serif)' },
	{
		name: 'heading_letter_spacing',
		base: 'normal',
		summary: 'heading tracking, best in em so it follows each tier'
	},
	// `--heading_font_weight` is a hook consumed by `style.css` with per-tier
	// fallbacks (400 for h1 to h3, 700 for h4 to h6), not a declared variable -
	// setting it gives every tier and `.heading` one weight; see `knobs.ts`

	/* sizes like font-size */
	// two orthogonal knobs: `font_size_scale` sets where the ladder starts -
	// every step, body (`md`) and small text included, so captions keep their
	// proportion to body text - and `type_scale_ratio` sets how steeply the
	// steps above `md` climb, so a theme flattens or dramatizes the heading
	// hierarchy without moving body text
	{
		name: 'font_size_scale',
		base: '1',
		summary: 'multiplies every font size, body text included - above 1 is larger'
	},
	{
		name: 'type_scale_ratio',
		base: String(TYPE_SCALE_RATIO),
		summary: 'the ratio between font size steps above md'
	},
	...font_size_variants.map((size, i) => {
		const name = `font_size_${size}`;
		if (is_fitted_font_size(size)) {
			return { name, base: `calc(${FONT_SIZES[size]}rem * var(--font_size_scale))` };
		}
		// steps counted from `md`, the size the scale grows from
		const step = i - font_size_variants.indexOf('md');
		return {
			name,
			base: `calc(${FONT_SIZES.md}rem * var(--font_size_scale) * pow(var(--type_scale_ratio), ${step}))`
		};
	}),

	...line_height_variants.map((size) => ({
		name: `line_height_${size}`,
		base: String(LINE_HEIGHTS[size])
	})),

	/* links */
	{ name: 'link_color', base: 'var(--accent_60)' },
	{
		name: 'link_font_weight',
		base: '700',
		summary: 'link font weight, which a link in a heading gives up for the heading weight'
	},
	{ name: 'link_decoration', base: 'none' },
	{ name: 'link_decoration_hover', base: 'underline' },
	{ name: 'link_decoration_selected', base: 'underline' },
	{ name: 'link_color_selected', base: 'var(--text_color)' },
	// a light tint in both schemes (light stop 20, dark stop 80), following
	// the accent intent and every ramp knob
	{
		name: 'selection_color',
		base: render_ramp_color_css('accent', '20', '40%'),
		dark: render_ramp_color_css('accent', '80', '40%')
	},

	/* spacings, rounded to pixels for the default 16px case (at the default space scale of 1) */
	{
		name: 'space_scale',
		base: '1',
		summary: 'multiplies the space scale, below 1 is tighter and above 1 is more spacious'
	},
	...space_variants.map((size) => ({
		name: `space_${size}`,
		base: `calc(${SPACE_SIZES[size]}rem * var(--space_scale))`
	})),
	...distance_variants.map((size) => ({
		name: `distance_${size}`,
		base: `${DISTANCES[size]}px`
	})),

	/* borders and outlines */
	{ name: 'border_color', base: render_border_color_css() },
	{ name: 'border_style', base: 'solid' },
	{ name: 'border_width', base: 'var(--border_width_1)' },
	// These use numbers instead of named size variants because
	// they more directly map to how I think about border widths.
	// But maye this could be expanded/rethought.
	...border_width_variants.map((width) => ({
		name: `border_width_${width}`,
		base: `${width}px`
	})),
	{ name: 'outline_width', base: '0' },
	{ name: 'outline_width_focus', base: 'var(--border_width_2)' },
	{ name: 'outline_width_active', base: 'var(--border_width_1)' },
	{ name: 'outline_style', base: 'solid' },
	{ name: 'outline_color', base: 'var(--accent_50)' },
	{
		name: 'outline_offset',
		base: '1px',
		summary: 'the gap between an element border and its focus ring'
	},

	/* border radii - the tokens multiply a per-tier base by the radius scale, so
		"sharp"/"soft"/"pill" is one knob move while per-element tiers survive;
		pinning an individual token opts that tier out of the scale */
	{
		name: 'radius_scale',
		base: '1',
		summary: '0 is sharp, below 1 is squarer, above 1 is rounder'
	},
	// a floor under every tier, so a theme can lift the small corners onto a
	// common radius while `radius_scale` compresses the rest; a length, since
	// `max()` can't compare a unitless 0 against the rem tiers
	{
		name: 'border_radius_min',
		base: '0rem',
		summary: 'the smallest radius any tier rounds to'
	},
	...border_radius_variants.map((size) => ({
		name: `border_radius_${size}`,
		base: `max(var(--border_radius_min), calc(${BORDER_RADII[size]}rem * var(--radius_scale)))`
	})),
	// the radius controls (buttons, text inputs, selects, textareas) read,
	// apart from the surface tiers, so a theme rounds its controls without
	// rounding its panels - the checkbox keeps the `xs` tier, since a pill
	// checkbox reads as a radio; resolves at `:root`, so a contextual
	// `--border_radius_sm` override doesn't reach controls
	{
		name: 'control_radius',
		base: 'var(--border_radius_sm)',
		summary: 'the corner radius of buttons and form fields'
	},

	/* buttons - the raised/pressed affordance, which no other element has, so
		the border style splits from `--border_style` here rather than globally.
		The default resolves at `:root`, so a contextual `--border_style`
		override doesn't reach buttons */
	{ name: 'button_border_style', base: 'var(--border_style)' },
	{
		name: 'button_border_style_active',
		base: 'var(--button_border_style)',
		summary: 'the pressed border style, e.g. `inset` against an `outset` rest state'
	},
	{ name: 'button_shadow', ...button_shadow_slots('xs', '30') },
	{ name: 'button_shadow_hover', ...button_shadow_hover_slots },
	{
		name: 'button_shadow_active',
		base: button_shadow_hover_slots.dark,
		dark: button_shadow_hover_slots.base
	},

	/* surfaces */
	// the floating `.pane` and the embedded `.panel`
	{
		name: 'pane_shadow',
		base: render_shadow_css('shadow_bottom', 'md', 'umbra', '50'),
		summary: 'the shadow under a floating `.pane`'
	},
	{
		name: 'panel_fill',
		base: 'var(--ink_10)',
		summary: 'the fill of an embedded `.panel`, a translucent ink step over whatever holds it'
	},
	{
		name: 'panel_shadow',
		base: 'none',
		summary: 'the shadow of an embedded `.panel`, none by default'
	},

	/* inputs */
	{ name: 'input_fill', base: 'var(--paper_80)' },
	{ name: 'input_padding_y', base: '0' },
	{ name: 'input_padding_x', base: 'var(--space_lg)' },
	{ name: 'input_width_min', base: '100px' },
	{ name: 'input_height', base: 'var(--space_xl5)' },
	{ name: 'input_height_compact', base: 'var(--space_xl4)' },

	/* micro-surfaces */
	{ name: 'caret_color', base: 'var(--accent_50)' },
	{ name: 'scrollbar_thumb_color', base: 'var(--shade_40)' },
	{ name: 'scrollbar_track_color', base: 'transparent' },
	{ name: 'backdrop_color', base: 'var(--darken_60)', summary: 'the dim behind an open dialog' },

	/* shadows (see `SHADOW_GEOMETRY`) */
	...shadow_size_variants.flatMap((size) => shadow_variables(size)),
	{ name: 'shadow_color_umbra', base: '#000', dark: render_shadow_tint_css('dim') },
	{ name: 'shadow_color_highlight', base: render_shadow_tint_css('bright'), dark: '#000' },
	{
		name: 'shadow_color_glow',
		base: render_shadow_tint_css('bright'),
		dark: render_shadow_tint_css('dim')
	},
	{ name: 'shadow_color_shroud', base: '#000' },
	// the stops multiply their base alphas (see `SHADOW_ALPHAS`) by the shadow
	// alpha scale, so "flat" is one knob move (button shadows follow too, via
	// their alpha-stop references); calc() results clamp to the valid range at
	// computed-value time
	{
		name: 'shadow_alpha_scale',
		base: '1',
		summary: '0 flattens all shadows including button shadows, above 1 deepens them'
	},
	...numeric_scale_variants.map((stop) =>
		scheme_variable(`shadow_alpha_${stop}`, (scheme) => {
			const alpha = SHADOW_ALPHAS[stop][scheme];
			// zero is zero at any scale, so it stays a literal
			return alpha ? `calc(${alpha}% * var(--shadow_alpha_scale))` : '0%';
		})
	),

	/* icons (see `ICON_SIZES`) */
	...icon_size_variants.map((size) => ({
		name: `icon_size_${size}`,
		base: `${ICON_SIZES[size]}px`
	})),

	/* durations */
	// TODO maybe change the scale from xs-xl, and add an xs here around 0.04s or 0.03s (2 frames at 60fps)
	// TODO docs
	...duration_variants.map((n) => ({ name: `duration_${n}`, base: `${DURATIONS[n]}s` })),

	{ name: 'disabled_opacity', base: '60%' }
];
