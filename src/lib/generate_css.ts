/**
 * The CSS-generation pipeline the generator core (`css_generator.ts`) renders
 * through. The Vite plugin extracts classes from source files incrementally,
 * through its transform hook and dev pre-scan, then funnels the aggregated
 * result through this single function. Callers own where the CSS goes and
 * error/warning dispatch; this owns the generate → resolve → bundle pipeline.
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
 * The names fuz_css's defaults define - what tells a theme variable the
 * configured set lacks apart from a custom property of the consumer's own,
 * which is theirs to define.
 */
const default_variable_names: ReadonlySet<string> = new Set(default_variables.map((v) => v.name));

/**
 * Checks the emitted base styles for references to theme variables that
 * nothing defines - directly, or through the value of a variable the
 * configured `variables` do define. Covers `variables: null` and a set
 * missing some of the defaults alike.
 *
 * Only a reference with no fallback counts, since `var(--x, fallback)` can't
 * resolve to nothing. A name counts as defined when the configured set has
 * it, when the rule referencing it declares it too, when a shipped top-level
 * rule declares it for the whole document (a selector that is exactly
 * `:root`, `:host`, `html`, `body`, or `*`), or when `exclude_variables`
 * lists it - excluding a variable says something else defines it. A
 * declaration scoped to any other selector is not taken as defining the name
 * for other rules.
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
		// with theme output disabled nothing in the graph is emitted (a
		// configured `theme` still populates it), so nothing in it counts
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

// the baked theme's own overlay for the baked theme sublayer, filtered to the
// variables the resolution kept so it stays as tree-shaken as the fuz.base
// block it re-declares (a stance's mirror alone carries every scheme-adaptive
// default), and on the sections that block declares; the color-scheme pin for
// a stance renders regardless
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

// utility classes alone, still layered, so the separately imported package
// style.css/theme.css slot beneath the generated classes and consumers'
// unlayered styles beat everything, same as bundled mode
const render_utility_only_css = (utility_css: string): string =>
	utility_css
		? `${FUZ_LAYER_ORDER_STATEMENT}\n\n/* Utility Classes */\n${utility_css.trimEnd()}`
		: '';

/**
 * Inputs to `generate_css`. The first group mirrors the shape returned by
 * `CssClasses.get_all()` plus its diagnostics, so callers can forward it
 * directly; the include and exclude options at the end apply over it.
 */
export interface GenerateCssOptions {
	/** All detected class names. */
	all_classes: Set<string>;
	/** Source locations per detected class, for diagnostics, or null for none. */
	all_classes_with_locations: Map<string, Array<SourceLocation> | null>;
	/** Classes from `@fuz-classes`; unresolved ones error. */
	explicit_classes: Set<string> | null;
	/**
	 * All detected HTML element names, `@fuz-elements` hints included - an
	 * element no rule targets is a no-op, hinted or not.
	 */
	all_elements: Set<string>;
	/** Variables from `@fuz-variables`; ones the theme lacks error. */
	explicit_variables: Set<string> | null;
	/** Diagnostics accumulated during extraction. */
	extraction_diagnostics: Array<Diagnostic>;
	/**
	 * The `var(--*)` names referenced in source, unfiltered: names the theme
	 * doesn't define are ignored, since they may be the project's own.
	 * `@fuz-variables` are merged in here automatically.
	 */
	detected_css_variables: Iterable<string>;

	class_definitions: Record<string, CssClassDefinition | undefined>;
	interpreters: Array<CssClassInterpreter>;
	/** Valid CSS properties for literal validation, or null to skip. */
	css_properties: Set<string> | null;

	/** Whether base styles ship, from the bundled stylesheet in `resources`. */
	include_base: boolean;
	/**
	 * Whether theme variables ship, from the variable graph in `resources`,
	 * which carries a baked theme with its derived mirror; that baked theme
	 * re-renders into the `fuz.theme` cascade layer (above the
	 * `fuz.preferences` OS mappings, with a stance's `color-scheme` pin),
	 * matching how the same theme behaves at runtime.
	 */
	include_theme: boolean;
	/**
	 * The stylesheets the app imports itself (the `imported` option). An
	 * imported base's rules for the detected elements and classes still pull
	 * theme variables, and with an imported theme the bundled base styles
	 * take every default variable as defined.
	 */
	imported?: ImportedOption | null;
	/**
	 * The stylesheet and variable graph in effect: what renders for a layer
	 * that ships, and what hints are checked against for one that doesn't -
	 * the defaults, for a layer imported or off. `null` before they load,
	 * which renders utility classes alone and checks no element or variable
	 * hints.
	 */
	resources: BundledCssResources | null;

	/**
	 * Classes to include whether or not they're detected. Each counts as
	 * explicit, so an unresolvable one errors, and has no source locations.
	 */
	additional_classes?: Iterable<string>;
	additional_elements?: Iterable<string> | 'all';
	/** Variables to include; a listed one the theme lacks errors. */
	additional_variables?: Iterable<string> | 'all';
	/** Classes to leave out, detected, explicit, or additional alike. */
	exclude_classes?: Iterable<string>;
	exclude_elements?: Iterable<string>;
	exclude_variables?: Iterable<string>;
}

/**
 * The class inputs `generate_css` renders: the detected classes with
 * `additional_classes` added ahead of them - explicit, with null locations -
 * and `exclude_classes` removed from all three, or the inputs as given when
 * neither option is set.
 *
 * @param options - the class inputs and the two class options
 * @returns the classes, their locations, and the explicit classes to render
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
	/** Final CSS without banner comments - callers add their own. */
	css: string;
	/** Extraction + generation + resolution diagnostics, unfiltered. */
	diagnostics: Array<Diagnostic>;
}

/**
 * Runs the full CSS-generation pipeline: utility classes via
 * `generate_classes_css`, then - when `resources` are available - the
 * resolution through `resolve_css`, which checks the variable hints in every
 * mode, and the base styles and theme variables that ship via
 * `render_bundled_css`. Returns the combined CSS and every diagnostic
 * produced along the way.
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
		// `@fuz-variables` are all kept so resolve_css checks them for typos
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
