/**
 * The derived color system: the default knob values, the formulas that turn
 * knobs into OKLCH colors, and the CSS those formulas ship as.
 *
 * Most formulas exist twice. A `render_*_css` function emits the
 * `calc()`/`pow()`/`oklch()` default that `variables.ts` declares, and a numeric
 * twin evaluates the same formula without a browser, for the theme gates and
 * the tests. Change the two together.
 *
 * A color stop is built in this order:
 *
 * - the contrast knob moves the shade ground and bends the shade and text
 *   curves (`contrast_lightness_knobs`)
 * - the lightness ramp gives the stop's lightness (`LightnessRampKnobs`), which
 *   a contrast floor then holds readable on the palette and text ramps
 *   (`CONTRAST_FLOORS`)
 * - the chroma curve gives the palette's chroma (`ChromaRampKnobs`), clamped to
 *   what every hue holds at that lightness (`gamut_chroma`)
 * - the neutral scales take the same curve scaled to one peak, unclamped, and
 *   the shade stops near the ground add the ground's own tint
 *
 * @internal
 *
 * @module
 */

import { clamp_oklch, type Oklch } from '@fuzdev/fuz_util/oklch.ts';

import {
	OVERLAY_ALPHAS,
	intent_hue_defaults,
	palette_variants,
	type IntentVariant,
	type PaletteVariant,
	type ColorScheme,
	type NumericScaleVariant
} from './variable_data.ts';

/** A stop variant's ramp position t in [0, 1]. */
const ramp_stop_t = (stop: NumericScaleVariant): number => Number(stop) / 100;

/**
 * Knobs for a lightness ramp, `L(t) = L00 + (L100 - L00) * pow(t, curve)` with
 * `t = stop / 100`. A dark ramp runs the other way by its endpoint values alone.
 */
export interface LightnessRampKnobs {
	/** OKLCH lightness at stop 00, in [0, 1]. */
	lightness_00: number;
	/** OKLCH lightness at stop 100, in [0, 1]. */
	lightness_100: number;
	/** Exponent bending the ramp between the endpoints; 1 is linear. */
	curve: number;
}

/**
 * Knobs for the symmetric mid-peaked chroma curve,
 * `C(t) = min + (max - min) * pow(4t(1-t), curve)` with `t = stop / 100`.
 * The curve is a request: `gamut_chroma` clamps it at each stop's lightness.
 * `--chroma_scale` multiplies after the clamp, so it can push a color out of sRGB.
 */
export interface ChromaRampKnobs {
	/** Chroma requested at the ramp endpoints (stops 00/100), before clamping. */
	chroma_min: number;
	/** Chroma requested at the ramp midpoint (stop 50), before clamping. */
	chroma_max: number;
	/** Falloff exponent of the peak; higher concentrates chroma at the middle. */
	curve: number;
}

/** OKLCH hue angles for the palette slots. */
export const PALETTE_HUES: Readonly<Record<PaletteVariant, number>> = {
	a: 250, // blue
	b: 144, // green
	c: 29, // red - the OKLCH hue of #ff0000 (29.23) rounded
	d: 296, // purple
	e: 98, // yellow
	f: 60, // brown
	g: 358, // pink
	h: 41, // orange
	i: 210, // cyan
	j: 180 // teal
};

/**
 * Default chroma multiplier of each palette slot (`--palette_X_chroma_scale`),
 * applied after the gamut clamp along with `--chroma_scale`. A color stays in
 * sRGB while the product of the two is at most 1. Brown ships muted because it
 * is low-chroma dark orange, which no hue angle gives at full palette chroma.
 */
export const PALETTE_CHROMA_MULTIPLIERS: Readonly<Record<PaletteVariant, number>> = {
	a: 1,
	b: 1,
	c: 1,
	d: 1,
	e: 1,
	f: 0.55, // brown
	g: 1,
	h: 1,
	i: 1,
	j: 1
};

/**
 * Default lightness knobs of each ramp family: `--palette_lightness_00`,
 * `--palette_lightness_100`, `--palette_lightness_curve`, and the shade and text
 * twins.
 */
export const LIGHTNESS_KNOBS: Readonly<
	Record<RampFamily, Readonly<Record<ColorScheme, Readonly<LightnessRampKnobs>>>>
> = {
	// the palette (`palette_X_NN`) ramps, fitted to the HSL palette they replaced,
	// as are the endpoints below
	palette: {
		light: { lightness_00: 0.985, lightness_100: 0.116, curve: 1.15 },
		dark: { lightness_00: 0.147, lightness_100: 0.971, curve: 0.76 }
	},
	// the shade (surface) ramps: the curves sit above the fit, holding the
	// near-ground stops - the surfaces raised off the page - close to the ground
	// in both schemes
	shade: {
		light: { lightness_00: 0.97, lightness_100: 0.171, curve: 1.25 },
		dark: { lightness_00: 0.171, lightness_100: 0.97, curve: 1.2 }
	},
	// the text ramps: the curves put stop 50, the muted text stop, at AA on a
	// single raised surface without leaning on its contrast floor
	// (`CONTRAST_FLOORS`)
	text: {
		light: { lightness_00: 0.97, lightness_100: 0.146, curve: 0.83 },
		dark: { lightness_00: 0.146, lightness_100: 0.97, curve: 0.78 }
	}
};

/**
 * Default chroma-curve knobs of the palette ramps. `curve` renders as the
 * single `--chroma_curve`, which the neutral scales share. `chroma_min` and
 * `chroma_max` are the palette's own.
 */
export const PALETTE_CHROMA_KNOBS: Readonly<Record<ColorScheme, Readonly<ChromaRampKnobs>>> = {
	// fitted to the earlier HSL palette
	light: { chroma_min: 0.0132, chroma_max: 0.106, curve: 1.3 },
	dark: { chroma_min: 0.0214, chroma_max: 0.1088, curve: 1.27 }
};

/**
 * Default OKLCH hue angle of the neutral intent. In CSS the knob chains to the
 * palette letter `intent_hue_defaults` binds it to; this constant mirrors that
 * default numerically.
 */
const NEUTRAL_HUE = PALETTE_HUES[intent_hue_defaults.neutral];

/**
 * Default `--neutral_chroma`: the peak chroma of the shade and text scales,
 * reached at stop 50 and falling to nearly none toward stops 00 and 100.
 */
export const NEUTRAL_CHROMA: Readonly<Record<ColorScheme, number>> = {
	light: 0.024,
	dark: 0.025
};

/**
 * Default `--shade_chroma_00`, the tint requested for the page ground. The
 * chroma curve is 0 at the ground, so `--neutral_chroma` can't tint it: a theme
 * with a tinted page sets this. The stops render `shade_ground_chroma`, the
 * request clamped to sRGB.
 */
export const SHADE_CHROMA_00 = 0;

