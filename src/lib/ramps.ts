/**
 * The derived color system's ramp model and fitted default knob values.
 *
 * This is the numeric single source of truth for the OKLCH palette: the same
 * constants and formulas that `variables.ts` renders as pure-CSS
 * `calc()`/`pow()`/`oklch()` defaults, evaluated here in TypeScript so
 * design-time tests and the theme gates (`theme_gates.ts`) can reason about
 * the palette without a browser.
 *
 * The knob values were fitted against the pre-OKLCH HSL palette to minimize
 * the perceptual delta of the port. Model shapes:
 *
 * - lightness: `L(t) = L00 + (L100 - L00) * pow(t, curve)` with `t = stop/100`
 *   - the endpoint knobs literally are stops 00/100, so the dark scheme flips
 *   direction purely through knob values
 * - chroma: `C(t) = min + (max - min) * pow(4t(1-t), curve)`, a symmetric
 *   mid-peaked curve, clamped to the chroma every hue holds at the stop's
 *   lightness (`gamut_chroma`)
 * - the neutral scale rides the same chroma shape scaled by a single knob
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

// a stop variant's ramp position t in [0, 1]
const ramp_stop_t = (stop: NumericScaleVariant): number => Number(stop) / 100;

/**
 * Knobs for a pow-curve lightness ramp. The endpoints are the ramp's own
 * 00/100 stops, so light and dark schemes differ only in values, never in
 * formula - no direction flag needed.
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
 * `C(t) = min + (max - min) * pow(4t(1-t), curve)`.
 * The curve expresses the *request*; rendered stops are clamped by
 * `gamut_chroma` at their lightness, and `--chroma_scale` multiplies above the
 * clamp (so vivid themes can knowingly push past it and gamut-clip).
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
 * Per-slot chroma multipliers (`--palette_X_chroma_scale`), the palette's
 * chroma-character knobs. Each multiplies its slot's chroma under the global
 * `--chroma_scale` (multiplicative, so the slot's character is preserved at
 * any global setting); values at or below 1 stay inside sRGB by
 * construction, above 1 knowingly clips like the global knob. The
 * brown slot ships muted because brown is low-chroma dark orange - no hue
 * angle renders it at full palette chroma.
 */
export const PALETTE_CHROMA_MULTIPLIERS: Readonly<Record<PaletteVariant, number>> = {
	a: 1,
	b: 1,
	c: 1,
	d: 1,
	e: 1,
	f: 0.55, // brown - low-chroma orange by definition
	g: 1,
	h: 1,
	i: 1,
	j: 1
};

/**
 * Lightness knobs per ramp family, each with a slot per scheme: the endpoints
 * (`--palette_lightness_00`, `--palette_lightness_100`) and the curve between
 * them (`--palette_lightness_curve`), and the shade and text twins.
 */
export const LIGHTNESS_KNOBS: Readonly<
	Record<RampFamily, Readonly<Record<ColorScheme, Readonly<LightnessRampKnobs>>>>
> = {
	// the palette (`palette_X_NN`) ramps, fitted
	palette: {
		light: { lightness_00: 0.985, lightness_100: 0.116, curve: 1.15 },
		dark: { lightness_00: 0.147, lightness_100: 0.971, curve: 0.76 }
	},
	// the shade (surface) ramps: the endpoints are fitted; the curves sit above
	// the fit, holding the near-ground stops - the surfaces raised off the
	// page - close to the ground in both schemes
	shade: {
		light: { lightness_00: 0.97, lightness_100: 0.171, curve: 1.25 },
		dark: { lightness_00: 0.171, lightness_100: 0.97, curve: 1.2 }
	},
	// the text ramps: the endpoints are fitted; the curves put stop 50, the
	// muted text stop, at AA on a single raised surface without leaning on its
	// contrast floor (`CONTRAST_FLOORS`)
	text: {
		light: { lightness_00: 0.97, lightness_100: 0.146, curve: 0.83 },
		dark: { lightness_00: 0.146, lightness_100: 0.97, curve: 0.78 }
	}
};

/**
 * Fitted chroma-curve knobs for the palette ramps. `curve` renders as the
 * single `--chroma_curve`, which the neutral scales share; `chroma_min` and
 * `chroma_max` are the palette's own.
 *
 * Fitted so the requested curve hugs the effective post-clamp chroma instead
 * of sitting above the clamp through the mid-range - turning the knobs down
 * responds immediately. Turning `chroma_max` up stays clamped by design;
 * `--chroma_scale` is the push-past-the-gamut knob. The residual vs
 * the HSL palette this fit ports is small (mean ΔEOK ≈ 0.005 light / 0.003
 * dark) except light stop 30 (−0.028 C): the symmetric mid-peaked model
 * can't reach the light gamut envelope's peak there - recovering it would
 * take an asymmetric shape (a peak-position knob).
 */
