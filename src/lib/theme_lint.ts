/**
 * `lint_theme`, which checks a theme's shape, its variable names, and the values of its
 * knobs. Contrast and the other accessibility gates are `gate_theme`'s.
 *
 * @module
 */

import * as s from '@fuzdev/fuz_schema/schema.ts';

import { INTERNAL_VARIABLE_NAME_MATCHER, Theme, type StyleVariable } from './variable.ts';
import { merge_repeated_names, overlay_style_variable, to_theme_stance } from './theme.ts';
import { contain_variable, strip_css_strings } from './css_containment.ts';
import { default_variables } from './variables.ts';
import { theme_knob_by_name, theme_knob_hook_names, type ThemeKnob } from './knobs.ts';
import { style_hook_by_name } from './style_hooks.ts';
import {
	palette_variants,
	intent_variants,
	color_scheme_variants,
	type ColorScheme
} from './variable_data.ts';
import { CSS_NUMBER_PATTERN, LIGHTNESS_KNOBS } from './ramps.ts';
import { extract_unknown_css_variables, find_similar_variable_name } from './css_variable_utils.ts';
import {
	SCALED_VAR_MATCHER,
	ThemeResolver,
	VAR_MATCHER,
	parse_css_number
} from './theme_resolver.ts';

/**
 * A problem `lint_theme` found. An `error` marks a broken theme, and a `warning` is advisory:
 * something that likely isn't what the author meant. `ThemeLintCode` lists the checks.
 */
export interface ThemeLintIssue {
	level: 'error' | 'warning';
	/**
	 * Which check found it, so a tool can branch without reading `message`.
	 * Each code has one `level`.
	 */
	code: ThemeLintCode;
	message: string;
	/**
	 * The variable at fault, absent when a malformed part has no name. For
	 * `accent_on_status_hue` it's `hue_accent`, which the theme may not set.
	 */
	variable?: string;
}

/**
 * The check behind a `ThemeLintIssue`. The two `*_malformed` codes are the schema's refusals.
 */
export type ThemeLintCode =
	/**
	 * Error: the `Theme` schema refuses the theme outside a variable entry, the
	 * `variables` list included.
	 */
	| 'theme_malformed'
	/** Error: the schema refuses a variable entry - its shape, an internal name, or a slot value. */
	| 'variable_malformed'
	/** Error: a name that is no declared variable, hook knob, or variable of the configured set. */
	| 'variable_unknown'
	/** Warning: a contextual hook, which a theme is the wrong place to set. */
	| 'variable_hook'
	/** Warning: a dark slot under a single-scheme stance, which splits the one appearance. */
	| 'stance_dark_slot'
	/**
	 * Warning: an end of a lightness ramp (`shade_lightness_00`) with a base
	 * value alone in a theme with both schemes. The ramps run the other way in
	 * dark, so the one value flattens the dark ramp.
	 */
	| 'endpoint_base_only'
	/** Warning: a knob value outside its `ThemeKnob.range`. */
	| 'value_out_of_range'
	/** Warning: a knob value of the wrong form for its kind, or a length missing its unit. */
	| 'value_invalid'
	/**
	 * Warning: a value references a variable that isn't fuz_css's, the configured set's, or the
	 * theme's own, with no fallback.
	 */
	| 'value_reference_unknown'
	/** Warning: the accent hue sits too close to a status hue to tell them apart. */
	| 'accent_on_status_hue';

/**
 * The names of the fuz_css variables a theme may set: the declared defaults, without the
 * internal ones (`INTERNAL_VARIABLE_NAME_MATCHER`), and the hook knobs
 * (`theme_knob_hook_names`). For tooling that completes or checks names before a theme is
 * assembled. A build can configure more (`LintThemeOptions`).
 */
export const known_theme_variable_names: ReadonlySet<string> = new Set([
	...default_variables.flatMap((v) => (INTERNAL_VARIABLE_NAME_MATCHER.test(v.name) ? [] : v.name)),
	...theme_knob_hook_names
]);

/**
 * The internal names, so that a theme which spells one without its underscore gets a pointer
 * to the knobs.
 */
const internal_variable_names: ReadonlySet<string> = new Set(
	default_variables.flatMap((v) => (INTERNAL_VARIABLE_NAME_MATCHER.test(v.name) ? v.name : []))
);