/**
 * How far up the shade ramp the ground's tint reaches, as a ramp position from
 * 0 (the ground) to 1. The stops nearest the ground are the surfaces raised off
 * the page, which have almost no chroma of their own and would read gray beside
 * a tinted ground.
 */
export const SHADE_GROUND_CHROMA_REACH = 0.5;

/**
 * The share of the ground's tint a neutral stop carries: 1 at `shade_00`,
 * easing quadratically to 0 at `SHADE_GROUND_CHROMA_REACH`, and 0 for every
 * text stop. Rounded to four places, so the emitted CSS and the numeric twin
 * use the same number.
 */
export const neutral_ground_chroma_weight = (
	family: Exclude<RampFamily, 'palette'>,
	stop: NumericScaleVariant
): number => {
	if (family !== 'shade') return 0;
	const remaining = 1 - ramp_stop_t(stop) / SHADE_GROUND_CHROMA_REACH;
	if (remaining <= 0) return 0;
	return Math.round(remaining * remaining * 10_000) / 10_000;
};

/**
 * The slopes of the chroma bound `min(light_end * (1 - L), dark_end * L)`, which
 * is inside sRGB at every lightness and hue. Each is the worst hue's slope
 * toward that end, rounded down: 0.170 of the lightness toward black, and about
 * 0.462 of the distance to white. The margin is thin: past those figures
 * some hue clips.
 */
export const GAMUT_CHROMA_SLOPES: Readonly<{ light_end: number; dark_end: number }> = {
	// the terms cross near L 0.731, and the light one is only safe above about
	// 0.730. Raising `dark_end` moves the crossing down toward that
	light_end: 0.46,
	dark_end: 0.169
};

/**
 * A chroma every hue holds inside sRGB at a lightness, by `GAMUT_CHROMA_SLOPES`:
 * a safe bound, not the largest. It depends on lightness alone, so the CSS can
 * clamp to it whatever hue a theme sets. A hue with more headroom isn't given it,
 * which keeps the palette letters interchangeable.
 *
 * @returns negative for a lightness outside 0 to 1, like the CSS;
 *   `clamp_oklch` then takes it to 0 as the browser does
 */
export const gamut_chroma = (lightness: number): number =>
	Math.min(
		GAMUT_CHROMA_SLOPES.light_end * (1 - lightness),
		GAMUT_CHROMA_SLOPES.dark_end * lightness
	);

/**
 * The ground tint that renders: the requested `--shade_chroma_00`, clamped by
 * `gamut_chroma`. The numeric twin of `render_shade_ground_chroma_css`.
 *
 * @param lightness_00 - the ground after contrast moves it
 *   (`_shade_lightness_00`), not the `shade_lightness_00` knob
 * @returns negative for a negative request or a lightness outside 0 to 1, as in
 *   `gamut_chroma`
 */
export const shade_ground_chroma = (chroma_00: number, lightness_00: number): number =>
	Math.min(chroma_00, gamut_chroma(lightness_00));

/** Default `--contrast`: the ramps as the theme sets them, unmoved. */
export const CONTRAST = 0;

/**
 * The `--contrast` value `high_contrast_theme` sets. `style.css` hardcodes the
 * same number for `prefers-contrast: more` (`--_contrast_preference`): change
 * both. Tuned so every shipped theme holds body text at 12:1 and the control
 * border at 3:1 against the ground.
 */
export const HIGH_CONTRAST = 0.5;

/**
 * How far full contrast bends each neutral lightness curve
 * (`contrast_lightness_curve`). The text bend pulls the text stops toward the
 * contrast end. The shade bend moves the surfaces near the ground toward the text
 * on them, so it is smaller: at the text's bend, body text on `shade_10` would
 * lose contrast as the knob rises toward 1.
 */
export const CONTRAST_CURVE_BEND: Readonly<Record<Exclude<RampFamily, 'palette'>, number>> = {
	shade: 0.33,
	text: 0.66
};

/**
 * The ground lightness full contrast reaches (`contrast_ground_end`). The dark
 * end stops short of black, since the bottom of the lightness range carries
 * almost no luminance.
 */
export const CONTRAST_GROUND_END: Readonly<Record<ColorScheme, number>> = {
	light: 1,
	dark: 0.1
};

/**
 * The lightness contrast moves a ground toward: `CONTRAST_GROUND_END`, or the
 * ground itself when it is already past that end, so contrast never moves a
 * ground back. The numeric twin of `render_contrast_ground_end_css`.
 *
 * @param scheme - a single-scheme theme's own scheme, else the one being rendered
 * @param lightness_00 - the `shade_lightness_00` knob
 */
export const contrast_ground_end = (scheme: ColorScheme, lightness_00: number): number =>
	scheme === 'light'
		? Math.max(CONTRAST_GROUND_END.light, lightness_00)
		: Math.min(CONTRAST_GROUND_END.dark, lightness_00);

/**
 * The effective contrast: the larger of the theme's `--contrast` and the OS
 * preference input (`--_contrast_preference`), so a theme can author a baseline
 * the OS raises but never lowers. The numeric twin of `render_contrast_css`.
 */
export const effective_contrast = (contrast: number, preference: number): number =>
	Math.max(contrast, preference);

/**
 * The lightness knobs a ramp renders through at an effective contrast. The
 * shade ground moves toward `contrast_ground_end`, and the shade and text curves
 * bend by `CONTRAST_CURVE_BEND`. The palette's knobs, the text endpoints, and
 * the shade's far end don't move. At 0 every knob comes back exactly as given.
 *
 * @param contrast - the effective contrast (`effective_contrast`), not the knob
 * @param scheme - a single-scheme theme's own scheme, else the one being rendered
 */
export const contrast_lightness_knobs = (
	family: RampFamily,
	knobs: LightnessRampKnobs,
	contrast: number,
	scheme: ColorScheme
): LightnessRampKnobs => {
	if (family === 'palette') return knobs;
	const curve = contrast_lightness_curve(family, knobs.curve, contrast);
	if (family === 'text') return { ...knobs, curve };
	return {
		lightness_00: contrast_ground_lightness(
			knobs.lightness_00,
			contrast_ground_end(scheme, knobs.lightness_00),
			contrast
		),
		lightness_100: knobs.lightness_100,
		curve
	};
};

/**
 * The effective ground lightness: `lightness_00` moved the fraction `contrast`
 * of the way to `end` (`contrast_ground_end`). The numeric twin of
 * `render_contrast_ground_lightness_css`.
 */
export const contrast_ground_lightness = (
	lightness_00: number,
	end: number,
	contrast: number
): number => lightness_00 + (end - lightness_00) * contrast;

/**
 * The effective shade or text curve: the knob bent by `CONTRAST_CURVE_BEND` at
 * an effective contrast. The numeric twin of `render_contrast_curve_css`.
 */
export const contrast_lightness_curve = (
	family: Exclude<RampFamily, 'palette'>,
	curve: number,
	contrast: number
): number => curve * (1 - CONTRAST_CURVE_BEND[family] * contrast);

