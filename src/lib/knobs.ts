/**
 * The theme knob catalog: the style variables a theme is expected to set, each with what
 * an editor or the lint needs to know about it (`ThemeKnob`).
 *
 * It lists the inputs that the color ramps and the scales derive from, roles that the
 * styles read directly, such as `border_color` and `font_family`, and tokens a theme may pin
 * one at a time, like the space and radius steps. A theme may set any other public variable too,
 * a color stop included, but `lint_theme` checks a value's type and range only for the
 * variables listed here.
 *
 * The default values are in `default_variables`, by the same names, except a `hook` knob's,
 * which has none. The contextual hooks,
 * which are set on an element rather than by a theme, are in `style_hooks.ts`.
 *
 * @module
 */

import type { StyleVariableName } from './variable.ts';
import {
	border_radius_variants,
	border_width_variants,
	duration_variants,
	line_height_variants,
	palette_variants,
	space_variants
} from './variable_data.ts';

/**
 * Matches a value that is exactly `var(--hue_X)` for a palette letter, capturing the
 * letter. The `bindable` knobs default to this form. It accepts the same whitespace as
 * `VAR_MATCHER` does on a trimmed value, so a binding to a letter that the gates follow
 * matches here too.
 */
export const HUE_BINDING_MATCHER: RegExp = new RegExp(
	String.raw`^\s*var\(\s*--hue_(${palette_variants.join('|')})\s*\)\s*$`,
	'u'
);

const palette_knob_names: ReadonlySet<string> = new Set(
	palette_variants.flatMap((l) => [`hue_${l}`, `palette_${l}_chroma_scale`])
);

/**
 * Whether a variable is a palette knob: a letter's hue (`hue_a`) or its chroma multiplier
 * (`palette_a_chroma_scale`). An intent's hue (`hue_accent`) isn't one, since it binds a
 * letter without moving it.
 *
 * Content picks a letter by its color, so no theme in `default_themes` sets a palette
 * knob.
 *
 * @param name - without the leading `--`
 */
export const is_palette_knob = (name: string): boolean => palette_knob_names.has(name);

/**
 * The border styles the shape knobs offer. `inset` and `outset` derive their light and dark
 * edges from the border color, so a theme can pair them for a beveled button, raised at
 * rest and sunken when pressed.
 */
const BORDER_STYLE_VALUES = [
	'solid',
	'dashed',
	'dotted',
	'double',
	'groove',
	'ridge',
	'inset',
	'outset',
	'none'
];

/**
 * The kind of value a knob takes, which decides its editor widget and how `lint_theme`
 * checks the value. For a `color`, `font_stack`, `shadow`, or `text` it checks only what the
 * schema does, and for a `length` only a missing unit. `text` is for a value that fits no other
 * kind.
 */
export type KnobKind =
	| 'hue' // OKLCH hue angle in degrees
	| 'number' // unitless scalar (multipliers, curves, chroma, weights)
	| 'percent'
	| 'length' // CSS length like '0.8rem'
	| 'time' // CSS time like '0.2s' or '200ms'
	| 'color'
	| 'font_stack'
	| 'enum'
	| 'shadow' // box-shadow value list
	| 'text';

/** The part of a theme's look that a knob changes, which an editor groups knobs by. */
export type KnobAxis =
	'color' | 'shape' | 'density' | 'depth' | 'typography' | 'motion' | 'decoration';

/**
 * How much of the system a knob reshapes, from `lg` for a headline knob to `sm` for one
 * detail or token. The names match the `sized_*` composites, so an editor can size a
 * knob's control by them.
 */
export type KnobLeverage = 'lg' | 'md' | 'sm';

