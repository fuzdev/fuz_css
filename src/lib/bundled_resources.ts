/**
 * Construction of the bundled CSS resources (style-rule index and variable
 * graph) the generator core renders with.
 *
 * The Vite plugin loads them eagerly at dev-server startup and on first
 * virtual-module access in a build, once per plugin instance, through
 * `css_generator.ts`. This keeps their construction from the options in one
 * place.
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
import type { BaseCssOption } from './css_plugin_options.ts';
import type { StyleVariable, Theme } from './variable.ts';
import { default_variables } from './variables.ts';
import type { FsDeps } from './deps.ts';

/**
 * The stylesheet and variable graph in effect: what base styles and theme
 * variables render from, and what hints are checked against for a layer
 * that doesn't ship. Build via `create_bundled_resources`.
 */
export interface BundledCssResources {
	style_rule_index: StyleRuleIndex;
	variable_graph: VariableDependencyGraph;
}

export interface CreateBundledResourcesOptions {
	/**
	 * The `base_css` option: a string appended to the default stylesheet, a
	 * callback over it, or the default (`undefined` or `null`).
	 */
	base_css: BaseCssOption;
	/**
	 * The configured variable set, resolved from the `variables` option
	 * (`resolve_variables_option`), or the defaults when omitted.
	 */
	variables?: Array<StyleVariable>;
	/**
	 * Optional theme baked into the variables, overlaid last-wins by name with
	 * the mirror `bake_theme` (`theme_bake.ts`) derives for it.
	 */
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
 * Builds the bundled CSS resources from generator options. The style-rule
 * index is always built, even when only theme output is enabled - from the
 * default `style.css`, with what `base_css` adds or as its callback returns it.
 *
 * @throws Error - if `base_css` supplies something that isn't parseable CSS, including a callback that returns a non-string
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
		variable_graph: build_baked_variable_graph(variables, theme, gate_variables, theme_waivers)
	};
};
