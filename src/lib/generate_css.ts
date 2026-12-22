/**
 * The pipeline from the classes, elements, and variables found in source to the final
 * CSS. It runs the class generation, the resolution of what ships, and the bundling in
 * turn. `css_generator.ts` loads its resources and dispatches the diagnostics it returns.
 *
 * @internal
 *
 * @module
 */

import type { Diagnostic, GenerationDiagnostic, SourceLocation } from './diagnostics.ts';
import { generate_classes_css } from './css_class_generation.ts';
import type { CssClassDefinition, CssClassInterpreter } from './css_class_definitions.ts';
import {
	FUZ_LAYER_ORDER_STATEMENT,
	render_baked_theme_style,
	type ResolvedTheme
} from './theme.ts';
import type { StyleVariable } from './variable.ts';
import type { ImportedOption } from './css_plugin_options.ts';
import {
	resolve_css,
	render_bundled_css,
	type CssResolutionResult
} from './css_bundled_resolution.ts';
import type { BundledCssResources } from './bundled_resources.ts';
import { extract_required_css_variables } from './css_variable_utils.ts';
import { default_variables } from './variables.ts';

/**
 * The names of the default variables. A reference to any other name that the configured
 * variables lack isn't reported, because it may be the app's own.
 */
const default_variable_names: ReadonlySet<string> = new Set(default_variables.map((v) => v.name));

/**
 * The error for default variables that the shipped base rules need and nothing defines,
 * or null. A rule needs its `StyleRuleBase.variables_required`, and whatever the values
 * of those variables require in turn.
 *
 * A variable is defined when theme output is on and the configured variables have it, or
 * when a shipped rule declares it for the whole document
 * (`StyleRuleBase.variables_defined`). One in `exclude_variables` counts
 * as defined too, because excluding it says that something else defines it.
 */
const check_base_css_variables_undefined = (
	resources: BundledCssResources,
	included_rule_indices: Set<number>,
	exclude_variables: Set<string> | null,
	include_theme: boolean
): GenerationDiagnostic | null => {
	const { style_rule_index, variable_graph } = resources;

	const required: Set<string> = new Set();
	const declared: Set<string> = new Set();
	for (const index of included_rule_indices) {
		const rule = style_rule_index.rules[index]!;
		for (const v of rule.variables_required) required.add(v);
		for (const v of rule.variables_defined) declared.add(v);
	}

	const undefined_variables: Set<string> = new Set();
	const visited: Set<string> = new Set();
	const visit = (name: string): void => {
		if (visited.has(name) || declared.has(name) || exclude_variables?.has(name)) return;
		visited.add(name);
		// with theme output off nothing in the graph is emitted (it holds the
		// defaults, for checking hints), so nothing in it counts
		const info = include_theme ? variable_graph.variables.get(name) : undefined;
		if (!info) {
			if (default_variable_names.has(name)) undefined_variables.add(name);
			return;
		}
		for (const value of [info.base_value, info.dark_value]) {
			if (value === undefined) continue;
			for (const dependency of extract_required_css_variables(value)) visit(dependency);
		}
	};
	for (const name of required) visit(name);
	if (undefined_variables.size === 0) return null;

	const list = [...undefined_variables]
		.sort()
		.map((v) => `--${v}`)
		.join(', ');
	return {
		phase: 'generation',
		code: 'base_css_variables_undefined',
		level: 'error',
		message: include_theme
			? `Base styles reference theme variables that the configured variables do not define: ${list}`
			: `Base styles reference theme variables, but theme output is off (variables: null): ${list}`,
		suggestion: include_theme
			? 'Define them in variables - a callback that replaces the defaults must keep these. For ones something else defines, list them in exclude_variables.'
			: "Set imported: 'theme' if the app imports theme.css itself, or remove variables: null to bundle the theme.",
		identifier: 'base_css',
		locations: null
	};
};

/**
 * The baked theme's own variables again, for the baked theme sublayer. It keeps only the
 * variables that ship, because a stance's mirror carries every scheme-adaptive default. A
 * stance's `color-scheme` renders even when no variable is left.
 */
const render_theme_overlay = (
	baked: ResolvedTheme,
	{ resolved_variables, section_schemes }: CssResolutionResult
): string => {
	const keep = (v: StyleVariable): boolean => resolved_variables.has(v.name);
	return render_baked_theme_style(
		{
			theme: { ...baked.theme, variables: baked.theme.variables.filter(keep) },
			scheme_mirror: baked.scheme_mirror?.filter(keep)
		},
		section_schemes
	);
};

