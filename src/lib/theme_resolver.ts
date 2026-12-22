/**
 * The numeric resolution core under `theme_lint.ts` and `theme_gates.ts`:
 * it turns the CSS strings themes author back into numbers so the lint and
 * the gates can run. `create_theme_resolver` exposes it for UI lookups, such
 * as the docs site's theme editor; the rest of the module's exports are the
 * internals the two modules share.
 *
 * Its contract:
 *
 * - Knob-tier defaults come from the numeric-twin constants in `ramps.ts`, not
 *   from parsing `default_variables`; intent and neutral hues default to their
 *   palette-letter binding (`hue_accent` → `hue_a`, `hue_neutral` → `hue_f`,
 *   and so on) so they follow an overridden letter.
 * - Theme-authored values parse as a CSS `<number>` literal, an exact
 *   `var(--x)` reference (recursed through the same effective-value merge,
 *   with a visited-set cycle guard), or a scaled reference
 *   `calc(var(--x) * <number>)`. Anything else is unresolvable and is
 *   recorded with its variable, value, and reason. A derived color is
 *   clamped as the browser clamps the `oklch()` it renders. A value that
 *   gives no finite number (`1e400`, or a curve of `0`, which divides by zero
 *   down the ramp) is recorded too, under the variable the theme sets.
 * - The private ramp intermediates (`_palette_lightness_NN` and its
 *   shade/text twins, `_chroma_shape_NN`, `_palette_chroma_NN`,
 *   `_shade_ground_chroma`, the floor intermediates
 *   `_surface_luminance_raised`/`_nested`, `_text_lightness_bound`, and
 *   `_palette_lightness_bound`, and the contrast intermediates `_contrast`,
 *   `_contrast_ground_end`, `_shade_lightness_00`, `_shade_lightness_curve`,
 *   and `_text_lightness_curve`) always derive through the `ramps.ts`
 *   formulas from the resolved knobs - the `Theme` schema keeps a theme from
 *   setting one, and the resolver ignores one in `variables` as the renderer
 *   drops it. The ground end and the floors take their slot from the theme's stance, or the
 *   requested scheme for a dual-scheme theme - the information its mirrored
 *   slot carries. The OS preference input `_contrast_preference` resolves
 *   to 0: the gates measure the theme, and the preference only ever raises
 *   the effective contrast past it.
 * - The color variables the gates read (the palette, intent, shade, and text
 *   stops, `text_max`, `border_color_30`, `selection_color`, and the `ink_NN`
 *   overlays) derive from those numbers unless the theme authors one
 *   directly. An authored color is measured as written when it is an `oklch(L C H)` literal with
 *   plain numeric components, a hex color, or `transparent` (a translucent
 *   one composites where the gate measures a color over its ground), or an
 *   exact `var()`
 *   reference to another color the gates evaluate or to a variable the theme
 *   authors, read the same way; any other form is recorded in `unchecked`
 *   and its gates are skipped. The gates look every color up by variable
 *   name, so this covers exactly the variables a gate reads and no others.
 * - The gates measure what the default styles paint, so they follow the
 *   roles those styles paint through: `text_color`, `text_disabled`,
 *   `link_color`, `link_color_selected`, `border_color`, and `outline_color`
 *   (`theme_gate_role_names`). Each aliases a stop or another role by
 *   default, read from the shipped declarations - except `border_color`,
 *   whose default mixes two shade stops by the effective contrast
 *   (`render_border_color_css`), which the gates evaluate as derived - and a
 *   theme that repoints one is gated at the color it points to - same rule,
 *   same `unchecked` fallback. One table of
 *   pairing gates names each role beside its grounds and threshold, so the
 *   gate definitions and the following can't drift. The `panel_fill` behind a
 *   panel's text and the `input_fill` behind field text are followed the same
 *   way as grounds, and only once authored. So is the `selection_color` behind
 *   selected body text, at its default too.
 * - Outside the gates: the micro-surface colors no pairing models
 *   (`caret_color`, `scrollbar_thumb_color`, `backdrop_color`), a selected
 *   link and selected muted text, which read lower than body text on the
 *   `selection_color`, a link, a border, and a button on an authored
 *   `panel_fill`, a field's border, glyphs, and placeholder on its
 *   `input_fill`, and a `background_image` painted over the `shade_00` ground.
 *
 * The effective-value merge mirrors the renderer's cascade-layer semantics
 * (`theme.ts` `render_theme_style`): light = `theme.base`; dark =
 * `theme.dark ?? theme.base`, falling back to the numeric-twin default for
 * the scheme. A single-scheme
 * stance (`Theme.scheme`) resolves through the same `compute_scheme_mirror`
 * mirror `resolve_theme_stance` computes, which yields to each name the theme
 * sets. So both schemes resolve the stanced appearance, except where a theme
 * variable carries a `dark` slot: dark renders that, and light the
 * variable's `base`, or the default's own light value when it has none.
 *
 * @internal
 *
 * @module
 */

