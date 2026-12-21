/**
 * The builtin class interpreters, which resolve a class by pattern rather
 * than by name - the CSS-literal interpreter (`display:flex`).
 *
 * @module
 */

import type { CssClassInterpreter } from './css_class_definitions.ts';
import type { ClassInterpretersOption } from './css_plugin_options.ts';
import {
	is_possible_css_literal,
	parse_css_literal,
	has_modifiers,
	render_declaration
} from './css_literal.ts';

/**
 * Interpreter for CSS-literal classes (e.g., `display:flex`, `opacity:80%`).
 * Modifiers (`hover:opacity:80%`) are stripped by the generator before an
 * interpreter runs, so a literal reaching it is exactly `property:value`.
 * A broken literal fails under the parser's code, and the generator only
 * warns for the codes a class from another CSS framework can draw
 * (`class_property_unknown`, `class_modifier_unknown`,
 * `class_value_uncontained`) when nobody named the class explicitly.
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

		// the generator strips modifiers first, so a remaining one means the
		// segment wasn't a property:value pair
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

/**
 * Collection of all builtin interpreters for dynamic CSS class generation.
 * Modifier handling isn't an interpreter - the generator strips modifiers
 * from every class name and applies them to whatever the base resolves to.
 */
export const css_class_interpreters: Array<CssClassInterpreter> = [css_literal_interpreter];

/**
 * Resolves the `class_interpreters` option against the builtin interpreters.
 * An array is prepended to them, so its interpreters see a class before the
 * CSS-literal one, whose failure for a colon-shaped name would stop the
 * search; a callback receives a copy of them and returns the interpreters to
 * use, and `null` is no interpreters, so no literal classes.
 *
 * @param option - the `class_interpreters` option
 * @returns the interpreters to generate with
 * @throws Error - if a callback returns something other than an array
 */
export const resolve_class_interpreters = (
	option: ClassInterpretersOption
): Array<CssClassInterpreter> => {
	if (typeof option === 'function') {
		const result: unknown = option([...css_class_interpreters]);
		if (!Array.isArray(result)) {
			throw new Error(
				`The class_interpreters callback must return an array of interpreters, got ${
					result === null ? 'null' : typeof result
				}`
			);
		}
		return result as Array<CssClassInterpreter>;
	}
	if (option === null) return [];
	return option ? [...option, ...css_class_interpreters] : css_class_interpreters;
};
