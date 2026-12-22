/**
 * The numeric-twin accessibility gates for the derived OKLCH color system,
 * over the resolution core in `theme_resolver.ts`: `gate_theme` evaluates the
 * gamut, ramp-monotonicity, and contrast gates against an arbitrary theme (the
 * base theme's defaults included), reusing the `ramps.ts` numeric twin,
 * `oklch.ts` conversions, and `wcag.ts` ratios. It is report-only and never
 * throws. `compile_theme` in `theme_compile.ts` pairs it with the lint.
 *
 * @module
 */

import { clamp } from '@fuzdev/fuz_util/maths.ts';
import {
	clamp_oklch,
	oklab_to_srgb,
	oklch_to_srgb,
	srgb_to_oklab,
	type RgbUnit
} from '@fuzdev/fuz_util/oklch.ts';

import type { StyleVariable, Theme } from './variable.ts';
import { to_theme_stance } from './theme.ts';
import { default_variables } from './variables.ts';
import {
	BORDER_COLOR_ALPHAS,
	BORDER_CONTRAST_STOPS,
	CONTRAST_NAME,
	HIGH_CONTRAST,
	border_contrast_share,
	render_border_color_css,
	render_selection_color_css,
	ramp_color_oklch,
	neutral_color_oklch,
	neutral_ground_chroma_weight,
	overlay_alpha,
	SHADE_GROUND_CHROMA_NAME,
	to_chroma_shape_name,
	to_lightness_stop_name,
	to_palette_chroma_name,
	CSS_NUMBER_PATTERN,
	SELECTION_COLOR,
	type RampFamily
} from './ramps.ts';
import {
	numeric_scale_variants,
	palette_variants,
	intent_variants,
	color_scheme_variants,
	type NumericScaleVariant,
	type ColorScheme,
	type IntentVariant,
	type PaletteVariant,
	type tone_stops
} from './variable_data.ts';
import { wcag_contrast_ratio } from './wcag.ts';
import {
	REASON_NOT_FINITE,
	STOPS_PATTERN,
	ThemeResolver,
	VAR_MATCHER,
	type Resolved
} from './theme_resolver.ts';

//
// Gate thresholds - the WCAG levels the derived palette is designed to clear.
//

/**
 * AAA body text: `--text_color` (`text_80` by default) on `shade_00`/`05`/`10`,
 * and on `--panel_fill` and `--input_fill` where a theme authors them.
 */
export const GATE_BODY_TEXT = 7;
/**
 * AA body text in a text selection: `--text_color` on `--selection_color`,
 * composited over `shade_00`, at every contrast. `::selection` sets no text
 * color, so other text keeps its own there. Links and muted text read lower
 * on it and aren't gated.
 */
export const GATE_TEXT_SELECTION = 4.5;
/** Disabled text's floor: `--text_disabled` (`text_40` by default) on `shade_00`. */
export const GATE_DISABLED_TEXT = 3;
/**
 * AA muted text: `text_50`, where the text ramp starts to read, on
 * `shade_00`, on each surface just above it, the ones `GATE_TONE_TEXT`
 * names, and on an authored `--panel_fill`. The stop's contrast floor
 * (`CONTRAST_FLOORS`) holds it, so a theme fails this by authoring the stop or
 * a surface directly.
 */
export const GATE_MUTED_TEXT = 4.5;
/** Muted text at an effective contrast of `HIGH_CONTRAST` or more: AAA. */
export const GATE_MUTED_TEXT_HIGH_CONTRAST = 7;
/**
 * AA links: `--link_color` (the accent at stop 60 by default) on `shade_00`,
 * plus that stop itself when a theme repoints the role, since
 * `label.selected` paints it directly, and an authored `--link_color_selected`.
 */
export const GATE_LINK = 4.5;
/**
 * WCAG 1.4.11 non-text: every hue at stop 50 vs `shade_00`, and an authored
 * `--outline_color` (the focus ring, the accent at stop 50 by default).
 */
export const GATE_UI = 3;
/** Large-text floor: `text_max` on every stop-50 fill. */
export const GATE_FILL_TEXT = 3;
/**
 * AA selected-control inverse text: `text_00` on `shade_70` and on every
 * stop-60 fill - the selected-button pairings in `style.css` (`.selected`
 * fills with `shade_70`, `.palette_X.selected` and `.intent_X.selected` with
 * the hue's stop 60). The endpoint stop is immune to `text_lightness_curve`
 * bends, so this gate moves only when a theme moves the endpoints, the fill
 * ramps, or the hues.
 */
export const GATE_SELECTED_TEXT = 4.5;
/**
 * AA tone text, the labels the tone classes paint (`.palette_X`,
 * `.intent_X`): every letter and intent at stop 60 on `shade_00` (colored
 * text, as an `.intent_X` paints any element's - the accent intent's is the
 * link gate's subject, at `GATE_LINK`) and on its own stop-10 tint (the
 * chip), and the button label - the scale's stop 70 - on each of the
 * button's fills. The
 * fills follow the `style.css` recipe: the hue at stop 60 at 8% alpha at
 * rest (and focused), 16% hovered, and 24% pressed, composited over
 * `shade_00` in gamma-encoded sRGB. A hovered label mixes 10% toward
 * `shade_max` in oklab, so a mouse press pairs that label with the pressed
 * fill, and a keyboard press, which doesn't hover, pairs the plain label with
 * it. An 8-bit raster quantizes both colors, so a rendered measurement lands
 * within about 0.15 of the ratio, and the gate reads it low more often than
 * high. The neutral button's label, `text_70`, is held to it on the same
 * fills tinted with `shade_50`.
 *
 * Colored text also sits on the surfaces the base styles paint under text,
 * so stop 60 is gated on each: `code`'s `ink_05` and the `ink_10` of a
 * `.panel`, an `aside`, and a hovered row or summary, each composited over
 * `shade_00`, the raised `shade_10`, and an `ink_10` over either of those -
 * a surface in a surface - and on an authored `--panel_fill`. The stop's
 * contrast floor (`CONTRAST_FLOORS`) holds it on all of them, so a theme fails
 * this by authoring a stop or a surface directly, or with a chroma multiplier
 * above 1.
 */
export const GATE_TONE_TEXT = 4.5;
/**
 * Colored text on a single surface above the page at an effective contrast
 * of `HIGH_CONTRAST` or more, replacing `GATE_TONE_TEXT` there. On the page
 * itself it reads higher still. A surface in a surface stays at AA.
 */
export const GATE_TONE_TEXT_HIGH_CONTRAST = 6;
/**
 * Control borders: `--border_color` (by default `shade_30` mixed a little
 * toward `shade_50`, all the way with contrast - `BORDER_CONTRAST_STOPS`,
 * `BORDER_CONTRAST_REST_SHARE`) vs `shade_00`, below
 * `HIGH_CONTRAST`. A regression floor for the shipped design, not a WCAG
 * level - 1.4.11's 3:1 applies to required component boundaries, and fuz
 * borders sit deliberately softer - so a theme can't silently wash control
 * borders out.
 */
