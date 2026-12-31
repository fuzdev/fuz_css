/**
 * Parsing and validation of CSS-literal classes (`display:flex`,
 * `hover:opacity:80%`), and of the modifiers at the front of any class.
 *
 * The parts of a class come out separate here, and `generate_classes_css` makes
 * the selector, media query, and color scheme from its modifiers.
 *
 * @internal
 *
 * @module
 */

import { levenshtein_distance } from '@fuzdev/fuz_util/string.ts';

import {
	css_custom_property_name_is_contained,
	css_value_is_contained,
	strip_css_strings
} from './css_containment.ts';
import { type InterpreterDiagnostic } from './diagnostics.ts';
import {
	get_modifier,
	get_all_modifier_names,
	to_modifier_argument_hint,
	type ModifierDefinition
} from './modifiers.ts';

//
// Types
//

/** The parts of a CSS-literal class. The modifiers are as in `ExtractedModifiers`. */
export interface ParsedCssLiteral {
	/** The whole class name, modifiers included. */
	class_name: string;
	media: ModifierDefinition | null;
	ancestor: ModifierDefinition | null;
	states: Array<ModifierDefinition>;
	pseudo_element: ModifierDefinition | null;
	property: string;
	/** The value as it renders, from `format_css_value`. */
	value: string;
}

/** A parsed class with its warnings in `diagnostics`, null when it has none, or the one error. */
export type CssLiteralParseResult =
	| { ok: true; parsed: ParsedCssLiteral; diagnostics: Array<InterpreterDiagnostic> | null }
	| { ok: false; error: InterpreterDiagnostic };

/** The modifiers of a class, by type. */
export interface ExtractedModifiers {
	media: ModifierDefinition | null;
	ancestor: ModifierDefinition | null;
	/** In alphabetical order by name. */
	states: Array<ModifierDefinition>;
	pseudo_element: ModifierDefinition | null;
}

/** The modifiers, with the segments after them in `remaining`, or what's wrong with them. */
export type ModifierExtractionResult =
	| { ok: true; modifiers: ExtractedModifiers; remaining: Array<string> }
	| { ok: false; error: InterpreterDiagnostic };

//
// CSS Property Validation
//

/**
 * The CSS property names `@webref/css` lists, without custom properties. The index is
 * read and a new set built on each call, so keep the result.
 */
export const load_css_properties = async (): Promise<Set<string>> => {
	const webref = await import('@webref/css');
	const indexed = await webref.default.index();
	return new Set(Object.keys(indexed.properties));
};

/**
 * The shape a property name must have when there's no property set to check it
 * against. The name renders verbatim, so this must admit nothing that could end its
 * declaration or rule.
 */
const PROPERTY_NAME_MATCHER = /^-?[a-z][\w-]*$/iu;

/**
 * Whether a property name can go in a declaration. A custom property (`--*`) can when
 * its name is a plain identifier (`css_custom_property_name_is_contained`), whatever
 * `properties` holds.
 *
 * @param properties - the names to accept, from `load_css_properties`, or null to check
 * only the name's shape
 */
export const is_valid_css_property = (
	property: string,
	properties: Set<string> | null
): boolean => {
	if (property.startsWith('--')) return css_custom_property_name_is_contained(property.slice(2));

	// with no properties provided, only check the name's shape
	if (!properties) return PROPERTY_NAME_MATCHER.test(property);

	return properties.has(property);
};

const find_closest_match = (typo: string, candidates: Iterable<string>): string | null => {
	let best_match: string | null = null;
	let best_distance = 3; // Only suggest if distance <= 2
	for (const candidate of candidates) {
		const distance = levenshtein_distance(typo, candidate);
		if (distance < best_distance) {
			best_distance = distance;
			best_match = candidate;
		}
	}
	return best_match;
};

/**
 * The property name closest to a mistyped one, or null when none is within a Levenshtein
 * distance of 2, or `properties` is null.
 */
export const suggest_css_property = (
	typo: string,
	properties: Set<string> | null
): string | null => (properties ? find_closest_match(typo, properties) : null);

/**
 * The name in `MODIFIERS` closest to a mistyped one, or null when none is within a
 * Levenshtein distance of 2.
 */
export const suggest_modifier = (typo: string): string | null =>
	find_closest_match(typo, get_all_modifier_names());

//
// Value Formatting
//

/**
 * A class name's value as CSS. Each `~` becomes a space, inside a quoted string too, and
 * a trailing `!important` gets exactly one space before it.
 */
