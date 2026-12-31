/**
 * Turns the CSS values a theme sets back into numbers, without a browser, for the
 * lint and the gates. `gate_theme` builds the colors it measures from those numbers.
 *
 * In light, a variable's value is the `base` the theme sets. In dark it's the `dark`, or
 * else the `base`. Where the theme sets neither, it's the default:
 *
 * - For a dual-scheme theme, defaults come from constants, such as the ones in `ramps.ts`,
 *   and not from `default_variables`. Only the color system's numbers have one here.
 * - An intent's hue defaults to its palette letter's hue (`hue_accent` to `hue_a`), so
 *   it follows a theme that moves the letter.
 * - A single-scheme theme takes its own scheme's defaults in both schemes, as the
 *   mirror in `theme_stance.ts` renders them. The mirror skips a name the theme sets, so
 *   where that name has only a `dark` value, light gets the light default.
 *
 * The private ramp numbers (`_palette_lightness_30`) are computed from the resolved
 * knobs with the formulas in `ramps.ts`. One that a theme carries is ignored, as the
 * renderer drops it. The OS contrast preference counts as 0, so the numbers are the
 * theme's own.
 *
 * @internal
 *
 * @module
 */

import { compute_scheme_mirror } from './theme_stance.ts';
import { merge_repeated_names, to_theme_stance } from './theme.ts';
import type { StyleVariable, Theme } from './variable.ts';
import { default_variables } from './variables.ts';
import { theme_knob_by_name } from './knobs.ts';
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
 * What a variable resolved to. A `value` is never `NaN`, but a derived one can be
 * infinite, as under an extreme curve. On failure, `variable` is the one at fault, which
 * can be one that the requested variable reads.
 */
export type Resolved =
	{ ok: true; value: number } | { ok: false; variable: string; value: string; reason: string };

/** Each intent's hue name, to the letter's hue name it defaults to (`hue_accent` to `hue_a`). */
const INTENT_HUE_DEFAULT_BINDING: ReadonlyMap<string, string> = new Map(
	Object.entries(intent_hue_defaults).map(([intent, letter]) => [`hue_${intent}`, `hue_${letter}`])
);

/**
 * The failure reason for a value that parses but gives no finite number, either itself
 * (`1e400`) or in what derives from it (a `palette_lightness_curve` of `0`).
 */
export const REASON_NOT_FINITE =
	'value gives no finite number to measure, so the gates reading it are skipped';

const REASON_NO_DEFAULT = 'no numeric default for variable';
const REASON_REFERENCE =
	'value references a variable with no number, so the gates reading it are skipped';
/** Stands for the value of a variable the theme doesn't set, in a failure. */
const DEFAULT_VALUE_TEXT = '(default)';

/** A slot's value as text. One that isn't a string (untyped data) reads as its JSON. */
const to_value_text = (value: unknown): string =>
	typeof value === 'string'
		? value
		: typeof value === 'object'
			? JSON.stringify(value)
			: // eslint-disable-next-line @typescript-eslint/no-base-to-string
				String(value); // never an object here

const CSS_NUMBER_MATCHER = new RegExp(`^${CSS_NUMBER_PATTERN}$`, 'u');

/** The shorter way around the hue circle in degrees, for angles in any range. */
export const hue_distance = (a: number, b: number): number => {
	const turn = (((a - b) % 360) + 360) % 360;
	return Math.min(turn, 360 - turn);
};

/**
 * Parses a CSS `<number>`, or gives `null` for any other text, one with whitespace around
 * it included. A number too large to hold gives `Infinity`.
 */
export const parse_css_number = (text: string): number | null =>
	CSS_NUMBER_MATCHER.test(text) ? Number(text) : null;

/**
 * The declared variables that hold no number, such as a color or a length. Every number is a
 * knob but the internal ones, which `VAR_MATCHER` doesn't match.
 */
const NON_NUMERIC_NAMES: ReadonlySet<string> = new Set(
	default_variables.flatMap(({ name }) => {
		const kind = theme_knob_by_name.get(name)?.kind;
		return kind === 'number' || kind === 'hue' ? [] : name;
	})
);

