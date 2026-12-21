/**
 * `lint_theme`, the structural lint for themes: the `Theme` schema, known
 * variable names, and advisory type/range warnings for the knob-tier
 * variables, plus the accent-separation and binding-pairing lints, all read
 * through the resolution core in `theme_resolver.ts`.
 *
 * @module
 */

import * as s from '@fuzdev/fuz_schema/schema.ts';

import { INTERNAL_VARIABLE_NAME_MATCHER, Theme, type StyleVariable } from './variable.ts';
import { to_theme_stance } from './theme.ts';
import { default_variables } from './variables.ts';
import { theme_knob_by_name, theme_knob_hook_names, type ThemeKnob } from './knobs.ts';
import { style_hook_by_name } from './style_hooks.ts';
import {
	palette_variants,
	intent_variants,
	intent_hue_defaults,
	color_scheme_variants
} from './variable_data.ts';
import { CSS_NUMBER_PATTERN } from './ramps.ts';
import { find_similar_variable_name } from './css_variable_utils.ts';
import {
	NUMERIC_EPSILON,
	PALETTE_LETTER_MATCHER,
	SCALED_VAR_MATCHER,
	ThemeResolver,
	VAR_MATCHER,
	parse_css_number
} from './theme_resolver.ts';

/**
 * A structural lint finding. `error` marks a broken theme (bad shape, unknown
 * variable); `warning` is advisory (value doesn't match the knob's kind, sits
 * outside its safe range, or is a dark slot on a single-scheme-stanced theme).
 */
export interface ThemeLintIssue {
	level: 'error' | 'warning';
	/**
	 * Which check found it, so a tool can branch without reading `message`.
	 * Each code has one `level`.
	 */
	code: ThemeLintCode;
	message: string;
	variable?: string;
}

/**
 * The check behind a `ThemeLintIssue`, one per check. The schema's refusals
 * are the two `*_malformed` codes, told apart by where the refused path lands.
 */
export type ThemeLintCode =
	/**
	 * Error: the `Theme` schema refuses the theme outside a variable entry, the
	 * `variables` list included.
	 */
	| 'theme_malformed'
	/** Error: the schema refuses a variable entry - its shape, an internal name, or a slot value. */
	| 'variable_malformed'
	/** Error: a name that is no declared variable or hook knob. */
	| 'variable_unknown'
	/** Warning: a contextual hook, which a theme is the wrong place to set. */
	| 'variable_hook'
	/** Warning: a dark slot under a single-scheme stance, which splits the one appearance. */
	| 'stance_dark_slot'
	/** Warning: a knob value outside its safe range. */
	| 'value_out_of_range'
	/** Warning: a knob value of the wrong form for its kind, or a length missing its unit. */
	| 'value_invalid'
	/** Warning: the accent hue sits too close to a status hue to tell them apart. */
	| 'accent_on_status_hue'
	/**
	 * Warning: an intent hue binds a palette letter whose chroma multiplier
	 * differs from the intent's.
	 */
	| 'binding_chroma_unpaired';

/**
 * The variable names a theme may set: the declared defaults plus the hook
 * knobs `style.css` consumes through `var()` fallbacks, leaving out the
 * internal ramp intermediates (`INTERNAL_VARIABLE_NAME_MATCHER`). The
 * authoring-side companion to `lint_theme`, for tooling that completes or
 * checks names before a theme is assembled.
 */
export const known_theme_variable_names: ReadonlySet<string> = new Set([
	...default_variables.flatMap((v) => (INTERNAL_VARIABLE_NAME_MATCHER.test(v.name) ? [] : v.name)),
	...theme_knob_hook_names
]);

// the internal intermediates, so the public spelling a theme may still use
// for one gets a pointer to the knobs rather than a bare unknown
const internal_variable_names: ReadonlySet<string> = new Set(
	default_variables.flatMap((v) => (INTERNAL_VARIABLE_NAME_MATCHER.test(v.name) ? v.name : []))
);

// the names a theme may set over a configured set: the shipped ones plus the
// set's own, internal intermediates left out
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

const PERCENT_MATCHER = new RegExp(`^(${CSS_NUMBER_PATTERN})%$`, 'u');
const TIME_MATCHER = new RegExp(`^(${CSS_NUMBER_PATTERN})(s|ms)$`, 'u');

