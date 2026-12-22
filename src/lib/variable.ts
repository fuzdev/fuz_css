/**
 * The schemas of a theme and its style variables, with helpers that parse a theme and copy
 * one for storage.
 *
 * They're apart from `theme.ts`, which imports only their types, so that rendering a theme
 * doesn't load the schema library.
 *
 * @module
 */

import * as s from '@fuzdev/fuz_schema/schema.ts';
import { meta } from '@fuzdev/fuz_schema/meta.ts';

import { css_comment_is_contained, css_value_is_contained } from './css_containment.ts';

/**
 * Matches a public style variable name, without the `--`: the only form of name a theme
 * may set. `lint_theme` checks that the variable exists.
 */
export const STYLE_VARIABLE_NAME_MATCHER = /^[a-z][a-z0-9_]*(?<!_)$/;

/**
 * Matches an internal variable name: a leading underscore before a public name. These are
 * the private numbers behind the color stops (`_palette_lightness_30`), which
 * `default_variables` declares and a theme can't set.
 */
export const INTERNAL_VARIABLE_NAME_MATCHER = /^_[a-z][a-z0-9_]*(?<!_)$/;

const INTERNAL_NAME_ERROR =
	'internal ramp variable - a theme steers the ramps through their knobs and color stops and cannot set one';

const to_name_error = (name: unknown): string =>
	typeof name === 'string' && INTERNAL_VARIABLE_NAME_MATCHER.test(name)
		? INTERNAL_NAME_ERROR
		: 'invalid style variable name';

export const StyleVariableName = s.pipe(
	s.string,
	s.message(
		s.regex(STYLE_VARIABLE_NAME_MATCHER, 'a style variable name'),
		'invalid style variable name'
	)
);
export type StyleVariableName = s.Infer<typeof StyleVariableName>;

/** A slot's value. It renders verbatim into a declaration, so it has to stay inside it. */
const StyleVariableValue = s.pipe(
	s.string,
	s.message(s.regex(/\S/u, 'a non-blank value'), 'must not be blank'),
	s.message(
		s.check<string>(css_value_is_contained, 'a contained CSS value'),
		'must be a single contained CSS value'
	)
);

const StyleVariableFields = s.object({
	name: s.pipe(
		s.string,
		s.message(
			s.check((name: string) => STYLE_VARIABLE_NAME_MATCHER.test(name), 'a style variable name'),
			(_issue, name) => to_name_error(name)
		)
	),
	base: s.optional(StyleVariableValue),
	dark: s.optional(StyleVariableValue),
	summary: s.optional(
		s.pipe(
			s.string,
			s.message(
				s.check<string>(css_comment_is_contained, 'a contained CSS comment'),
				'must not close a CSS comment'
			)
		)
	)
});
type StyleVariableFields = s.Infer<typeof StyleVariableFields>;

const slots_differ = (v: StyleVariableFields): boolean =>
	!(v.base !== undefined && v.dark !== undefined && v.base === v.dark);

/**
 * Refuses equal slots. It's written by hand because an `s.check` step's issue lands on the
 * whole variable, and this one belongs on `dark`, the slot an editor points at.
 */
const StyleVariableSlotsDiffer: s.Schema<
	StyleVariableFields,
	StyleVariableFields,
	'check',
	typeof slots_differ
> = {
	kind: 'check',
	def: slots_differ,
	run: (v, ctx) => {
		if (slots_differ(v)) return v;
		const count = ctx.issues?.length ?? 0;
		s.fail(ctx, 'check', v.dark, 'a dark value that differs from base');
		// past the parse's issue cap `fail` builds none, so read only the one it added
		const issue = ctx.probe ? undefined : ctx.issues?.[count];
		if (issue) {
			issue.path = ['dark'];
			issue.message = 'base and dark must differ when both specified';
		}
		return v;
	}
};