const PALETTE_LETTER_MATCHER = new RegExp(`^hue_(${palette_variants.join('|')})$`, 'u');
const PALETTE_MULTIPLIER_MATCHER = new RegExp(
	`^palette_(${palette_variants.join('|')})_chroma_scale$`,
	'u'
);
const LIGHTNESS_KNOB_MATCHER = /^(palette|shade|text)_lightness_(00|100|curve)$/u;
/** A regex source for any stop, `00` to `100`. It's a bare alternation, so wrap it in a group. */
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
 * Matches a trimmed value that is exactly `var(--x)`, capturing the name. A reference with
 * a fallback, or to a private `_` name, doesn't match.
 */
export const VAR_MATCHER = /^var\(\s*--([a-z][a-z0-9_]*)\s*\)$/u;
/**
 * Matches a trimmed value that is exactly `calc(var(--x) * <number>)`, in that order,
 * capturing the name and the factor. The default of `border_color_chroma` has this form.
 */
export const SCALED_VAR_MATCHER = new RegExp(
	String.raw`^calc\(\s*var\(\s*--([a-z][a-z0-9_]*)\s*\)\s*\*\s*(${CSS_NUMBER_PATTERN})\s*\)$`,
	'u'
);

/**
 * Resolves the variables of one theme to numbers, by the rules in the module comment. A
 * name the theme repeats is read slot by slot (`merge_repeated_names`).
 */
export class ThemeResolver {
	readonly #by_name: Map<string, StyleVariable>;
	readonly #authored_names: Set<string>;
	readonly #memo: Map<string, Resolved> = new Map();
	readonly #stance: ColorScheme | null;
	readonly #is_probe: boolean;
	readonly #probes: Array<ThemeResolver> = [];

