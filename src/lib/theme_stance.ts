/**
 * The scheme mirror, which makes a single-scheme theme look the same in both color schemes.
 *
 * It's apart from `theme.ts` because it needs the values of `scheme_adaptive_variables.ts`,
 * which only a single-scheme theme uses.
 *
 * @module
 */

import { scheme_adaptive_variables } from './scheme_adaptive_variables.ts';
import type { StyleVariable, Theme } from './variable.ts';
import type { ColorScheme } from './variable_data.ts';
import { to_theme_stance, type ResolvedTheme } from './theme.ts';

/**
 * Computes the `scheme_mirror` of a `ResolvedTheme`: each variable that has a `dark` value,
 * with the value of the theme's one scheme as its `base`. A `base` in the `fuz.theme` layer
 * beats the defaults' dark values whatever their specificity, so it holds in both schemes.
 *
 * The mirror depends on the scheme and `variables` alone, not on the theme. The renderer
 * skips the names the theme sets itself.
 *
 * @param variables - the set to mirror, which can hold variables with one value too. Defaults
 *   to `scheme_adaptive_variables`. A light mirror leaves out a variable with no `base`.
 */
export const compute_scheme_mirror = (
	scheme: ColorScheme,
	variables: Array<StyleVariable> = scheme_adaptive_variables
): Array<StyleVariable> => {
	const mirrored: Array<StyleVariable> = [];
	for (const v of variables) {
		if (v.dark === undefined) continue; // the same in both schemes already
		const value = scheme === 'dark' ? v.dark : v.base;
		if (value !== undefined) mirrored.push({ name: v.name, base: value });
	}
	return mirrored;
};

/**
 * Resolves a theme for `render_theme_style`: a single-scheme theme gets its mirror beside
 * it, and a dual-scheme theme needs nothing, so any theme can be passed. The result's
 * `theme` is the same reference, unchanged, and is what to persist.
 */
export const resolve_theme_stance = (theme: Theme): ResolvedTheme => {
	const stance = to_theme_stance(theme.scheme);
	return stance ? { theme, scheme_mirror: compute_scheme_mirror(stance) } : { theme };
};