export const GATE_BORDER = 1.5;
/**
 * Control borders at an effective contrast of `HIGH_CONTRAST` or more:
 * WCAG 1.4.11's 3:1, the floor a theme that asks for contrast (or that the OS
 * preference raises) holds its control boundaries to, replacing
 * `GATE_BORDER` - against `shade_00` and, only then, against `shade_10`, the
 * first raised surface a control sits on.
 */
export const GATE_BORDER_HIGH_CONTRAST = 3;
/**
 * Divider borders: the `border_color_30` alpha color composited over
 * `shade_00` (the `hr` pairing in `style.css`). A regression floor like
 * `GATE_BORDER`.
 */
export const GATE_BORDER_DIVIDER = 1.3;

// the gamut gate's tolerance: how far outside sRGB (the largest channel
// excess) a stop may sit and still pass - float noise, not visible clipping
const GATE_GAMUT_TOLERANCE = 1e-4;

//
// Report types.
//

/** Which accessibility gate an entry belongs to. */
export type ThemeGateId = 'gamut' | 'monotonicity' | 'contrast';

/**
 * A single gate measurement against a theme. The `value`/`threshold`
 * comparison direction depends on the gate: `contrast` passes at
 * `value >= threshold` (a WCAG ratio floor), `monotonicity` at
 * `value > threshold` (the minimum ramp step must exceed 0), and `gamut` at
 * `value <= threshold` (sRGB channel excess stays within tolerance). `pass`
 * is authoritative; renderers formatting the comparison switch on `gate`.
 */
export interface ThemeGateEntry {
	gate: ThemeGateId;
	scheme: ColorScheme;
	subject: string;
	value: number;
	threshold: number;
	pass: boolean;
}

/**
 * A gate input the checker couldn't evaluate, so the gates reading it were
 * skipped: a knob that doesn't resolve to a number, one that leaves a derived
 * stop with no finite value, or a pinned color in a form the gates don't read.
 */
export interface ThemeUncheckedEntry {
	variable: string;
	value: string;
	reason: string;
}

/**
 * The result of `gate_theme`. The two verdicts are separate questions:
 * whether what was measured holds, and whether everything was measured - a
 * theme that passes every gate it could evaluate may still have inputs the
 * gates couldn't read.
 *
 * Under a `scheme` stance the report covers the stanced scheme alone, since
 * the stance renders its one appearance in both. The exception is a variable
 * that splits the two, which under either stance is one with a `dark` slot:
 * the dark scheme renders that slot, and the light one the variable's own
 * `base`, or without one the default's light value, since the stance mirror
 * yields to every name the theme sets. When the schemes measure differently
 * for it, the report covers both, `failures` and `unchecked` included.
 */
export interface ThemeGateReport {
	/** Every entry passes, so `failures` is empty - vacuously true when there are none. */
	passed: boolean;
	/** Nothing was left unchecked, so `entries` covers every gate input. */
	complete: boolean;
	entries: Array<ThemeGateEntry>;
	/**
	 * The failing entries, worst first: contrast, then monotonicity, then
	 * gamut, and within each gate by how far the entry misses its threshold
	 * (for contrast, relative to the threshold), so a short list leads with the
	 * failures a reader acts on.
	 */
	failures: Array<ThemeGateEntry>;
	unchecked: Array<ThemeUncheckedEntry>;
}

// the order `failures` lists the gates in, the ones a reader acts on first
const GATE_FAILURE_ORDER: Record<ThemeGateId, number> = { contrast: 0, monotonicity: 1, gamut: 2 };

// how far a failing entry misses its threshold, in its gate's own terms
const gate_shortfall = (e: ThemeGateEntry): number =>
	e.gate === 'contrast'
		? (e.threshold - e.value) / e.threshold
		: e.gate === 'monotonicity'
			? e.threshold - e.value
			: e.value - e.threshold;

// the failing entries, ordered for `failures`; the sort is stable, so ties
// keep the order the gates ran in
const to_gate_failures = (entries: ReadonlyArray<ThemeGateEntry>): Array<ThemeGateEntry> =>
	entries
		.filter((e) => !e.pass)
		.sort(
			(a, b) =>
				GATE_FAILURE_ORDER[a.gate] - GATE_FAILURE_ORDER[b.gate] ||
				gate_shortfall(b) - gate_shortfall(a)
		);

//
// gate_theme - the numeric-twin accessibility gates.
//

const clamp_rgb = (rgb: RgbUnit): RgbUnit => [
	clamp(rgb[0], 0, 1),
	clamp(rgb[1], 0, 1),
	clamp(rgb[2], 0, 1)
];

// max sRGB channel excess outside [0, 1] - 0 when in gamut
const gamut_excess = ([r, g, b]: RgbUnit): number => Math.max(0, -r, r - 1, -g, g - 1, -b, b - 1);

// source-over compositing of a translucent color on an opaque backdrop, in
// gamma-encoded sRGB - how browsers stack backgrounds and borders
const composite_over = (color: RgbUnit, alpha: number, backdrop: RgbUnit): RgbUnit => [
	alpha * color[0] + (1 - alpha) * backdrop[0],
	alpha * color[1] + (1 - alpha) * backdrop[1],
	alpha * color[2] + (1 - alpha) * backdrop[2]
];

// the fills of a button in `style.css`, each
// `color-mix(in oklab, var(--fill, var(--shade_50)) N%, transparent)` - the
// fill color at this alpha, the neutral's or a tone's - for `--button_fill`,
// `--button_fill_hover`, and `--button_fill_active`
const BUTTON_FILL_ALPHAS = { rest: 0.08, hover: 0.16, active: 0.24 } as const;

// a hovered button's label in `style.css`:
// `color-mix(in oklab, var(--text_color) 90%, var(--shade_max))`
const BUTTON_HOVER_LABEL_WEIGHT = 0.9;

// the stops a `.palette_X` or `.intent_X` button in `style.css` paints
// through `--tone_NN`: the label (`--text_color`) and the color its fills
// tint with (`--fill`)
type ToneStop = (typeof tone_stops)[number];
const TONE_BUTTON_LABEL_STOP: ToneStop = '70';
const TONE_BUTTON_FILL_STOP: ToneStop = '60';

// the shade stop a button with no tone tints its fills with
const NEUTRAL_BUTTON_FILL_STOP: NumericScaleVariant = '50';

// mixes two opaque colors in oklab, as `color-mix(in oklab, a W%, b)` does
const mix_oklab = (a: RgbUnit, weight: number, b: RgbUnit): RgbUnit => {
	const [al, aa, ab] = srgb_to_oklab(a);
	const [bl, ba, bb] = srgb_to_oklab(b);
	return clamp_rgb(
		oklab_to_srgb([
			weight * al + (1 - weight) * bl,
			weight * aa + (1 - weight) * ba,
			weight * ab + (1 - weight) * bb
		])
	);
};