	/**
	 * @param is_probe - set for the resolvers `not_finite` tests with, whose own
	 *   `not_finite` failures name no variable
	 */
	constructor(theme: Theme, is_probe = false) {
		this.#is_probe = is_probe;
		// a theme can't set an intermediate, and the renderer drops one it carries,
		// as it drops an entry with no name (untyped data)
		this.#by_name = merge_repeated_names(theme.variables);
		for (const name of this.#by_name.keys()) {
			if (name.startsWith('_')) this.#by_name.delete(name);
		}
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

	/** Whether the theme sets `name` itself, in either slot. A mirrored default doesn't count. */
	pinned(name: string): boolean {
		return this.#authored_names.has(name);
	}

	/**
	 * The theme's own value for `name` in `scheme`, untrimmed, or `undefined` when it sets
	 * none there. Dark falls back to `base`, and light has no fallback. A value that isn't a
	 * string (untyped data) comes as its JSON.
	 */
	authored(name: string, scheme: ColorScheme): string | undefined {
		if (!this.#authored_names.has(name)) return undefined;
		const value = this.#slot_value(name, scheme);
		return value === undefined ? undefined : to_value_text(value);
	}

	/**
	 * Resolves `name` in `scheme`, and keeps the result for later calls. A value the theme
	 * sets resolves in three forms:
	 *
	 * - a CSS `<number>`
	 * - exactly `var(--x)`, resolved the same way
	 * - exactly `calc(var(--x) * <number>)`
	 *
	 * Any other form fails, and so does a reference cycle. A reference fails under the variable
	 * holding it when what it references has neither a value the theme sets for `scheme` nor a
	 * numeric default, or holds no number and is a fuz_css variable of another kind, such as a
	 * color or a length.
	 * When a derived number comes out `NaN`, the failure names the variable the theme sets that
	 * causes it.
	 */
	resolve(name: string, scheme: ColorScheme): Resolved {
		const key = `${scheme}|${name}`;
		const cached = this.#memo.get(key);
		if (cached) return cached;
		const result = this.#resolve(name, scheme, new Set());
		this.#memo.set(key, result);
		return result;
	}

	/**
	 * The failure for a derived value that isn't finite, naming the variable of the theme
	 * that causes it. It bisects for a variable whose drop, with every one before it dropped
	 * too, makes the value finite. There always is one, because the value is finite with
	 * every variable dropped, which leaves the defaults.
	 *
	 * @param measures - whether the value is finite when the given resolver derives it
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
		const value = this.authored(variable, scheme)?.trim() ?? DEFAULT_VALUE_TEXT;
		return { ok: false, variable, value, reason: REASON_NOT_FINITE };
	}

	/** The resolver over the theme without its variables up to and including `index`. */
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

	/**
	 * The value set for `scheme`, by the theme or the mirror. Dark falls back to `base`, as
	 * the cascade in `render_theme_style` does. It can be any type in untyped data, where a
	 * `null` counts as unset.
	 */
	#slot_value(name: string, scheme: ColorScheme): unknown {
		const v = this.#by_name.get(name);
		if (!v) return undefined;
		return (scheme === 'light' ? v.base : (v.dark ?? v.base)) ?? undefined;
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

	#parse(name: string, value: unknown, scheme: ColorScheme, visited: Set<string>): Resolved {
		const trimmed = to_value_text(value).trim();
		const unrecognized: Resolved = {
			ok: false,
			variable: name,
			value: trimmed,
			reason: 'unrecognized value expression'
		};
		// the renderer drops a value that isn't a string, so a JSON number is no number here
		if (typeof value !== 'string') return unrecognized;
		const finite = (n: number): Resolved =>
			Number.isFinite(n)
				? { ok: true, value: n }
				: { ok: false, variable: name, value: trimmed, reason: REASON_NOT_FINITE };
		// numeric literal
		const n = parse_css_number(trimmed);
		if (n !== null) return finite(n);
		// exactly var(--x) - recurse through the same merge
		const reference = (referenced: string): Resolved => {
			const r = this.#resolve(referenced, scheme, visited);
			if (r.ok) return r;
			// a variable with no number is the referring variable's mistake, one
			// the mirror supplies or that holds another kind of value included, and
			// a bad value the theme sets is at fault under its own name
			const mirrored = this.#by_name.has(referenced) && !this.pinned(referenced);
			return NON_NUMERIC_NAMES.has(referenced) ||
				(r.variable === referenced && (mirrored || r.reason === REASON_NO_DEFAULT))
				? { ok: false, variable: name, value: trimmed, reason: REASON_REFERENCE }
				: r;
		};
		const var_match = VAR_MATCHER.exec(trimmed);
		if (var_match) return reference(var_match[1]!);
		// calc(var(--x) * k) - a scaled reference, resolved then multiplied
		const scaled_match = SCALED_VAR_MATCHER.exec(trimmed);
		if (scaled_match) {
			const inner = reference(scaled_match[1]!);
			if (!inner.ok) return inner;
			return finite(inner.value * Number(scaled_match[2]));
		}
		return unrecognized;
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
			value: DEFAULT_VALUE_TEXT,
			reason: REASON_NO_DEFAULT
		};
	}

	/** Resolves the names in order, stopping at the first failure. */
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

/** The numeric lookups over one theme, from `create_theme_resolver`. */
export interface ThemeKnobResolver {
	/**
	 * The number a variable has in `scheme`, or `null` when it has none that
	 * `ThemeResolver.resolve` can read. A number the color system reads (`hue_a`) resolves,
	 * as does a private ramp number (`_palette_lightness_30`), and a color itself doesn't. A
	 * variable outside the color system, such as `space_scale`, resolves only when the theme
	 * sets it. The result can be infinite, as under an extreme curve.
	 *
	 * @param name - without the `--` prefix
	 */
	resolve(name: string, scheme: ColorScheme): number | null;
	/** Whether the theme sets `name` itself, in either slot. A mirrored default doesn't count. */
	pinned(name: string): boolean;
}

/**
 * Creates a resolver over a theme, to show the numbers behind its knobs as the lint and
 * the gates read them. It keeps each result, so create another when the theme changes.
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