/** The names a theme may set over a configured set: the shipped ones and the set's public ones. */
const to_known_names = (variables: Array<StyleVariable> | undefined): ReadonlySet<string> => {
	if (!variables) return known_theme_variable_names;
	const known = new Set(known_theme_variable_names);
	for (const v of variables) {
		const name: unknown = v?.name;
		if (typeof name === 'string' && !INTERNAL_VARIABLE_NAME_MATCHER.test(name)) known.add(name);
	}
	return known;
};

//
// lint_theme - the structural lint.
//

/** The hooks a value may reference. None has a value until something sets it. */
const hook_names: ReadonlySet<string> = new Set([
	...style_hook_by_name.keys(),
	...theme_knob_hook_names
]);

/**
 * The `value_reference_unknown` check, with the name each issue is about, so a build can match
 * them with what its other checks know.
 *
 * @internal
 *
 * @param variables - the configured set (`LintThemeOptions.variables`)
 */
export const lint_references = (
	theme: Theme,
	variables?: Array<StyleVariable>
): Array<{ reference: string; issue: ThemeLintIssue }> => {
	const settable = to_known_names(variables);
	const with_value: Set<string> = new Set();
	for (const v of [...default_variables, ...(variables ?? []), ...theme.variables]) {
		const name: unknown = v?.name;
		if (typeof name === 'string') with_value.add(name);
	}
	const has_value = (name: string): boolean => with_value.has(name);
	const is_known = (name: string): boolean => has_value(name) || hook_names.has(name);
	const found: Array<{ reference: string; issue: ThemeLintIssue }> = [];
	for (const v of theme.variables) {
		// a hook or an unknown name is an issue of its own
		if (style_hook_by_name.has(v.name) || !settable.has(v.name)) continue;
		for (const slot of ['base', 'dark'] as const) {
			const value = v[slot];
			if (value === undefined) continue;
			for (const reference of extract_unknown_css_variables(
				strip_css_strings(value),
				is_known,
				has_value
			)) {
				const similar = find_similar_variable_name(reference, settable);
				found.push({
					reference,
					issue: {
						level: 'warning',
						code: 'value_reference_unknown',
						message: `${v.name} ${slot} references "--${reference}", which isn't one of fuz_css's variables, the build's \`variables\`, or the theme's own - ${
							similar
								? `did you mean "--${similar}"?`
								: 'add it to `variables`, or give the reference a fallback'
						}`,
						variable: v.name
					}
				});
			}
		}
	}
	return found;
};

const PERCENT_MATCHER = new RegExp(`^(${CSS_NUMBER_PATTERN})%$`, 'u');
const TIME_MATCHER = new RegExp(`^(${CSS_NUMBER_PATTERN})(s|ms)$`, 'u');

/** What the message for an unknown name says when no known name is close to it. */
const UNKNOWN_VARIABLE_DETAIL =
	" - a theme sets fuz_css's variables and those the build configures in `variables`";

/**
 * The length knobs that the shipped styles read in a `max()` or a sum in `calc()`, directly or
 * through another variable, where even 0 needs a unit. A test derives the same list from the CSS.
 */
const UNIT_REQUIRED_LENGTHS: ReadonlySet<string> = new Set([
	'border_radius_min',
	'border_width',
	'border_width_1',
	'border_width_2',
	'outline_width_focus',
	'space_sm',
	'space_md',
	'space_lg',
	'space_xl',
	'space_xl2'
]);