// whether a color can be measured: channels past sRGB can, and ones that
// overflowed to infinity or `NaN` can't
const rgb_is_finite = (rgb: RgbUnit): boolean => rgb.every((c) => Number.isFinite(c));

// reads a knob or ramp intermediate by name, `null` when it doesn't resolve
type ReadNumber = (name: string) => number | null;

/** The resolved inputs of a palette letter's or an intent's stops. */
interface GateSlot {
	/** The stops' name prefix: `palette_a`, `accent`. */
	name: string;
	hue_name: string;
	/** The letter's own chroma multiplier's name, `null` for an intent. */
	multiplier_name: string | null;
	hue: number;
	/** The letter's own chroma multiplier, always 1 for an intent, which has none. */
	multiplier: number;
}

/** A color a gate reads: unclamped gamma-encoded sRGB and alpha in [0, 1]. */
interface GateColor {
	rgb: RgbUnit;
	alpha: number;
}

// the color literals the gates evaluate: `oklch(L C H)` with plain numeric
// components and an optional `/ alpha` (a number or a percentage), and a hex
// color of any of the four CSS lengths, the last digit or pair its alpha,
// beside the `transparent` keyword
const OKLCH_LITERAL_MATCHER = new RegExp(
	String.raw`^oklch\(\s*(${CSS_NUMBER_PATTERN})\s+(${CSS_NUMBER_PATTERN})\s+(${CSS_NUMBER_PATTERN})\s*(?:\/\s*(${CSS_NUMBER_PATTERN})(%?)\s*)?\)$`,
	'iu'
);
const HEX_LITERAL_MATCHER = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/iu;

// a hex color's channels and alpha in [0, 1], the short forms' digits doubled
const parse_hex_color = (digits: string): GateColor => {
	const pairs = digits.length <= 4 ? [...digits].map((d) => d + d) : digits.match(/../gu)!;
	const [r, g, b, a] = pairs.map((pair) => Number.parseInt(pair, 16) / 255);
	return { rgb: [r!, g!, b!], alpha: a ?? 1 };
};

// parses an authored color literal - an `oklch()` with its lightness, chroma,
// and alpha clamped the way the browser clamps it, a hex color, which can't
// leave sRGB, or `transparent` - or `null` for every other form
const parse_color_literal = (value: string): GateColor | null => {
	const hex = HEX_LITERAL_MATCHER.exec(value);
	if (hex) return parse_hex_color(hex[1]!);
	if (value.toLowerCase() === 'transparent') return { rgb: [0, 0, 0], alpha: 0 };
	const m = OKLCH_LITERAL_MATCHER.exec(value);
	if (!m) return null;
	const alpha = m[4] === undefined ? 1 : Number(m[4]) / (m[5] ? 100 : 1);
	return {
		rgb: oklch_to_srgb(clamp_oklch([Number(m[1]), Number(m[2]), Number(m[3])])),
		alpha: clamp(alpha, 0, 1)
	};
};

const REASON_COLOR_FORM =
	'authored color is not an oklch(L C H) numeric literal, a hex color, transparent, or an exact var() reference, so the gates reading it are skipped';
const REASON_COLOR_REFERENCE =
	'authored color references a variable the gates cannot evaluate, so the gates reading it are skipped';
const REASON_COLOR_ALPHA =
	'authored color is translucent where the gates read an opaque color, so they are skipped';

const REASON_INK_AUTHORED =
	'authored overlay color is not one the gates evaluate, so the tone text gates on it are skipped';

// the names of the color variables the gates can evaluate, beyond the aliases
const PALETTE_STOP_MATCHER = new RegExp(
	`^palette_(${palette_variants.join('|')})_(${STOPS_PATTERN})$`,
	'u'
);
const INTENT_STOP_MATCHER = new RegExp(`^(${intent_variants.join('|')})_(${STOPS_PATTERN})$`, 'u');
const NEUTRAL_STOP_MATCHER = new RegExp(`^(shade|text)_(${STOPS_PATTERN})$`, 'u');
const BORDER_COLOR_STOP_MATCHER = new RegExp(`^border_color_(${STOPS_PATTERN})$`, 'u');
const EXTREME_MATCHER = /^(?:shade|text)_(min|max)$/u;
const OVERLAY_MATCHER = new RegExp(`^(ink|paper|darken|lighten)_(${STOPS_PATTERN})$`, 'u');

// the control border role, whose default is the one derived role: a mix of
// two shade stops by the effective contrast (`render_border_color_css`)
// rather than a plain alias
const BORDER_ROLE = 'border_color';
const BORDER_ROLE_DEFAULT = render_border_color_css();

// the aliases the declared defaults carry - a variable whose default is
// exactly `var(--x)`, like the roles `text_color` → `text_80` and
// `link_color_selected` → `text_color`. Read from the declarations, so what a
// role falls back to can't drift from what ships
const ALIAS_DEFAULTS: Map<string, string> = new Map(
	default_variables.flatMap((v): Array<[string, string]> => {
		const m = v.base !== undefined && v.dark === undefined ? VAR_MATCHER.exec(v.base) : null;
		return m ? [[v.name, m[1]!]] : [];
	})
);

// the text selection's fill, whose default is the accent's ramp color at its
// scheme's stop and alpha (`SELECTION_COLOR`)
const SELECTION_ROLE = 'selection_color';
const SELECTION_DEFAULTS: Readonly<Record<ColorScheme, string>> = {
	light: render_selection_color_css('light'),
	dark: render_selection_color_css('dark')
};