/**
 * The utility classes alone, with the layer order statement, so that a `style.css` and
 * `theme.css` the app imports go beneath them whichever loads first.
 */
const render_utility_only_css = (utility_css: string): string =>
	utility_css
		? `${FUZ_LAYER_ORDER_STATEMENT}\n\n/* Utility Classes */\n${utility_css.trimEnd()}`
		: '';

/**
 * What was found in source, what to resolve it against, and the generator's options. The
 * `additional_` and `exclude_` fields are the options of the same names, which
 * `CssOutputOptions` describes.
 */
export interface GenerateCssOptions {
	/** The detected class names. It must include the ones in `explicit_classes`. */
	all_classes: Set<string>;
	/** Source locations per detected class, for diagnostics, or null for none. */
	all_classes_with_locations: Map<string, Array<SourceLocation> | null>;
	/**
	 * The classes named in `@fuz-classes` hints. One that nothing resolves is an error
	 * (`GenerateClassesCssOptions.explicit_classes`).
	 */
	explicit_classes: Set<string> | null;
	/**
	 * All detected HTML element names, `@fuz-elements` hints included - an
	 * element no rule targets is a no-op, hinted or not.
	 */
	all_elements: Set<string>;
	/**
	 * The variables named in `@fuz-variables` hints, which ship like the detected ones. One
	 * the theme lacks is an error, unless `exclude_variables` lists it.
	 */
	explicit_variables: Set<string> | null;
	extraction_diagnostics: Array<Diagnostic>;
	/**
	 * The variables referenced in source, without the `--`. One the theme lacks is ignored,
	 * because it may be the app's own.
	 */
	detected_css_variables: Iterable<string>;

	class_definitions: Record<string, CssClassDefinition | undefined>;
	interpreters: Array<CssClassInterpreter>;
	/**
	 * The property names a CSS literal can use, or null to check only a name's shape
	 * (`is_valid_css_property`).
	 */
	css_properties: Set<string> | null;

	/**
	 * Whether the base styles in `resources` ship. When false, their OS preference mappings
	 * still ship for a theme in effect, bundled or imported, unless the app imports the base.
	 */
	include_base: boolean;
	/**
	 * Whether the theme variables in `resources` ship, with the overlay of a baked theme
	 * (`VariableDependencyGraph.theme`).
	 */
	include_theme: boolean;
	/**
	 * The `imported` option, which `CssOutputOptions` describes. It doesn't turn off
	 * `include_base` or `include_theme`, so turn off what it covers.
	 */
	imported?: ImportedOption | null;
	/**
	 * The stylesheet and variables in effect, or null before they load. Without them only
	 * the utility classes render, variable hints go unchecked, and an explicit class that
	 * only the base styles have, such as `selected`, is an error.
	 */
	resources: BundledCssResources | null;

	additional_classes?: Iterable<string>;
	additional_elements?: Iterable<string> | 'all';
	additional_variables?: Iterable<string> | 'all';
	exclude_classes?: Iterable<string>;
	exclude_elements?: Iterable<string>;
	exclude_variables?: Iterable<string>;
}

/**
 * Applies `additional_classes` and `exclude_classes` to the detected classes. An
 * additional class counts as explicit, and has null locations even when it's also
 * detected.
 */
export const to_class_inputs = (
	options: Pick<
		GenerateCssOptions,
		| 'all_classes'
		| 'all_classes_with_locations'
		| 'explicit_classes'
		| 'additional_classes'
		| 'exclude_classes'
	>
): {
	all_classes: Set<string>;
	all_classes_with_locations: Map<string, Array<SourceLocation> | null>;
	explicit_classes: Set<string> | null;
} => {
	const { all_classes, all_classes_with_locations, explicit_classes } = options;
	const { additional_classes, exclude_classes } = options;
	if (!additional_classes && !exclude_classes) {
		return { all_classes, all_classes_with_locations, explicit_classes };
	}
	const exclude = exclude_classes ? new Set(exclude_classes) : null;
	const all: Set<string> = new Set();
	const with_locations: Map<string, Array<SourceLocation> | null> = new Map();
	let explicit: Set<string> | null = null;
	if (additional_classes) {
		for (const c of additional_classes) {
			if (exclude?.has(c)) continue;
			all.add(c);
			with_locations.set(c, null);
			(explicit ??= new Set()).add(c);
		}
	}
	for (const c of all_classes) {
		if (exclude?.has(c)) continue;
		all.add(c);
		if (!with_locations.has(c)) with_locations.set(c, all_classes_with_locations.get(c) ?? null);
	}
	if (explicit_classes) {
		for (const c of explicit_classes) {
			if (exclude?.has(c)) continue;
			(explicit ??= new Set()).add(c);
		}
	}
	return {
		all_classes: all,
		all_classes_with_locations: with_locations,
		explicit_classes: explicit
	};
};

