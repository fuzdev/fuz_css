/**
 * Builds what a render reads, the style-rule index and the variable graph, from the
 * generator's options.
 *
 * @internal
 *
 * @module
 */

import {
	type StyleRuleIndex,
	load_style_rule_index,
	create_style_rule_index,
	load_default_style_css
} from './style_rule_parser.ts';
import { type VariableDependencyGraph, build_baked_variable_graph } from './variable_graph.ts';
import { collect_declared_variables } from './css_bundled_resolution.ts';
import type { BaseCssOption } from './css_plugin_options.ts';
import type { StyleVariable, Theme } from './variable.ts';
import { default_variables } from './variables.ts';
import type { FsDeps } from './deps.ts';

/**
 * The stylesheet and variable graph in effect. Base styles and theme variables render from
 * them, and the app's hints are checked against them even for a layer that doesn't ship.
 */
export interface BundledCssResources {
	style_rule_index: StyleRuleIndex;
	variable_graph: VariableDependencyGraph;
}

export interface CreateBundledResourcesOptions {
	/**
	 * The `base_css` option, except that `null` loads the default stylesheet here, as
	 * `undefined` does.
	 */
	base_css: BaseCssOption;
	/**
	 * The variable set, resolved from the `variables` option (`resolve_variables_option`).
	 *
	 * @default default_variables
	 */
	variables?: Array<StyleVariable>;
	/** The theme to bake into the variables (`bake_theme`). */
	theme?: Theme | null;
	/**
	 * Whether the app configured `variables` (an array or a callback), so a
	 * build with no `theme` still gates them (`gate_configured_variables`).
	 */
	gate_variables?: boolean;
	/** The `theme_waivers` option: what the bake or the gates leave unreported. */
	theme_waivers?: ReadonlyArray<string>;
	/** Filesystem deps for loading the default `style.css`. */
	deps: FsDeps;
}

/**
 * Builds the style-rule index and the variable graph, even for a layer that doesn't ship.
 *
 * @throws Error if the default `style.css` can't be read, or if `base_css` isn't valid CSS, or its callback throws or returns something other than a string
 */
export const create_bundled_resources = async (
	options: CreateBundledResourcesOptions
): Promise<BundledCssResources> => {
	const {
		base_css,
		variables = default_variables,
		theme,
		gate_variables,
		theme_waivers,
		deps
	} = options;

	let style_rule_index: StyleRuleIndex;
	if (typeof base_css === 'string') {
		// an addition after the default stylesheet, reported at its own lines
		style_rule_index = create_style_rule_index(base_css, await load_default_style_css(deps));
	} else if (typeof base_css === 'function') {
		// callback to modify the default CSS
		const result: unknown = base_css(await load_default_style_css(deps));
		if (typeof result !== 'string') {
			throw new Error(
				`The base_css callback must return a CSS string, got ${
					result === null ? 'null' : typeof result
				}`
			);
		}
		style_rule_index = create_style_rule_index(result);
	} else {
		// default style.css (undefined or null)
		style_rule_index = await load_style_rule_index(deps);
	}

	return {
		style_rule_index,
		variable_graph: build_baked_variable_graph(
			variables,
			theme,
			gate_variables,
			theme_waivers,
			// every rule's, since which ones ship isn't known yet
			theme
				? collect_declared_variables(style_rule_index, style_rule_index.rules.keys())
				: undefined
		)
	};
};