/** The ramp families whose stops are text, each held to a contrast floor. */
export type FlooredRampFamily = Exclude<RampFamily, 'shade'>;

/**
 * A ramp's contrast floor: the stop where its readable text starts, and the
 * WCAG ratios that stop holds. The stops past it hold at least the same, unless
 * the floor passes the ramp's far end (`floored_ramp_lightness`).
 */
export interface ContrastFloor {
	/** The first stop the floor holds. */
	stop: NumericScaleVariant;
	/** The ratio on one raised surface at no contrast. */
	raised: number;
	/** The ratio on one raised surface at `HIGH_CONTRAST`, reached linearly and continuing past it. */
	raised_high_contrast: number;
	/** The ratio on a surface inside a surface, at any contrast, or `null` for no promise there. */
	nested: number | null;
}

/** Above the ratio a floor promises, for 8-bit colors landing to either side of it. */
const CONTRAST_FLOOR_SLACK = 0.03;

/**
 * The contrast floors, which hold a stop readable as text across themes' grounds
 * and hues: the floored stop renders the stronger of its ramp lightness and
 * `lightness_bound`. The surfaces covered are the page, `code`'s `ink_05`, a
 * panel's `ink_10`, and `shade_10`.
 *
 * Colored text takes a lower ratio than neutral text under high contrast
 * because the ratio costs chroma, which is what tells the hues apart.
 *
 * A theme can still fall short of a ratio, such as with a ground near mid
 * lightness, a chroma multiplier above 1, or a strong `--neutral_chroma`.
 * `gate_theme` measures the result.
 */
export const CONTRAST_FLOORS: Readonly<Record<FlooredRampFamily, Readonly<ContrastFloor>>> = {
	text: { stop: '50', raised: 4.5, raised_high_contrast: 7, nested: null },
	palette: { stop: '60', raised: 4.5, raised_high_contrast: 6, nested: 4.5 }
};

/**
 * A color's luminance divided by the cube of its OKLCH lightness, as the range
 * over every hue, at the steepest chroma the palette's clamp allows
 * (`GAMUT_CHROMA_SLOPES.dark_end` of the lightness). A gray's is 1. The range is
 * the same at every lightness, because scaling a color's light scales its
 * lightness and its chroma by the same factor.
 */
export const HUE_LUMINANCE: Readonly<{ min: number; max: number }> = { min: 0.9355, max: 1.0654 };

/**
 * How far a tint moves a surface's luminance, as a share of it per unit of
 * chroma over lightness, at the worst hue - the slope `HUE_LUMINANCE` follows.
 */
const SURFACE_TINT_LUMINANCE = 0.39;

/** The alpha a black or white overlay stop (`darken_10`, `paper_10`) renders with, from 0 to 1. */
export const overlay_alpha = (stop: NumericScaleVariant): number =>
	Number.parseInt(OVERLAY_ALPHAS[stop], 16) / 255;

/** The `ink_*` stops that fill surfaces, which render as tinted washes (`INK_TINTS`). */
export const ink_tint_stops = ['05', '10', '20'] as const;
export type InkTintStop = (typeof ink_tint_stops)[number];

/**
 * The tinted ink of the `ink_tint_stops`, on the neutral hue. It's fitted so `ink_10` over
 * the page lands on `shade_10` at the default knobs. The stops past them are drawn as
 * lines and stay black or white, since a tinted ink runs out of alpha before it reaches
 * their strength.
 */
export const INK_TINTS: Readonly<
	Record<
		ColorScheme,
		Readonly<{
			lightness: number;
			/** The ink's chroma as a multiple of `--neutral_chroma`, up to `INK_CHROMA_MAX`. */
			chroma_multiplier: number;
			/** In percent. */
			alphas: Readonly<Record<InkTintStop, number>>;
		}>
	>
> = {
	light: { lightness: 0.42, chroma_multiplier: 2.6, alphas: { '05': 4.3, '10': 8.8, '20': 17.5 } },
	dark: { lightness: 0.82, chroma_multiplier: 2.2, alphas: { '05': 3.1, '10': 6.3, '20': 12.8 } }
};

/** The most chroma the tinted ink takes, so a strongly tinted neutral doesn't push it far out of sRGB. */
const INK_CHROMA_MAX = 0.15;

/** The tinted ink's OKLCH color, without alpha. The numeric twin of `render_ink_tint_css`. */
export const ink_tint_oklch = (
	neutral_chroma: number,
	neutral_hue: number,
	scheme: ColorScheme
): Oklch => {
	const { lightness, chroma_multiplier } = INK_TINTS[scheme];
	return clamp_oklch([
		lightness,
		Math.min(INK_CHROMA_MAX, neutral_chroma * chroma_multiplier),
		neutral_hue
	]);
};

/** Renders the value of a tinted `--ink_NN` in a scheme. */
export const render_ink_tint_css = (stop: InkTintStop, scheme: ColorScheme): string => {
	const { lightness, chroma_multiplier, alphas } = INK_TINTS[scheme];
	return `oklch(${lightness} min(${INK_CHROMA_MAX}, var(--neutral_chroma) * ${chroma_multiplier}) var(--hue_neutral) / ${alphas[stop]}%)`;
};

/**
 * The `u` (`SURFACE_WASH`) the floors take the tinted ink to composite at, past what a gray
 * of its lightness does, since a saturated ink composites darker at warm hues and lighter
 * at green and cyan ones. Light is the lowest over the hues, at `INK_CHROMA_MAX`. Dark is
 * above the highest, about 0.82, to also cover the tints of the surfaces under the ink,
 * which add up when nested.
 */
const INK_WASH_U: Readonly<Record<ColorScheme, number>> = { light: 0.241, dark: 0.92 };

const to_surface_wash = (scheme: ColorScheme): Readonly<{ scale: number; offset: number }> => {
	const alpha = INK_TINTS[scheme].alphas['10'] / 100;
	return { scale: 1 - alpha, offset: alpha * INK_WASH_U[scheme] };
};

/**
 * An `ink_10` overlay composited over a gray, as `scale * u + offset`. Here `u`
 * is `(v + 0.055) / 1.055`, where `v` is the gray's sRGB-encoded value, and the
 * result is the composited gray in the same form. Above the near-black segment
 * (`SRGB_LINEAR_SEGMENT`), `u` is `lightness ** 1.25` and the luminance is
 * `u ** 2.4`.
 */
const SURFACE_WASH: Readonly<Record<ColorScheme, Readonly<{ scale: number; offset: number }>>> = {
	light: to_surface_wash('light'),
	dark: to_surface_wash('dark')
};

/**
 * The near-black segment where sRGB encodes linearly: a gray's `u`
 * (`SURFACE_WASH`) is `base + slope * lightness ** 3` there, up to `end`. Only
 * dark grounds reach it.
 */
