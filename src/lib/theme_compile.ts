/**
 * The compile step for a theme: the stance mirror derived from it, with the
 * gates and the lint run over that rendering, in one call. The build-time
 * bake (`bake_theme` in `theme_bake.ts`) compiles over the configured
 * variable set the same way.
 *
 * Apart from `theme_gates.ts` so the gates stay importable without the lint
 * (`lint_theme`) and the schemas it parses with.
 *
 * @module
 */

import type { StyleVariable, Theme } from './variable.ts';
import type { ColorScheme } from './variable_data.ts';
import { overlay_style_variable, to_theme_stance, type ResolvedTheme } from './theme.ts';
import { compute_scheme_mirror } from './theme_stance.ts';
import { gate_theme, type ThemeGateReport } from './theme_gates.ts';
import { lint_theme, type ThemeLintIssue } from './theme_lint.ts';
import { default_variables } from './variables.ts';
import { contain_variable } from './css_containment.ts';

/**
 * The output of `compile_theme`: the input theme with the stance mirror
 * derived from it, plus the gate report and lint over that rendering. Renders
 * as `render_theme_style(compiled)`.
 */
export interface CompiledTheme extends ResolvedTheme {
	/** The input theme, the same reference - compiling never edits it. */
	theme: Theme;
	/** The stance mirror for a single-scheme theme, `undefined` for a dual one. */
	scheme_mirror: Array<StyleVariable> | undefined;
	/** The gates over the theme, from `gate_theme`. */
	gates: ThemeGateReport;
	/** The theme's lint, from `lint_theme`. */
	lint: Array<ThemeLintIssue>;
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
	 * the mirror re-slots it, unless the theme sets the name), so the gates
	 * measure what renders: a retuned knob, role, or color stop, and a variable
	 * of the build's own that a role points at. Only what a gate reads reaches the report, so a folded
	 * variable no gate reads changes nothing, and one the gates read but can't
	 * evaluate lands in `unchecked`. The lint knows the set's names, so a
	 * theme may set a variable of the build's own, and the theme comes back
	 * unfolded. A partial set mirrors only what it
	 * contains, and the gates still measure the default for anything it leaves
	 * out. A name the set repeats counts as its last entry, the one that
	 * renders.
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
	// each name once, so the mirror re-slots the entry that renders
	const variables = options.variables && dedupe_style_variables(options.variables);
	const stance = to_theme_stance(theme.scheme);
	const measured = variables ? fold_configured_variables(theme, variables, stance) : theme;
	return {
		theme,
		scheme_mirror: stance ? compute_scheme_mirror(stance, variables) : undefined,
		gates: gate_theme(measured),
		lint: lint_theme(theme, { variables })
	};
};

/**
 * A variable set with each name once: a repeated name keeps its last entry,
 * the one that renders, at its first position. An entry without a string
 * name (untyped data) is kept as is, for containment to report.
 *
 * @internal Shared with `variable_graph.ts` - not stable API.
 *
 * @param variables - the variable set
 * @returns the set with each name once, `variables` itself when none repeats
 */
export const dedupe_style_variables = (variables: Array<StyleVariable>): Array<StyleVariable> => {
	const by_name: Map<unknown, StyleVariable> = new Map();
	for (const v of variables) {
		const name: unknown = v?.name;
		by_name.set(typeof name === 'string' ? name : Symbol(), v);
	}
	return by_name.size === variables.length ? variables : [...by_name.values()];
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
	const configured: Map<string, StyleVariable> = new Map();
	for (const v of variables) {
		if (typeof v.name !== 'string' || v.name.startsWith('_')) continue;
		// each name comes once (`compile_theme` deduplicates), so an entry left
		// out here leaves nothing of its name behind
		const fallback = defaults_by_name.get(v.name);
		const contained =
			fallback && v.base === fallback.base && v.dark === fallback.dark ? null : contain_variable(v);
		if (!contained) continue;
		configured.set(v.name, contained);
		by_name.set(
			v.name,
			(stance ? compute_scheme_mirror(stance, [contained])[0] : undefined) ?? contained
		);
	}
	if (!by_name.size) return theme;
	// the mirror yields to a name the theme sets, so beneath the theme's own
	// value sits the configured one with its own slots
	for (const v of theme.variables)
		by_name.set(v.name, overlay_style_variable(configured.get(v.name), v));
	return { ...theme, variables: [...by_name.values()] };
};
