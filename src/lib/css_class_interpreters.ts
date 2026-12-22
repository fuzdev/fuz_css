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
 * Resolves CSS literals such as `display:flex`, and fails a name that looks like one but
 * doesn't parse. Returns null for a name not shaped like `a:b`, and for a literal that has a
 * modifier, like `marker:color:red`.
 *
 * Modifiers are stripped before an interpreter runs (`CssClassInterpreter`), so
 * `hover:opacity:80%` arrives as `opacity:80%`.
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
 * @throws Error if a callback returns something other than an array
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