export const format_css_value = (value: string): string => {
	let result = value.replace(/~/g, ' ');
	result = result.replace(/\s*!important$/, ' !important');
	return result;
};

/**
 * The `!important` suffix as `format_css_value` leaves it. It's split off before the
 * containment check, which would reject its `!`.
 */
const IMPORTANT_SUFFIX_MATCHER = / !important$/;

/**
 * Matches a number in a `calc()`, `min()`, `max()`, or `clamp()` that runs into a `+` or `-`
 * and another digit, with no spaces between. The end of a longer function name (`minmax()`)
 * doesn't count, nor do digits in a name (`--gap-1-2`) or the sign of an exponent (`1e-5px`).
 * It's a heuristic, so it can miss one or flag a valid value.
 */
const CALC_MISSING_SPACE_PATTERN =
	/(?:calc|(?<![-\w\u{80}-\u{10FFFF}])(?:min|max|clamp))\([^)]*(?<![-\w\u{80}-\u{10FFFF}])[+-]?(?:\d*\.)?\d+(?:e[+-]?\d+|(?!e[+-]?\d))[%a-z]*[+-]\d/iu;

/**
 * A warning message for a value whose math function seems to lack the spaces CSS requires
 * around `+` and `-`, or null. Strings and urls aren't read.
 */
export const check_calc_expression = (value: string): string | null => {
	if (CALC_MISSING_SPACE_PATTERN.test(strip_css_strings(value))) {
		return `Possible invalid math function. CSS requires spaces around + and - in calc(), min(), max(), and clamp(). Use ~ for spaces: "calc(100%~-~20px)"`;
	}
	return null;
};

//
// Parsing
//

/**
 * Whether a class name is worth giving to `parse_css_literal`: it has a colon, and
 * doesn't start or end with one.
 */
export const is_possible_css_literal = (class_name: string): boolean => {
	// Must contain at least one colon, so it splits into at least two parts
	if (!class_name.includes(':')) return false;

	const parts = class_name.split(':');

	// First part should be non-empty (property or first modifier)
	if (parts[0] === '') return false;

	// Last part should be the value, shouldn't be empty
	if (parts[parts.length - 1] === '') return false;

	return true;
};

/**
 * Splits a class name at its colons, except those inside parentheses or a quoted
 * string. In a string a backslash escapes the next character, and parentheses don't
 * count. Two colons in a row have an empty segment between them, and so does a colon at
 * either end.
 *
 * A name with an unterminated string splits as if it held no quotes, so the
 * diagnostic it gets is the one its segments earn (an unknown modifier, or an
 * uncontained value).
 *
 * @example
 * ```ts
 * extract_segments('md:hover:display:flex') // => ['md', 'hover', 'display', 'flex']
 * extract_segments('before:content:"a:b"') // => ['before', 'content', '"a:b"']
 * ```
 */
export const extract_segments = (class_name: string): Array<string> =>
	split_segments(class_name, true) ?? split_segments(class_name, false)!;

/**
 * The split behind `extract_segments`. Without `quote_aware` a quote is an ordinary
 * character. With it, a string left open at the end returns null.
 */
const split_segments = (class_name: string, quote_aware: boolean): Array<string> | null => {
	const segments: Array<string> = [];
	let current = '';
	let paren_depth = 0;
	let quote: string | null = null;
	let escaped = false;

	for (const char of class_name) {
		if (quote !== null) {
			current += char;
			if (escaped) escaped = false;
			else if (char === '\\') escaped = true;
			else if (char === quote) quote = null;
		} else if (quote_aware && (char === '"' || char === "'")) {
			quote = char;
			current += char;
		} else if (char === '(') {
			paren_depth++;
			current += char;
		} else if (char === ')') {
			paren_depth--;
			current += char;
		} else if (char === ':' && paren_depth === 0) {
			segments.push(current);
			current = '';
		} else {
			current += char;
		}
	}

	if (quote !== null) return null;

	segments.push(current);

	return segments;
};

/**
 * Takes the modifiers at the front of a class's segments, up to the first segment that
 * isn't one. Modifiers that break the order or the limits `ModifierType` describes are
 * an error.
 *
 * @param segments - from `extract_segments`
 * @param class_name - named in the error, and not parsed
 */