const SRGB_LINEAR_SEGMENT: Readonly<{ base: number; slope: number; end: number }> = {
	base: 0.0521,
	slope: 12.246,
	end: 0.0901
};

/** The lightness and chroma of the two shade stops that `surface_luminance` reads. */
export interface SurfaceInputs {
	/** The page's lightness (`_shade_lightness_00`). */
	lightness_00: number;
	/** The lightness of `shade_10` (`_shade_lightness_10`). */
	lightness_10: number;
	/** The page's chroma (`_shade_ground_chroma`). */
	chroma_00: number;
	/** The chroma of `shade_10`. */
	chroma_10: number;
}

/**
 * The chroma of `shade_10`: the neutral's, plus its share of the ground's tint.
 *
 * @param ground_chroma - the whole tint (`shade_ground_chroma`), weighted here,
 *   unlike in `neutral_color_oklch`
 */
export const shade_10_chroma = (
	neutral_chroma: number,
	chroma_shape_10: number,
	ground_chroma: number
): number =>
	neutral_chroma * chroma_shape_10 + ground_chroma * neutral_ground_chroma_weight('shade', '10');

const washed = (u: number, scheme: ColorScheme): number =>
	u * SURFACE_WASH[scheme].scale + SURFACE_WASH[scheme].offset;

/**
 * The most a surface's tint can scale its luminance by, at the worst hue: down in
 * light and up in dark.
 */
const surface_tint = (lightness: number, chroma: number, scheme: ColorScheme): number =>
	1 + ((scheme === 'light' ? -1 : 1) * SURFACE_TINT_LUMINANCE * chroma) / Math.max(0.01, lightness);

/**
 * The relative luminance of the hardest single surface to read on, of
 * `shade_10` and an `ink_10` wash over the page: the darkest in light, the
 * lightest in dark. The numeric twin of `render_surface_luminance_css`.
 *
 * @param scheme - a single-scheme theme's own scheme, else the one being rendered
 */
export const surface_luminance = (inputs: SurfaceInputs, scheme: ColorScheme): number => {
	const l00 = Math.max(0, inputs.lightness_00);
	const l10 = Math.max(0, inputs.lightness_10);
	let u = l00 ** 1.25;
	if (scheme === 'dark') {
		const { base, slope, end } = SRGB_LINEAR_SEGMENT;
		u = Math.max(u, Math.min(end, base + slope * l00 ** 3));
	}
	return (scheme === 'light' ? Math.min : Math.max)(
		l10 ** 3 * surface_tint(inputs.lightness_10, inputs.chroma_10, scheme),
		washed(u, scheme) ** 2.4 * surface_tint(inputs.lightness_00, inputs.chroma_00, scheme)
	);
};

/**
 * The relative luminance of the hardest surface inside a surface: an `ink_10`
 * wash over the hardest single one, since a wash keeps surfaces in order. The
 * numeric twin of `render_nested_surface_luminance_css`.
 *
 * @param raised_luminance - from `surface_luminance`
 * @param scheme - a single-scheme theme's own scheme, else the one being rendered
 */
export const nested_surface_luminance = (raised_luminance: number, scheme: ColorScheme): number =>
	washed(Math.max(0, raised_luminance) ** (1 / 2.4), scheme) ** 2.4;

const contrast_floor_gain = (floor: ContrastFloor): number =>
	(floor.raised_high_contrast - floor.raised) / HIGH_CONTRAST;

/**
 * The luminance multiple a family's text can reach at the hue that reads
 * worst - the palette's own chroma, or the neutral's small one.
 */
const hue_luminance = (
	family: FlooredRampFamily,
	neutral_chroma: number,
	scheme: ColorScheme
): number => {
	if (family === 'palette') return scheme === 'light' ? HUE_LUMINANCE.max : HUE_LUMINANCE.min;
	return scheme === 'light' ? 1 + neutral_chroma : 1 - neutral_chroma;
};

const lightness_at_ratio = (
	luminance: number,
	ratio: number,
	hue: number,
	scheme: ColorScheme
): number =>
	scheme === 'light'
		? Math.cbrt(Math.max(0, ((luminance + 0.05) / ratio - 0.05) / hue))
		: Math.cbrt(Math.min(1, ((luminance + 0.05) * ratio - 0.05) / hue));

/**
 * The lightness a family's floored stop has to reach, at most this in light and
 * at least this in dark, to hold its `CONTRAST_FLOORS` ratios on the hardest
 * surfaces at every hue. The numeric twin of `render_lightness_bound_css`.
 *
 * @param raised_luminance - from `surface_luminance`
 * @param nested_luminance - from `nested_surface_luminance`
 * @param contrast - the effective contrast (`effective_contrast`), not the knob
 * @param neutral_chroma - the `neutral_chroma` knob, which tints the text ramp
 * @param scheme - a single-scheme theme's own scheme, else the one being rendered
 */
export const lightness_bound = (
	family: FlooredRampFamily,
	raised_luminance: number,
	nested_luminance: number,
	contrast: number,
	neutral_chroma: number,
	scheme: ColorScheme
): number => {
	const floor = CONTRAST_FLOORS[family];
	const hue = hue_luminance(family, neutral_chroma, scheme);
	const raised = lightness_at_ratio(
		raised_luminance,
		floor.raised + CONTRAST_FLOOR_SLACK + contrast_floor_gain(floor) * contrast,
		hue,
		scheme
	);
	if (floor.nested === null) return raised;
	const nested = lightness_at_ratio(
		nested_luminance,
		floor.nested + CONTRAST_FLOOR_SLACK,
		hue,
		scheme
	);
	return scheme === 'light' ? Math.min(raised, nested) : Math.max(raised, nested);
};

/**
 * A floored ramp's lightness at a stop. Below the floor's stop it is the plain
 * ramp, and at it the stronger of the ramp and `bound`. Past it the rest of the
 * ramp is rescaled between that and its far end. The steps stay in order unless
 * `bound` is past the far end, which reverses them.
 * The numeric twin of `render_floored_lightness_stop_css`.
 *
 * @param knobs - after contrast (`contrast_lightness_knobs`)
 * @param bound - the family's `lightness_bound`
 * @param scheme - a single-scheme theme's own scheme, else the one being rendered
 */
export const floored_ramp_lightness = (
	family: FlooredRampFamily,
	knobs: LightnessRampKnobs,
	stop: NumericScaleVariant,
	bound: number,
	scheme: ColorScheme
): number => {
	const { stop: floor_stop } = CONTRAST_FLOORS[family];
	if (stop === '100' || Number(stop) < Number(floor_stop)) return ramp_lightness(knobs, stop);
	const ramp = ramp_lightness(knobs, floor_stop);
	const floored = scheme === 'light' ? Math.min(ramp, bound) : Math.max(ramp, bound);
	if (stop === floor_stop) return floored;
	const start = ramp_stop_t(floor_stop) ** knobs.curve;
	return (
		floored +
		((knobs.lightness_100 - floored) * (ramp_stop_t(stop) ** knobs.curve - start)) / (1 - start)
	);
};