const lint_knob_value = (
	knob: ThemeKnob,
	value: string,
	variable: string,
	slot: string
): Array<ThemeLintIssue> => {
	const issues: Array<ThemeLintIssue> = [];
	const trimmed = value.trim();
	const number = parse_css_number(trimmed);
	const check_range = (n: number): void => {
		if (knob.range && (n < knob.range[0] || n > knob.range[1])) {
			issues.push({
				level: 'warning',
				code: 'value_out_of_range',
				message: `${variable} ${slot} ${trimmed} is outside the knob's range [${knob.range[0]}, ${
					knob.range[1]
				}], which a theme can exceed on purpose`,
				variable
			});
		}
	};
	// reference forms the resolver understands - var(--x) and the scaled
	// calc(var(--x) * k) (e.g. border_color_chroma's derived default) - pass
	// without a range check, which needs the resolved value
	const is_reference = VAR_MATCHER.test(trimmed) || SCALED_VAR_MATCHER.test(trimmed);
	switch (knob.kind) {
		case 'number': {
			if (number === null && !is_reference) {
				issues.push({
					level: 'warning',
					code: 'value_invalid',
					message: `${variable} ${slot} "${value}" is not a numeric value`,
					variable
				});
			} else if (number !== null) {
				check_range(number);
			}
			break;
		}
		case 'percent': {
			// the CSS form (`60%`), which is what the defaults declare and the
			// editor writes; the range is in percent units
			const percent_match = PERCENT_MATCHER.exec(trimmed);
			if (!percent_match && !is_reference) {
				issues.push({
					level: 'warning',
					code: 'value_invalid',
					message: `${variable} ${slot} "${value}" is not a CSS percentage like 60%`,
					variable
				});
			} else if (percent_match) {
				check_range(Number(percent_match[1]));
			}
			break;
		}
		case 'hue': {
			// a literal angle, or a var() binding (legal CSS regardless of `bindable`)
			if (number === null && !is_reference) {
				issues.push({
					level: 'warning',
					code: 'value_invalid',
					message: `${variable} ${slot} "${value}" is not evaluated - write a hue as a unitless angle or a var() binding`,
					variable
				});
			} else if (number !== null) {
				check_range(number);
			}
			break;
		}
		case 'time': {
			// seconds or milliseconds; the range is in seconds
			const time_match = TIME_MATCHER.exec(trimmed);
			if (!time_match && !is_reference) {
				issues.push({
					level: 'warning',
					code: 'value_invalid',
					message: `${variable} ${slot} "${value}" is not a CSS time value like 0.2s`,
					variable
				});
			} else if (time_match) {
				const n = Number(time_match[1]);
				check_range(time_match[2] === 'ms' ? n / 1000 : n);
			}
			break;
		}
		case 'enum': {
			if (knob.values && !knob.values.includes(trimmed) && !is_reference) {
				issues.push({
					level: 'warning',
					code: 'value_invalid',
					message: `${variable} ${slot} "${value}" is not one of ${knob.values.join(', ')}`,
					variable
				});
			}
			break;
		}
		case 'length': {
			// freeform past this one check, which lets a bare 0 pass outside
			// UNIT_REQUIRED_LENGTHS
			if (number !== null && (number !== 0 || UNIT_REQUIRED_LENGTHS.has(knob.name))) {
				issues.push({
					level: 'warning',
					code: 'value_invalid',
					message:
						number === 0
							? `${variable} ${slot} "${value}" needs a unit, like 0px - the styles read it in a calc() or max() that a bare 0 makes invalid`
							: `${variable} ${slot} "${value}" needs a unit like rem or px - a bare number invalidates every value that reads it`,
					variable
				});
			}
			break;
		}
		default:
			// color, font_stack, shadow, text - freeform, advisory only
			break;
	}
	return issues;
};

/**
 * Maps a schema issue to a `ThemeLintIssue`. The issue's path says which variable it's in, if
 * any. An unknown key is reported at the object that holds it. A failure with no message of
 * fuz_css's own reads as what was expected and what was received.
 */
const to_shape_issue = (theme: unknown, issue: s.SchemaIssue): ThemeLintIssue => {
	let { path } = issue;
	let message: string;
	if (issue.kind === 'unknown_key') {
		message = `unknown key ${JSON.stringify(String(path.at(-1)))}`;
		path = path.slice(0, -1);
	} else {
		message = issue.message ?? `expected ${issue.expected}, received ${issue.received}`;
	}
	const [head, index] = path;
	// a refusal of the list itself names no entry, so it reads as any other
	// path into the theme
	if (head === 'variables' && index !== undefined) {
		const list =
			typeof theme === 'object' && theme !== null
				? (theme as Record<string, unknown>).variables
				: undefined;
		const entry: unknown =
			Array.isArray(list) && typeof index === 'number' ? list[index] : undefined;
		const name =
			typeof entry === 'object' &&
			entry !== null &&
			typeof (entry as { name?: unknown }).name === 'string'
				? (entry as { name: string }).name
				: undefined;
		return {
			level: 'error',
			code: 'variable_malformed',
			message: `invalid variable${name ? ` "${name}"` : ''}: ${message}`,
			...(name ? { variable: name } : null)
		};
	}
	return {
		level: 'error',
		code: 'theme_malformed',
		message: path.length ? `${path.map(String).join('.')}: ${message}` : message
	};
};

export interface LintThemeOptions {
	/**
	 * The variable set that the theme overlays, when it isn't the defaults, such as a build's
	 * configured `variables`. A theme may then set the set's public names too, and reference
	 * any of its names.
	 *
	 * `endpoint_base_only` and `accent_on_status_hue`, which compare values, read the set's
	 * beneath the theme's own.
	 */
	variables?: Array<StyleVariable>;
}

