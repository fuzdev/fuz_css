/**
 * The variants of each family of style variables, and their default values. A list such
 * as `space_variants` names a family's steps in order. The table beside it, such as
 * `SPACE_SIZES`, holds their values without units, which `variables.ts` adds along with
 * any `calc()`.
 *
 * A list with no table has its values in `variables.ts`, or for the color scales in
 * `ramps.ts`, which derives them.
 *
 * @module
 */

import type { ArrayElement } from '@fuzdev/fuz_util/types.ts';

export const font_size_variants = [
	'xs',
	'sm',
	'md',
	'lg',
	'xl',
	'xl2',
	'xl3',
	'xl4',
	'xl5',
	'xl6',
	'xl7',
	'xl8',
	'xl9'
] as const;

export const font_size_names = font_size_variants.map((s) => 'font_size_' + s);

/**
 * The default ratio between font size steps above `md`, roughly sqrt(golden
 * ratio). In CSS it is the `--type_scale_ratio` knob those steps derive from.
 */
export const TYPE_SCALE_RATIO = 1.272;

/**
 * Font sizes in rem for `md` and the steps below it, the fitted literals the
 * CSS emits before the `--font_size_scale` multiplier. The steps above `md`
 * have no entry: the CSS derives each from `md` by `--type_scale_ratio`.
 */
export const FONT_SIZES: Readonly<Record<'xs' | 'sm' | 'md', number>> = {
	xs: 1,
	sm: 1.3,
	md: 1.6
};

export const font_family_variants = [
	'font_family_sans',
	'font_family_serif',
	'font_family_mono'
] as const;

/**
 * The standard numeric scale used across multiple variable families, from 00
 * (surface/subtle) to 100 (contrast/bold).
 */
export type NumericScaleVariant = ArrayElement<typeof numeric_scale_variants>;
export const numeric_scale_variants = [
	'00',
	'05',
	'10',
	'20',
	'30',
	'40',
	'50',
	'60',
	'70',
	'80',
	'90',
	'95',
	'100'
] as const;

/**
 * The numeric scale with untinted ends for the text and shade scales. `min` is on the
 * background's side, so it's white in the light scheme and black in the dark one, and
 * `max` is the reverse.
 */
export const numeric_scale_with_extremes = ['min', ...numeric_scale_variants, 'max'] as const;

export const text_variants = numeric_scale_variants;

export const text_scale_variants = numeric_scale_with_extremes;

export const shade_variants = numeric_scale_variants;

export const shade_scale_variants = numeric_scale_with_extremes;

export type SpaceVariant = ArrayElement<typeof space_variants>;
export const space_variants = [
	'xs5',
	'xs4',
	'xs3',
	'xs2',
	'xs',
	'sm',
	'md',
	'lg',
	'xl',
	'xl2',
	'xl3',
	'xl4',
	'xl5',
	'xl6',
	'xl7',
	'xl8',
	'xl9',
	'xl10',
	'xl11',
	'xl12',
	'xl13',
	'xl14',
	'xl15'
] as const;

/** Spaces in rem, before the `--space_scale` multiplier. */
export const SPACE_SIZES: Readonly<Record<SpaceVariant, number>> = {
	xs5: 0.1,
	xs4: 0.2,
	xs3: 0.3,
	xs2: 0.4,
	xs: 0.6,
	sm: 0.8,
	md: 1,
	lg: 1.3,
	xl: 1.6,
	xl2: 2.1,
	xl3: 2.6,
	xl4: 3.3,
	xl5: 4.2,
	xl6: 5.4,
	xl7: 6.9,
	xl8: 8.7,
	xl9: 11.1,
	xl10: 14.1,
	xl11: 17.9,
	xl12: 22.8,
	xl13: 29,
	xl14: 36.9,
	xl15: 47
};

export type DistanceVariant = ArrayElement<typeof distance_variants>;
export const distance_variants = ['xs', 'sm', 'md', 'lg', 'xl'] as const;

/** Layout distances in px - breakpoint-ish widths, insensitive to font size. */
export const DISTANCES: Readonly<Record<DistanceVariant, number>> = {
	xs: 200,
	sm: 320,
	md: 800,
	lg: 1200,
	xl: 1600
};

export type BorderRadiusVariant = ArrayElement<typeof border_radius_variants>;
export const border_radius_variants = ['xs3', 'xs2', 'xs', 'sm', 'md', 'lg', 'xl'] as const;

