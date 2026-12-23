/**
 * Decides what the bundled CSS includes, and assembles it. `resolve_css` picks the base
 * rules and theme variables that the detected usage needs, and `render_bundled_css`
 * joins them with the utility classes into one stylesheet.
 *
 * @internal
 *
 * @module
 */

import type { GenerationDiagnostic } from './diagnostics.ts';
import {
	type StyleRuleIndex,
	get_matching_rules,
	render_base_css_by_layer,
	collect_rule_variables
} from './style_rule_parser.ts';
import {
	type VariableDependencyGraph,
	resolve_variables_transitive,
	render_theme_css,
	render_scheme_section_css,
	get_all_variable_names,
	find_similar_variable
} from './variable_graph.ts';
import { extract_declared_css_variables, strip_css_comments } from './css_variable_utils.ts';
import { FUZ_BAKED_THEME_LAYER, FUZ_LAYER_ORDER_STATEMENT } from './theme.ts';
import { color_scheme_variants, type ColorScheme } from './variable_data.ts';
import { render_variable_registrations } from './variable_registration.ts';

/**
 * The CSS that can ship, in parts, and what went into it. Each CSS string comes without its
 * `@layer` wrapper, and is empty when it has nothing to hold.
 */
export interface CssResolutionResult {
	/**
	 * The theme variables, for `fuz.base`: the `:root` rule, the dark scheme's rules, and
	 * the `.dark` and `.light` sections of `section_schemes`.
	 */
	theme_css: string;
	/**
	 * The schemes to render sections for: those whose `.dark` or `.light` class is
	 * detected, or both under `additional_elements: 'all'`. A baked theme's overlay takes
	 * the same ones (`render_baked_theme_style`).
	 */
	section_schemes: Array<ColorScheme>;
	/** `@property` rules for the private ramp numbers in `theme_css`, which go outside any layer */
	registrations_css: string;
	/** The base rules, for `fuz.base`. */
	base_css: string;
	/** CSS for the OS user-preference mappings, destined for `fuz.preferences` */
	preferences_css: string;
	/**
	 * The names of the variables in use or added by `additional_variables`, and of all they
	 * depend on, without the excluded ones. A name the theme doesn't define is here too, with nothing in `theme_css`.
	 */
	resolved_variables: Set<string>;
	/** Indexes into `StyleRuleIndex.rules`. */
	included_rule_indices: Set<number>;
	/**
	 * The detected and listed additional elements without the excluded ones, whether or not
	 * a rule targets them.
	 */
	included_elements: Set<string>;
	/** Includes the ones the style rule index and the variable graph carry. */
	diagnostics: Array<GenerationDiagnostic>;
}

/**
 * What to resolve against, the usage detected, and the generator's options. The
 * `additional_` and `exclude_` fields are the options of the same names, which
 * `CssOutputOptions` describes.
 */
export interface CssResolutionOptions {
	style_rule_index: StyleRuleIndex;
	variable_graph: VariableDependencyGraph;
	/** Element names in lowercase, as the index has them. */
	detected_elements: Set<string>;
	detected_classes: Set<string>;
	/**
	 * The variables referenced in source, without the `--`. One the theme lacks is ignored,
	 * unless its name is close enough to a theme variable's for a `variable_misspelled`
	 * warning.
	 */
	detected_css_variables: Set<string>;
	/** The variables the utility classes use, from `GenerateClassesCssResult.variables_used`. */
	utility_variables_used: Set<string>;
	additional_elements?: Iterable<string> | 'all';
	additional_variables?: Iterable<string> | 'all';
	exclude_elements?: Iterable<string>;
	exclude_variables?: Iterable<string>;
	/**
	 * The variables named in `@fuz-variables` hints, which ship whether or not they're
	 * referenced. One the theme lacks is the error `variable_unknown`, unless it's excluded.
	 */
	explicit_variables?: Set<string> | null;
	/**
	 * Which of the stylesheet's rules count. A rule that counts is in the result, and the
	 * variables it references are in use.
	 *
	 * - `'matched'`: the ones that the detected classes and the detected or additional
	 *   elements match, and the ones that always ship (`CoreReason`)
	 * - `'preferences'`: only the ones that always ship in the `fuz.preferences` layer. They
	 *   map the OS preferences to theme inputs, so a theme with no base styles still
	 *   follows the OS.
	 * - `'none'`: no rule, when neither base styles nor a theme is in effect
	 *
	 * @default 'matched'
	 */
	rules?: 'matched' | 'preferences' | 'none';
	/**
	 * Whether the theme will ship. When it won't, something else has to define its
	 * variables, so excluding one that's still referenced isn't warned about. Nothing else
	 * in the result changes.
	 *
	 * @default true
	 */
	include_theme?: boolean;
}