import { compute_scheme_mirror } from './theme_stance.ts';
import { to_theme_stance } from './theme.ts';
import type { StyleVariable, Theme } from './variable.ts';
import {
	CSS_NUMBER_PATTERN,
	PALETTE_HUES,
	PALETTE_CHROMA_MULTIPLIERS,
	LIGHTNESS_KNOBS,
	PALETTE_CHROMA_KNOBS,
	NEUTRAL_CHROMA,
	SHADE_CHROMA_00,
	SHADE_GROUND_CHROMA_NAME,
	CONTRAST,
	CONTRAST_GROUND_END_NAME,
	CONTRAST_NAME,
	CONTRAST_PREFERENCE_NAME,
	BORDER_COLOR_LIGHTNESS,
	BORDER_CHROMA_MULTIPLIER,
	CONTRAST_FLOORS,
	ramp_lightness,
	floored_ramp_lightness,
	lightness_bound,
	surface_luminance,
	nested_surface_luminance,
	shade_10_chroma,
	ramp_chroma_shape,
	ramp_chroma_at_shape,
	shade_ground_chroma,
	effective_contrast,
	contrast_ground_end,
	contrast_ground_lightness,
	contrast_lightness_curve,
	to_chroma_shape_name,
	to_lightness_curve_name,
	to_lightness_stop_name,
	to_lightness_bound_name,
	to_surface_luminance_name,
	type LightnessRampKnobs,
	type SurfaceInputs,
	type RampFamily
} from './ramps.ts';
import {
	numeric_scale_variants,
	intent_hue_defaults,
	palette_variants,
	type NumericScaleVariant,
	type ColorScheme,
	type PaletteVariant
} from './variable_data.ts';

//
// Resolution core.
//

/**
 * A resolved numeric value, or the offending variable/value/reason on failure.
 *
 * @internal Shared by `theme_lint.ts` and `theme_gates.ts` - not stable API.
 */
export type Resolved =
	{ ok: true; value: number } | { ok: false; variable: string; value: string; reason: string };

// intent and neutral hue names to the palette letter hue each defaults to
// (`hue_accent` to `hue_a`), from `intent_hue_defaults`
const INTENT_HUE_DEFAULT_BINDING: ReadonlyMap<string, string> = new Map(
	Object.entries(intent_hue_defaults).map(([intent, letter]) => [`hue_${intent}`, `hue_${letter}`])
);

/**
 * Why a value that parses but leaves nothing finite to measure is unresolved.
 *
 * @internal Shared by `theme_lint.ts` and `theme_gates.ts` - not stable API.
 */
export const REASON_NOT_FINITE =
	'value gives no finite number to measure, so the gates reading it are skipped';

const CSS_NUMBER_MATCHER = new RegExp(`^${CSS_NUMBER_PATTERN}$`, 'u');

/**
 * Parses text as a CSS `<number>`, or `null` when it isn't one.
 *
 * @internal Shared by `theme_lint.ts` and `theme_gates.ts` - not stable API.
 */