export type ShadowTint = 'bright' | 'dim';

/**
 * Fitted neutral-hued tints for the shadow color endpoints: `bright` is the
 * light-scheme highlight and glow, `dim` the dark-scheme umbra and glow. Each
 * renders on `--hue_neutral`, so a retinted neutral recolors shadows with
 * the surfaces.
 */
const SHADOW_TINTS: Readonly<Record<ShadowTint, Readonly<{ lightness: number; chroma: number }>>> =
	{
		bright: { lightness: 0.955, chroma: 0.003 },
		dim: { lightness: 0.863, chroma: 0.009 }
	};

/** Renders a `SHADOW_TINTS` entry as `oklch()` on the neutral hue. */
export const render_shadow_tint_css = (tint: ShadowTint): string => {
	const { lightness, chroma } = SHADOW_TINTS[tint];
	return `oklch(${lightness} ${chroma} var(--hue_neutral))`;
};

/** Default `--border_color_lightness`, the OKLCH lightness of every `--border_color_NN` stop. */
export const BORDER_COLOR_LIGHTNESS: Readonly<Record<ColorScheme, number>> = {
	light: 0.345,
	dark: 0.857
};

/**
 * The border family's chroma as a multiple of `--neutral_chroma`. Borders carry
 * a stronger tint than surfaces so it reads at low alpha.
 */
export const BORDER_CHROMA_MULTIPLIER: Readonly<Record<ColorScheme, number>> = {
	light: 2.6667,
	dark: 2.12
};

/**
 * The alpha of each border color stop, in percent. The schemes differ because
 * borders are less visible against a dark ground.
 */
export const BORDER_COLOR_ALPHAS: Readonly<
	Record<ColorScheme, Readonly<Record<NumericScaleVariant, number>>>
> = {
	light: {
		'00': 0,
		'05': 4,
		'10': 7,
		'20': 13,
		'30': 22,
		'40': 34,
		'50': 48,
		'60': 62,
		'70': 76,
		'80': 88,
		'90': 96,
		'95': 99,
		'100': 100
	},
	dark: {
		'00': 0,
		'05': 8,
		'10': 14,
		'20': 22,
		'30': 32,
		'40': 44,
		'50': 56,
		'60': 68,
		'70': 80,
		'80': 90,
		'90': 97,
		'95': 99,
		'100': 100
	}
};

/**
 * The shade stops the default control border (`--border_color`) mixes between:
 * near `rest` at no contrast, all `reach` from `HIGH_CONTRAST` up
 * (`border_contrast_share`). The border needs this strengthening of its own
 * because the shade curve bends little (`CONTRAST_CURVE_BEND`). At rest it is
 * deliberately softer than WCAG 1.4.11's 3:1.
 */
export const BORDER_CONTRAST_STOPS: Readonly<{
	rest: NumericScaleVariant;
	reach: NumericScaleVariant;
}> = { rest: '30', reach: '50' };

/**
 * The share of the `reach` stop in the default control border at no contrast.
 * The `rest` stop alone sits too close to the ground: this share brings the
 * border to about 2:1 against it.
 */
export const BORDER_CONTRAST_REST_SHARE = 0.25;

/**
 * How fast the share of `reach` rises with the effective contrast, derived so it
 * gets to 1 at `HIGH_CONTRAST` exactly.
 */
const BORDER_CONTRAST_GAIN = (1 - BORDER_CONTRAST_REST_SHARE) / HIGH_CONTRAST;

/**
 * The share of the `reach` stop in the default control border at an effective
 * contrast, from 0 to 1. The numeric twin of the percentage in
 * `render_border_color_css`.
 */
export const border_contrast_share = (contrast: number): number =>
	Math.min(1, Math.max(0, BORDER_CONTRAST_REST_SHARE + BORDER_CONTRAST_GAIN * contrast));

/**
 * Renders the default value of `--border_color`, the control border: the
 * `BORDER_CONTRAST_STOPS` mixed in oklab by `border_contrast_share`.
 */
export const render_border_color_css = (): string =>
	`color-mix(in oklab, var(--shade_${BORDER_CONTRAST_STOPS.rest}), var(--shade_${BORDER_CONTRAST_STOPS.reach}) clamp(0%, calc(${BORDER_CONTRAST_REST_SHARE * 100}% + var(--${CONTRAST_NAME}) * ${BORDER_CONTRAST_GAIN * 100}%), 100%))`;

/** The default OKLCH color of the border family, without alpha. */
export const border_color_oklch = (scheme: ColorScheme): Oklch => [
	BORDER_COLOR_LIGHTNESS[scheme],
	NEUTRAL_CHROMA[scheme] * BORDER_CHROMA_MULTIPLIER[scheme],
	NEUTRAL_HUE
];

/**
 * A ramp's lightness at a stop, before any contrast floor. For the lightness a
 * palette or text stop renders at, use `floored_ramp_lightness`. The numeric twin
 * of `render_lightness_stop_css`.
 *
 * @param knobs - after contrast (`contrast_lightness_knobs`)
 */
export const ramp_lightness = (knobs: LightnessRampKnobs, stop: NumericScaleVariant): number => {
	const t = ramp_stop_t(stop);
	return knobs.lightness_00 + (knobs.lightness_100 - knobs.lightness_00) * t ** knobs.curve;
};

/**
 * The normalized chroma shape `pow(4t(1-t), curve)` at a stop: exactly 0 at the
 * endpoints and 1 at the midpoint for any curve, 0 included. The numeric twin of
 * `render_chroma_shape_css`.
 */
export const ramp_chroma_shape = (stop: NumericScaleVariant, curve: number): number => {
	const t = ramp_stop_t(stop);
	const base = 4 * t * (1 - t);
	if (base === 0) return 0;
	if (base === 1) return 1;
	return base ** curve;
};

/**
 * The palette chroma at a stop: the knob curve clamped by `gamut_chroma`.
 *
 * @param lightness - the lightness the stop renders at, after its contrast floor
 */
export const ramp_chroma = (
	stop: NumericScaleVariant,
	knobs: ChromaRampKnobs,
	lightness: number
): number =>
	ramp_chroma_at_shape(
		ramp_chroma_shape(stop, knobs.curve),
		knobs.chroma_min,
		knobs.chroma_max,
		lightness
	);

/**
 * `ramp_chroma` for an already resolved chroma shape (`ramp_chroma_shape`). The
 * numeric twin of `render_chroma_stop_css`.
 */
export const ramp_chroma_at_shape = (
	shape: number,
	chroma_min: number,
	chroma_max: number,
	lightness: number
): number => Math.min(chroma_min + (chroma_max - chroma_min) * shape, gamut_chroma(lightness));