export interface GenerateCssResult {
	/** An empty string when nothing ships. */
	css: string;
	/** Includes the `extraction_diagnostics` it was given. */
	diagnostics: Array<Diagnostic>;
}

/**
 * Generates the stylesheet from what was found in source: the utility classes, and the
 * base styles and theme variables in use. `include_base` and `include_theme` say which of
 * those two ship. The errors and warnings come back in `diagnostics`.
 */
export const generate_css = (options: GenerateCssOptions): GenerateCssResult => {
	const {
		all_elements,
		explicit_variables,
		extraction_diagnostics,
		detected_css_variables,
		class_definitions,
		interpreters,
		css_properties,
		include_base,
		include_theme,
		imported = null,
		resources,
		additional_elements,
		additional_variables,
		exclude_elements,
		exclude_variables: raw_exclude_variables
	} = options;

	const { all_classes, all_classes_with_locations, explicit_classes } = to_class_inputs(options);

	// a Set, for the lookups here and so the iterable is consumed once
	const exclude_variables = raw_exclude_variables ? new Set(raw_exclude_variables) : null;

	const utility_result = generate_classes_css({
		class_names: all_classes,
		class_definitions,
		interpreters,
		css_properties,
		class_locations: all_classes_with_locations,
		explicit_classes,
		// an explicit class the base styles in effect target resolves to their
		// rules, which ship only when the base styles do
		is_base_style_class: resources
			? (class_name) => resources.style_rule_index.by_class.has(class_name)
			: null
	});

	const diagnostics: Array<Diagnostic> = [...extraction_diagnostics, ...utility_result.diagnostics];

	// base_css: null leaves no rules to ship or to read variables for, but
	// the root-level OS preference mappings, which set the inputs of a theme
	// in effect, bundled or imported - `theme.css` has none of its own
	const base_rules =
		include_base || imported === 'base' || imported === 'all'
			? 'matched'
			: include_theme || imported === 'theme'
				? 'preferences'
				: 'none';

	let css: string;
	if (resources) {
		// a source reference counts only when the theme defines the name, while
		// `@fuz-variables` are all added so they ship: `resolve_css` only checks
		// its `explicit_variables`
		const detected: Set<string> = new Set();
		for (const v of detected_css_variables) {
			if (resources.variable_graph.variables.has(v)) detected.add(v);
		}
		if (explicit_variables) {
			for (const v of explicit_variables) {
				detected.add(v);
			}
		}

		const resolution = resolve_css({
			style_rule_index: resources.style_rule_index,
			variable_graph: resources.variable_graph,
			detected_elements: all_elements,
			detected_classes: all_classes,
			detected_css_variables: detected,
			utility_variables_used: utility_result.variables_used,
			additional_elements,
			additional_variables,
			exclude_elements,
			exclude_variables: exclude_variables ?? undefined,
			explicit_variables,
			rules: base_rules,
			include_theme
		});

		diagnostics.push(...resolution.diagnostics);

		// the base styles that ship must find their theme variables defined,
		// which an imported theme does for every default one
		if (include_base && imported !== 'theme') {
			const undefined_variables = check_base_css_variables_undefined(
				resources,
				resolution.included_rule_indices,
				exclude_variables,
				include_theme
			);
			if (undefined_variables) diagnostics.push(undefined_variables);
		}

		css =
			include_base || include_theme || base_rules === 'preferences'
				? render_bundled_css(resolution, utility_result.css, {
						include_theme,
						include_base,
						include_preferences: include_base || base_rules === 'preferences',
						// the theme's own overlay re-renders into the baked sublayer of
						// fuz.theme so it outranks the fuz.preferences OS mappings and pins
						// color-scheme for a stance, like the runtime path renders the same
						// theme, while a runtime theme still wins over it
						theme_overlay_css:
							include_theme && resources.variable_graph.theme
								? render_theme_overlay(resources.variable_graph.theme, resolution)
								: null
					})
				: render_utility_only_css(utility_result.css);
	} else {
		css = render_utility_only_css(utility_result.css);
	}

	return { css, diagnostics };
};