export const extract_and_validate_modifiers = (
	segments: Array<string>,
	class_name: string
): ModifierExtractionResult => {
	let media: ModifierDefinition | null = null;
	let ancestor: ModifierDefinition | null = null;
	const states: Array<ModifierDefinition> = [];
	let pseudo_element: ModifierDefinition | null = null;

	let i = 0;
	for (; i < segments.length; i++) {
		const segment = segments[i]!;
		const modifier = get_modifier(segment);

		// If not a modifier, stop - remaining segments are the base class/property:value
		if (!modifier) {
			break;
		}

		// Validate order based on modifier type
		switch (modifier.type) {
			case 'media': {
				if (media) {
					return {
						ok: false,
						error: {
							code: 'class_modifier_conflict',
							level: 'error',
							message: `Multiple media modifiers not allowed`,
							identifier: class_name,
							suggestion: null
						}
					};
				}
				if (ancestor) {
					return {
						ok: false,
						error: {
							code: 'class_modifier_order',
							level: 'error',
							message: `Media modifier must come before ancestor modifier`,
							identifier: class_name,
							suggestion: `Move "${segment}" before "${ancestor.name}"`
						}
					};
				}
				if (states.length > 0) {
					return {
						ok: false,
						error: {
							code: 'class_modifier_order',
							level: 'error',
							message: `Media modifier must come before state modifiers`,
							identifier: class_name,
							suggestion: `Move "${segment}" before "${states[0]!.name}"`
						}
					};
				}
				if (pseudo_element) {
					return {
						ok: false,
						error: {
							code: 'class_modifier_order',
							level: 'error',
							message: `Media modifier must come before pseudo-element`,
							identifier: class_name,
							suggestion: `Move "${segment}" before "${pseudo_element.name}"`
						}
					};
				}
				media = modifier;
				break;
			}

			case 'ancestor': {
				if (ancestor) {
					return {
						ok: false,
						error: {
							code: 'class_modifier_conflict',
							level: 'error',
							message: `Modifiers "${ancestor.name}" and "${segment}" are mutually exclusive`,
							identifier: class_name,
							suggestion: null
						}
					};
				}
				if (states.length > 0) {
					return {
						ok: false,
						error: {
							code: 'class_modifier_order',
							level: 'error',
							message: `Ancestor modifier must come before state modifiers`,
							identifier: class_name,
							suggestion: `Move "${segment}" before "${states[0]!.name}"`
						}
					};
				}
				if (pseudo_element) {
					return {
						ok: false,
						error: {
							code: 'class_modifier_order',
							level: 'error',
							message: `Ancestor modifier must come before pseudo-element`,
							identifier: class_name,
							suggestion: `Move "${segment}" before "${pseudo_element.name}"`
						}
					};
				}
				ancestor = modifier;
				break;
			}

			case 'state': {
				if (pseudo_element) {
					return {
						ok: false,
						error: {
							code: 'class_modifier_order',
							level: 'error',
							message: `State modifiers must come before pseudo-element`,
							identifier: class_name,
							suggestion: `Move "${segment}" before "${pseudo_element.name}"`
						}
					};
				}
				// Check alphabetical order (full string comparison)
				if (states.length > 0) {
					const prev = states[states.length - 1]!;
					if (segment < prev.name) {
						return {
							ok: false,
							error: {
								code: 'class_modifier_order',
								level: 'error',
								message: `State modifiers must be in alphabetical order: "${prev.name}:${
									segment
								}" should be "${segment}:${prev.name}"`,
								identifier: class_name,
								suggestion: `Reorder to: ...${segment}:${prev.name}:...`
							}
						};
					}
				}
				states.push(modifier);
				break;
			}

			case 'pseudo-element': {
				if (pseudo_element) {
					return {
						ok: false,
						error: {
							code: 'class_modifier_conflict',
							level: 'error',
							message: `Multiple pseudo-element modifiers not allowed`,
							identifier: class_name,
							suggestion: null
						}
					};
				}
				pseudo_element = modifier;
				break;
			}
		}
	}

	return {
		ok: true,
		modifiers: { media, ancestor, states, pseudo_element },
		remaining: segments.slice(i)
	};
};

/**
 * Parses a CSS-literal class. Its last two segments are the property and the value, and
 * each one before them must be a modifier.
 *
 * The property and value render verbatim, so one that could end its declaration or
 * rule is an error. The check on the value (`css_value_is_contained`) is stricter than
 * CSS, so it also rejects some valid values, such as `--x:{}`. Set one in a stylesheet,
 * or quote it where CSS takes a string.
 *
 * @param css_properties - the property names to accept, as in `is_valid_css_property`
 */