/**
 * A style variable: a custom property's name, without the `--`, and its value in each color
 * scheme. `base` applies in both schemes, and `dark` replaces it in the dark one. There's no
 * light-only slot.
 *
 * In a theme, `base` alone replaces the default's dark value too, and `dark` alone leaves
 * the light scheme at the default.
 *
 * The schema wants at least one slot. It refuses more than the type does, with a message
 * naming the problem. That includes an internal name (`INTERNAL_VARIABLE_NAME_MATCHER`),
 * which `default_variables` has, so that array doesn't parse as a theme's `variables`.
 */
export const StyleVariable = s.pipe(
	StyleVariableFields,
	s.message(
		s.check(
			(v: StyleVariableFields) => v.base !== undefined || v.dark !== undefined,
			'base or dark'
		),
		'must have at least one of base or dark'
	),
	StyleVariableSlotsDiffer
);
export type StyleVariable = s.Infer<typeof StyleVariable>;

/**
 * A theme's single-scheme stance: a `'light'` or `'dark'` theme renders that
 * one appearance in both color schemes. A theme with both appearances, light
 * and dark from each variable's slots, has no `scheme` at all.
 */
export const ThemeScheme = s.message(
	s.literals(['light', 'dark']),
	"expected 'light' or 'dark', or no scheme for a theme with both"
);
export type ThemeScheme = s.Infer<typeof ThemeScheme>;

/**
 * A theme as it's authored and stored: the style variables it sets over the defaults. The
 * schema refuses an unknown key, so data derived from a theme travels beside it instead
 * (`ResolvedTheme`).
 */
export const Theme = s.object({
	name: s.pipe(s.string, s.message(s.min_length(1), 'must be non-empty')),
	/**
	 * Who or what the theme is for, then what it looks like, in a sentence or
	 * two for a theme picker to show beside the name. Never rendered into CSS.
	 */
	summary: meta(s.optional(s.string), {
		description: 'who or what the theme is for, then what it looks like, for theme pickers'
	}),
	variables: s.array(StyleVariable),
	/**
	 * The one color scheme the theme is made for, absent for a theme with both. It pins
	 * `color-scheme`, so form controls and native scrollbars agree.
	 *
	 * Render such a theme through `resolve_theme_stance`. Without it, the variables the
	 * theme doesn't set still follow the page's scheme.
	 *
	 * Give its variables a `base` alone, since a `dark` value makes the two schemes differ.
	 */
	scheme: meta(s.optional(ThemeScheme), {
		description: 'the one color scheme the theme renders in, both when absent'
	})
});
export type Theme = s.Infer<typeof Theme>;

/** The wire fields, read from the schema so that the list can't drift from it. */
const THEME_FIELDS = Object.keys(Theme.def) as Array<keyof Theme>;

/**
 * Copies a theme's wire fields (`name`, `summary`, `variables`, `scheme`) to a new object,
 * for storage or another process. Anything else on the theme is dropped, such as a
 * `scheme_mirror` or an app's UI state. A field that is `undefined` is left out, and
 * `variables` is the same array.
 *
 * It doesn't validate. An object from outside, cast to `Theme` at the call, comes back with
 * whichever wire fields it has, for `parse_theme` to judge. `null` throws.
 */
export const to_wire_theme = (theme: Theme): Theme => {
	const wire: Record<string, unknown> = {};
	for (const field of THEME_FIELDS) {
		const value = theme[field];
		if (value !== undefined) wire[field] = value;
	}
	return wire as Theme;
};

/**
 * Parses untrusted input, such as a theme restored from storage, or gives `null` when it
 * doesn't match the `Theme` schema. `s.parse(Theme, value)` says why it doesn't.
 *
 * A theme that sets a variable fuz_css doesn't have still parses. `lint_theme` checks the
 * names and values too.
 */
export const parse_theme = (value: unknown): Theme | null => {
	const parsed = s.parse(Theme, value);
	return parsed.ok ? parsed.value : null;
};