export const parse_css_number = (text: string): number | null =>
	CSS_NUMBER_MATCHER.test(text) ? Number(text) : null;

// matches a palette letter's hue name, capturing the letter
const PALETTE_LETTER_MATCHER = new RegExp(`^hue_(${palette_variants.join('|')})$`, 'u');
const PALETTE_MULTIPLIER_MATCHER = new RegExp(
	`^palette_(${palette_variants.join('|')})_chroma_scale$`,
	'u'
);
const LIGHTNESS_KNOB_MATCHER = /^(palette|shade|text)_lightness_(00|100|curve)$/u;
/**
 * The stop alternation as a pattern source, built from the variant list so a
 * scale change can't strand a matcher.
 *
 * @internal Shared by `theme_lint.ts` and `theme_gates.ts` - not stable API.
 */
export const STOPS_PATTERN = numeric_scale_variants.join('|');
const DERIVED_STOPS_PATTERN = numeric_scale_variants.slice(1, -1).join('|');
// the private ramp intermediates, spelled as `ramps.ts` builds them
const LIGHTNESS_STOP_MATCHER = new RegExp(
	`^_(palette|shade|text)_lightness_(${DERIVED_STOPS_PATTERN})$`,
	'u'
);
const PALETTE_CHROMA_STOP_MATCHER = new RegExp(`^_palette_chroma_(${STOPS_PATTERN})$`, 'u');
const CHROMA_SHAPE_STOP_MATCHER = new RegExp(`^_chroma_shape_(${STOPS_PATTERN})$`, 'u');
/**
 * Matches exactly `var(--x)`, capturing the name - the reference form the
 * resolver follows.
 *
 * @internal Shared by `theme_lint.ts` and `theme_gates.ts` - not stable API.
 */
export const VAR_MATCHER = /^var\(\s*--([a-z][a-z0-9_]*)\s*\)$/u;
/**
 * Matches the scaled-reference form emitted for `border_color_chroma`
 * (`calc(var(--neutral_chroma) * 2.12)`), also useful for authored
 * multipliers, capturing the name and the factor.
 *
 * @internal Shared by `theme_lint.ts` and `theme_gates.ts` - not stable API.
 */
export const SCALED_VAR_MATCHER = new RegExp(
	String.raw`^calc\(\s*var\(\s*--([a-z][a-z0-9_]*)\s*\)\s*\*\s*(${CSS_NUMBER_PATTERN})\s*\)$`,
	'u'
);

/**
 * Resolves knob-tier and derived-stop variables of a single theme to numbers,
 * mirroring the renderer's effective-value merge and the `ramps.ts` formulas.
 * `create_theme_resolver` is the narrower surface over it.
 *
 * @internal Shared by `theme_lint.ts` and `theme_gates.ts` - not stable API.
 */
export class ThemeResolver {
	readonly #by_name: Map<string, StyleVariable>;
	readonly #authored_names: Set<string>;
	readonly #memo: Map<string, Resolved> = new Map();
	readonly #stance: ColorScheme | null;
	readonly #is_probe: boolean;
	readonly #probes: Array<ThemeResolver> = [];

	/**
	 * @param theme - the theme to resolve
	 * @param is_probe - whether this resolver only tests what `not_finite`
	 *   asks, so it names no cause itself
	 */
	constructor(theme: Theme, is_probe = false) {
		this.#is_probe = is_probe;
		// a theme can't set an intermediate, and the renderer drops one it carries,
		// as it drops an entry with no name (untyped data)
		this.#by_name = new Map(
			theme.variables
				.filter((v) => typeof v.name === 'string' && !v.name.startsWith('_'))
				.map((v) => [v.name, v])
		);
		this.#authored_names = new Set(this.#by_name.keys());
		// a single-scheme stance resolves through the renderer's mirror, so both
		// schemes see the stanced values, which aren't author pins - minus its
		// intermediates, which derive here like any other
		const stance = to_theme_stance(theme.scheme);
		this.#stance = stance;
		if (stance) {
			for (const v of compute_scheme_mirror(stance)) {
				if (v.name.startsWith('_') || this.#by_name.has(v.name)) continue;
				this.#by_name.set(v.name, v);
			}
		}
	}

