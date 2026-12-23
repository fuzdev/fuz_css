/**
 * `compile_theme`, which derives a theme's scheme mirror, runs the gates, and lints it in
 * one call.
 *
 * It's apart from `theme_gates.ts` so that the gates can be imported without the lint and
 * the schemas it parses with.
 *
 * @module
 */

import type { StyleVariable, Theme } from './variable.ts';
import type { ColorScheme } from './variable_data.ts';
import {
	merge_repeated_names,
	overlay_style_variable,
	to_theme_stance,
	type ResolvedTheme
} from './theme.ts';
import { compute_scheme_mirror } from './theme_stance.ts';
import { gate_theme, type ThemeGateReport } from './theme_gates.ts';
import { lint_theme, type ThemeLintIssue } from './theme_lint.ts';
import { default_variables } from './variables.ts';
import { contain_variable } from './css_containment.ts';

/**
 * A theme with its scheme mirror, gate report, and lint. It renders as
 * `render_theme_style(compiled)`.
 */
export interface CompiledTheme extends ResolvedTheme {
	/** The input theme, the same reference and unchanged. */
	theme: Theme;
	/** The mirror for a single-scheme theme (`ThemeDerived`), `undefined` for a dual one. */
	scheme_mirror: Array<StyleVariable> | undefined;
	gates: ThemeGateReport;
	lint: Array<ThemeLintIssue>;
}

export interface CompileThemeOptions {
	/**
	 * The variable set that the theme overlays, when it isn't the defaults, such as a build's
	 * configured `variables`. A name it repeats counts as its last entry, the one a build
	 * renders.
	 *
	 * - The mirror is made from this set alone, so a partial set gives a partial mirror.
	 * - The gates measure the set's values beneath the theme's own. For a variable the set
	 *   lacks, they measure the default.
	 * - The lint takes it as its own `variables` option (`LintThemeOptions`).
	 */
	variables?: Array<StyleVariable>;
}

/**
 * Compiles a theme: computes its scheme mirror, runs the gates (`gate_theme`), and lints it
 * (`lint_theme`). What they find is in the result, and nothing is thrown for it.
 *
 * Parse an untrusted theme first (`parse_theme`), since a malformed one can throw.
 */
export const compile_theme = (theme: Theme, options: CompileThemeOptions = {}): CompiledTheme => {
	// each name once, so the mirror re-slots the entry that renders, and no null
	// entry (untyped data), which renders nothing
	const variables = options.variables && dedupe_style_variables(options.variables).filter((v) => v);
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
 * A configured variable set with each name once. A repeated name keeps its last entry, the
 * one a build renders, at its first position. An entry without a string name (untyped data)
 * is kept, for `contain_variable` to report.
 *
 * @internal
 *
 * @returns `variables` itself when no name repeats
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

/**
 * The theme the gates measure: the configured variables that differ from their default or
 * have no default, beneath the theme's own. Under a stance they're re-slotted as the mirror
 * re-slots them. When there are none, it's the theme itself.
 *
 * It folds in every such variable rather than the names the gates read, since a role's
 * reference can reach any name. The private ones stay out, as a theme can't set one.
 */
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
	for (const [name, v] of merge_repeated_names(theme.variables)) {
		const beneath = configured.get(name);
		// a null slot (untyped data) is no slot, and an entry with none leaves what's beneath
		const own = { ...v, base: v.base ?? undefined, dark: v.dark ?? undefined };
		const slotless = own.base === undefined && own.dark === undefined;
		by_name.set(name, slotless && beneath ? beneath : overlay_style_variable(beneath, own));
	}
	return { ...theme, variables: [...by_name.values()] };
};