/**
 * Lints a theme by the checks that `ThemeLintCode` lists. The result is empty when they find
 * nothing.
 *
 * Any value can be passed, so untrusted input needs no cast. When the `Theme` schema refuses
 * it, the schema's errors are the whole result, because the other checks read what the schema
 * vouches for.
 *
 * Only the value of a knob (`theme_knobs`) is checked for its type and range, and not when it is
 * exactly `var(--x)` or `calc(var(--x) * <number>)`.
 */
export const lint_theme = (
	theme: unknown,
	options: LintThemeOptions = {}
): Array<ThemeLintIssue> => {
	const parsed = s.parse(Theme, theme);
	if (!parsed.ok) return parsed.issues.map((issue) => to_shape_issue(theme, issue));
	const known = to_known_names(options.variables);
	const issues: Array<ThemeLintIssue> = [];
	const stance = to_theme_stance(parsed.value.scheme);
	for (const valid of parsed.value.variables) {
		// a contextual hook is legal CSS, but a theme is the wrong place for it
		const hook = style_hook_by_name.get(valid.name);
		if (hook) {
			issues.push({
				level: 'warning',
				code: 'variable_hook',
				message: hook.local
					? `"${valid.name}" is a contextual hook the rules reading it declare themselves, so a theme value never reaches them - set it in a rule on the element`
					: `"${valid.name}" is a contextual hook - from a theme it retunes every element that reads it, so set it on an element instead, or turn a knob`,
				variable: valid.name
			});
			continue;
		}
		if (!known.has(valid.name)) {
			// an internal intermediate's public spelling gets the pointer to the
			// knobs, not a near name
			let detail: string;
			if (internal_variable_names.has(`_${valid.name}`)) {
				detail = ` - the ramp intermediates are internal (--_${valid.name}), so a theme steers the ramps through their knobs and color stops instead`;
			} else {
				const similar = find_similar_variable_name(valid.name, known);
				detail = similar ? ` - did you mean "${similar}"?` : UNKNOWN_VARIABLE_DETAIL;
			}
			issues.push({
				level: 'error',
				code: 'variable_unknown',
				message: `unknown variable "${valid.name}"${detail}`,
				variable: valid.name
			});
			continue;
		}
		// a stanced theme renders one appearance in both color schemes, so a
		// dark slot only shadows the base slot in the dark scheme,
		// silently splitting the appearances the stance promises to unify
		if (stance && valid.dark !== undefined) {
			issues.push({
				level: 'warning',
				code: 'stance_dark_slot',
				message: `"${valid.name}" carries a dark slot under a '${
					stance
				}' scheme stance - stanced themes render one appearance in both color schemes, so author single-slot values`,
				variable: valid.name
			});
		}
		const knob = theme_knob_by_name.get(valid.name);
		if (!knob) continue;
		if (valid.base !== undefined) {
			issues.push(...lint_knob_value(knob, valid.base, valid.name, 'base'));
		}
		if (valid.dark !== undefined) {
			issues.push(...lint_knob_value(knob, valid.dark, valid.name, 'dark'));
		}
	}
	issues.push(...lint_references(parsed.value, options.variables).map((r) => r.issue));
	const configured = to_configured_by_name(options.variables);
	const own = merge_repeated_names(parsed.value.variables);
	// over the configured set, so a value resolves to what a build renders
	const folded = new Map(configured);
	for (const [name, v] of own) {
		folded.set(name, overlay_style_variable(configured.get(name), v));
	}
	const resolver = new ThemeResolver({ ...parsed.value, variables: [...folded.values()] });
	if (!stance) issues.push(...lint_ramp_endpoints(own, configured, resolver));
	issues.push(...lint_accent_separation(resolver, stance));
	return issues;
};

/**
 * Both ends of each lightness ramp, the knobs whose default is at opposite extremes in the
 * two schemes.
 */
const RAMP_ENDPOINT_NAMES: ReadonlySet<string> = new Set(
	Object.keys(LIGHTNESS_KNOBS).flatMap((family) => [
		`${family}_lightness_00`,
		`${family}_lightness_100`
	])
);

/**
 * The `endpoint_base_only` check. Skip it for a single-scheme theme, since a base alone is
 * how it's authored.
 *
 * @param own - the theme's variables, from `merge_repeated_names`
 * @param resolver - over the theme's variables and the configured ones beneath them
 */