export interface ThemeKnob {
	name: StyleVariableName;
	kind: KnobKind;
	axis: KnobAxis;
	leverage: KnobLeverage;
	/**
	 * The range an editor's slider spans, for the `hue`, `number`, `percent`, and `time`
	 * kinds: in degrees for a `hue`, percent for a `percent`, and seconds for a `time`. A theme may exceed it
	 * knowingly, so `lint_theme` only warns.
	 */
	range?: [number, number];
	/** The slider's step, in the units of `range`. */
	step?: number;
	/** Allowed values for the `enum` kind. */
	values?: Array<string>;
	/**
	 * Whether the knob is read without being declared in `default_variables`, because no
	 * one default fits everywhere it's read. While `heading_font_weight` is unset, each
	 * heading tier falls back to its own weight and `.heading` inherits.
	 */
	hook?: boolean;
	/**
	 * Whether the default is a binding to a palette letter (`var(--hue_X)`), as it is for
	 * the intent and neutral hues. An editor can offer the letters for these, as well as an
	 * angle.
	 */
	bindable?: boolean;
}

const hue = (name: StyleVariableName, leverage: KnobLeverage, bindable = false): ThemeKnob => ({
	name,
	kind: 'hue',
	axis: 'color',
	leverage,
	range: [0, 360],
	step: 1,
	...(bindable ? { bindable } : null)
});

/**
 * A palette letter's chroma multiplier. The range stops at 1 because a letter's colors stay
 * in sRGB while its multiplier times `chroma_scale` is at most 1.
 */
const chroma_multiplier = (name: StyleVariableName): ThemeKnob => ({
	name,
	kind: 'number',
	axis: 'color',
	leverage: 'sm',
	range: [0, 1],
	step: 0.01
});

const length_knob = (name: StyleVariableName, axis: KnobAxis): ThemeKnob => ({
	name,
	kind: 'length',
	axis,
	leverage: 'sm'
});

const lightness_ramp = (family: string): Array<ThemeKnob> => [
	{
		name: `${family}_lightness_00`,
		kind: 'number',
		axis: 'color',
		leverage: 'md',
		range: [0, 1],
		step: 0.001
	},
	{
		name: `${family}_lightness_100`,
		kind: 'number',
		axis: 'color',
		leverage: 'md',
		range: [0, 1],
		step: 0.001
	},
	{
		name: `${family}_lightness_curve`,
		kind: 'number',
		axis: 'color',
		leverage: 'md',
		range: [0.2, 4],
		step: 0.01
	}
];

/**
 * The theme knobs in the order an editor shows them: by axis, as `theme_knob_axes` orders
 * them, with the palette knobs (`is_palette_knob`) last in the color axis.
 */