	/** Whether the theme authors a value for `name` (a pin). */
	pinned(name: string): boolean {
		return this.#authored_names.has(name);
	}

	/**
	 * The theme's own value for `name` in `scheme` (a pin), or `undefined` when
	 * it authors none for that slot. Stance-mirror entries are not pins.
	 */
	authored(name: string, scheme: ColorScheme): string | undefined {
		return this.#authored_names.has(name) ? this.#slot_value(name, scheme) : undefined;
	}

	/** Resolves `name` for `scheme`, memoized per name+scheme. */
	resolve(name: string, scheme: ColorScheme): Resolved {
		const key = `${scheme}|${name}`;
		const cached = this.#memo.get(key);
		if (cached) return cached;
		const result = this.#resolve(name, scheme, new Set());
		this.#memo.set(key, result);
		return result;
	}

	/**
	 * The failure for a derived value that isn't a finite number, under the
	 * variable that causes it. It bisects for a variable whose drop, with every
	 * one before it dropped too, is what makes the value measure. There always
	 * is one, since nothing dropped doesn't measure and the defaults, with
	 * everything dropped, do.
	 *
	 * @param scheme - the scheme the value was derived in
	 * @param measures - whether the value is finite when a given resolver derives it
	 */
	not_finite(
		scheme: ColorScheme,
		measures: (resolver: ThemeResolver) => boolean
	): Extract<Resolved, { ok: false }> {
		let variable = '';
		// a probe's caller asks only whether it measures, so searching for the
		// cause there would nest a search in each step of this one
		if (!this.#is_probe) {
			const names = [...this.#authored_names];
			let low = 0;
			let high = names.length - 1;
			while (low < high) {
				const middle = Math.floor((low + high) / 2);
				if (measures(this.#probe(middle))) high = middle;
				else low = middle + 1;
			}
			variable = names[low] ?? '';
		}
		const value = this.authored(variable, scheme)?.trim() ?? '(default)';
		return { ok: false, variable, value, reason: REASON_NOT_FINITE };
	}

	// the resolver over the theme without its variables up to and including `index`
	#probe(index: number): ThemeResolver {
		return (this.#probes[index] ??= new ThemeResolver(
			{
				name: 'probe',
				...(this.#stance && { scheme: this.#stance }),
				variables: [...this.#authored_names].slice(index + 1).map((n) => this.#by_name.get(n)!)
			},
			true
		));
	}

	// the effective value for a slot (authored or stance-mirrored), honoring the
	// dark → base fallback
	#slot_value(name: string, scheme: ColorScheme): string | undefined {
		const v = this.#by_name.get(name);
		if (!v) return undefined;
		return scheme === 'light' ? v.base : (v.dark ?? v.base);
	}

	#resolve(name: string, scheme: ColorScheme, visited: Set<string>): Resolved {
		if (visited.has(name)) {
			return {
				ok: false,
				variable: name,
				value: `var(--${name})`,
				reason: 'cyclic var() reference'
			};
		}
		const next = new Set(visited);
		next.add(name);
		const value = this.#slot_value(name, scheme);
		if (value !== undefined) return this.#parse(name, value, scheme, next);
		const derived = this.#resolve_default(name, scheme, next);
		// only `NaN` is lost: an infinite lightness still clamps to an end
		return derived.ok && Number.isNaN(derived.value)
			? this.not_finite(scheme, (r) => r.resolve(name, scheme).ok)
			: derived;
	}

	#parse(name: string, value: string, scheme: ColorScheme, visited: Set<string>): Resolved {
		const trimmed = value.trim();
		const finite = (n: number): Resolved =>
			Number.isFinite(n)
				? { ok: true, value: n }
				: { ok: false, variable: name, value: trimmed, reason: REASON_NOT_FINITE };
		// numeric literal
		const n = parse_css_number(trimmed);
		if (n !== null) return finite(n);
		// exactly var(--x) - recurse through the same merge
		const var_match = VAR_MATCHER.exec(trimmed);
		if (var_match) return this.#resolve(var_match[1]!, scheme, visited);
		// calc(var(--x) * k) - a scaled reference, resolved then multiplied
		const scaled_match = SCALED_VAR_MATCHER.exec(trimmed);
		if (scaled_match) {
			const inner = this.#resolve(scaled_match[1]!, scheme, visited);
			if (!inner.ok) return inner;
			return finite(inner.value * Number(scaled_match[2]));
		}
		return { ok: false, variable: name, value: trimmed, reason: 'unrecognized value expression' };
	}