export const parse_css_literal = (
	class_name: string,
	css_properties: Set<string> | null
): CssLiteralParseResult => {
	const segments = extract_segments(class_name);

	const has_empty_segment = segments.includes('');
	if (segments.length < 2 || has_empty_segment) {
		return {
			ok: false,
			error: {
				code: 'class_literal_syntax',
				level: 'error',
				message: `Invalid CSS-literal syntax: expected "property:value" format`,
				identifier: class_name,
				suggestion: has_empty_segment ? 'Remove the extra colon' : null
			}
		};
	}

	// Work backwards from end to find property:value
	// Everything before that is modifiers
	const value = segments[segments.length - 1]!;
	const property = segments[segments.length - 2]!;
	const modifier_segments = segments.slice(0, -2);

	let diagnostics: Array<InterpreterDiagnostic> | null = null;

	// Validate modifiers using shared validation logic
	const modifier_result = extract_and_validate_modifiers(modifier_segments, class_name);

	if (!modifier_result.ok) {
		return { ok: false, error: modifier_result.error };
	}

	// All segments should have been consumed as modifiers
	// If any remain, they're unknown modifiers (since we already separated property:value)
	if (modifier_result.remaining.length > 0) {
		const unknown = modifier_result.remaining[0]!;
		const hint = to_modifier_argument_hint(unknown);
		const suggestion = hint ? null : suggest_modifier(unknown);
		return {
			ok: false,
			error: {
				code: 'class_modifier_unknown',
				level: 'error',
				message: `Unknown modifier "${unknown}"`,
				identifier: class_name,
				suggestion: hint ?? (suggestion ? `Did you mean "${suggestion}"?` : null)
			}
		};
	}

	const { media, ancestor, states, pseudo_element } = modifier_result.modifiers;

	// Validate property
	if (!is_valid_css_property(property, css_properties)) {
		// a modifier in the property's place means that the class after it isn't generated:
		// a typo (`hover:p_mdd`), or a class that other CSS styles (`hover:selected`)
		if (get_modifier(property)) {
			return {
				ok: false,
				error: {
					code: 'class_property_unknown',
					level: 'error',
					message: `No utility class "${value}" for "${property}" to modify`,
					identifier: class_name,
					suggestion: null
				}
			};
		}
		// a modifier with an invalid argument lands here when only one segment
		// follows it (`min-width(800):p_md`)
		const hint = to_modifier_argument_hint(property);
		const suggestion = hint ? null : suggest_css_property(property, css_properties);
		return {
			ok: false,
			error: {
				code: 'class_property_unknown',
				level: 'error',
				message: `Unknown CSS property "${property}"`,
				identifier: class_name,
				suggestion: hint ?? (suggestion ? `Did you mean "${suggestion}"?` : null)
			}
		};
	}

	// Format value
	const formatted_value = format_css_value(value);

	// the value renders verbatim into the stylesheet, so one that could end its
	// declaration or rule would swallow the rules after it
	if (!css_value_is_contained(formatted_value.replace(IMPORTANT_SUFFIX_MATCHER, ''))) {
		return {
			ok: false,
			error: {
				code: 'class_value_uncontained',
				level: 'error',
				message: `Uncontained CSS value "${formatted_value}": it could end its declaration or rule`,
				identifier: class_name,
				suggestion:
					'Balance its quotes and brackets, and keep braces, comments, and escapes inside strings'
			}
		};
	}

	// Check for calc warnings
	const calc_warning = check_calc_expression(formatted_value);
	if (calc_warning) {
		(diagnostics ??= []).push({
			code: 'class_calc_spacing',
			level: 'warning',
			message: calc_warning,
			identifier: class_name,
			suggestion: `Use ~ for spaces in math functions`
		});
	}

	return {
		ok: true,
		parsed: {
			class_name,
			media,
			ancestor,
			states,
			pseudo_element,
			property,
			value: formatted_value
		},
		diagnostics
	};
};

//
// CSS Generation
//

/** The declaration alone (`opacity: 80%;`), without what the modifiers add. */
export const render_declaration = (parsed: ParsedCssLiteral): string => {
	return `${parsed.property}: ${parsed.value};`;
};

//
// Modifier Checks
//

export const has_modifiers = (parsed: ParsedCssLiteral): boolean => {
	return !!(parsed.media || parsed.ancestor || parsed.states.length > 0 || parsed.pseudo_element);
};

export const has_extracted_modifiers = (modifiers: ExtractedModifiers): boolean => {
	return !!(
		modifiers.media ||
		modifiers.ancestor ||
		modifiers.states.length > 0 ||
		modifiers.pseudo_element
	);
};