/**
 * The OKLCH color of a palette stop (`--palette_X_NN`) or, with no slot
 * multiplier, an intent stop (`--<intent>_NN`). Lightness and chroma are clamped
 * as the browser clamps an `oklch()`, not to sRGB. The numeric twin of
 * `render_ramp_color_css`.
 *
 * @param chroma - already clamped by `gamut_chroma` (`ramp_chroma`)
 */
export const ramp_color_oklch = (
	lightness: number,
	chroma: number,
	hue: number,
	chroma_scale = 1,
	slot_chroma_scale = 1
): Oklch => clamp_oklch([lightness, chroma * chroma_scale * slot_chroma_scale, hue]);

/**
 * The OKLCH color of a shade or text stop, clamped as in `ramp_color_oklch`. The
 * numeric twin of `render_neutral_stop_css`.
 *
 * @param neutral_chroma - the `neutral_chroma` knob, the scale's peak
 * @param ground_chroma - the stop's share of the ground's tint, already
 *   weighted by `neutral_ground_chroma_weight`
 */
export const neutral_color_oklch = (
	lightness: number,
	neutral_chroma: number,
	chroma_shape: number,
	hue: number,
	ground_chroma = 0
): Oklch => clamp_oklch([lightness, neutral_chroma * chroma_shape + ground_chroma, hue]);

/** The default theme's lightness at a floored ramp's stop. */
const default_floored_lightness = (
	family: FlooredRampFamily,
	stop: NumericScaleVariant,
	scheme: ColorScheme
): number => {
	const shade = contrast_lightness_knobs('shade', LIGHTNESS_KNOBS.shade[scheme], CONTRAST, scheme);
	const chroma_00 = shade_ground_chroma(SHADE_CHROMA_00, shade.lightness_00);
	const inputs: SurfaceInputs = {
		lightness_00: shade.lightness_00,
		lightness_10: ramp_lightness(shade, '10'),
		chroma_00,
		chroma_10: shade_10_chroma(
			NEUTRAL_CHROMA[scheme],
			ramp_chroma_shape('10', PALETTE_CHROMA_KNOBS[scheme].curve),
			chroma_00
		)
	};
	const raised = surface_luminance(inputs, scheme);
	return floored_ramp_lightness(
		family,
		contrast_lightness_knobs(family, LIGHTNESS_KNOBS[family][scheme], CONTRAST, scheme),
		stop,
		lightness_bound(
			family,
			raised,
			nested_surface_luminance(raised, scheme),
			CONTRAST,
			NEUTRAL_CHROMA[scheme],
			scheme
		),
		scheme
	);
};

/** The default theme's OKLCH color of a palette stop (`--palette_X_NN`). */
export const palette_stop_oklch = (
	letter: PaletteVariant,
	stop: NumericScaleVariant,
	scheme: ColorScheme
): Oklch => {
	const lightness = default_floored_lightness('palette', stop, scheme);
	return ramp_color_oklch(
		lightness,
		ramp_chroma(stop, PALETTE_CHROMA_KNOBS[scheme], lightness),
		PALETTE_HUES[letter],
		1,
		PALETTE_CHROMA_MULTIPLIERS[letter]
	);
};

/** The default theme's OKLCH color of a shade stop (`--shade_NN`). */
export const shade_stop_oklch = (stop: NumericScaleVariant, scheme: ColorScheme): Oklch => {
	const knobs = contrast_lightness_knobs('shade', LIGHTNESS_KNOBS.shade[scheme], CONTRAST, scheme);
	return neutral_color_oklch(
		ramp_lightness(knobs, stop),
		NEUTRAL_CHROMA[scheme],
		ramp_chroma_shape(stop, PALETTE_CHROMA_KNOBS[scheme].curve),
		NEUTRAL_HUE,
		shade_ground_chroma(SHADE_CHROMA_00, knobs.lightness_00) *
			neutral_ground_chroma_weight('shade', stop)
	);
};

/** The default theme's OKLCH color of a text stop (`--text_NN`). */
export const text_stop_oklch = (stop: NumericScaleVariant, scheme: ColorScheme): Oklch =>
	neutral_color_oklch(
		default_floored_lightness('text', stop, scheme),
		NEUTRAL_CHROMA[scheme],
		ramp_chroma_shape(stop, PALETTE_CHROMA_KNOBS[scheme].curve),
		NEUTRAL_HUE
	);

/*

CSS emitters. The constants (gamut slopes, contrast floors) are shared with the
numeric evaluators above, while some formula literals, like the exponents 1.25
and 2.4, are written in both.

*/

/** The lightness ramp families and their CSS variable name prefixes. */
export type RampFamily = 'palette' | 'shade' | 'text';

/*

Ramp intermediates - the derived variables between the knobs and the color
stops. They're plumbing, spelled with a leading underscore
(`--_palette_lightness_30`) to mark them private: the `Theme` schema rejects
the spelling, so a theme steers the ramps through their knobs and color stops,
never by pinning an intermediate.

The functions and constants below build the names, but library code in two files
spells some by hand, so a rename has to change it too: `theme_resolver.ts` matches the
lightness, palette chroma, and chroma shape stops, and `style.css` sets
`--_contrast_preference`. Then regenerate with `gro gen`.

*/

/**
 * The variable a lightness ramp stop renders through: the knob at the endpoints
 * (`palette_lightness_00`), else a private intermediate
 * (`_palette_lightness_30`). The shade ground is the exception, the
 * intermediate `_shade_lightness_00`, since contrast moves it off the knob.
 */
export const to_lightness_stop_name = (family: RampFamily, stop: NumericScaleVariant): string =>
	(stop === '00' && family !== 'shade') || stop === '100'
		? `${family}_lightness_${stop}`
		: `_${family}_lightness_${stop}`;

/**
 * The variable a lightness ramp's curve renders through: the palette's knob
 * (`palette_lightness_curve`), or for the neutral ramps the contrast-bent
 * intermediate (`_shade_lightness_curve`).
 */
export const to_lightness_curve_name = (family: RampFamily): string =>
	family === 'palette' ? 'palette_lightness_curve' : `_${family}_lightness_curve`;

/** The private variable holding the effective contrast (`effective_contrast`). */
export const CONTRAST_NAME = '_contrast';

/**
 * The private input the `prefers-contrast: more` mapping in `style.css` sets,
 * declared 0 in the defaults. It is the one private variable that isn't
 * derived. Being private keeps a theme from setting it, so a theme can't
 * silence the OS preference.
 */
export const CONTRAST_PREFERENCE_NAME = '_contrast_preference';

/**
 * The private two-slot variable holding the ground's contrast end, clamped to
 * the ground (`contrast_ground_end`).
 */
export const CONTRAST_GROUND_END_NAME = '_contrast_ground_end';

/** The private variable holding a stop's normalized chroma shape (`_chroma_shape_50`). */
export const to_chroma_shape_name = (stop: NumericScaleVariant): string => `_chroma_shape_${stop}`;