export const PALETTE_CHROMA_KNOBS: Readonly<Record<ColorScheme, Readonly<ChromaRampKnobs>>> = {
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
 * Peak chroma of the neutral (shade/text) scales. The neutral rides the
 * palette's chroma shape scaled to this peak: strong tint at mid lightness,
 * nearly untinted near white and black.
 */
export const NEUTRAL_CHROMA: Readonly<Record<ColorScheme, number>> = {
	light: 0.024,
	dark: 0.025
};

/**
 * The ground's own chroma (`--shade_chroma_00`), added to the near-ground
 * stops of the shade ramp by `neutral_ground_chroma_weight`. The chroma shape is 0 at the
 * endpoints, so without it the page ground is untinted whatever
 * `neutral_chroma` says; a theme whose identity is a tinted page (paper, a
 * lit night) sets it. 0 keeps the default ground neutral. The knob is the
 * tint requested: the stops render `shade_ground_chroma`, the request held
 * to sRGB at the ground's lightness, so a tint past what the ground can carry
 * clamps rather than clipping.
 */
export const SHADE_CHROMA_00 = 0;

/**
 * How far up the shade ramp the ground's chroma reaches, as a ramp position
 * (0 is the ground, 1 the far end): the tint is whole at `shade_00` and gone
 * by this stop. The near-ground stops are the surfaces raised off the page -
 * sidebars, fills, wells - and the shared chroma shape is near 0 there too, so
 * without the reach they read gray beside a tinted ground.
 */
export const SHADE_GROUND_CHROMA_REACH = 0.5;

/**
 * The share of `--shade_chroma_00` a neutral stop carries: 1 at the ground
 * (`shade_00`), easing quadratically to 0 at `SHADE_GROUND_CHROMA_REACH`, and
 * 0 for every text stop. Rounded to four places, so the emitted CSS
 * multiplier and the numeric twins use the same number. Shared by the
 * emitter, both numeric twins, and `gate_theme`.
 *
 * @param family - the neutral ramp
 * @param stop - the stop on it
 * @returns the weight, from 0 to 1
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
 * Worst-hue sRGB chroma slopes toward the two lightness ends, bounding every
 * derived chroma (`gamut_chroma`). Toward black the bound is exact: scaling a
 * color's light scales its OKLCH lightness and chroma together, so below its
 * gamut peak a hue's largest chroma is a fixed share of its lightness - 0.170
 * at the worst hue, near 199. Toward white the envelope is nearly linear,
 * from about 0.463 of the distance to white near L 1 to 0.51 at L 0.75. Each
 * slope is rounded down for a margin, and each term holds where it binds:
 * every hue holds at least `light_end * (1 - L)` for L above about 0.730, and
 * at least `dark_end * L` for L up to about 0.75, and the two cross near
 * L 0.731 - so the tent `min(light_end * (1 - L), dark_end * L)` is in gamut
 * at every lightness and hue. The crossover sits about 0.001 above where the
 * light term starts to hold, so raising `dark_end` moves it into the region
 * the light term doesn't cover - a `dark_end` past the dark envelope fails
 * the gamut property test in the dark band first.
 */
export const GAMUT_CHROMA_SLOPES: Readonly<{ light_end: number; dark_end: number }> = {
	light_end: 0.46,
	dark_end: 0.169
};

/**
 * The chroma every hue holds inside sRGB at a lightness, by
 * `GAMUT_CHROMA_SLOPES`. Being a function of lightness alone, it follows any
 * ramp and any hue a theme sets, so the palette stops and the ground tint
 * clamp to it in CSS with nothing to recompute per theme. The cost is
 * uniformity: a hue with more headroom (blue, purple) isn't given it, which
 * keeps the letters interchangeable and leaves vividness to `--chroma_scale`.
 *
 * @param lightness - an OKLCH lightness
 * @returns the largest safe chroma - negative, like the CSS, for a lightness
 * outside 0..1, which the color clamp then handles as the browser does
 */
export const gamut_chroma = (lightness: number): number =>
	Math.min(
		GAMUT_CHROMA_SLOPES.light_end * (1 - lightness),
		GAMUT_CHROMA_SLOPES.dark_end * lightness
	);

/**
 * The ground tint a ground can carry: the requested `--shade_chroma_00`,
 * held to sRGB at the ground's lightness by `gamut_chroma`. The numeric twin
 * of `render_shade_ground_chroma_css`, which the near-ground shade stops read
 * in place of the knob.
 *
 * @param chroma_00 - the requested ground tint (`shade_chroma_00`)
 * @param lightness_00 - the effective ground's lightness (`_shade_lightness_00`)
 * @returns the tint, at most `chroma_00` - negative, like the CSS, for a
 * negative request or a ground lightness outside 0..1, which the color
 * clamp then handles as the browser does
 */
export const shade_ground_chroma = (chroma_00: number, lightness_00: number): number =>
	Math.min(chroma_00, gamut_chroma(lightness_00));

/**
 * The default of the `--contrast` knob: the theme's own ramps, unmoved.
 */
export const CONTRAST = 0;

/**
 * The value the high-contrast modifier gives the `--contrast` knob, and the
 * value the `prefers-contrast: more` mapping gives the preference input
 * (`--_contrast_preference`), so the modifier and the OS preference render
 * the same derivation. Tuned against the floors the shipped themes hold under
 * it: body text at 12:1 and the control border at 3:1 against the ground.
 */
export const HIGH_CONTRAST = 0.5;

/**
 * How far full contrast bends each neutral lightness curve: the effective
 * curve is `curve * (1 - CONTRAST_CURVE_BEND[family] * c)`. The text bend
 * pulls the text stops toward the contrast end. The shade bend is the
 * smaller one, so the near-ground surfaces keep close to the stretched
 * ground rather than moving toward the text on them - which would lower
 * body text on `shade_10` as contrast rises. The control border strengthens
 * on its own instead (`BORDER_CONTRAST_STOPS`).
 */
export const CONTRAST_CURVE_BEND: Readonly<Record<Exclude<RampFamily, 'palette'>, number>> = {
	shade: 0.33,
	text: 0.66
};

/**
 * The ground lightness full contrast reaches, per scheme: the effective
 * ground (`--_shade_lightness_00`) moves the fraction `c` of the way from the
 * theme's own `--shade_lightness_00` to this end. The dark end stops short of
 * black, since the bottom of the lightness range carries almost no luminance.
 * The end is clamped to the ground (`contrast_ground_end`), so the stretch only
 * moves toward the scheme's extreme: a ground already past the end doesn't
 * move, though the shade and text curves still bend.
 */
export const CONTRAST_GROUND_END: Readonly<Record<ColorScheme, number>> = {
	light: 1,
	dark: 0.1
};

/**
 * The ground end a scheme stretches toward, clamped to the ground: the larger
 * of `CONTRAST_GROUND_END.light` and the ground in light, the smaller of
 * `CONTRAST_GROUND_END.dark` and the ground in dark, so a ground already past
 * the end stays put. The numeric twin of `render_contrast_ground_end_css`.
 *
 * @param scheme - the scheme whose end applies - a stanced theme's stance
 * @param lightness_00 - the ground's lightness (`shade_lightness_00`)
 */
export const contrast_ground_end = (scheme: ColorScheme, lightness_00: number): number =>
	scheme === 'light'
		? Math.max(CONTRAST_GROUND_END.light, lightness_00)
		: Math.min(CONTRAST_GROUND_END.dark, lightness_00);

/**
 * The effective contrast: the larger of the theme's `--contrast` and the OS
 * preference input, so a theme can author a baseline the OS raises but never
 * lowers. The numeric twin of `render_contrast_css`.
 *
 * @param contrast - the `--contrast` knob
 * @param preference - the `--_contrast_preference` input, 0 unless the OS asks
 */
export const effective_contrast = (contrast: number, preference: number): number =>
	Math.max(contrast, preference);

/**
 * The lightness knobs a ramp renders at an effective contrast `c`: the shade
 * ground moves the fraction `c` of the way to its end (`contrast_ground_end`,
 * which never lies behind the ground), and the
 * shade and text curves bend by their `CONTRAST_CURVE_BEND`; the palette is
 * untouched, as are the text endpoints and the shade's far end. At `c = 0`
 * every knob comes back exactly as given. The numeric twin of the
 * `--_shade_lightness_00`, `--_shade_lightness_curve`, and
 * `--_text_lightness_curve` intermediates.
 *
 * @param family - the ramp family
 * @param knobs - the family's knobs as the theme sets them
 * @param contrast - the effective contrast (`effective_contrast`)
 * @param scheme - the scheme, which picks the ground end
 * @returns the knobs the ramp's stops render through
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
 * The effective ground lightness: `lightness_00` moved the fraction
 * `contrast` of the way to `end`. The numeric twin of
 * `render_contrast_ground_lightness_css`.
 */
export const contrast_ground_lightness = (
	lightness_00: number,
	end: number,
	contrast: number
): number => lightness_00 + (end - lightness_00) * contrast;

/**
 * The effective shade or text curve: `curve` bent by the family's
 * `CONTRAST_CURVE_BEND` at `contrast`. The numeric twin of
 * `render_contrast_curve_css`.
 *
 * @param family - the neutral ramp, which picks the bend
 * @param curve - the ramp's curve knob
 * @param contrast - the effective contrast (`effective_contrast`)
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
 * WCAG ratios that stop holds. The stops past it hold more.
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

// above the ratio a floor promises, for 8-bit colors landing to either side of it
const CONTRAST_FLOOR_SLACK = 0.03;

/**
 * The contrast floors, which make "this stop reads as text" hold for any
 * theme's ground and hues by construction: the floored stop renders the
 * stronger of its ramp lightness and `lightness_bound`, the lightness that
 * reads at the floor's ratio on the hardest surface the base styles paint.
 * Neutral text reads from stop 50 and colored text from 60. Colored text
 * also holds AA on a panel in a panel, and takes the lower ratio under high
 * contrast because the ratio costs chroma, which is what tells the hues apart.
 *
 * A surface is the page, `code`'s `ink_05`, a panel's `ink_10`, or
 * `shade_10`. Not covered, so `gate_theme` still measures them: a chroma
 * multiplier above 1, which takes a hue's luminance outside `HUE_LUMINANCE`,
 * and a directly authored color stop. A theme's own `panel_fill` is outside
 * both the floors and the gates.
 */
export const CONTRAST_FLOORS: Readonly<Record<FlooredRampFamily, Readonly<ContrastFloor>>> = {
	text: { stop: '50', raised: 4.5, raised_high_contrast: 7, nested: null },
	palette: { stop: '60', raised: 4.5, raised_high_contrast: 6, nested: 4.5 }
};

/**
 * The luminance of a color as a multiple of its OKLCH lightness cubed, over
 * every hue, at the steepest chroma the palette's clamp allows
 * (`GAMUT_CHROMA_SLOPES.dark_end` of the lightness). A gray's multiple is
 * exactly 1, and since scaling a color's light scales its lightness and
 * chroma together, the bounds don't depend on lightness.
 */
export const HUE_LUMINANCE: Readonly<{ min: number; max: number }> = { min: 0.9355, max: 1.0654 };

/**
 * How far a tint moves a surface's luminance, as a share of it per unit of
 * chroma over lightness, at the worst hue - the slope `HUE_LUMINANCE` follows.
 */
const SURFACE_TINT_LUMINANCE = 0.39;

/**
 * The alpha an overlay stop renders with, from 0 to 1: its `OVERLAY_ALPHAS`
 * byte over 255.
 */
export const overlay_alpha = (stop: NumericScaleVariant): number =>
	Number.parseInt(OVERLAY_ALPHAS[stop], 16) / 255;

// the `ink_10` overlay's alpha, the same one the gates composite it at
const SURFACE_WASH_ALPHA = overlay_alpha('10');

/**
 * An `ink_10` wash over a gray. The wash composites the sRGB-encoded value
 * `v` toward black in light and white in dark at the overlay's alpha `a`,
 * `(1 - a) * v + a * ink`, so it's linear in `u = (v + 0.055) / 1.055`, as
 * `scale * u + offset` with `scale = 1 - a` and `offset = a * (ink + 0.055) /
 * 1.055`. Derived from the alpha `ink_10` renders with, so the floors hold
 * on the surface the gates measure. For a gray `u` is `lightness ** 1.25`
 * outside sRGB's linear segment (`SRGB_LINEAR_SEGMENT`).
 */
export const SURFACE_WASH: Readonly<
	Record<ColorScheme, Readonly<{ scale: number; offset: number }>>
> = {
	light: { scale: 1 - SURFACE_WASH_ALPHA, offset: (SURFACE_WASH_ALPHA * 0.055) / 1.055 },
	dark: { scale: 1 - SURFACE_WASH_ALPHA, offset: SURFACE_WASH_ALPHA }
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

/** What the hardest surfaces derive from: the two shade stops under them. */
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
 * The chroma of `shade_10`, as its color stop composes it: the neutral's, plus
 * its share of the ground's tint.
 */
export const shade_10_chroma = (
	neutral_chroma: number,
	chroma_shape_10: number,
	ground_chroma: number
): number =>
	neutral_chroma * chroma_shape_10 + ground_chroma * neutral_ground_chroma_weight('shade', '10');

const washed = (u: number, scheme: ColorScheme): number =>
	u * SURFACE_WASH[scheme].scale + SURFACE_WASH[scheme].offset;

// the luminance a surface's tint can take it to, at the worst hue
const surface_tint = (lightness: number, chroma: number, scheme: ColorScheme): number =>
	1 + ((scheme === 'light' ? -1 : 1) * SURFACE_TINT_LUMINANCE * chroma) / Math.max(0.01, lightness);

/**
 * The relative luminance of the hardest single surface to read on, the
 * darkest in light and the lightest in dark, of `shade_10` and an `ink_10`
 * wash over the page. The numeric twin of `render_surface_luminance_css`.
 *
 * @param inputs - the shade stops the surfaces derive from
 * @param scheme - the scheme, which picks the direction - a stanced theme's stance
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
 * @param raised_luminance - the hardest single surface (`surface_luminance`)
 * @param scheme - the scheme, which picks the wash - a stanced theme's stance
 */
export const nested_surface_luminance = (raised_luminance: number, scheme: ColorScheme): number =>
	washed(Math.max(0, raised_luminance) ** (1 / 2.4), scheme) ** 2.4;

const contrast_floor_gain = (floor: ContrastFloor): number =>
	(floor.raised_high_contrast - floor.raised) / HIGH_CONTRAST;

// the luminance multiple a family's text can reach at the hue that reads
// worst - the palette's own chroma, or the neutral's small one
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
 * The lightness a family's floored stop has to reach: at most this in light,
 * at least this in dark. It reads at the family's `CONTRAST_FLOORS` ratios on
 * the hardest surfaces whatever the hue. The numeric twin of
 * `render_lightness_bound_css`.
 *
 * @param family - the floored ramp
 * @param raised_luminance - the hardest raised surface (`surface_luminance`)
 * @param nested_luminance - the hardest nested surface (`nested_surface_luminance`)
 * @param contrast - the effective contrast (`effective_contrast`)
 * @param neutral_chroma - the `neutral_chroma` knob, which tints the text ramp
 * @param scheme - the scheme, which picks the direction - a stanced theme's stance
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
 * A floored ramp's lightness at a stop: the plain ramp below the floor's
 * stop, the stronger of the ramp and `bound` at it, and the rest of the ramp
 * rescaled between that and its far end, so the steps stay in order. The
 * numeric twin of `render_floored_lightness_stop_css`.
 *
 * @param family - the floored ramp
 * @param knobs - the knobs the ramp renders through (`contrast_lightness_knobs`)
 * @param stop - the stop on it
 * @param bound - the family's `lightness_bound`
 * @param scheme - the scheme, which picks the direction - a stanced theme's stance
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

/**
 * OKLCH lightness of the border color family (`--border_color_lightness`),
 * fitted from the HSL palette. Sits mid-ramp so borders read against both
 * the page background and fills.
 */
export const BORDER_COLOR_LIGHTNESS: Readonly<Record<ColorScheme, number>> = {
	light: 0.345,
	dark: 0.857
};

/**
 * The border family's chroma as a multiple of `--neutral_chroma` - borders
 * carry a stronger tint than surfaces so they read at low alpha. In CSS this
 * is `--border_color_chroma: calc(var(--neutral_chroma) * <multiple>)`.
 */
export const BORDER_CHROMA_MULTIPLIER: Readonly<Record<ColorScheme, number>> = {
	light: 2.6667,
	dark: 2.12
};

/**
 * Alpha (in %) of each border color stop. A perceptually-uniform curve -
 * small gaps at the low end, large at the high end - boosted at the low end
 * in dark mode where borders are less visible against dark backgrounds.
 * Stop 00 renders `transparent` and stop 100 opaque.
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
 * The shade stops the default control border (`--border_color`) mixes
 * between: near `rest` at no contrast (`BORDER_CONTRAST_REST_SHARE` of the
 * way toward `reach`), moving to `reach` as the effective contrast rises
 * (`BORDER_CONTRAST_GAIN`). The shade bend stays small so the surfaces hold
 * near the ground under contrast, which leaves the border to strengthen on
 * its own - toward WCAG 1.4.11's 3:1 against the ground at `HIGH_CONTRAST`,
 * while borders at no contrast stay deliberately softer.
 */
export const BORDER_CONTRAST_STOPS: Readonly<{
	rest: NumericScaleVariant;
	reach: NumericScaleVariant;
}> = { rest: '30', reach: '50' };

/**
 * The share of the `reach` stop in the default control border at no
 * contrast. The shade curve holds `rest` close to the ground so raised
 * surfaces stay calm, which alone leaves control borders a shade too soft;
 * this fixed share of `reach` puts them back at about 2:1 against the ground
 * at rest, still well under the 3:1 that contrast brings.
 */
export const BORDER_CONTRAST_REST_SHARE = 0.25;

/**
 * How fast the default control border moves the rest of the way to its
 * `reach` stop: the share of `reach` in the mix is
 * `min(1, BORDER_CONTRAST_REST_SHARE + BORDER_CONTRAST_GAIN * c)` at effective
 * contrast `c`. The gain is derived so the share reaches 1 at `HIGH_CONTRAST`
 * exactly: the high-contrast border is the `reach` stop itself, which every
 * shipped theme that keeps the default border clears 3:1 against the ground
 * with margin to spare, and a control on the first raised surface
 * (`shade_10`) clears it too, in both schemes.
 */
const BORDER_CONTRAST_GAIN = (1 - BORDER_CONTRAST_REST_SHARE) / HIGH_CONTRAST;

/**
 * The share of the `reach` stop in the default control border at an
 * effective contrast, from 0 to 1. The numeric twin of the percentage in
 * `render_border_color_css`.
 *
 * @param contrast - the effective contrast (`effective_contrast`)
 */
export const border_contrast_share = (contrast: number): number =>
	Math.min(1, Math.max(0, BORDER_CONTRAST_REST_SHARE + BORDER_CONTRAST_GAIN * contrast));

/**
 * Renders the default of the control border role (`--border_color`): the
 * `rest` shade stop mixed in oklab toward the `reach` stop by
 * `border_contrast_share` of the effective contrast - the rest share of
 * `reach` at no contrast, all of it from `HIGH_CONTRAST` up.
 */
export const render_border_color_css = (): string =>
	`color-mix(in oklab, var(--shade_${BORDER_CONTRAST_STOPS.rest}), var(--shade_${BORDER_CONTRAST_STOPS.reach}) clamp(0%, calc(${BORDER_CONTRAST_REST_SHARE * 100}% + var(--${CONTRAST_NAME}) * ${BORDER_CONTRAST_GAIN * 100}%), 100%))`;

/**
 * Computes the default OKLCH color of the border family (without alpha).
 */
export const border_color_oklch = (scheme: ColorScheme): Oklch => [
	BORDER_COLOR_LIGHTNESS[scheme],
	NEUTRAL_CHROMA[scheme] * BORDER_CHROMA_MULTIPLIER[scheme],
	NEUTRAL_HUE
];

/**
 * Evaluates a lightness ramp at a stop.
 */
export const ramp_lightness = (knobs: LightnessRampKnobs, stop: NumericScaleVariant): number => {
	const t = ramp_stop_t(stop);
	return knobs.lightness_00 + (knobs.lightness_100 - knobs.lightness_00) * t ** knobs.curve;
};

/**
 * Evaluates the normalized chroma shape `pow(4t(1-t), curve)` at a stop -
 * 0 at the endpoints, 1 at the midpoint. The endpoint/midpoint guards mirror
 * `render_chroma_shape_css`'s exact-literal short-circuits, keeping the twins
 * total for any curve (JS would otherwise yield `0 ** 0 === 1`).
 */
export const ramp_chroma_shape = (stop: NumericScaleVariant, curve: number): number => {
	const t = ramp_stop_t(stop);
	const base = 4 * t * (1 - t);
	if (base === 0) return 0;
	if (base === 1) return 1;
	return base ** curve;
};

/**
 * Evaluates the palette chroma ramp at a stop: the knob curve clamped to the
 * chroma every hue holds at the stop's lightness (`gamut_chroma`). For the
 * defaults, pass `PALETTE_CHROMA_KNOBS[scheme]` and the stop's
 * `ramp_lightness`.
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
 * The palette chroma for a resolved chroma shape: the knob range at that
 * shape, clamped by `gamut_chroma` at the stop's lightness - the arithmetic
 * `ramp_chroma` and `ThemeResolver` share, the resolver supplying the shape
 * and lightness from a theme's resolved knobs. The numeric twin of
 * `render_chroma_stop_css`.
 */
export const ramp_chroma_at_shape = (
	shape: number,
	chroma_min: number,
	chroma_max: number,
	lightness: number
): number => Math.min(chroma_min + (chroma_max - chroma_min) * shape, gamut_chroma(lightness));

/**
 * Combines resolved palette-ramp inputs into a color stop's OKLCH - the one
 * formula behind `--palette_X_NN` (`chroma * chroma_scale * slot multiplier`
 * at the ramp lightness) and `--<intent>_NN` (the same with no slot
 * multiplier), shared by the default twins below and `gate_theme`'s
 * theme-resolved gates so the two can't drift. Clamped as the browser clamps
 * the `oklch()` it renders.
 */
export const ramp_color_oklch = (
	lightness: number,
	chroma: number,
	hue: number,
	chroma_scale = 1,
	slot_chroma_scale = 1
): Oklch => clamp_oklch([lightness, chroma * chroma_scale * slot_chroma_scale, hue]);

/**
 * Combines resolved neutral-scale inputs into a shade/text stop's OKLCH: the
 * peak `neutral_chroma` scaled by the shared chroma shape, plus the stop's
 * share of the ground's own chroma (`ground_chroma`, already weighted by
 * `neutral_ground_chroma_weight`; 0 past its reach and on text). The neutral twin
 * of `ramp_color_oklch`, shared with `gate_theme` for the same reason.
 */
export const neutral_color_oklch = (
	lightness: number,
	neutral_chroma: number,
	chroma_shape: number,
	hue: number,
	ground_chroma = 0
): Oklch => clamp_oklch([lightness, neutral_chroma * chroma_shape + ground_chroma, hue]);

// the default theme's lightness at a floored ramp's stop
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

/**
 * Computes the default OKLCH color of a palette stop (`--palette_X_NN`).
 */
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

/**
 * Computes the default OKLCH color of a shade stop (`--shade_NN`).
 */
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

/**
 * Computes the default OKLCH color of a text stop (`--text_NN`).
 */
export const text_stop_oklch = (stop: NumericScaleVariant, scheme: ColorScheme): Oklch =>
	neutral_color_oklch(
		default_floored_lightness('text', stop, scheme),
		NEUTRAL_CHROMA[scheme],
		ramp_chroma_shape(stop, PALETTE_CHROMA_KNOBS[scheme].curve),
		NEUTRAL_HUE
	);

/*

CSS emitters - the string twins of the numeric evaluators above. These render
the pure-CSS `calc()`/`pow()`/`min()`/`oklch()` default values that
`variables.ts` ships, pulling every literal (stop positions, shape constants,
gamut slopes) from the same source the tests evaluate.

*/

/** The lightness ramp families and their CSS variable name prefixes. */
export type RampFamily = 'palette' | 'shade' | 'text';

/*

Ramp intermediates - the derived variables between the knobs and the color
stops: the lightness stops between a ramp's endpoints, the normalized chroma
shape, and the gamut-clamped palette chroma and ground tint. They're
plumbing, spelled with a leading underscore (`--_palette_lightness_30`) to
mark them private: the `Theme` schema rejects the spelling, so a theme steers the ramps through
their knobs and color stops, never by pinning an intermediate. The names
here are the one place the spelling is built.

The floor intermediates hold text readable on any ground (`CONTRAST_FLOORS`):
the hardest surfaces' luminance (`--_surface_luminance_raised`,
`--_surface_luminance_nested`), then the lightness each text ramp's floored
stop has to reach (`--_text_lightness_bound`, `--_palette_lightness_bound`).
They carry a slot per scheme, since the direction flips.

The contrast intermediates sit between the neutral lightness knobs and their
stops: `--_contrast` (the effective contrast) moves the shade ground
(`--_shade_lightness_00`) toward `--_contrast_ground_end` and bends the shade
and text curves (`--_shade_lightness_curve`, `--_text_lightness_curve`), and
the neutral stops read those in place of the knobs. `--_contrast_preference`
is the one private input among them, set only by the `prefers-contrast`
mapping in `style.css`.

*/

/**
 * The variable a lightness ramp stop renders through: the endpoint knob
 * itself at 00/100 (`palette_lightness_00`), else the private derived
 * intermediate (`_palette_lightness_30`). The shade ground is the exception:
 * its 00 stop is the contrast-adjusted intermediate `_shade_lightness_00`,
 * since the effective contrast moves it off the knob.
 */
export const to_lightness_stop_name = (family: RampFamily, stop: NumericScaleVariant): string =>
	(stop === '00' && family !== 'shade') || stop === '100'
		? `${family}_lightness_${stop}`
		: `_${family}_lightness_${stop}`;

/**
 * The variable a lightness ramp's curve renders through: the palette's knob
 * (`palette_lightness_curve`), or for the neutral ramps the contrast-bent
 * intermediate (`_shade_lightness_curve`, `_text_lightness_curve`).
 */
export const to_lightness_curve_name = (family: RampFamily): string =>
	family === 'palette' ? 'palette_lightness_curve' : `_${family}_lightness_curve`;

/** The private variable holding the effective contrast (`effective_contrast`). */
export const CONTRAST_NAME = '_contrast';

/**
 * The private input the `prefers-contrast: more` mapping sets in
 * `fuz.preferences`, declared 0 in the defaults. The one private variable
 * that is an input rather than derived: the private spelling keeps a theme
 * from setting it (the `Theme` schema rejects it and the renderer drops it),
 * so a theme's `--contrast` can't silence the OS preference.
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
 * A CSS `<number>` as a pattern source, stricter than what `Number()`
 * accepts - no hex, binary, `Infinity`, or empty string.
 *
 * @internal Shared by `variable.ts` and the theme modules - not stable API.
 */
export const CSS_NUMBER_PATTERN = String.raw`[+-]?(?:\d*\.)?\d+(?:[eE][+-]?\d+)?`;

/**
 * Formats a number for emitted CSS, rounded to six places so float noise
 * (`0.30000000000000004`) never reaches a stylesheet. The ramp emitters and
 * the `@property` initial values share it, so a number reads the same in both.
 */
export const format_ramp_number = (n: number): string => String(Math.round(n * 1e6) / 1e6);

/**
 * Renders the derived default of an intermediate lightness ramp stop, e.g.
 * `--_palette_lightness_30: calc(var(--palette_lightness_00) + (var(--palette_lightness_100) - var(--palette_lightness_00)) * pow(0.3, var(--palette_lightness_curve)))`.
 * Stops 00/100 have no derived form here. The neutral ramps read their
 * contrast intermediates (`to_lightness_stop_name`, `to_lightness_curve_name`)
 * in place of the shade ground and the curves.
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
 * Renders a scheme's slot of a floored ramp's intermediate stop, the CSS twin
 * of `floored_ramp_lightness`. Only the floor's own stop differs by scheme.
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
 * Renders a scheme's slot of the hardest single surface's luminance
 * (`--_surface_luminance_raised`). The CSS twin of `surface_luminance`.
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
 * Renders a scheme's slot of the hardest nested surface's luminance
 * (`--_surface_luminance_nested`). The CSS twin of `nested_surface_luminance`.
 */
export const render_nested_surface_luminance_css = (scheme: ColorScheme): string =>
	`pow(${render_washed_css(`pow(max(0, var(--${to_surface_luminance_name(false)})), 1 / 2.4)`, scheme)}, 2.4)`;

/**
 * Renders a scheme's slot of a floored ramp's bound
 * (`--_text_lightness_bound`, `--_palette_lightness_bound`). The CSS twin of
 * `lightness_bound`.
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

/**
 * Renders the default of the effective contrast (`--_contrast`): the larger
 * of the `--contrast` knob and the OS preference input. The CSS twin of
 * `effective_contrast`.
 */
export const render_contrast_css = (): string =>
	`max(var(--contrast), var(--${CONTRAST_PREFERENCE_NAME}))`;

/**
 * Renders a scheme's slot of the ground end (`--_contrast_ground_end`):
 * `CONTRAST_GROUND_END` clamped to the ground, `max()` in light and `min()` in
 * dark. The CSS twin of `contrast_ground_end`.
 */
export const render_contrast_ground_end_css = (scheme: ColorScheme): string =>
	`${scheme === 'light' ? 'max' : 'min'}(${CONTRAST_GROUND_END[scheme]}, var(--shade_lightness_00))`;

/**
 * Renders the default of the effective ground lightness
 * (`--_shade_lightness_00`): the knob moved the effective contrast's fraction
 * of the way to the ground end. The CSS twin of `contrast_ground_lightness`.
 */
export const render_contrast_ground_lightness_css = (): string =>
	`calc(var(--shade_lightness_00) + (var(--${CONTRAST_GROUND_END_NAME}) - var(--shade_lightness_00)) * var(--${CONTRAST_NAME}))`;

/**
 * Renders the default of a neutral ramp's effective curve
 * (`--_shade_lightness_curve`, `--_text_lightness_curve`): the knob bent by
 * the family's `CONTRAST_CURVE_BEND` at the effective contrast. The CSS twin
 * of `contrast_lightness_curve`.
 */
export const render_contrast_curve_css = (family: Exclude<RampFamily, 'palette'>): string =>
	`calc(var(--${family}_lightness_curve) * (1 - ${CONTRAST_CURVE_BEND[family]} * var(--${CONTRAST_NAME})))`;

/**
 * Renders the normalized chroma shape of a stop, shared by the palette chroma
 * ramp and the neutral scales: `pow(4t(1-t), --chroma_curve)`.
 * Exactly 0 at the endpoints and 1 at the midpoint.
 */
export const render_chroma_shape_css = (stop: NumericScaleVariant): string => {
	const t = ramp_stop_t(stop);
	// exact 0/1 at the endpoints and midpoint; format_ramp_number rounds the rest
	const base = 4 * t * (1 - t);
	if (base === 0) return '0';
	if (base === 1) return '1';
	return `calc(pow(${format_ramp_number(base)}, var(--chroma_curve)))`;
};

// a requested chroma held to sRGB at a lightness variable - the CSS twin of
// clamping by `gamut_chroma`
const render_gamut_clamp_css = (request: string, lightness_name: string): string => {
	const lightness = `var(--${lightness_name})`;
	return `min(${request}, ${GAMUT_CHROMA_SLOPES.light_end} * (1 - ${lightness}), ${GAMUT_CHROMA_SLOPES.dark_end} * ${lightness})`;
};

/**
 * Renders the default of a palette chroma ramp stop (`--_palette_chroma_NN`):
 * the knob curve held to sRGB at the stop's own lightness, whatever hue and
 * ramp the theme sets. `--chroma_scale` multiplies outside this clamp, at the
 * color stops. The CSS twin of `ramp_chroma`.
 */
export const render_chroma_stop_css = (stop: NumericScaleVariant): string =>
	render_gamut_clamp_css(
		`var(--palette_chroma_min) + (var(--palette_chroma_max) - var(--palette_chroma_min)) * var(--${to_chroma_shape_name(stop)})`,
		to_lightness_stop_name('palette', stop)
	);

/**
 * Renders a color derived from the palette ramps at a stop for a hue slot -
 * the shared template behind palette stops and intent stops (`--accent_50`
 * renders with `var(--hue_accent)`). A letter's references are both built from
 * the slot name, so its hue (`--hue_X`) and chroma multiplier
 * (`--palette_X_chroma_scale`) stay paired in the emitted CSS by construction.
 * An intent has a hue alone: bound to a letter, it takes the letter's angle
 * and not its multiplier.
 *
 * @param slot - a palette letter or intent name
 * @param alpha - optional CSS alpha (e.g. `40%`) appended inside the `oklch()`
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
 * `stop`, `alpha` (in %) opaque. Low stops, near the ground, so body text
 * keeps its contrast on it, which `gate_theme` measures.
 */
export const SELECTION_COLOR: Readonly<
	Record<ColorScheme, { stop: NumericScaleVariant; alpha: number }>
> = {
	light: { stop: '20', alpha: 40 },
	dark: { stop: '40', alpha: 50 }
};

/** Renders the default `--selection_color` of a scheme (see `SELECTION_COLOR`). */
export const render_selection_color_css = (scheme: ColorScheme): string => {
	const { stop, alpha } = SELECTION_COLOR[scheme];
	return render_ramp_color_css('accent', stop, `${alpha}%`);
};

/**
 * Renders the derived default of a neutral (shade/text) stop. The neutral
 * rides the palette's chroma shape scaled by the `--neutral_chroma` peak;
 * the near-ground shade stops add their share of the ground's own tint,
 * `--_shade_ground_chroma` (see `neutral_ground_chroma_weight` and
 * `shade_ground_chroma`), since the shape is near 0 there.
 */
export const render_neutral_stop_css = (
	family: Exclude<RampFamily, 'palette'>,
	stop: NumericScaleVariant
): string =>
	`oklch(var(--${to_lightness_stop_name(family, stop)}) calc(var(--neutral_chroma) * var(--${to_chroma_shape_name(
		stop
	)})${render_ground_chroma_term(neutral_ground_chroma_weight(family, stop))}) var(--hue_neutral))`;

// the stop's share of the ground chroma as a `calc()` term, empty past its reach
const render_ground_chroma_term = (weight: number): string => {
	if (weight === 0) return '';
	if (weight === 1) return ` + var(--${SHADE_GROUND_CHROMA_NAME})`;
	return ` + var(--${SHADE_GROUND_CHROMA_NAME}) * ${weight}`;
};

/**
 * Renders the default of the private ground tint (`--_shade_ground_chroma`):
 * `--shade_chroma_00` held to sRGB at the effective ground's lightness
 * (`--_shade_lightness_00`). The CSS twin of
 * `shade_ground_chroma`.
 */
export const render_shade_ground_chroma_css = (): string =>
	render_gamut_clamp_css('var(--shade_chroma_00)', to_lightness_stop_name('shade', '00'));

/**
 * Renders the derived default of a border color stop (`--border_color_NN`):
 * the border family's color at the stop's alpha from `BORDER_COLOR_ALPHAS`.
 * The color part is scheme-agnostic - the flip lives in the referenced knobs
 * - so stops whose alpha matches across schemes render identically and
 * `variables.ts` declares them single-slot.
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