/** The custom properties the included rules declare, at any depth and whatever their selector. */
const collect_declared_variables = (
	index: StyleRuleIndex,
	included_rule_indices: Set<number>
): Set<string> => {
	const declared: Set<string> = new Set();
	for (const i of included_rule_indices) {
		const css = strip_css_comments(index.rules[i]!.css);
		for (const v of extract_declared_css_variables(css)) declared.add(v);
	}
	return declared;
};

/**
 * Resolves which base rules and theme variables ship, and renders them.
 *
 * By default, the rules are the ones for the detected elements and classes, and the ones
 * that always ship. The variables are the ones referenced by those rules, the utility
 * classes, and the source, with everything those depend on.
 */
export const resolve_css = (options: CssResolutionOptions): CssResolutionResult => {
	const {
		style_rule_index,
		variable_graph,
		detected_elements,
		detected_classes,
		detected_css_variables,
		utility_variables_used,
		additional_elements,
		additional_variables,
		exclude_elements: raw_exclude_elements,
		exclude_variables: raw_exclude_variables,
		explicit_variables,
		rules = 'matched',
		include_theme = true
	} = options;

	// the stylesheet's own parse diagnostics (constructs it contains that
	// don't belong in a base stylesheet) and the theme values the graph left
	// out surface with every resolution of them
	const diagnostics: Array<GenerationDiagnostic> = [
		...style_rule_index.diagnostics,
		...variable_graph.diagnostics
	];
	const included_elements: Set<string> = new Set();

	// Convert to Sets once for safe re-iteration and O(1) lookup
	const exclude_elements = raw_exclude_elements
		? new Set(Array.from(raw_exclude_elements, (e) => e.toLowerCase()))
		: null;
	const exclude_variables = raw_exclude_variables ? new Set(raw_exclude_variables) : null;

	// Check if we should include all elements/base CSS
	const include_all_base_css = additional_elements === 'all';
	const include_all_variables = additional_variables === 'all';

	// Step 1: Collect elements (detected + additional_elements - exclude_elements)
	for (const element of detected_elements) {
		included_elements.add(element);
	}
	if (additional_elements && additional_elements !== 'all') {
		for (const element of additional_elements) {
			included_elements.add(element.toLowerCase());
		}
	}
	if (exclude_elements) {
		for (const element of exclude_elements) {
			included_elements.delete(element);
		}
	}

	// Step 2: Get matching rules from style.css
	let included_rule_indices: Set<number>;
	if (rules === 'none') {
		included_rule_indices = new Set();
	} else if (rules === 'preferences') {
		included_rule_indices = new Set();
		for (let i = 0; i < style_rule_index.rules.length; i++) {
			const rule = style_rule_index.rules[i]!;
			if (rule.is_core && rule.layer === 'fuz.preferences') included_rule_indices.add(i);
		}
	} else if (include_all_base_css) {
		// every rule, but for the ones in the output only for an excluded
		// element - the test a detected element set gets, with every element
		// but the excluded ones and every class detected: a rule stays while it
		// always ships, targets a class, or targets an element that is kept (a
		// rule that does neither names only excluded elements)
		included_rule_indices = new Set();
		for (let i = 0; i < style_rule_index.rules.length; i++) {
			const rule = style_rule_index.rules[i]!;
			if (
				!exclude_elements ||
				rule.is_core ||
				rule.classes.size > 0 ||
				!rule.elements.isSubsetOf(exclude_elements)
			) {
				included_rule_indices.add(i);
			}
		}
	} else {
		// Only include rules matching detected elements and classes
		included_rule_indices = get_matching_rules(
			style_rule_index,
			included_elements,
			detected_classes
		);
	}

	// Step 2b: An element no rule targets is a no-op, hinted or listed alike:
	// element names are the platform's, and the index knows only the ones it
	// styles, so it can't tell a typo from a real element left unstyled

	// Step 2c: Error for a hinted (@fuz-variables) or listed
	// (additional_variables) variable the theme doesn't define - the graph
	// has every name the theme defines, so an unknown one is a typo
	const unknown_variables: Set<string> = new Set();
	const all_var_names = get_all_variable_names(variable_graph);
	const check_variables = (names: Iterable<string>, source: string, remedy: string): void => {
		for (const variable of names) {
			if (exclude_variables?.has(variable) || all_var_names.has(variable)) continue;
			if (unknown_variables.has(variable)) continue;
			unknown_variables.add(variable);
			const similar = find_similar_variable(variable_graph, variable);
			diagnostics.push({
				phase: 'generation',
				code: 'variable_unknown',
				level: 'error',
				message: `${source}: No theme variable found for "${variable}"${
					similar ? ` - did you mean "${similar}"?` : ''
				}`,
				suggestion: similar
					? `Check spelling. Similar variable: ${similar}`
					: `Variable does not exist in the theme. ${remedy}`,
				identifier: variable,
				locations: null
			});
		}
	};
	if (explicit_variables) {
		check_variables(explicit_variables, '@fuz-variables', 'Remove from @fuz-variables.');
	}
	if (additional_variables && additional_variables !== 'all') {
		check_variables(
			additional_variables,
			'additional_variables',
			'Remove it from additional_variables.'
		);
	}

	// Step 3: Collect all variables from multiple sources
	const all_variables: Set<string> = new Set();
	// Subset of `all_variables` actually referenced by shipped CSS (matched rules, generated
	// classes, utilities, source `var()`), as opposed to force-included via a hint or
	// additional_variables.
	// Excluding a referenced variable dangles its references; excluding a force-included-only one
	// is a harmless override. Tracking them apart keeps the exclude warning precise.
	const referenced_variables: Set<string> = new Set();

	// a) Variables from matched style rules
	const rule_variables = collect_rule_variables(style_rule_index, included_rule_indices);
	for (const v of rule_variables) {
		all_variables.add(v);
		referenced_variables.add(v);
	}

	// b) Variables from utility class generation (collected during generation) - the
	// CSS actually emitted, so composite and literal classes count too
	for (const v of utility_variables_used) {
		all_variables.add(v);
		referenced_variables.add(v);
	}

	// c) Variables directly referenced in source files
	for (const v of detected_css_variables) {
		all_variables.add(v);
		referenced_variables.add(v);
	}

	// d) Hinted variables, and user-specified additional_variables (or all if 'all')
	if (explicit_variables) {
		for (const v of explicit_variables) {
			all_variables.add(v);
		}
	}
	if (include_all_variables) {
		for (const v of get_all_variable_names(variable_graph)) {
			all_variables.add(v);
		}
	} else if (additional_variables && additional_variables !== 'all') {
		for (const v of additional_variables) {
			all_variables.add(v);
		}
	}

	// e) Resolve transitive variable dependencies, leaving out excluded variables
	// and what only they depend on. Warn when an excluded variable is referenced
	// by shipped CSS or depended on by a shipped variable - its `var()` would
	// resolve to nothing unless something else defines it. Force-included-only
	// variables and unknown (non-theme) names are dropped silently, since
	// neither leaves a dangling reference.
	const resolution = resolve_variables_transitive(
		variable_graph,
		all_variables,
		exclude_variables ?? undefined
	);
	const resolved_variables = resolution.variables;
	if (exclude_variables && include_theme) {
		for (const v of exclude_variables) {
			if (!all_var_names.has(v)) continue;
			const referenced = referenced_variables.has(v);
			if (!referenced && !resolution.excluded.has(v)) continue;
			diagnostics.push({
				phase: 'generation',
				code: 'variable_excluded_referenced',
				level: 'warning',
				message: `Variable "--${v}" is ${
					referenced ? 'referenced by included styles' : 'required by included theme variables'
				} but excluded via exclude_variables - references to it will be undefined`,
				suggestion: 'Remove it from exclude_variables, or define the variable elsewhere.',
				identifier: v,
				locations: null
			});
		}
	}

	// Add any cycle warnings
	for (const name of resolution.cycles) {
		diagnostics.push({
			phase: 'generation',
			code: 'variable_cycle',
			level: 'warning',
			message: "Circular dependency - the variable's value depends on itself",
			suggestion: null,
			identifier: name,
			locations: null
		});
	}

	// Add typo warnings for missing variables that look like misspelled theme variables
	// User-defined variables (not similar to any theme variable, or declared by an
	// included rule) are silently ignored
	let rule_declared: Set<string> | null = null;
	for (const name of resolution.missing) {
		// a hinted or listed name was already reported as unknown
		if (unknown_variables.has(name)) continue;
		const similar = find_similar_variable(variable_graph, name);
		if (similar) {
			rule_declared ??= collect_declared_variables(style_rule_index, included_rule_indices);
			if (rule_declared.has(name)) continue;
			diagnostics.push({
				phase: 'generation',
				code: 'variable_misspelled',
				level: 'warning',
				message: `CSS variable "--${name}" not found - did you mean "--${similar}"?`,
				suggestion: `Check spelling. Similar theme variable: --${similar}`,
				identifier: name,
				locations: null
			});
		}
		// Variables not similar to any theme variable are assumed to be user-defined
	}

	// Step 4: Generate theme CSS
	const { root_css, dark_css } = render_theme_css(variable_graph, resolved_variables);
	// a section's variables ship with the class that makes one
	const section_schemes = color_scheme_variants.filter(
		(scheme) => include_all_base_css || detected_classes.has(scheme)
	);
	const section_css = render_scheme_section_css(
		variable_graph,
		resolved_variables,
		section_schemes
	);
	const theme_css = [root_css, dark_css, section_css].filter(Boolean).join('\n\n');
	const registrations_css = render_variable_registrations(
		Array.from(resolved_variables)
			.filter((name) => variable_graph.variables.has(name))
			.sort()
	);

	// Step 5: Generate base CSS from matched rules, split by destination layer
	const layered_css = render_base_css_by_layer(style_rule_index, included_rule_indices);
	const base_css = layered_css['fuz.base'];
	const preferences_css = layered_css['fuz.preferences'];

	return {
		theme_css,
		section_schemes,
		registrations_css,
		base_css,
		preferences_css,
		resolved_variables,
		included_rule_indices,
		included_elements,
		diagnostics
	};
};