/** The private variable holding a stop's gamut-clamped palette chroma (`_palette_chroma_50`). */
export const to_palette_chroma_name = (stop: NumericScaleVariant): string =>
	`_palette_chroma_${stop}`;

/** The private variable holding the ground tint the ground can carry (`shade_ground_chroma`). */
export const SHADE_GROUND_CHROMA_NAME = '_shade_ground_chroma';

/**
 * The private two-slot variable holding the hardest surface's luminance, single
 * (`surface_luminance`) or nested (`nested_surface_luminance`).
 */
export const to_surface_luminance_name = (nested: boolean): string =>
	`_surface_luminance_${nested ? 'nested' : 'raised'}`;

/** The private two-slot variable holding a floored ramp's `lightness_bound`. */
export const to_lightness_bound_name = (family: FlooredRampFamily): string =>
	`_${family}_lightness_bound`;

/**
 * A CSS `<number>` as an unanchored pattern source. Stricter than `Number()`: no
 * hex, binary, `Infinity`, or empty string.
 */
export const CSS_NUMBER_PATTERN = String.raw`[+-]?(?:\d*\.)?\d+(?:[eE][+-]?\d+)?`;

/**
 * Formats a number for emitted CSS, rounded to six places so float noise
 * (`0.30000000000000004`) never reaches a stylesheet.
 */
export const format_ramp_number = (n: number): string => String(Math.round(n * 1e6) / 1e6);

/**
 * Renders the value of an intermediate lightness stop (`--_palette_lightness_30`),
 * before any contrast floor. The CSS twin of `ramp_lightness`.
 *
 * Don't call it for stops 00 and 100. Nothing refuses them, but the shade ramp's
 * 00 would refer to itself, and the others would only repeat their knob.
 *
 * @example
 * ```ts
 * render_lightness_stop_css('palette', '30');
 * // => 'calc(var(--palette_lightness_00) + (var(--palette_lightness_100) - var(--palette_lightness_00)) * pow(0.3, var(--palette_lightness_curve)))'
 * ```
 */
export const render_lightness_stop_css = (
	family: RampFamily,
	stop: NumericScaleVariant
): string => {
	const l00 = `var(--${to_lightness_stop_name(family, '00')})`;
	const l100 = `var(--${to_lightness_stop_name(family, '100')})`;
	const curve = `var(--${to_lightness_curve_name(family)})`;
	const t = format_ramp_number(ramp_stop_t(stop));
	return `calc(${l00} + (${l100} - ${l00}) * pow(${t}, ${curve}))`;
};

/**
 * Renders the value of a floored ramp's intermediate stop in a scheme. Only the
 * floor's own stop differs by scheme. Not for stops 00 and 100, as in
 * `render_lightness_stop_css`. The CSS twin of `floored_ramp_lightness`.
 */
export const render_floored_lightness_stop_css = (
	family: FlooredRampFamily,
	stop: NumericScaleVariant,
	scheme: ColorScheme
): string => {
	const { stop: floor_stop } = CONTRAST_FLOORS[family];
	if (Number(stop) < Number(floor_stop)) return render_lightness_stop_css(family, stop);
	if (stop === floor_stop) {
		const ramp = /^calc\((.*)\)$/.exec(render_lightness_stop_css(family, stop))![1]!;
		return `${scheme === 'light' ? 'min' : 'max'}(${ramp}, var(--${to_lightness_bound_name(family)}))`;
	}
	const floored = `var(--${to_lightness_stop_name(family, floor_stop)})`;
	const l100 = `var(--${to_lightness_stop_name(family, '100')})`;
	const curve = `var(--${to_lightness_curve_name(family)})`;
	const start = `pow(${format_ramp_number(ramp_stop_t(floor_stop))}, ${curve})`;
	const t = format_ramp_number(ramp_stop_t(stop));
	return `calc(${floored} + (${l100} - ${floored}) * (pow(${t}, ${curve}) - ${start}) / (1 - ${start}))`;
};

const render_washed_css = (u: string, scheme: ColorScheme): string =>
	`(${u} * ${format_ramp_number(SURFACE_WASH[scheme].scale)} + ${format_ramp_number(
		SURFACE_WASH[scheme].offset
	)})`;

/**
 * Renders the value of `--_surface_luminance_raised` in a scheme. The CSS twin of
 * `surface_luminance`.
 */
export const render_surface_luminance_css = (scheme: ColorScheme): string => {
	const light = scheme === 'light';
	const l00 = `var(--${to_lightness_stop_name('shade', '00')})`;
	const l10 = `var(--${to_lightness_stop_name('shade', '10')})`;
	const chroma_10 = `(var(--neutral_chroma) * var(--${to_chroma_shape_name('10')})${render_ground_chroma_term(
		neutral_ground_chroma_weight('shade', '10')
	)})`;
	const tint = (lightness: string, chroma: string): string =>
		`(1 ${light ? '-' : '+'} ${SURFACE_TINT_LUMINANCE} * ${chroma} / max(0.01, ${lightness}))`;
	let u = `pow(max(0, ${l00}), 1.25)`;
	if (!light) {
		const { base, slope, end } = SRGB_LINEAR_SEGMENT;
		u = `max(${u}, min(${end}, ${base} + ${slope} * pow(max(0, ${l00}), 3)))`;
	}
	const raised = `pow(max(0, ${l10}), 3) * ${tint(l10, chroma_10)}`;
	const panel = `pow(${render_washed_css(u, scheme)}, 2.4) * ${tint(l00, `var(--${SHADE_GROUND_CHROMA_NAME})`)}`;
	return `${light ? 'min' : 'max'}(${raised}, ${panel})`;
};

/**
 * Renders the value of `--_surface_luminance_nested` in a scheme. The CSS twin of
 * `nested_surface_luminance`.
 */
export const render_nested_surface_luminance_css = (scheme: ColorScheme): string =>
	`pow(${render_washed_css(`pow(max(0, var(--${to_surface_luminance_name(false)})), 1 / 2.4)`, scheme)}, 2.4)`;

/**
 * Renders the value of a floored ramp's bound (`--_text_lightness_bound`,
 * `--_palette_lightness_bound`) in a scheme. The CSS twin of `lightness_bound`.
 */
export const render_lightness_bound_css = (
	family: FlooredRampFamily,
	scheme: ColorScheme
): string => {
	const floor = CONTRAST_FLOORS[family];
	const light = scheme === 'light';
	const hue =
		family === 'palette'
			? String(light ? HUE_LUMINANCE.max : HUE_LUMINANCE.min)
			: `(1 ${light ? '+' : '-'} var(--neutral_chroma))`;
	const at_ratio = (nested: boolean, ratio: string): string => {
		const luminance = `(var(--${to_surface_luminance_name(nested)}) + 0.05)`;
		return light
			? `max(0, (${luminance} / ${ratio} - 0.05) / ${hue})`
			: `min(1, (${luminance} * ${ratio} - 0.05) / ${hue})`;
	};
	const raised = at_ratio(
		false,
		`(${format_ramp_number(floor.raised + CONTRAST_FLOOR_SLACK)} + ${format_ramp_number(
			contrast_floor_gain(floor)
		)} * var(--${CONTRAST_NAME}))`
	);
	const hardest =
		floor.nested === null
			? raised
			: `${light ? 'min' : 'max'}(${raised}, ${at_ratio(
					true,
					format_ramp_number(floor.nested + CONTRAST_FLOOR_SLACK)
				)})`;
	return `pow(${hardest}, 1 / 3)`;
};

