/**
 * The compile step for a theme: the stance mirror derived from it, with the
 * gates and the lint run over that rendering, in one call. The build-time
 * bake (`bake_theme`) compiles over the configured variable set the same way.
 *
 * Apart from `theme_check.ts` so the gates stay importable without the lint
 * (`validate_theme`) and the schemas it parses with.
 *
 * @module
 */

import type { StyleVariable, Theme } from './variable.ts';
import type { ColorScheme } from './variable_data.ts';
import { overlay_style_variable, to_theme_stance, type ResolvedTheme } from './theme.ts';
import { compute_scheme_mirror } from './theme_stance.ts';
import { check_theme, type ThemeCheckReport } from './theme_check.ts';
import { validate_theme, type ThemeIssue } from './theme_validate.ts';
import { default_variables } from './variables.ts';
import { contain_variable } from './css_containment.ts';

/**
 * The output of `compile_theme`: the input theme with the stance mirror
 * derived from it, plus the gate report and lint over that rendering. Renders
 * as `render_theme_style(c.theme, c)`.
 */
export interface CompiledTheme extends ResolvedTheme {
	/** The input theme, the same reference - compiling never edits it. */
	theme: Theme;
	/** The stance mirror for a single-scheme theme, `undefined` for a dual one. */
	scheme_mirror: Array<StyleVariable> | undefined;
	/** The gates over the theme, from `check_theme`. */
	report: ThemeCheckReport;
	/** The theme's lint, from `validate_theme`. */
	issues: Array<ThemeIssue>;
}

/**
 * Options for `compile_theme`.
 */
export interface CompileThemeOptions {
	/**
	 * The variable set the theme overlays, when it isn't the defaults - a
	 * build's configured `variables`. The stance mirror re-slots this set
	 * rather than the defaults, and each variable it changes from the default
	 * or adds is folded in beneath the theme's own (re-slotted for a stance as
	 * the mirror re-slots it), so the gates measure what renders: a retuned
	 * knob, role, or color stop, and a variable of the build's own that a role
	 * points at. Only what a gate reads reaches the report, so a folded
	 * variable no gate reads changes nothing, and one the gates read but can't
	 * evaluate lands in `unchecked`. The lint runs on the theme as authored,
	 * and the theme comes back unfolded. A partial set mirrors only what it
	 * contains, and the gates still measure the default for anything it leaves
	 * out.
	 */
	variables?: Array<StyleVariable>;
}

/**
 * Compiles a theme: computes its stance mirror, checks the gates, and lints it.
 * The theme comes back as the same reference and never carries the derived
 * data, so compiling the same theme again gives the same result.
 *
 * @param theme - the theme to compile
 * @param options - the variable set the theme overlays, when it isn't the defaults
 * @returns the theme with its mirror, gate report, and lint
 */
export const compile_theme = (theme: Theme, options: CompileThemeOptions = {}): CompiledTheme => {
	const { variables } = options;
	const stance = to_theme_stance(theme.scheme);
	const measured = variables ? fold_configured_variables(theme, variables, stance) : theme;
	return {
		theme,
		scheme_mirror: stance ? compute_scheme_mirror(stance, variables) : undefined,
		report: check_theme(measured),
		issues: validate_theme(theme)
	};
};

const defaults_by_name: ReadonlyMap<string, StyleVariable> = new Map(
	default_variables.map((v) => [v.name, v])
);

// the theme the gates measure: the configured set's variables that differ
// from the defaults or have none, beneath the theme's own (re-slotted for a
// stance as the mirror re-slots them), or the theme itself when none do. It
// folds them all rather than the names the gates read, since the gates look
// up only those, and a role's reference can reach any name. The private
// intermediates stay out, as a theme can't set one
const fold_configured_variables = (
	theme: Theme,
	variables: Array<StyleVariable>,
	stance: ColorScheme | null
): Theme => {
	const by_name: Map<string, StyleVariable> = new Map();
	for (const v of variables) {
		if (typeof v.name !== 'string' || v.name.startsWith('_')) continue;
		// a repeated name renders its last entry, so an entry left out here
		// also drops an earlier one folded under the same name
		const fallback = defaults_by_name.get(v.name);
		const contained =
			fallback && v.base === fallback.base && v.dark === fallback.dark ? null : contain_variable(v);
		if (!contained) {
			by_name.delete(v.name);
			continue;
		}
		by_name.set(
			v.name,
			(stance ? compute_scheme_mirror(stance, [contained])[0] : undefined) ?? contained
		);
	}
	if (!by_name.size) return theme;
	for (const v of theme.variables)
		by_name.set(v.name, overlay_style_variable(by_name.get(v.name), v));
	return { ...theme, variables: [...by_name.values()] };
};