/** Border radii in rem, before the `--radius_scale` multiplier. */
export const BORDER_RADII: Readonly<Record<BorderRadiusVariant, number>> = {
	xs3: 0.3,
	xs2: 0.5,
	xs: 0.8,
	sm: 1.3,
	md: 2.1,
	lg: 3.4,
	xl: 5.5
};

export type LineHeightVariant = ArrayElement<typeof line_height_variants>;
export const line_height_variants = ['xs', 'sm', 'md', 'lg', 'xl'] as const;

export const line_height_names = line_height_variants.map((s) => 'line_height_' + s);

/** Line heights, unitless so they scale with the font size. */
export const LINE_HEIGHTS: Readonly<Record<LineHeightVariant, number>> = {
	xs: 1,
	sm: 1.2,
	md: 1.5,
	lg: 1.8,
	xl: 2.2
};

export const shadow_variant_prefixes = [
	'shadow_',
	'shadow_top_',
	'shadow_bottom_',
	'shadow_inset_',
	'shadow_inset_top_',
	'shadow_inset_bottom_'
] as const;

export type ShadowSizeVariant = ArrayElement<typeof shadow_size_variants>;
export const shadow_size_variants = ['xs', 'sm', 'md', 'lg', 'xl'] as const;

/**
 * Shadow geometry per size, in px. Each size has the six shapes of
 * `shadow_variant_prefixes`, and only the directional ones use `offset`. `top` and
 * `bottom` name the edge where the shadow shows, for the inset shapes too, so an inset
 * shape's offset has the opposite sign.
 */
export const SHADOW_GEOMETRY: Readonly<
	Record<ShadowSizeVariant, Readonly<{ offset: number; blur: number; spread: number }>>
> = {
	xs: { offset: 1, blur: 3, spread: 0 },
	sm: { offset: 1.5, blur: 4, spread: 0 },
	md: { offset: 2.5, blur: 6, spread: 0 },
	lg: { offset: 3.5, blur: 10, spread: 0 },
	xl: { offset: 5, blur: 20, spread: 1 }
};

export type ShadowSemanticValue = ArrayElement<typeof shadow_semantic_values>;
export const shadow_semantic_values = ['umbra', 'highlight', 'glow', 'shroud'] as const;

export type IconSizeVariant = ArrayElement<typeof icon_size_variants>;
export const icon_size_variants = ['xs', 'sm', 'md', 'lg', 'xl', 'xl2', 'xl3'] as const;

/** Icon sizes in px rather than rem, so that they don't follow the font size. */
export const ICON_SIZES: Readonly<Record<IconSizeVariant, number>> = {
	xs: 18,
	sm: 32,
	md: 48,
	lg: 80,
	xl: 128,
	xl2: 192,
	xl3: 256
};

export type PaletteVariant = ArrayElement<typeof palette_variants>;
export const palette_variants = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'] as const;

/**
 * The semantic color intents that derive full scales through the shared
 * ramps. The neutral is also an intent (`--hue_neutral`) but is absent here
 * because its scales are `shade_*` and `text_*` rather than a
 * `neutral_00` through `neutral_100` family.
 */
export type IntentVariant = ArrayElement<typeof intent_variants>;
export const intent_variants = ['accent', 'positive', 'negative', 'caution', 'info'] as const;

/**
 * The palette letter each intent hue binds by default. The `--hue_<intent>` knobs
 * default to `var(--hue_<letter>)`, so an intent follows its letter's hue until a theme
 * rebinds it. The neutral binds the same way, though it isn't in `intent_variants`.
 */
export const intent_hue_defaults: Readonly<Record<IntentVariant | 'neutral', PaletteVariant>> = {
	accent: 'a',
	positive: 'b',
	negative: 'c',
	caution: 'h',
	info: 'i',
	neutral: 'f'
};

/**
 * A tone class: `.palette_X` puts a hue in effect with no meaning, and
 * `.intent_X` a meaning, each as its own scale's `--tone_NN` stops.
 */
export type ToneClassName = `palette_${PaletteVariant}` | `intent_${IntentVariant}`;

/**
 * The tone classes in the order `style.css` declares them - the palette
 * letters, then the intents, so an intent wins when an element carries both.
 */
