/**
 * `@property` registrations for the private ramp numbers.
 *
 * An unregistered custom property substitutes as text, so a color stop carries
 * the whole `calc()` behind each number it reads and evaluates it again.
 * Registered as a `<number>`, each one computes once and inherits as a
 * number. Only speed depends on it: a browser without `@property`, and a
 * shadow tree, which ignores the rule, compute the same colors from the text.
 *
 * @internal
 *
 * @module
 */

import { create_theme_resolver } from './theme_resolver.ts';
import { INTERNAL_VARIABLE_NAME_MATCHER } from './variable.ts';

const format_registered_number = (n: number): string => String(Math.round(n * 1e6) / 1e6);

/**
 * Renders the `@property` rules for the private ramp numbers among `names`,
 * one per line, for the top level of a stylesheet. Any other name is skipped.
 *
 * The initial value is the default's light-scheme value rather than 0, because
 * it's what a knob holding something other than a number falls back to: at 0
 * that knob would paint the stops it reaches black.
 *
 * @param names - variable names, without the `--` prefix
 * @returns the rules, or an empty string when no name is a private ramp number
 */
export const render_variable_registrations = (names: Iterable<string>): string => {
	const resolver = create_theme_resolver({ name: 'defaults', variables: [] });
	const rules: Array<string> = [];
	for (const name of names) {
		if (!INTERNAL_VARIABLE_NAME_MATCHER.test(name)) continue;
		const value = resolver.resolve(name, 'light');
		if (value === null) continue;
		rules.push(
			`@property --${name} { syntax: '<number>'; inherits: true; initial-value: ${format_registered_number(value)}; }`
		);
	}
	return rules.join('\n');
};