export interface GenerateBundledCssOptions {
	/**
	 * Whether to include the theme variables, their registrations, and
	 * `theme_overlay_css`.
	 *
	 * @default true
	 */
	include_theme?: boolean;
	/** @default true */
	include_base?: boolean;
	/**
	 * Whether to include `preferences_css`. Turn it on without `include_base` for a theme
	 * with no base styles, so that it follows the OS preferences. Resolve with
	 * `rules: 'preferences'` then, or the preference rules of matched elements come too.
	 *
	 * @default include_base
	 */
	include_preferences?: boolean;
	/**
	 * The baked theme's overlay from `render_baked_theme_style`, which has no layer of its
	 * own. It goes in `FUZ_BAKED_THEME_LAYER`.
	 */
	theme_overlay_css?: string | null;
}

/**
 * Assembles the bundled stylesheet, which starts with `FUZ_LAYER_ORDER_STATEMENT`. It's an
 * empty string when there's nothing to include.
 *
 * @param result - from `resolve_css`
 * @param utility_css - from `generate_classes_css`, already in its layer
 */
export const render_bundled_css = (
	result: CssResolutionResult,
	utility_css: string,
	options: GenerateBundledCssOptions = {}
): string => {
	const {
		include_theme = true,
		include_base = true,
		include_preferences = include_base,
		theme_overlay_css = null
	} = options;

	const parts: Array<string> = [];

	if (include_theme && result.registrations_css) {
		parts.push('/* Registered Variables */');
		parts.push(result.registrations_css);
	}

	// Theme section - default variables belong to the base layer;
	// `render_theme_style` overrides them from the higher `fuz.theme` layer
	if (include_theme && result.theme_css) {
		parts.push('/* Theme Variables */');
		parts.push(`@layer fuz.base {\n${result.theme_css}\n}`);
	}

	// Base styles section
	if (include_base && result.base_css) {
		parts.push('/* Base Styles */');
		parts.push(`@layer fuz.base {\n${result.base_css}\n}`);
	}

	// OS user-preference mappings, above the defaults and below themes: the
	// base stylesheet's own rules, so they ship with it - an imported
	// `style.css` carries its own - or the root-level ones alone with a
	// theme in effect and no base styles
	if (include_preferences && result.preferences_css) {
		parts.push('/* User-Preference Mappings */');
		parts.push(`@layer fuz.preferences {\n${result.preferences_css}\n}`);
	}

	// the baked theme's own overlay, above the preferences like at runtime and
	// in a sublayer so a runtime theme's direct `fuz.theme` styles outrank it
	if (include_theme && theme_overlay_css) {
		parts.push('/* Theme Overrides */');
		parts.push(`@layer ${FUZ_BAKED_THEME_LAYER} {\n${theme_overlay_css}\n}`);
	}

	// Utility classes section
	if (utility_css) {
		parts.push('/* Utility Classes */');
		parts.push(utility_css.trimEnd());
	}

	if (!parts.length) return '';
	return `${FUZ_LAYER_ORDER_STATEMENT}\n\n${parts.join('\n\n')}`;
};
