/**
 * The builtin class interpreters, which resolve a class by pattern rather
 * than by name - the CSS-literal interpreter (`display:flex`).
 *
 * @module
 */

import type { CssClassInterpreter } from './css_class_definitions.ts';
import type { ClassInterpretersOption } from './css_plugin_options.ts';
import { to_type_label } from './option_labels.ts';
import {
	is_possible_css_literal,
	parse_css_literal,
	has_modifiers,
	render_declaration
} from './css_literal.ts';

/**
 * Resolves a CSS literal such as `display:flex`, and fails any other name shaped like `a:b`,
 * such as one with an unknown property. Returns null for a name of another shape, and for a
 * literal offered with its modifier, like `marker:color:red` (`CssClassInterpreter`).
 */
export const css_literal_interpreter: CssClassInterpreter = {
	pattern: /^.+:.+$/,
	interpret: (matched, ctx) => {
		const class_name = matched[0];

		if (!is_possible_css_literal(class_name)) {
			return null;
		}

		const result = parse_css_literal(class_name, ctx.css_properties);

		if (!result.ok) {
			const { message, suggestion, code } = result.error;
			return { ok: false, message, suggestion, code };
		}

		// a name can be offered with a modifier put back, like `marker:color:red`,
		// which isn't a property:value pair
		if (has_modifiers(result.parsed)) {
			return null;
		}

		if (result.diagnostics) {
			for (const { message, suggestion, code } of result.diagnostics) {
				ctx.warn(message, suggestion, code);
			}
		}

		return { ok: true, definition: { declaration: render_declaration(result.parsed) } };
	}
};

/** The builtin interpreters, which the `class_interpreters` option extends or replaces. */
export const css_class_interpreters: Array<CssClassInterpreter> = [css_literal_interpreter];

/**
 * The interpreters in effect for a `class_interpreters` option
 * (`CssClassOptions.class_interpreters`).
 *
 * @throws Error for an option of the wrong type, a callback that returns something other than an
 * array, or an entry that isn't an interpreter
 */
export const resolve_class_interpreters = (
	option: ClassInterpretersOption
): Array<CssClassInterpreter> => {
	if (typeof option === 'function') {
		const result: unknown = option([...css_class_interpreters]);
		if (!Array.isArray(result)) {
			throw new Error(
				`The class_interpreters callback must return an array of interpreters, got ${to_type_label(result)}`
			);
		}
		assert_interpreters(result);
		return result as Array<CssClassInterpreter>;
	}
	if (option === null) return [];
	if (option === undefined) return css_class_interpreters;
	if (!Array.isArray(option)) {
		throw new Error(
			`The class_interpreters option must be an array of interpreters, a callback, or null, got ${to_type_label(option)}`
		);
	}
	assert_interpreters(option);
	return [...option, ...css_class_interpreters];
};

/**
 * Throws for an entry without a RegExp `pattern` and an `interpret` function, which could
 * otherwise fail a render, or only the classes it matches.
 */
const assert_interpreters = (interpreters: Array<unknown>): void => {
	for (const [index, entry] of interpreters.entries()) {
		const { pattern, interpret } = (entry ?? {}) as Partial<CssClassInterpreter>;
		if (!(pattern instanceof RegExp) || typeof interpret !== 'function') {
			throw new Error(
				`class_interpreters entry ${index} must have a RegExp pattern and an interpret function`
			);
		}
	}
};