const lint_ramp_endpoints = (
	own: ReadonlyMap<string, StyleVariable>,
	configured: ReadonlyMap<string, StyleVariable>,
	resolver: ThemeResolver
): Array<ThemeLintIssue> => {
	const issues: Array<ThemeLintIssue> = [];
	for (const [name, v] of own) {
		if (!RAMP_ENDPOINT_NAMES.has(name) || v.dark !== undefined) continue;
		// a base that references a variable with a value per scheme follows it,
		// and one that resolves to no number is skipped rather than guessed at
		const light = resolver.resolve(name, 'light');
		const dark = resolver.resolve(name, 'dark');
		if (!light.ok || !dark.ok || light.value !== dark.value) continue;
		issues.push({
			level: 'warning',
			code: 'endpoint_base_only',
			message: `"${name}" has only a base value, so it applies in dark too, where this end of the ramp is at the opposite extreme - add a dark value (the default's is ${
				configured.get(name)?.dark ?? default_variables.find((v) => v.name === name)?.dark
			})`,
			variable: name
		});
	}
	return issues;
};

/**
 * A configured set as a build renders it: each name's last entry, with only the slots a
 * stylesheet can hold. The set may be untyped data.
 */
const to_configured_by_name = (
	variables: Array<StyleVariable> | undefined
): Map<string, StyleVariable> => {
	const configured: Map<string, StyleVariable> = new Map();
	for (const v of variables ?? []) {
		if (typeof v?.name !== 'string') continue;
		const contained = contain_variable(v);
		if (contained) configured.set(v.name, contained);
		else configured.delete(v.name);
	}
	return configured;
};

/**
 * How far in degrees the accent hue has to sit from each status hue before `lint_theme` stops
 * warning. At the chroma links and labels render at, 12 degrees reads as one color with a
 * shift (a red accent beside the default orange caution) and 31 reads as two (a pink accent
 * beside the default red negative), so the threshold sits between them. The defaults' closest
 * accent and status pair, blue and cyan, is 40 degrees apart.
 */
export const ACCENT_STATUS_HUE_SEPARATION = 20;

/**
 * The `accent_on_status_hue` check. Two intents at the same hue angle derive the same color at
 * every stop, so an accent that lands on a status hue makes links, focus, and selection
 * indistinguishable from that status. A hue that doesn't resolve to a number is skipped. Each
 * status is reported once, for the first scheme it collides in.
 *
 * @param resolver - over the theme's variables and the configured ones beneath them
 */
const lint_accent_separation = (
	resolver: ThemeResolver,
	stance: ColorScheme | null
): Array<ThemeLintIssue> => {
	const issues: Array<ThemeLintIssue> = [];
	// a stanced theme renders one appearance, so name that scheme alone
	const schemes = stance ? [stance] : color_scheme_variants;
	// the schemes where two intents at one hue can't be told apart by mistake:
	// a grayscale palette has no hue to collide, and a palette collapsed onto
	// one angle is monochrome on purpose
	const checked = schemes.filter((scheme) => {
		const chroma_scale = resolver.resolve('chroma_scale', scheme);
		if (chroma_scale.ok && chroma_scale.value === 0) return false;
		const hues = palette_variants.map((letter) => resolver.resolve(`hue_${letter}`, scheme));
		const first = hues[0]!;
		const collapsed =
			first.ok &&
			hues.every(
				(hue) => hue.ok && hue_distance(hue.value, first.value) < ACCENT_STATUS_HUE_SEPARATION
			);
		return !collapsed;
	});
	for (const intent of intent_variants) {
		if (intent === 'accent') continue;
		for (const scheme of checked) {
			const accent = resolver.resolve('hue_accent', scheme);
			const status = resolver.resolve(`hue_${intent}`, scheme);
			if (!accent.ok || !status.ok) continue;
			const distance = hue_distance(accent.value, status.value);
			if (distance < ACCENT_STATUS_HUE_SEPARATION) {
				issues.push({
					level: 'warning',
					code: 'accent_on_status_hue',
					message: `hue_accent sits ${Math.round(distance)} degrees from hue_${
						intent
					} in ${scheme} - intents at one hue render the same color, so links, focus, and selection read as ${
						intent
					}; rebind one of them`,
					variable: 'hue_accent'
				});
				break;
			}
		}
	}
	return issues;
};

/** The shorter way around the hue circle in degrees, for angles in any range. */
const hue_distance = (a: number, b: number): number => {
	const turn = (((a - b) % 360) + 360) % 360;
	return Math.min(turn, 360 - turn);
};