// length knobs read inside `max()`, where even 0 needs a unit
const UNIT_REQUIRED_LENGTHS: ReadonlySet<string> = new Set(['border_radius_min']);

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
				message: `${variable} ${slot} ${trimmed} is outside the safe range [${knob.range[0]}, ${
					knob.range[1]
				}], the design envelope (knowingly exceedable)`,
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
			// freeform past this one check: a bare number is never a length, and
			// a bare 0 fails where the value lands inside `max()`/`min()`, which
			// can't compare a unitless 0 against lengths
			if (number !== null && (number !== 0 || UNIT_REQUIRED_LENGTHS.has(knob.name))) {
				issues.push({
					level: 'warning',
					code: 'value_invalid',
					message: `${variable} ${slot} "${value}" needs a unit like rem or px - a bare number invalidates every value that reads it`,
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

// maps one schema issue onto a `ThemeLintIssue`, naming the variable it landed on
// when the path points into `variables` - the schema reports
// the whole theme at once, so the path is what carries the location. An
// unknown key is reported at the object holding it, naming the key, and a
// failure with no text of fuz_css's own reads as what was expected and received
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

/**
 * Options for `lint_theme`.
 */
export interface LintThemeOptions {
	/**
	 * The variable set the theme overlays, when it isn't the defaults - a
	 * build's configured `variables`. Its names a theme may set join the
	 * shipped ones, so a theme setting a variable of the build's own isn't
	 * an unknown name; the internal intermediates stay out.
	 */
	variables?: Array<StyleVariable>;
}

/**
 * Lints a theme's structure: the `Theme` schema (errors), a known name per
 * variable (errors, with a warning instead for a contextual hook from
 * `style_hooks.ts`, which a theme shouldn't set), and advisory type/range
 * warnings for the knob-tier variables - including a pairing warning when an
 * intent hue binds a palette letter whose chroma multiplier differs from the
 * intent's own `*_chroma_scale` twin (a binding shares only the hue angle, so
 * the slot's chroma character is otherwise silently dropped), and a
 * separation warning when the accent hue lands within
 * `ACCENT_STATUS_HUE_SEPARATION` of a status hue. The value checks are
 * advisory and never an error. An empty array means the theme is structurally
 * valid.
 *
 * A shape failure returns on its own: the knob lint reads values the schema
 * hasn't vouched for, so it runs only over a theme that parsed. Takes
 * `unknown` so untrusted input (a theme restored from storage, a pasted
 * object) needs no cast to be checked. An unknown name's message suggests
 * the nearest known one, when one is close.
 *
 * @param theme - the theme to lint, untrusted
 * @param options - the variable set the theme overlays, when it isn't the defaults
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
			// knobs, not a near name, which would be another internal one's
			let detail: string;
			if (internal_variable_names.has(`_${valid.name}`)) {
				detail = ` - the ramp intermediates are internal (--_${valid.name}), so a theme steers the ramps through their knobs and color stops instead`;
			} else {
				const similar = find_similar_variable_name(valid.name, known);
				detail = similar ? ` - did you mean "${similar}"?` : '';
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
	const resolver = new ThemeResolver(parsed.value);
	issues.push(...lint_binding_pairing(resolver));
	issues.push(...lint_accent_separation(parsed.value, resolver));
	return issues;
};

/**
 * How far in degrees the accent hue has to sit from each status hue before
 * `lint_theme` stops warning. At the chroma links and labels render at,
 * 12 degrees reads as one color with a shift (a red accent beside the default
 * orange caution) while 30 reads as two (a pink accent beside the default
 * red negative), so the threshold sits between them. The defaults' closest
 * accent and status pair, blue and cyan, is 40 degrees apart.
 */
export const ACCENT_STATUS_HUE_SEPARATION = 20;

// the separation lint: two intents at the same hue angle render the same
// color at every stop, so an accent that lands on a status hue makes links,
// focus, and selection indistinguishable from that status. Each scheme is
// read through its own effective slot, and a hue that won't resolve to a
// number is skipped rather than guessed at
const lint_accent_separation = (theme: Theme, resolver: ThemeResolver): Array<ThemeLintIssue> => {
	const issues: Array<ThemeLintIssue> = [];
	// a stanced theme renders one appearance, so name that scheme alone
	const stance = to_theme_stance(theme.scheme);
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

// the shorter way around the hue circle, for angles in any range
const hue_distance = (a: number, b: number): number => {
	const turn = (((a - b) % 360) + 360) % 360;
	return Math.min(turn, 360 - turn);
};

// the pairing lint: an intent hue bound to a palette letter (authored
// `var(--hue_X)` or the default binding) shares only the angle, so warn when
// the letter's chroma multiplier and the intent's twin disagree - the theme
// probably meant the character to follow the binding (the neutral is exempt:
// its character is `--neutral_chroma` by design)
const lint_binding_pairing = (resolver: ThemeResolver): Array<ThemeLintIssue> => {
	const issues: Array<ThemeLintIssue> = [];
	for (const intent of intent_variants) {
		const hue_name = `hue_${intent}`;
		const default_letter = intent_hue_defaults[intent];
		for (const scheme of color_scheme_variants) {
			// each scheme binds through its own effective slot, so a theme that
			// binds a muted letter in only one scheme still gets the warning
			const slot = resolver.authored(hue_name, scheme);
			// the reference form the resolver follows, so the lint sees every
			// binding the gates do
			const bound = slot === undefined ? undefined : VAR_MATCHER.exec(slot.trim())?.[1];
			const letter =
				slot === undefined
					? default_letter
					: bound === undefined
						? undefined
						: PALETTE_LETTER_MATCHER.exec(bound)?.[1];
			if (!letter) continue; // a literal angle binds no letter
			const letter_multiplier = resolver.resolve(`palette_${letter}_chroma_scale`, scheme);
			const intent_multiplier = resolver.resolve(`${intent}_chroma_scale`, scheme);
			if (
				letter_multiplier.ok &&
				intent_multiplier.ok &&
				Math.abs(letter_multiplier.value - intent_multiplier.value) > NUMERIC_EPSILON
			) {
				issues.push({
					level: 'warning',
					code: 'binding_chroma_unpaired',
					message: `${hue_name} binds palette letter ${letter} (chroma multiplier ${
						letter_multiplier.value
					}) but ${intent}_chroma_scale is ${
						intent_multiplier.value
					} - a binding shares only the hue angle, so set ${
						intent
					}_chroma_scale to carry the slot's chroma character`,
					variable: hue_name
				});
				break;
			}
		}
	}
	return issues;
};