// tells the declared variables that hold a color from the ones that don't,
// like `hue_a` and `space_md`, by the default at the end of their aliases
const DECLARED_COLOR_MATCHER = /^(?:#|oklch\(|color-mix\(|transparent$)/u;
const declared_by_name: ReadonlyMap<string, StyleVariable> = new Map(
	default_variables.map((v) => [v.name, v])
);
const declares_color = (name: string): boolean => {
	const value = declared_by_name.get(name)?.base ?? '';
	const alias = VAR_MATCHER.exec(value);
	return alias ? declares_color(alias[1]!) : DECLARED_COLOR_MATCHER.test(value);
};

// matches an undeclared variable's value that can't be a color: a number, a
// dimension, or a `calc()`
const NUMERIC_VALUE_MATCHER = /^(?:[+-]?\.?\d|calc\()/iu;

// matches a pairing's ground that is a shade stop, whose subject adds the prefix
const STOP_MATCHER = new RegExp(`^(?:${STOPS_PATTERN})$`, 'u');

// the neutral button's fills, named as a subject reads them
const NEUTRAL_BUTTON_FILLS = {
	'button fill': BUTTON_FILL_ALPHAS.rest,
	'hover button fill': BUTTON_FILL_ALPHAS.hover,
	'active button fill': BUTTON_FILL_ALPHAS.active
} as const;
type NeutralButtonFill = keyof typeof NEUTRAL_BUTTON_FILLS;
const is_neutral_button_fill = (ground: PairingGround): ground is NeutralButtonFill =>
	ground in NEUTRAL_BUTTON_FILLS;

/**
 * What a pairing's color sits on: a shade stop, a fill variable, gated only
 * when the theme authors it, the text selection's color, or a fill of the
 * neutral button. A translucent one is composited over `shade_00`.
 */
type PairingGround =
	NumericScaleVariant | 'panel_fill' | 'input_fill' | typeof SELECTION_ROLE | NeutralButtonFill;

/**
 * A contrast gate over one painted color and the grounds it sits on.
 * `color` names what `style.css` paints: a role variable (`text_color`),
 * which the gate follows through whatever the theme points it at, or a stop
 * painted directly (`text_00`).
 */
interface PairingGate {
	color: string;
	/** Whether the color is a hovered button's label, mixed toward `shade_max`. */
	hovered?: boolean;
	/** How the subject reads: `<color> on|vs|over <ground>`. */
	relation: 'on' | 'vs' | 'over';
	grounds: ReadonlyArray<PairingGround>;
	threshold: number;
	/**
	 * The threshold in place of `threshold` at an effective contrast of
	 * `HIGH_CONTRAST` or more.
	 */
	high_contrast_threshold?: number;
	/**
	 * The grounds in place of `grounds` at an effective contrast of
	 * `HIGH_CONTRAST` or more - a pairing the design holds only once contrast
	 * is asked for.
	 */
	high_contrast_grounds?: ReadonlyArray<PairingGround>;
	/**
	 * The role's default pairing is another gate's entry, so it gets its own
	 * only when the theme authors it.
	 */
	when_authored?: boolean;
	/**
	 * `style.css` also paints the role's default stop directly, so that stop
	 * stays gated when the theme repoints the role.
	 */
	default_painted?: boolean;
}

// the single-color pairings, in report order. A role is gated here and
// nowhere else: its default comes from `ALIAS_DEFAULTS` - except the control
// border's, a contrast-driven mix of two shade stops that `gate_theme`
// derives - and `gate_theme` measures whatever the theme points it at
const PAIRING_GATES: ReadonlyArray<PairingGate> = [
	// body text on the page, the first raised surfaces, and an authored fill
	{
		color: 'text_color',
		relation: 'on',
		grounds: ['00', '05', '10', 'panel_fill', 'input_fill'],
		threshold: GATE_BODY_TEXT
	},
	// body text while it's selected, gated at the default too, since the accent
	// and neutral knobs move it
	{
		color: 'text_color',
		relation: 'on',
		grounds: [SELECTION_ROLE],
		threshold: GATE_TEXT_SELECTION
	},
	// muted text on an authored panel; `gate_theme` covers its other surfaces
	{
		color: 'text_50',
		relation: 'on',
		grounds: ['panel_fill'],
		threshold: GATE_MUTED_TEXT,
		high_contrast_threshold: GATE_MUTED_TEXT_HIGH_CONTRAST
	},
	// the neutral button's label at rest (and focused) and pressed by keyboard,
	// then hovered and pressed by mouse
	{
		color: 'text_70',
		relation: 'on',
		grounds: ['button fill', 'active button fill'],
		threshold: GATE_TONE_TEXT
	},
	{
		color: 'text_70',
		hovered: true,
		relation: 'on',
		grounds: ['hover button fill', 'active button fill'],
		threshold: GATE_TONE_TEXT
	},
	// selected-control inverse text on the neutral selected fill
	{ color: 'text_00', relation: 'on', grounds: ['70'], threshold: GATE_SELECTED_TEXT },
	{ color: 'text_disabled', relation: 'on', grounds: ['00'], threshold: GATE_DISABLED_TEXT },
	{
		color: BORDER_ROLE,
		relation: 'vs',
		grounds: ['00'],
		threshold: GATE_BORDER,
		high_contrast_threshold: GATE_BORDER_HIGH_CONTRAST,
		// a control on the first raised surface holds the floor too, once
		// contrast is asked for - at no contrast the soft default sits just
		// above `GATE_BORDER` there, so the pairing isn't held then
		high_contrast_grounds: ['00', '10']
	},
	// the `hr` divider, the one translucent default
	{ color: 'border_color_30', relation: 'over', grounds: ['00'], threshold: GATE_BORDER_DIVIDER },
	// `label.selected` paints the link's default stop itself
	{
		color: 'link_color',
		relation: 'on',
		grounds: ['00'],
		threshold: GATE_LINK,
		default_painted: true
	},
	// a selected link reads as body text by default, which the first gate covers
	{
		color: 'link_color_selected',
		relation: 'on',
		grounds: ['00'],
		threshold: GATE_LINK,
		when_authored: true
	},
	// the focus ring is the accent at stop 50 by default, which the fill gate covers
	{
		color: 'outline_color',
		relation: 'vs',
		grounds: ['00'],
		threshold: GATE_UI,
		when_authored: true
	}
];

/**
 * The role variables the contrast gates follow - each aliases a color stop or
 * another role by default (`text_color` is `var(--text_80)`), except the
 * control border, which mixes two shade stops by the effective contrast - and
 * `gate_theme` measures whatever a theme points it at instead of the
 * default it left.
 */
export const theme_gate_role_names: ReadonlyArray<string> = [
	...new Set(PAIRING_GATES.map((gate) => gate.color))
].filter((name) => name === BORDER_ROLE || ALIAS_DEFAULTS.has(name));

// equality slack for resolved hue angles and chroma multipliers
const NUMERIC_EPSILON = 1e-9;

const NO_VISITS: ReadonlySet<string> = new Set();

/**
 * Runs the gamut, monotonicity, and contrast gates against a theme, resolving
 * its authored CSS back to numbers through the resolution core. Report-only:
 * failures land in `entries` (with `pass: false`) and, ordered worst first,
 * in `failures`; inputs that can't be evaluated, or that leave nothing finite
 * to measure, land in `unchecked`; `passed` says every entry passes and
 * `complete` that nothing is unchecked. A single-scheme theme reports its
 * stanced scheme alone unless a `dark` slot splits the two, as
 * `ThemeGateReport` describes. Never throws.
 *
 * Every color a gate reads is looked up by its variable name, so a theme that
 * authors one directly - a stop (`palette_a_50`, `shade_00`, `text_max`,
 * `border_color_30`), an overlay (`ink_10`), or a role (`text_color`,
 * `link_color`, `border_color`, `panel_fill`, `selection_color`) - is
 * measured at the authored color when it is an `oklch(L C H)` numeric
 * literal, a hex color, `transparent`, or an exact `var()` reference, and
 * recorded in `unchecked` otherwise. A reference is followed to another color
 * the gates evaluate, or to a variable they have no formula for that the theme
 * authors (a build's own brand color), read the same way, so an unreadable
 * value is recorded once, under the variable that holds it.
 * A reference to a variable that holds no color, like a hue, is recorded
 * under the variable that makes it.
 * An authored color a gate depends on never passes unread, and one no gate
 * reads stays out of the report.
 *
 * A contrast subject names what was measured: the default stop while a role
 * is at its default (`text_80 on shade_00`), the role once the theme authors
 * it (`text_color on shade_00`).
 *
 * An intent stop that renders the same color as a palette letter's (the
 * default for every intent) folds into that letter's gamut entry rather than
 * duplicating it, so reports for letter-bound themes list fewer subjects than
 * the full letters × intents grid.
 *
 * @param theme - the theme to check
 */
export const gate_theme = (theme: Theme): ThemeGateReport => {
	const resolver = new ThemeResolver(theme);
	const stance = to_theme_stance(theme.scheme);
	const entries: Array<ThemeGateEntry> = [];
	// each scheme's unchecked inputs, once each
	const unchecked_by_scheme: Record<ColorScheme, Map<string, ThemeUncheckedEntry>> = {
		light: new Map(),
		dark: new Map()
	};

	const record = (r: ThemeUncheckedEntry, scheme: ColorScheme): null => {
		const { variable, value, reason } = r;
		const key = `${variable}|${value}|${reason}`;
		if (!unchecked_by_scheme[scheme].has(key)) {
			unchecked_by_scheme[scheme].set(key, { variable, value, reason });
		}
		return null;
	};

	const num = (name: string, scheme: ColorScheme): number | null => {
		const r = resolver.resolve(name, scheme);
		return r.ok ? r.value : record(r, scheme);
	};

	// the scheme whose slot of a scheme-adaptive default renders: a stance
	// mirrors its own into both, unless the theme sets the name
	const default_slot = (name: string, scheme: ColorScheme): ColorScheme =>
		resolver.pinned(name) ? scheme : (stance ?? scheme);

	// a color derived from the resolved knobs, recorded under the knob at fault
	// when its channels overflow
	const derived_color = (
		scheme: ColorScheme,
		derive: (read: ReadNumber) => RgbUnit | null
	): RgbUnit | null => {
		const rgb = derive((name) => num(name, scheme));
		if (!rgb || rgb_is_finite(rgb)) return rgb;
		return record(
			resolver.not_finite(scheme, (probe) => {
				const probed = derive((name) => {
					const r: Resolved = probe.resolve(name, scheme);
					return r.ok ? r.value : null;
				});
				return probed !== null && rgb_is_finite(probed);
			}),
			scheme
		);
	};

	// the theme's own value for a color variable, evaluated: `undefined` when
	// it authors none for the slot, `null` (recorded) when the value isn't a
	// form the gates evaluate. Every gate color comes through here by name,
	// which is what makes the set of authored colors the report answers for
	// exactly the gates' own inputs
	const authored_color = (
		name: string,
		scheme: ColorScheme,
		visited: ReadonlySet<string>,
		reason_form = REASON_COLOR_FORM,
		reason_reference = REASON_COLOR_REFERENCE
	): GateColor | null | undefined => {
		const authored = resolver.authored(name, scheme);
		if (authored === undefined) return undefined;
		const value = authored.trim();
		const literal = parse_color_literal(value);
		if (literal) {
			return rgb_is_finite(literal.rgb)
				? literal
				: record({ variable: name, value, reason: REASON_NOT_FINITE }, scheme);
		}
		const reference = VAR_MATCHER.exec(value);
		if (!reference) return record({ variable: name, value, reason: reason_form }, scheme);
		const color = color_of(reference[1]!, scheme, new Set(visited).add(name));
		return color === undefined
			? record({ variable: name, value, reason: reason_reference }, scheme)
			: color;
	};

	// an opaque color variable: the theme's authored color when it has one,
	// else the value derived from the resolved knobs
	const opaque_color = (
		name: string,
		scheme: ColorScheme,
		derive: (read: ReadNumber) => RgbUnit | null,
		visited: ReadonlySet<string> = NO_VISITS
	): RgbUnit | null => {
		const authored = authored_color(name, scheme, visited);
		if (authored === undefined) return derived_color(scheme, derive);
		if (authored === null) return null;
		if (authored.alpha < 1) {
			const value = resolver.authored(name, scheme)!.trim();
			return record({ variable: name, value, reason: REASON_COLOR_ALPHA }, scheme);
		}
		return authored.rgb;
	};

	// a palette letter's resolved slot, or null when an input doesn't resolve
	const letter_slot = (letter: PaletteVariant, scheme: ColorScheme): GateSlot | null => {
		const hue_name = `hue_${letter}`;
		const multiplier_name = `palette_${letter}_chroma_scale`;
		const hue = num(hue_name, scheme);
		const multiplier = num(multiplier_name, scheme);
		return hue === null || multiplier === null
			? null
			: { name: `palette_${letter}`, hue_name, multiplier_name, hue, multiplier };
	};

	// an intent's resolved slot, which reads a hue alone
	const intent_slot = (intent: IntentVariant, scheme: ColorScheme): GateSlot | null => {
		const hue_name = `hue_${intent}`;
		const hue = num(hue_name, scheme);
		return hue === null
			? null
			: { name: intent, hue_name, multiplier_name: null, hue, multiplier: 1 };
	};

	// derives a slot's ramp color at a stop from the resolved knobs
	const derive_slot_color =
		(slot: GateSlot, stop: NumericScaleVariant) =>
		(read: ReadNumber): RgbUnit | null => {
			const lightness = read(to_lightness_stop_name('palette', stop));
			const chroma_stop = read(to_palette_chroma_name(stop));
			const chroma_scale = read('chroma_scale');
			const hue = read(slot.hue_name);
			const multiplier = slot.multiplier_name === null ? 1 : read(slot.multiplier_name);
			if (
				lightness === null ||
				chroma_stop === null ||
				chroma_scale === null ||
				hue === null ||
				multiplier === null
			) {
				return null;
			}
			return oklch_to_srgb(ramp_color_oklch(lightness, chroma_stop, hue, chroma_scale, multiplier));
		};

	// a palette letter's or intent's color at a stop (`palette_a_50`,
	// `accent_60`), derived from its slot
	const slot_color = (
		slot: GateSlot,
		stop: NumericScaleVariant,
		scheme: ColorScheme,
		visited?: ReadonlySet<string>
	): RgbUnit | null =>
		opaque_color(`${slot.name}_${stop}`, scheme, derive_slot_color(slot, stop), visited);

	// a neutral (shade/text) ramp color at a stop
	const neutral_color = (
		family: 'shade' | 'text',
		stop: NumericScaleVariant,
		scheme: ColorScheme,
		visited?: ReadonlySet<string>
	): RgbUnit | null =>
		opaque_color(
			`${family}_${stop}`,
			scheme,
			(read) => {
				const lightness = read(to_lightness_stop_name(family, stop));
				const neutral_c = read('neutral_chroma');
				const shape = read(to_chroma_shape_name(stop));
				const neutral_hue = read('hue_neutral');
				// the near-ground shade stops carry their share of the ground's own
				// tint, held to sRGB at the ground's lightness
				const ground_weight = neutral_ground_chroma_weight(family, stop);
				const ground_c = ground_weight === 0 ? 0 : read(SHADE_GROUND_CHROMA_NAME);
				if (
					lightness === null ||
					neutral_c === null ||
					shape === null ||
					neutral_hue === null ||
					ground_c === null
				) {
					return null;
				}
				return oklch_to_srgb(
					neutral_color_oklch(lightness, neutral_c, shape, neutral_hue, ground_c * ground_weight)
				);
			},
			visited
		);

	const opaque = (rgb: RgbUnit | null): GateColor | null => rgb && { rgb, alpha: 1 };

	// evaluates a color variable by name - a stop, an untinted extreme, an
	// overlay, an alias followed through to what it points at, or any other
	// variable the theme authors, read as written. `undefined` when the name
	// is none of those
	const color_of = (
		name: string,
		scheme: ColorScheme,
		visited: ReadonlySet<string> = NO_VISITS
	): GateColor | null | undefined => {
		if (visited.has(name)) {
			return record(
				{ variable: name, value: `var(--${name})`, reason: 'cyclic var() reference' },
				scheme
			);
		}
		const letter_match = PALETTE_STOP_MATCHER.exec(name);
		const slot_match = letter_match ?? INTENT_STOP_MATCHER.exec(name);
		if (slot_match) {
			const slot = letter_match
				? letter_slot(slot_match[1] as PaletteVariant, scheme)
				: intent_slot(slot_match[1] as IntentVariant, scheme);
			if (!slot) return null;
			const stop = slot_match[2] as NumericScaleVariant;
			return opaque(slot_color(slot, stop, scheme, visited));
		}
		const neutral_match = NEUTRAL_STOP_MATCHER.exec(name);
		if (neutral_match) {
			const family = neutral_match[1] as 'shade' | 'text';
			const stop = neutral_match[2] as NumericScaleVariant;
			return opaque(neutral_color(family, stop, scheme, visited));
		}
		const extreme_match = EXTREME_MATCHER.exec(name);
		if (extreme_match) {
			// `max` is the far end from the ground - black in light
			const black = (extreme_match[1] === 'max') === (default_slot(name, scheme) === 'light');
			return opaque(opaque_color(name, scheme, () => (black ? [0, 0, 0] : [1, 1, 1]), visited));
		}
		const border_match = BORDER_COLOR_STOP_MATCHER.exec(name);
		if (border_match) {
			const authored = authored_color(name, scheme, visited);
			if (authored !== undefined) return authored;
			const rgb = derived_color(scheme, (read) => {
				const border_l = read('border_color_lightness');
				const border_c = read('border_color_chroma');
				const border_h = read('hue_neutral');
				if (border_l === null || border_c === null || border_h === null) return null;
				return oklch_to_srgb(clamp_oklch([border_l, border_c, border_h]));
			});
			// the alpha is baked into the stop's rendered CSS, so it takes the
			// slot that renders
			const stop = border_match[1] as NumericScaleVariant;
			const alpha = BORDER_COLOR_ALPHAS[default_slot(name, scheme)][stop] / 100;
			return rgb && { rgb, alpha };
		}
		if (name === BORDER_ROLE) {
			// the derived default, or the theme's own value written the same way
			const value = resolver.authored(name, scheme)?.trim();
			if (value !== undefined && value !== BORDER_ROLE_DEFAULT) {
				return authored_color(name, scheme, visited);
			}
			const next = new Set(visited).add(name);
			const rest = color_of(`shade_${BORDER_CONTRAST_STOPS.rest}`, scheme, next);
			const reach = color_of(`shade_${BORDER_CONTRAST_STOPS.reach}`, scheme, next);
			const c = num(CONTRAST_NAME, scheme);
			if (!rest || !reach || c === null) return null;
			return { rgb: mix_oklab(rest.rgb, 1 - border_contrast_share(c), reach.rgb), alpha: 1 };
		}
		if (name === SELECTION_ROLE) {
			// the derived default, or the theme's own value written as either
			// scheme's. It reads the ramp rather than the accent's stops, so a
			// stop the theme authors doesn't reach it
			const value = resolver.authored(name, scheme)?.trim();
			const slot =
				value === undefined
					? default_slot(name, scheme)
					: color_scheme_variants.find((s) => value === SELECTION_DEFAULTS[s]);
			if (slot === undefined) return authored_color(name, scheme, visited);
			const accent = intent_slot('accent', scheme);
			if (!accent) return null;
			const { stop, alpha } = SELECTION_COLOR[slot];
			const rgb = derived_color(scheme, derive_slot_color(accent, stop));
			return rgb && { rgb, alpha: alpha / 100 };
		}
		const overlay_match = OVERLAY_MATCHER.exec(name);
		if (overlay_match) {
			const family = overlay_match[1];
			// the tone text gates read the ink overlays, and only a role reads a
			// paper one, so it takes the reasons any other color does
			const reason = family === 'paper' ? undefined : REASON_INK_AUTHORED;
			const authored = authored_color(name, scheme, visited, reason, reason);
			if (authored !== undefined) return authored;
			const stop = overlay_match[2] as NumericScaleVariant;
			if (family === 'ink' || family === 'paper') {
				// `ink_NN` washes toward the text color, `darken_NN` in light and
				// `lighten_NN` in dark, and `paper_NN` toward the ground, the reverse
				const light = default_slot(name, scheme) === 'light';
				const toward = light === (family === 'ink') ? 'darken' : 'lighten';
				return color_of(`${toward}_${stop}`, scheme, new Set(visited).add(name));
			}
			return {
				rgb: family === 'darken' ? [0, 0, 0] : [1, 1, 1],
				alpha: overlay_alpha(stop)
			};
		}
		// a variable that holds no color is the referring variable's mistake
		const holds_color = declared_by_name.has(name)
			? declares_color(name)
			: !NUMERIC_VALUE_MATCHER.test(resolver.authored(name, scheme)?.trim() ?? '');
		if (!holds_color) return undefined;
		const alias = ALIAS_DEFAULTS.get(name);
		if (alias !== undefined) {
			const authored = authored_color(name, scheme, visited);
			if (authored !== undefined) return authored;
			return color_of(alias, scheme, new Set(visited).add(name));
		}
		// a variable the gates have no formula for - one a role points at, like
		// a build's own brand color - is read as the theme authors it
		return authored_color(name, scheme, visited);
	};

	// an `ink_NN` overlay, the wash the surfaces under text are painted with
	const ink_color = (stop: NumericScaleVariant, scheme: ColorScheme): GateColor | null =>
		color_of(`ink_${stop}`, scheme) ?? null;

	const contrast = (a: RgbUnit, b: RgbUnit): number =>
		wcag_contrast_ratio(clamp_rgb(a), clamp_rgb(b));

	const push_gamut = (subject: string, color: RgbUnit, scheme: ColorScheme): void => {
		const value = gamut_excess(color);
		entries.push({
			gate: 'gamut',
			scheme,
			subject,
			value,
			threshold: GATE_GAMUT_TOLERANCE,
			pass: value <= GATE_GAMUT_TOLERANCE
		});
	};

	const push_contrast = (
		subject: string,
		value: number,
		threshold: number,
		scheme: ColorScheme
	): void => {
		entries.push({ gate: 'contrast', scheme, subject, value, threshold, pass: value >= threshold });
	};

	const push_monotonicity = (family: RampFamily, scheme: ColorScheme): void => {
		const lightnesses: Array<number> = [];
		for (const stop of numeric_scale_variants) {
			const l = num(to_lightness_stop_name(family, stop), scheme);
			if (l === null) return; // input unchecked; skip this family+scheme
			// clamped as the browser clamps `oklch()`, so overshot stops that
			// render the same lightness read as a flat step
			lightnesses.push(Math.min(Math.max(l, 0), 1));
		}
		const direction = Math.sign(lightnesses[lightnesses.length - 1]! - lightnesses[0]!);
		let min_step = Infinity;
		for (let i = 1; i < lightnesses.length; i++) {
			min_step = Math.min(min_step, (lightnesses[i]! - lightnesses[i - 1]!) * direction);
		}
		// direction 0 (degenerate ramp) yields min_step 0 and fails, as it should
		const value = direction === 0 ? 0 : min_step;
		entries.push({
			gate: 'monotonicity',
			scheme,
			subject: `${family}_lightness`,
			value,
			threshold: 0,
			pass: value > 0
		});
	};

	for (const scheme of color_scheme_variants) {
		const authored = (name: string): boolean => resolver.authored(name, scheme) !== undefined;
		// a contrast the gates can't resolve leaves the lower floors in place,
		// and the resolver records it
		const high_contrast = (num(CONTRAST_NAME, scheme) ?? 0) >= HIGH_CONTRAST;

		// what a subject calls a painted color: the role once the theme authors
		// it, the stop it defaults to until then
		const label_of = (name: string): string => {
			const alias = ALIAS_DEFAULTS.get(name);
			return alias === undefined || authored(name) ? name : label_of(alias);
		};

		// a pairing's ground as opaque sRGB, `null` for one that doesn't resolve
		// or a fill variable the theme doesn't author
		const ground_of = (ground: PairingGround): RgbUnit | null => {
			let fill: GateColor | null;
			if (ground === 'panel_fill' || ground === 'input_fill') {
				fill = authored(ground) ? (color_of(ground, scheme) ?? null) : null;
			} else if (ground === SELECTION_ROLE) {
				fill = color_of(ground, scheme) ?? null;
			} else if (is_neutral_button_fill(ground)) {
				const rgb = neutral_color('shade', NEUTRAL_BUTTON_FILL_STOP, scheme);
				fill = rgb && { rgb, alpha: NEUTRAL_BUTTON_FILLS[ground] };
			} else {
				fill = opaque(neutral_color('shade', ground, scheme));
			}
			if (!fill) return null;
			if (fill.alpha === 1) return clamp_rgb(fill.rgb);
			const page = neutral_color('shade', '00', scheme);
			return page && composite_over(clamp_rgb(fill.rgb), fill.alpha, clamp_rgb(page));
		};

		// one painted color against each of a gate's grounds, a translucent
		// color composited over the ground first
		const push_pairing = (gate: PairingGate, name: string): void => {
			const color = color_of(name, scheme);
			const shade_max = gate.hovered ? color_of('shade_max', scheme) : null;
			const threshold =
				gate.high_contrast_threshold !== undefined && high_contrast
					? gate.high_contrast_threshold
					: gate.threshold;
			const grounds =
				gate.high_contrast_grounds !== undefined && high_contrast
					? gate.high_contrast_grounds
					: gate.grounds;
			for (const ground of grounds) {
				const ground_rgb = ground_of(ground);
				if (!color || !ground_rgb || (gate.hovered && !shade_max)) continue;
				const color_rgb = shade_max
					? mix_oklab(clamp_rgb(color.rgb), BUTTON_HOVER_LABEL_WEIGHT, clamp_rgb(shade_max.rgb))
					: clamp_rgb(color.rgb);
				const ratio = wcag_contrast_ratio(
					color.alpha < 1 ? composite_over(color_rgb, color.alpha, ground_rgb) : color_rgb,
					ground_rgb
				);
				const label = `${label_of(name)}${gate.hovered ? ' hovered' : ''}`;
				const ground_label = STOP_MATCHER.test(ground) ? `shade_${ground}` : ground;
				push_contrast(`${label} ${gate.relation} ${ground_label}`, ratio, threshold, scheme);
			}
		};

		// gamut: palette letters × stops
		const letter_slots: Array<GateSlot> = [];
		for (const letter of palette_variants) {
			const slot = letter_slot(letter, scheme);
			if (!slot) continue;
			letter_slots.push(slot);
			for (const stop of numeric_scale_variants) {
				const color = slot_color(slot, stop, scheme);
				if (color) push_gamut(`${slot.name}_${stop}`, color, scheme);
			}
		}
		// gamut: each intent stop that renders differently from every letter's -
		// it folds into a letter's entry only when hue AND multiplier match and
		// neither stop is authored as its own color
		const intent_slots: Array<GateSlot> = [];
		for (const intent of intent_variants) {
			const slot = intent_slot(intent, scheme);
			if (!slot) continue;
			intent_slots.push(slot);
			const matches = letter_slots.filter(
				(l) =>
					Math.abs(l.hue - slot.hue) < NUMERIC_EPSILON &&
					Math.abs(l.multiplier - slot.multiplier) < NUMERIC_EPSILON
			);
			for (const stop of numeric_scale_variants) {
				if (!authored(`${intent}_${stop}`) && matches.some((l) => !authored(`${l.name}_${stop}`))) {
					continue;
				}
				const color = slot_color(slot, stop, scheme);
				if (color) push_gamut(`${intent}_${stop}`, color, scheme);
			}
		}
		// gamut: the neutral (shade/text) scales
		for (const family of ['shade', 'text'] as const) {
			for (const stop of numeric_scale_variants) {
				const color = neutral_color(family, stop, scheme);
				if (color) push_gamut(`${family}_${stop}`, color, scheme);
			}
		}

		// monotonicity: each lightness family
		for (const family of ['palette', 'shade', 'text'] as const) {
			push_monotonicity(family, scheme);
		}

		// contrast: the single-color pairings - body text, on the text selection
		// too, selected-control and disabled text, the neutral button's label,
		// borders, links, and the focus ring
		for (const gate of PAIRING_GATES) {
			const role_authored = authored(gate.color);
			if (gate.when_authored && !role_authored) continue;
			push_pairing(gate, gate.color);
			const alias = ALIAS_DEFAULTS.get(gate.color);
			if (gate.default_painted && role_authored && alias !== undefined) {
				push_pairing(gate, alias);
			}
		}

		// contrast: UI affordances - every letter and intent at stop 50, the
		// fill stop 60 selected buttons use, and each as label text: the
		// `.palette_X` and `.intent_X` classes paint the same stops
		const shade_00 = neutral_color('shade', '00', scheme);
		const text_00 = neutral_color('text', '00', scheme);
		const text_max = color_of('text_max', scheme)?.rgb ?? null;
		const shade_max = color_of('shade_max', scheme)?.rgb ?? null;
		// the surfaces `style.css` paints under text beyond the page: `code`'s
		// `ink_05`, the `ink_10` of asides, the default `--panel_fill`, and
		// hovered rows and summaries, and `shade_10`, then for colored text
		// `ink_10` over the ones it nests in
		const surfaces: Array<[surface: string, ground: RgbUnit]> = [];
		const nested_surfaces: Array<[surface: string, ground: RgbUnit]> = [];
		const push_surface = (
			to: Array<[surface: string, ground: RgbUnit]>,
			stop: NumericScaleVariant,
			under: string,
			ground: RgbUnit | null
		): RgbUnit | null => {
			const ink = ground && ink_color(stop, scheme);
			if (!ink) return null;
			const rgb = composite_over(clamp_rgb(ink.rgb), ink.alpha, clamp_rgb(ground));
			to.push([`ink_${stop} over ${under}`, rgb]);
			return rgb;
		};
		const shade_10 = neutral_color('shade', '10', scheme);
		push_surface(surfaces, '05', 'shade_00', shade_00);
		const panel = push_surface(surfaces, '10', 'shade_00', shade_00);
		if (shade_10) surfaces.push(['shade_10', shade_10]);
		push_surface(nested_surfaces, '10', 'ink_10', panel);
		push_surface(nested_surfaces, '10', 'shade_10', shade_10);
		const muted = neutral_color('text', '50', scheme);
		if (muted && shade_00) {
			for (const [surface, ground] of [['shade_00', shade_00] as const, ...surfaces]) {
				push_contrast(
					`text_50 on ${surface}`,
					contrast(muted, ground),
					high_contrast ? GATE_MUTED_TEXT_HIGH_CONTRAST : GATE_MUTED_TEXT,
					scheme
				);
			}
		}
		if (shade_00) {
			for (const slot of [...letter_slots, ...intent_slots]) {
				const label = slot.name;
				const fill = slot_color(slot, '50', scheme);
				if (fill) {
					const ui = contrast(fill, shade_00);
					push_contrast(`${label}_50 vs shade_00`, ui, GATE_UI, scheme);
					if (text_max) {
						const on_fill = contrast(text_max, fill);
						push_contrast(`text_max on ${label}_50`, on_fill, GATE_FILL_TEXT, scheme);
					}
				}
				const stop_60 = slot_color(slot, '60', scheme);
				if (!stop_60) continue;
				if (text_00) {
					const selected = contrast(text_00, stop_60);
					push_contrast(`text_00 on ${label}_60`, selected, GATE_SELECTED_TEXT, scheme);
				}
				// the colored label on the page itself (colored text, and an
				// intent's text on any element) and on the chip's stop-10 tint
				// the link gate measures `accent_60 on shade_00` already (the link
				// role's default stop, painted even when a theme authors the role),
				// so the accent intent's text is gated there, at `GATE_LINK`
				const on_page_subject = `${label}_60 on shade_00`;
				const measured = entries.some(
					(e) => e.gate === 'contrast' && e.scheme === scheme && e.subject === on_page_subject
				);
				if (!measured) {
					push_contrast(on_page_subject, contrast(stop_60, shade_00), GATE_TONE_TEXT, scheme);
				}
				const tint = slot_color(slot, '10', scheme);
				if (tint) {
					const on_tint = contrast(stop_60, tint);
					push_contrast(`${label}_60 on ${label}_10`, on_tint, GATE_TONE_TEXT, scheme);
				}
				// the colored text on the surfaces the base styles paint under it
				for (const [surface, ground] of surfaces) {
					push_contrast(
						`${label}_60 on ${surface}`,
						contrast(stop_60, ground),
						high_contrast ? GATE_TONE_TEXT_HIGH_CONTRAST : GATE_TONE_TEXT,
						scheme
					);
				}
				for (const [surface, ground] of nested_surfaces) {
					const ratio = contrast(stop_60, ground);
					push_contrast(`${label}_60 on ${surface}`, ratio, GATE_TONE_TEXT, scheme);
				}
				// and on a panel fill the theme authors, held as on the surfaces above
				push_pairing(
					{
						color: `${label}_60`,
						relation: 'on',
						grounds: ['panel_fill'],
						threshold: GATE_TONE_TEXT,
						high_contrast_threshold: GATE_TONE_TEXT_HIGH_CONTRAST
					},
					`${label}_60`
				);
				// the button label on its fills - faint tints of the
				// fill stop over the page - at rest (focus keeps the rest fill),
				// hovered (with the hovered label), and pressed by mouse (hovered
				// too) and by keyboard (not hovered, so the plain label)
				const label_color = slot_color(slot, TONE_BUTTON_LABEL_STOP, scheme);
				const fill_color = slot_color(slot, TONE_BUTTON_FILL_STOP, scheme);
				if (!label_color || !fill_color) continue;
				const button_label = clamp_rgb(label_color);
				const ground = clamp_rgb(shade_00);
				const button_fill = (alpha: number): RgbUnit =>
					composite_over(clamp_rgb(fill_color), alpha, ground);
				const stop = `${label}_${TONE_BUTTON_LABEL_STOP}`;
				const push_button = (subject: string, color: RgbUnit, alpha: number): void => {
					const ratio = wcag_contrast_ratio(color, button_fill(alpha));
					push_contrast(subject, ratio, GATE_TONE_TEXT, scheme);
				};
				push_button(`${stop} on ${label} button fill`, button_label, BUTTON_FILL_ALPHAS.rest);
				push_button(`${stop} on ${label} active fill`, button_label, BUTTON_FILL_ALPHAS.active);
				if (shade_max) {
					const hovered = mix_oklab(button_label, BUTTON_HOVER_LABEL_WEIGHT, clamp_rgb(shade_max));
					const hovered_label = `${stop} hovered`;
					push_button(`${hovered_label} on ${label} hover fill`, hovered, BUTTON_FILL_ALPHAS.hover);
					push_button(
						`${hovered_label} on ${label} active fill`,
						hovered,
						BUTTON_FILL_ALPHAS.active
					);
				}
			}
		}
	}

	// a stance renders one appearance in both schemes, so the other scheme is
	// reported only when a `dark` slot makes it measure differently
	const to_measured = (scheme: ColorScheme): string =>
		JSON.stringify([
			entries.filter((e) => e.scheme === scheme).map((e) => ({ ...e, scheme: null })),
			[...unchecked_by_scheme[scheme].keys()]
		]);
	const schemes: ReadonlyArray<ColorScheme> =
		stance && to_measured('light') === to_measured('dark') ? [stance] : color_scheme_variants;
	const reported = entries.filter((e) => schemes.includes(e.scheme));
	const unchecked = [
		...new Map(schemes.flatMap((scheme) => [...unchecked_by_scheme[scheme]])).values()
	];
	return {
		passed: reported.every((e) => e.pass),
		complete: unchecked.length === 0,
		entries: reported,
		failures: to_gate_failures(reported),
		unchecked
	};
};