export const theme_knobs: ReadonlyArray<ThemeKnob> = [
	// color - the leverage core
	hue('hue_neutral', 'lg', true),
	{
		name: 'neutral_chroma',
		kind: 'number',
		axis: 'color',
		leverage: 'lg',
		range: [0, 0.1],
		step: 0.001
	},
	{
		// the ground's own tint - the shared chroma shape leaves the page
		// untinted at any neutral_chroma, so a tinted page is this knob; it
		// fades over the near-ground shade stops so raised surfaces keep the
		// cast; the stops render it held to sRGB at the ground's lightness
		// (worst hue, both ends), and a light ground near white has little
		// room - at the default light ground the slider is inert past ~0.014
		name: 'shade_chroma_00',
		kind: 'number',
		axis: 'color',
		leverage: 'md',
		range: [0, 0.03],
		step: 0.001
	},
	{
		// the range stops short of 1, which the value can reach: past 0.75 the
		// ground is within a step of white or near-black, so the sunken input
		// fill (`input_fill`) stops reading, a tinted ground loses its cast in
		// light, and every theme's surfaces converge on one lightness, for
		// little more text contrast. Marquee's tinted text stops also leave
		// sRGB just above it
		name: 'contrast',
		kind: 'number',
		axis: 'color',
		leverage: 'lg',
		range: [0, 0.75],
		step: 0.01
	},
	hue('hue_accent', 'lg', true),
	{
		name: 'chroma_scale',
		kind: 'number',
		axis: 'color',
		leverage: 'lg',
		range: [0, 2],
		step: 0.05
	},
	hue('hue_positive', 'md', true),
	hue('hue_negative', 'md', true),
	hue('hue_caution', 'md', true),
	hue('hue_info', 'md', true),
	...lightness_ramp('palette'),
	...lightness_ramp('shade'),
	...lightness_ramp('text'),
	{
		name: 'palette_chroma_min',
		kind: 'number',
		axis: 'color',
		leverage: 'md',
		range: [0, 0.06],
		step: 0.001
	},
	{
		// requests up to the chroma every hue holds at each stop; chroma_scale pushes past it
		name: 'palette_chroma_max',
		kind: 'number',
		axis: 'color',
		leverage: 'md',
		range: [0, 0.125],
		step: 0.001
	},
	{
		name: 'chroma_curve',
		kind: 'number',
		axis: 'color',
		leverage: 'md',
		range: [0.2, 4],
		step: 0.01
	},
	{
		name: 'border_color_lightness',
		kind: 'number',
		axis: 'color',
		leverage: 'sm',
		range: [0, 1],
		step: 0.001
	},
	{
		// the default derives from the neutral (calc(var(--neutral_chroma) * k));
		// setting a literal number pins the border family's chroma
		name: 'border_color_chroma',
		kind: 'number',
		axis: 'color',
		leverage: 'sm',
		range: [0, 0.15],
		step: 0.001
	},
	{
		// the role the default borders paint through, except on `hr` and table
		// rows - by default `shade_30`
		// mixed a quarter of the way toward `shade_50`, all the way as contrast
		// rises to the high value; repoint it at another stop
		// (or a text stop, for opaque high-contrast rules) to move them all. A
		// repointed border no longer shifts to a stronger stop as contrast rises
		name: 'border_color',
		kind: 'color',
		axis: 'color',
		leverage: 'md'
	},
	{
		// the sunken fill of inputs; at an extreme ground it has nowhere to go.
		// Once a theme sets it, body text is gated on it
		name: 'input_fill',
		kind: 'color',
		axis: 'color',
		leverage: 'sm'
	},
	{
		// the fill of a `.panel` or `aside`, translucent ink by default so they
		// stack; an opaque value makes a card (white on a tinted page).
		// Once a theme sets it, body, muted, and colored text are gated on it
		name: 'surface',
		kind: 'color',
		axis: 'color',
		leverage: 'sm'
	},
	{
		// the fill of a hovered table row, `summary`, or `.menuitem`, and of a selected
		// `.menuitem`, gated as `surface` is once a theme sets it
		name: 'surface_hover',
		kind: 'color',
		axis: 'color',
		leverage: 'sm'
	},
	{
		// the fill of a pressed `summary` or `.menuitem`, and of a hovered selected
		// one; set it with a colored `surface_hover`, or a press goes back to the
		// neutral. Body and colored text are gated on it once a theme sets it
		name: 'surface_active',
		kind: 'color',
		axis: 'color',
		leverage: 'sm'
	},
	// color - micro-surface variables consumed by style.css
	{
		name: 'caret_color',
		kind: 'color',
		axis: 'color',
		leverage: 'sm'
	},
	{
		name: 'scrollbar_thumb_color',
		kind: 'color',
		axis: 'color',
		leverage: 'sm'
	},
	{
		name: 'scrollbar_track_color',
		kind: 'color',
		axis: 'color',
		leverage: 'sm'
	},
	{
		// how muted disabled UI reads - a perceptual/color move, not motion
		name: 'disabled_opacity',
		kind: 'percent',
		axis: 'color',
		leverage: 'sm',
		range: [0, 100],
		step: 1
	},
	// color - the palette knobs, `is_palette_knob`
	...palette_variants.map((l) => hue(`hue_${l}`, 'sm')),
	// per-slot chroma multipliers - a slot's chroma character under chroma_scale
	...palette_variants.map((l) => chroma_multiplier(`palette_${l}_chroma_scale`)),
	// shape
	{
		name: 'border_radius_scale',
		kind: 'number',
		axis: 'shape',
		leverage: 'lg',
		range: [0, 3],
		step: 0.05
	},
	{
		// a floor under every radius tier, which border_radius_scale can't express
		name: 'border_radius_min',
		kind: 'length',
		axis: 'shape',
		leverage: 'md'
	},
	{
		// buttons and form fields (not checkboxes or radios), apart from the surface tiers
		name: 'control_radius',
		kind: 'length',
		axis: 'shape',
		leverage: 'md'
	},
	{
		name: 'border_style',
		kind: 'enum',
		axis: 'shape',
		leverage: 'md',
		values: BORDER_STYLE_VALUES
	},
	{
		// buttons split off the global style so a theme can raise them against
		// sunken fields, the way beveled system chrome does
		name: 'button_border_style',
		kind: 'enum',
		axis: 'shape',
		leverage: 'sm',
		values: BORDER_STYLE_VALUES
	},
	{
		name: 'button_border_style_active',
		kind: 'enum',
		axis: 'shape',
		leverage: 'sm',
		values: BORDER_STYLE_VALUES
	},
	{
		// the gap between an element's border and its focus/active ring
		name: 'outline_offset',
		kind: 'length',
		axis: 'shape',
		leverage: 'sm'
	},
	{
		// the focus ring's line; `none` would remove every ring, so it's left out
		name: 'outline_style',
		kind: 'enum',
		axis: 'shape',
		leverage: 'sm',
		values: BORDER_STYLE_VALUES.filter((v) => v !== 'none')
	},
	// the focus ring's width, a tier of the border width ladder by default
	length_knob('outline_width_focus', 'shape'),
	length_knob('border_width', 'shape'),
	...border_width_variants.map((v) => length_knob(`border_width_${v}`, 'shape')),
	...border_radius_variants.map((v) => length_knob(`border_radius_${v}`, 'shape')),
	// density
	{
		name: 'space_scale',
		kind: 'number',
		axis: 'density',
		leverage: 'lg',
		range: [0.25, 2],
		step: 0.05
	},
	...space_variants.map((v) => length_knob(`space_${v}`, 'density')),
	// depth
	{
		name: 'shadow_alpha_scale',
		kind: 'number',
		axis: 'depth',
		leverage: 'lg',
		range: [0, 2],
		step: 0.05
	},
	{ name: 'shadow_color_umbra', kind: 'color', axis: 'depth', leverage: 'md' },
	{
		name: 'shadow_color_highlight',
		kind: 'color',
		axis: 'depth',
		leverage: 'md'
	},
	{ name: 'shadow_color_glow', kind: 'color', axis: 'depth', leverage: 'md' },
	{ name: 'shadow_color_shroud', kind: 'color', axis: 'depth', leverage: 'md' },
	// the dim behind a modal dialog
	{
		name: 'backdrop_color',
		kind: 'color',
		axis: 'depth',
		leverage: 'sm'
	},
	{ name: 'button_shadow', kind: 'shadow', axis: 'depth', leverage: 'md' },
	{ name: 'button_shadow_hover', kind: 'shadow', axis: 'depth', leverage: 'md' },
	{ name: 'button_shadow_active', kind: 'shadow', axis: 'depth', leverage: 'md' },
	// the surface shadows: a floating `.pane` and an embedded `.panel`
	{ name: 'pane_shadow', kind: 'shadow', axis: 'depth', leverage: 'md' },
	{ name: 'panel_shadow', kind: 'shadow', axis: 'depth', leverage: 'md' },
	// typography
	{
		// the body font; the three stacks below stay what they say they are
		name: 'font_family',
		kind: 'font_stack',
		axis: 'typography',
		leverage: 'lg'
	},
	{
		// where the size ladder starts: every step, body text included, so
		// small text keeps its proportion to body; 0.0625 is 1px of body text
		name: 'font_size_scale',
		kind: 'number',
		axis: 'typography',
		leverage: 'lg',
		range: [0.75, 1.5],
		step: 0.0625
	},
	{
		// the ratio between font size steps above `md` - down flattens the
		// heading hierarchy, up dramatizes it; body and small text stay put
		// (the `sized_lg`/`sized_xl` composites step up the same ladder, so they follow)
		name: 'type_scale_ratio',
		kind: 'number',
		axis: 'typography',
		leverage: 'lg',
		range: [1.1, 1.5],
		step: 0.002
	},
	{
		name: 'font_family_sans',
		kind: 'font_stack',
		axis: 'typography',
		leverage: 'md'
	},
	{
		name: 'font_family_serif',
		kind: 'font_stack',
		axis: 'typography',
		leverage: 'md'
	},
	{
		name: 'font_family_mono',
		kind: 'font_stack',
		axis: 'typography',
		leverage: 'md'
	},
	{
		name: 'heading_font_family',
		kind: 'font_stack',
		axis: 'typography',
		leverage: 'md'
	},
	{
		// heading tracking - tighten it under heavy display type, open it for
		// small capitals; an em value follows each heading tier's size
		name: 'heading_letter_spacing',
		kind: 'length',
		axis: 'typography',
		leverage: 'sm'
	},
	{
		name: 'font_weight',
		kind: 'number',
		axis: 'typography',
		leverage: 'md',
		range: [100, 900],
		step: 100
	},
	{
		// setting this gives every heading tier, and `.heading`, one weight
		name: 'heading_font_weight',
		kind: 'number',
		axis: 'typography',
		leverage: 'md',
		range: [100, 900],
		step: 100,
		hook: true
	},
	{
		// how a link is marked at rest; hover carries its own, and the current link has none
		name: 'link_decoration',
		kind: 'enum',
		axis: 'typography',
		leverage: 'md',
		values: ['none', 'underline', 'underline dotted', 'underline dashed']
	},
	{
		name: 'link_font_weight',
		kind: 'number',
		axis: 'typography',
		leverage: 'md',
		range: [100, 900],
		step: 100
	},
	...line_height_variants.map((v): ThemeKnob => ({
		name: `line_height_${v}`,
		kind: 'number',
		axis: 'typography',
		leverage: 'sm',
		range: [0.8, 3],
		step: 0.05
	})),
	// motion
	...duration_variants.map((n): ThemeKnob => ({
		name: `duration_${n}`,
		kind: 'time',
		axis: 'motion',
		leverage: 'sm',
		range: [0, 5],
		step: 0.01
	})),
	// decoration
	{ name: 'background_image', kind: 'text', axis: 'decoration', leverage: 'md' }
];

/** The theme-space axes in editor display order, with display titles. */
export const theme_knob_axes: ReadonlyArray<{ axis: KnobAxis; title: string }> = [
	{ axis: 'color', title: 'Color' },
	{ axis: 'shape', title: 'Shape' },
	{ axis: 'density', title: 'Density' },
	{ axis: 'depth', title: 'Depth' },
	{ axis: 'typography', title: 'Typography' },
	{ axis: 'motion', title: 'Motion' },
	{ axis: 'decoration', title: 'Decoration' }
];

export const theme_knob_by_name: ReadonlyMap<string, ThemeKnob> = new Map(
	theme_knobs.map((k) => [k.name, k])
);

/** The names of the `ThemeKnob.hook` knobs, which `default_variables` doesn't declare. */
export const theme_knob_hook_names: ReadonlySet<string> = new Set(
	theme_knobs.filter((k) => k.hook).map((k) => k.name)
);