	#resolve_default(name: string, scheme: ColorScheme, visited: Set<string>): Resolved {
		// palette letters
		const letter_match = PALETTE_LETTER_MATCHER.exec(name);
		if (letter_match) return { ok: true, value: PALETTE_HUES[letter_match[1] as PaletteVariant] };
		// intent/neutral hues default to a palette-letter binding
		const binding = INTENT_HUE_DEFAULT_BINDING.get(name);
		if (binding) return this.#resolve(binding, scheme, visited);
		// per-slot chroma multipliers
		const multiplier_match = PALETTE_MULTIPLIER_MATCHER.exec(name);
		if (multiplier_match) {
			return {
				ok: true,
				value: PALETTE_CHROMA_MULTIPLIERS[multiplier_match[1] as PaletteVariant]
			};
		}
		// scalar knobs
		if (name === 'chroma_scale') return { ok: true, value: 1 };
		if (name === 'neutral_chroma') return { ok: true, value: NEUTRAL_CHROMA[scheme] };
		if (name === 'shade_chroma_00') return { ok: true, value: SHADE_CHROMA_00 };
		// the ground tint as rendered - the request held to sRGB at the effective
		// ground's lightness
		if (name === SHADE_GROUND_CHROMA_NAME) {
			const r = this.#resolve_all(
				['shade_chroma_00', to_lightness_stop_name('shade', '00')],
				scheme,
				visited
			);
			if (!r.ok) return r.error;
			return { ok: true, value: shade_ground_chroma(r.values[0]!, r.values[1]!) };
		}
		// the effective contrast and its inputs - the OS preference is 0, since
		// the gates measure the theme
		if (name === 'contrast') return { ok: true, value: CONTRAST };
		if (name === CONTRAST_PREFERENCE_NAME) return { ok: true, value: 0 };
		if (name === CONTRAST_NAME) {
			const r = this.#resolve_all(['contrast', CONTRAST_PREFERENCE_NAME], scheme, visited);
			if (!r.ok) return r.error;
			return { ok: true, value: effective_contrast(r.values[0]!, r.values[1]!) };
		}
		// the ground end, clamped to the ground - a stanced theme renders its
		// stance's slot in both schemes, as its mirror does
		if (name === CONTRAST_GROUND_END_NAME) {
			const r = this.#resolve('shade_lightness_00', scheme, visited);
			if (!r.ok) return r;
			return { ok: true, value: contrast_ground_end(this.#stance ?? scheme, r.value) };
		}
		// the effective shade ground, moved toward its end by the contrast
		if (name === to_lightness_stop_name('shade', '00')) {
			const r = this.#resolve_all(
				['shade_lightness_00', CONTRAST_GROUND_END_NAME, CONTRAST_NAME],
				scheme,
				visited
			);
			if (!r.ok) return r.error;
			return {
				ok: true,
				value: contrast_ground_lightness(r.values[0]!, r.values[1]!, r.values[2]!)
			};
		}
		// the effective neutral curves, bent by the contrast
		for (const family of ['shade', 'text'] as const) {
			if (name !== to_lightness_curve_name(family)) continue;
			const r = this.#resolve_all([`${family}_lightness_curve`, CONTRAST_NAME], scheme, visited);
			if (!r.ok) return r.error;
			return { ok: true, value: contrast_lightness_curve(family, r.values[0]!, r.values[1]!) };
		}
		if (name === 'border_color_lightness') {
			return { ok: true, value: BORDER_COLOR_LIGHTNESS[scheme] };
		}
		if (name === 'border_color_chroma') {
			// derives from the neutral so a retinted theme flows through
			const neutral = this.#resolve('neutral_chroma', scheme, visited);
			if (!neutral.ok) return neutral;
			return { ok: true, value: neutral.value * BORDER_CHROMA_MULTIPLIER[scheme] };
		}
		if (name === 'palette_chroma_min') {
			return { ok: true, value: PALETTE_CHROMA_KNOBS[scheme].chroma_min };
		}
		if (name === 'palette_chroma_max') {
			return { ok: true, value: PALETTE_CHROMA_KNOBS[scheme].chroma_max };
		}
		if (name === 'chroma_curve') {
			return { ok: true, value: PALETTE_CHROMA_KNOBS[scheme].curve };
		}
		// lightness endpoints and curve
		const knob_match = LIGHTNESS_KNOB_MATCHER.exec(name);
		if (knob_match) {
			const knobs = LIGHTNESS_KNOBS[knob_match[1] as RampFamily][scheme];
			const field = knob_match[2];
			const value =
				field === '00' ? knobs.lightness_00 : field === '100' ? knobs.lightness_100 : knobs.curve;
			return { ok: true, value };
		}
		// derived lightness intermediates - compute from the resolved knobs, the
		// text ramps held to their contrast floors
		const stop_match = LIGHTNESS_STOP_MATCHER.exec(name);
		if (stop_match) {
			const family = stop_match[1] as RampFamily;
			const stop = stop_match[2] as NumericScaleVariant;
			const knobs = this.#lightness_knobs(family, scheme, visited);
			if (!knobs.ok) return knobs.error;
			if (family === 'shade' || Number(stop) < Number(CONTRAST_FLOORS[family].stop)) {
				return { ok: true, value: ramp_lightness(knobs.value, stop) };
			}
			const bound = this.#resolve(to_lightness_bound_name(family), scheme, visited);
			if (!bound.ok) return bound;
			return {
				ok: true,
				value: floored_ramp_lightness(
					family,
					knobs.value,
					stop,
					bound.value,
					this.#stance ?? scheme
				)
			};
		}
		// the hardest surfaces text sits on, and the lightness each text ramp's
		// floored stop has to reach on them - the direction follows the stance,
		// as its mirrored slots do
		if (name === to_surface_luminance_name(false)) {
			const r = this.#resolve_all(
				[
					to_lightness_stop_name('shade', '00'),
					to_lightness_stop_name('shade', '10'),
					SHADE_GROUND_CHROMA_NAME,
					'neutral_chroma',
					to_chroma_shape_name('10')
				],
				scheme,
				visited
			);
			if (!r.ok) return r.error;
			const [lightness_00, lightness_10, chroma_00, neutral_chroma, shape_10] = r.values;
			const inputs: SurfaceInputs = {
				lightness_00: lightness_00!,
				lightness_10: lightness_10!,
				chroma_00: chroma_00!,
				chroma_10: shade_10_chroma(neutral_chroma!, shape_10!, chroma_00!)
			};
			return { ok: true, value: surface_luminance(inputs, this.#stance ?? scheme) };
		}
		if (name === to_surface_luminance_name(true)) {
			const r = this.#resolve(to_surface_luminance_name(false), scheme, visited);
			if (!r.ok) return r;
			return { ok: true, value: nested_surface_luminance(r.value, this.#stance ?? scheme) };
		}
		for (const family of ['text', 'palette'] as const) {
			if (name !== to_lightness_bound_name(family)) continue;
			const r = this.#resolve_all(
				[
					to_surface_luminance_name(false),
					to_surface_luminance_name(true),
					CONTRAST_NAME,
					'neutral_chroma'
				],
				scheme,
				visited
			);
			if (!r.ok) return r.error;
			const [raised, nested, contrast, neutral_chroma] = r.values;
			return {
				ok: true,
				value: lightness_bound(
					family,
					raised!,
					nested!,
					contrast!,
					neutral_chroma!,
					this.#stance ?? scheme
				)
			};
		}
		// derived chroma shape stops - the normalized curve both the palette
		// chroma ramp and the neutral scales ride
		const shape_match = CHROMA_SHAPE_STOP_MATCHER.exec(name);
		if (shape_match) {
			const curve = this.#resolve('chroma_curve', scheme, visited);
			if (!curve.ok) return curve;
			return {
				ok: true,
				value: ramp_chroma_shape(shape_match[1] as NumericScaleVariant, curve.value)
			};
		}
		// derived palette chroma stops - the requested curve held to sRGB at the
		// stop's lightness, the numeric twin of `render_chroma_stop_css`
		const chroma_match = PALETTE_CHROMA_STOP_MATCHER.exec(name);
		if (chroma_match) {
			const stop = chroma_match[1] as NumericScaleVariant;
			const r = this.#resolve_all(
				[
					to_chroma_shape_name(stop),
					'palette_chroma_min',
					'palette_chroma_max',
					to_lightness_stop_name('palette', stop)
				],
				scheme,
				visited
			);
			if (!r.ok) return r.error;
			const [shape, chroma_min, chroma_max, lightness] = r.values;
			return {
				ok: true,
				value: ramp_chroma_at_shape(shape!, chroma_min!, chroma_max!, lightness!)
			};
		}
		return {
			ok: false,
			variable: name,
			value: '(default)',
			reason: 'no numeric default for variable'
		};
	}

	// resolves every name to a number, bailing with the first failure
	#resolve_all(
		names: Array<string>,
		scheme: ColorScheme,
		visited: Set<string>
	): { ok: true; values: Array<number> } | { ok: false; error: Resolved } {
		const values: Array<number> = [];
		for (const name of names) {
			const r = this.#resolve(name, scheme, visited);
			if (!r.ok) return { ok: false, error: r };
			values.push(r.value);
		}
		return { ok: true, values };
	}

	#lightness_knobs(
		family: RampFamily,
		scheme: ColorScheme,
		visited: Set<string>
	): { ok: true; value: LightnessRampKnobs } | { ok: false; error: Resolved } {
		// the names the stops render through, so the neutral ramps follow their
		// contrast intermediates as the CSS does
		const r = this.#resolve_all(
			[
				to_lightness_stop_name(family, '00'),
				to_lightness_stop_name(family, '100'),
				to_lightness_curve_name(family)
			],
			scheme,
			visited
		);
		if (!r.ok) return r;
		const [lightness_00, lightness_100, curve] = r.values;
		return {
			ok: true,
			value: { lightness_00: lightness_00!, lightness_100: lightness_100!, curve: curve! }
		};
	}
}

/**
 * A reusable numeric resolver over one theme - the memoized query surface for
 * UI display (the theme editor's derived-knob readouts) and tests.
 */
export interface ThemeKnobResolver {
	/** Resolves `name` for `scheme` to a number, or `null` when it can't be resolved. */
	resolve(name: string, scheme: ColorScheme): number | null;
	/** Whether the theme authors a value for `name` (a pin, never a mirror entry). */
	pinned(name: string): boolean;
}

/**
 * Creates a `ThemeKnobResolver` for `theme`, sharing the resolution core used
 * by `lint_theme`/`gate_theme`/`compile_theme`. The instance memoizes per
 * name+scheme, so repeated lookups (a UI rendering every knob) stay cheap -
 * create one per theme value and discard when the theme changes.
 *
 * @param theme - the theme to resolve
 */
export const create_theme_resolver = (theme: Theme): ThemeKnobResolver => {
	const resolver = new ThemeResolver(theme);
	return {
		resolve: (name, scheme) => {
			const r = resolver.resolve(name, scheme);
			return r.ok ? r.value : null;
		},
		pinned: (name) => resolver.pinned(name)
	};
};
