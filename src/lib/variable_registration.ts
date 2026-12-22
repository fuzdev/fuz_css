/**
 * `@property` registrations for the private ramp numbers.
 *
 * An unregistered custom property substitutes as text, so a color stop carries the whole
 * `calc()` behind each number it reads and evaluates it again. Registered as a `<number>`,
 * each one computes once and inherits as a number. A browser that skips the registrations
 * computes the same colors from the text, except where a knob holds something other than a
 * number (`render_variable_registrations`).
 *
 * @internal
 *
 * @module
 */

import { format_ramp_number } from './ramps.ts';
import { create_theme_resolver } from './theme_resolver.ts';
import { INTERNAL_VARIABLE_NAME_MATCHER } from './variable.ts';

/**
 * Renders the `@property` rules for the private ramp numbers among `names`, one per line,
 * for the top level of a stylesheet. Any other name is skipped, so the result can be empty.
 *
 * On the root, a number falls back to its initial value when a knob behind it holds something
 * other than a number. So the initial value is fuz_css's own default in the light scheme
 * rather than 0, which as a lightness would paint the stops black.
 *
 * @param names - without the `--` prefix
 */
export const render_variable_registrations = (names: Iterable<string>): string => {
	const resolver = create_theme_resolver({ name: 'defaults', variables: [] });
	const rules: Array<string> = [];
	for (const name of names) {
		if (!INTERNAL_VARIABLE_NAME_MATCHER.test(name)) continue;
		const value = resolver.resolve(name, 'light');
		if (value === null) continue;
		rules.push(
			`@property --${name} { syntax: '<number>'; inherits: true; initial-value: ${format_ramp_number(value)}; }`
		);
	}
	return rules.join('\n');
};