export const tone_class_names: ReadonlyArray<ToneClassName> = [
	...palette_variants.map((letter) => `palette_${letter}` as const),
	...intent_variants.map((intent) => `intent_${intent}` as const)
];

/**
 * The scale a tone class puts in effect, the prefix of its stops:
 * `palette_a` for `.palette_a`, `negative` for `.intent_negative`.
 */
export const tone_class_scale = (name: ToneClassName): string =>
	name.startsWith('intent_') ? name.slice('intent_'.length) : name;

/**
 * The stops that components read as `--tone_NN`. The author picks the scale with a tone
 * class, and the element picks the stops. A button reads 60 (fill, border, ring) and 70
 * (label), a chip 10 (fill) and 60 (label), and an intent's text 60.
 */
export const tone_stops = ['10', '60', '70'] as const satisfies ReadonlyArray<NumericScaleVariant>;

/**
 * The color name of each palette letter's default hue. A theme can recolor a letter, so the
 * name holds only for the default.
 */
export const palette_glosses: Readonly<Record<PaletteVariant, string>> = {
	a: 'blue',
	b: 'green',
	c: 'red',
	d: 'purple',
	e: 'yellow',
	f: 'brown',
	g: 'pink',
	h: 'orange',
	i: 'cyan',
	j: 'teal'
};

/**
 * Formats a letter's gloss for display: the color name, and the intent that binds the
 * letter by default (`intent_hue_defaults`) where one does, such as
 * `blue · default accent`.
 */
export const format_palette_gloss = (letter: PaletteVariant): string => {
	const binding = Object.entries(intent_hue_defaults).find(([, bound]) => bound === letter)?.[0];
	return binding ? `${palette_glosses[letter]} · default ${binding}` : palette_glosses[letter];
};

export type IntensityVariant = NumericScaleVariant;
export const intensity_variants = numeric_scale_variants;

/** Border widths, each its own value in px. */
export const border_width_variants = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export const alpha_variants = numeric_scale_variants;

export const darken_lighten_variants = alpha_variants;

/**
 * The perceptual alpha curve the `darken_*`/`lighten_*` overlays share: the
 * hex alpha byte each stop renders with, appended to the overlay's color.
 */
export const OVERLAY_ALPHAS: Readonly<Record<NumericScaleVariant, string>> = {
	'00': '00',
	'05': '08',
	'10': '0f',
	'20': '1f',
	'30': '36',
	'40': '52',
	'50': '73',
	'60': 'a6',
	'70': 'cc',
	'80': 'e3',
	'90': 'f5',
	'95': 'fa',
	'100': 'ff'
};

export const shadow_alpha_variants = alpha_variants;

/**
 * Shadow alphas in %, per color scheme, before the `--shadow_alpha_scale` multiplier. The
 * dark scheme's are higher at every stop between the ends, because shadows read weakly
 * against dark backgrounds.
 */
export const SHADOW_ALPHAS: Readonly<
	Record<NumericScaleVariant, Readonly<{ light: number; dark: number }>>
> = {
	'00': { light: 0, dark: 0 },
	'05': { light: 6, dark: 13 },
	'10': { light: 10, dark: 19 },
	'20': { light: 16, dark: 27 },
	'30': { light: 25, dark: 37 },
	'40': { light: 36, dark: 47 },
	'50': { light: 50, dark: 59 },
	'60': { light: 64, dark: 71 },
	'70': { light: 77, dark: 83 },
	'80': { light: 88, dark: 91 },
	'90': { light: 96, dark: 98 },
	'95': { light: 99, dark: 100 },
	'100': { light: 100, dark: 100 }
};

/**
 * A rendered color scheme. The setting a user picks, which can also follow the OS, is
 * `ColorSchemePreference`.
 *
 * @see https://developer.mozilla.org/en-US/docs/Web/CSS/color-scheme
 */
export type ColorScheme = ArrayElement<typeof color_scheme_variants>;
export const color_scheme_variants = ['light', 'dark'] as const;

export const outline_width_variants = ['focus', 'active'] as const;

export type DurationVariant = ArrayElement<typeof duration_variants>;
export const duration_variants = [1, 2, 3, 4, 5, 6] as const;

/** Transition durations in seconds, from a UI beat to a slow ambient sweep. */
export const DURATIONS: Readonly<Record<DurationVariant, number>> = {
	1: 0.08,
	2: 0.2,
	3: 0.5,
	4: 1,
	5: 1.5,
	6: 3
};