/** Renders the value of `--_contrast`. The CSS twin of `effective_contrast`. */
export const render_contrast_css = (): string =>
	`max(var(--contrast), var(--${CONTRAST_PREFERENCE_NAME}))`;

/**
 * Renders the value of `--_contrast_ground_end` in a scheme. The CSS twin of
 * `contrast_ground_end`.
 */
export const render_contrast_ground_end_css = (scheme: ColorScheme): string =>
	`${scheme === 'light' ? 'max' : 'min'}(${CONTRAST_GROUND_END[scheme]}, var(--shade_lightness_00))`;

/** Renders the value of `--_shade_lightness_00`. The CSS twin of `contrast_ground_lightness`. */
export const render_contrast_ground_lightness_css = (): string =>
	`calc(var(--shade_lightness_00) + (var(--${CONTRAST_GROUND_END_NAME}) - var(--shade_lightness_00)) * var(--${CONTRAST_NAME}))`;

/**
 * Renders the value of `--_shade_lightness_curve` or `--_text_lightness_curve`.
 * The CSS twin of `contrast_lightness_curve`.
 */
export const render_contrast_curve_css = (family: Exclude<RampFamily, 'palette'>): string =>
	`calc(var(--${family}_lightness_curve) * (1 - ${CONTRAST_CURVE_BEND[family]} * var(--${CONTRAST_NAME})))`;

/** Renders the value of `--_chroma_shape_NN`. The CSS twin of `ramp_chroma_shape`. */
export const render_chroma_shape_css = (stop: NumericScaleVariant): string => {
	const t = ramp_stop_t(stop);
	// exact 0/1 at the endpoints and midpoint; format_ramp_number rounds the rest
	const base = 4 * t * (1 - t);
	if (base === 0) return '0';
	if (base === 1) return '1';
	return `calc(pow(${format_ramp_number(base)}, var(--chroma_curve)))`;
};

/**
 * A requested chroma held to sRGB at a lightness variable - the CSS twin of
 * clamping by `gamut_chroma`.
 */
const render_gamut_clamp_css = (request: string, lightness_name: string): string => {
	const lightness = `var(--${lightness_name})`;
	return `min(${request}, ${GAMUT_CHROMA_SLOPES.light_end} * (1 - ${lightness}), ${GAMUT_CHROMA_SLOPES.dark_end} * ${lightness})`;
};

/**
 * Renders the value of `--_palette_chroma_NN`, clamped at the stop's own lightness.
 * The CSS twin of `ramp_chroma_at_shape`.
 */
export const render_chroma_stop_css = (stop: NumericScaleVariant): string =>
	render_gamut_clamp_css(
		`var(--palette_chroma_min) + (var(--palette_chroma_max) - var(--palette_chroma_min)) * var(--${to_chroma_shape_name(stop)})`,
		to_lightness_stop_name('palette', stop)
	);

/**
 * Renders the value of a palette or intent color stop. An intent takes its hue
 * alone: bound to a letter, it gets the letter's angle and not its chroma
 * multiplier. The CSS twin of `ramp_color_oklch`.
 *
 * @param alpha - a CSS alpha with its unit (`40%`); opaque when omitted
 */
export const render_ramp_color_css = (
	slot: PaletteVariant | IntentVariant,
	stop: NumericScaleVariant,
	alpha?: string
): string => {
	const slot_scale = (palette_variants as ReadonlyArray<string>).includes(slot)
		? ` * var(--palette_${slot}_chroma_scale, 1)`
		: '';
	return `oklch(var(--${to_lightness_stop_name('palette', stop)}) calc(var(--${to_palette_chroma_name(
		stop
	)}) * var(--chroma_scale, 1)${slot_scale}) var(--hue_${slot})${alpha ? ` / ${alpha}` : ''})`;
};

/**
 * The default `--selection_color` in each scheme: the accent's ramp color at
 * `stop`, with `alpha` in percent. Both are chosen so that body text keeps its
 * contrast on the selection, which `gate_theme` measures.
 */
export const SELECTION_COLOR: Readonly<
	Record<ColorScheme, { stop: NumericScaleVariant; alpha: number }>
> = {
	light: { stop: '20', alpha: 40 },
	dark: { stop: '40', alpha: 50 }
};

/** Renders the default value of `--selection_color` in a scheme (see `SELECTION_COLOR`). */
export const render_selection_color_css = (scheme: ColorScheme): string => {
	const { stop, alpha } = SELECTION_COLOR[scheme];
	return render_ramp_color_css('accent', stop, `${alpha}%`);
};

/**
 * Renders the value of a shade or text color stop. The shade stops near the ground
 * add their share of its tint (`neutral_ground_chroma_weight`). The CSS twin of
 * `neutral_color_oklch`.
 */
export const render_neutral_stop_css = (
	family: Exclude<RampFamily, 'palette'>,
	stop: NumericScaleVariant
): string =>
	`oklch(var(--${to_lightness_stop_name(family, stop)}) calc(var(--neutral_chroma) * var(--${to_chroma_shape_name(
		stop
	)})${render_ground_chroma_term(neutral_ground_chroma_weight(family, stop))}) var(--hue_neutral))`;

/** The stop's share of the ground chroma as a `calc()` term, empty past its reach. */
const render_ground_chroma_term = (weight: number): string => {
	if (weight === 0) return '';
	if (weight === 1) return ` + var(--${SHADE_GROUND_CHROMA_NAME})`;
	return ` + var(--${SHADE_GROUND_CHROMA_NAME}) * ${weight}`;
};

/** Renders the value of `--_shade_ground_chroma`. The CSS twin of `shade_ground_chroma`. */
export const render_shade_ground_chroma_css = (): string =>
	render_gamut_clamp_css('var(--shade_chroma_00)', to_lightness_stop_name('shade', '00'));

/**
 * Renders the value of a border color stop (`--border_color_NN`). Only the alpha
 * depends on the scheme, so stops whose alphas match render identically in both.
 */
export const render_border_color_stop_css = (
	stop: NumericScaleVariant,
	scheme: ColorScheme
): string => {
	const alpha = BORDER_COLOR_ALPHAS[scheme][stop];
	if (alpha === 0) return 'transparent';
	const color = 'oklch(var(--border_color_lightness) var(--border_color_chroma) var(--hue_neutral)';
	return alpha === 100 ? `${color})` : `${color} / ${alpha}%)`;
};
