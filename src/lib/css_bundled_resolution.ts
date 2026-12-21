/**
 * CSS resolution algorithm for bundled CSS generation.
 *
 * Combines theme variables, base styles, and utility classes into a single
 * bundled output. Resolves which CSS rules and variables to include based
 * on what elements and classes are actually used in the project.
 *
 * This module provides low-level CSS resolution for advanced use cases.
 * Most users should use `vite_plugin_fuz_css`, which handles extraction and
 * caching automatically. See that module for a reference implementation.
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
import { FUZ_BAKED_THEME_LAYER, FUZ_LAYER_ORDER_STATEMENT } from './theme.ts';
import { color_scheme_variants } from './variable_data.ts';
import { render_variable_registrations } from './variable_registration.ts';

/**
 * Threshold for string similarity to suggest typo corrections.
 *
 * Uses 0.6 (lower than `variable_graph.ts`'s 0.85) because element names are
 * shorter and more diverse (e.g., "div", "span", "button"). A lower threshold
 * catches more potential typos while still avoiding false positives for
 * completely unrelated names.
 */
const TYPO_SIMILARITY_THRESHOLD = 0.6;

/**
 * Calculates string similarity using Dice coefficient on bigrams.
 *
 * Uses Dice coefficient (rather than Levenshtein in `variable_graph.ts`) because:
 * - Element names are short (often 3-6 chars) where single-char differences
 *   have outsized impact on Levenshtein distance
 * - Bigram matching is more forgiving of transpositions ("buton" vs "button")
 * - Faster for the typically small element name sets
 *
 * See `variable_graph.ts` for the Levenshtein-based approach used for variables.
 */
const build_bigrams = (str: string): Set<string> => {
	const bigrams: Set<string> = new Set();
	for (let i = 0; i < str.length - 1; i++) {
		bigrams.add(str.slice(i, i + 2));
	}
	return bigrams;
};

const string_similarity = (bigrams_a: Set<string>, len_a: number, b: string): number => {
	if (len_a < 2 || b.length < 2) return 0;
	let matches = 0;
	for (let i = 0; i < b.length - 1; i++) {
		if (bigrams_a.has(b.slice(i, i + 2))) matches++;
	}
	return (2 * matches) / (len_a - 1 + b.length - 1);
};

/**
 * Finds the most similar name from a set of known names.
 *
 * @param name - the name to find similar matches for
 * @param known_names - set of known valid names
 * @returns the most similar name, or null if none are similar enough
 */
const find_similar_name = (name: string, known_names: Set<string>): string | null => {
	if (name === '') return null;
	const bigrams_a = build_bigrams(name);
	let best_match: string | null = null;
	let best_similarity = TYPO_SIMILARITY_THRESHOLD;

	for (const known of known_names) {
		if (name === known) return known; // exact match fast path
		const similarity = string_similarity(bigrams_a, name.length, known);
		if (similarity > best_similarity) {
			best_similarity = similarity;
			best_match = known;
		}
	}

	return best_match;
};

/**
 * Result from CSS resolution.
 */
export interface CssResolutionResult {
	/** CSS for theme variables: base, dark, and the `.dark`/`.light` sections in use */
	theme_css: string;
	/** `@property` rules for the private ramp numbers in `theme_css`, which go outside any layer */
	registrations_css: string;
	/** CSS for base styles (from `style.css`), destined for `fuz.base` */
	base_css: string;
	/** CSS for the OS user-preference mappings, destined for `fuz.preferences` */
	preferences_css: string;
	/** All resolved variable names (including transitive deps) */
	resolved_variables: Set<string>;
	/** Indices of rules included from the style index */
	included_rule_indices: Set<number>;
	/** Element names that were matched */
	included_elements: Set<string>;
	/** Diagnostics from resolution */
	diagnostics: Array<GenerationDiagnostic>;
}

/**
 * Options for CSS resolution.
 */
export interface CssResolutionOptions {
	/** Index of `style.css` rules */
	style_rule_index: StyleRuleIndex;
	/** Dependency graph for theme variables */
	variable_graph: VariableDependencyGraph;
	/** HTML elements detected in source files */
	detected_elements: Set<string>;
	/** CSS classes detected in source files */
	detected_classes: Set<string>;
	/** CSS variables directly referenced in source files */
	detected_css_variables: Set<string>;
	/** CSS variables used by generated utility classes */
	utility_variables_used: Set<string>;
	/** Additional elements to always include, or 'all' to include all base styles */
	additional_elements?: Iterable<string> | 'all';
	/** Additional variables to always include, or 'all' to include all theme variables */
	additional_variables?: Iterable<string> | 'all';
	/** Warn when detected elements have no matching style rules (default false) */
	warn_unmatched_elements?: boolean;
	/**
	 * Elements to exclude from base CSS output, even if detected. Under
	 * `additional_elements: 'all'` a rule drops when every element it targets
	 * is excluded and it targets no class, as a detected element set leaves it
	 * out.
	 */
	exclude_elements?: Iterable<string>;
	/**
	 * CSS variables to exclude from theme output, even if referenced.
	 */
	exclude_variables?: Iterable<string>;
	/**
	 * Elements explicitly annotated via `@fuz-elements` comments.
	 * These produce errors (not warnings) if they have no matching style rules.
	 */
	explicit_elements?: Set<string> | null;
	/**
	 * Variables explicitly annotated via `@fuz-variables` comments.
	 * These produce errors (not warnings) if they don't exist in the theme.
	 */
	explicit_variables?: Set<string> | null;
	/**
	 * Which of the stylesheet's rules count, shipping and pulling their
	 * variables:
	 * - `'matched'`: the ones the detected usage matches, and the ones that
	 *   always ship
	 * - `'preferences'`: only the always-ship rules of the `fuz.preferences`
	 *   layer - the root-level OS preference mappings, which set theme
	 *   inputs - for a theme in effect, bundled or imported, with no base
	 *   styles in effect (`base_css: null`), so the theme still follows the OS
	 * - `'none'`: no rule, with neither base styles nor a theme in effect
	 * @default 'matched'
	 */
	rules?: 'matched' | 'preferences' | 'none';
	/**
	 * Whether the theme output ships, so an excluded variable that shipped
	 * styles reference dangles; `false` with theme output off, where excluding
	 * a variable names one something else defines.
	 * @default true
	 */
	include_theme?: boolean;
}

/**
 * Resolves which CSS to include based on detected usage.
 *
 * Algorithm:
 * 1. Collect rules: core rules + element-matching + class-matching
 * 2. Collect variables: from rules, generated utility CSS, detected vars, additional_variables
 * 3. Resolve transitive variable dependencies
 * 4. Generate output: theme_css (base+dark), base_css (source order)
 *
 * @param options - resolution options including indexes, detected usage, and config
 * @returns resolution result with theme CSS, base CSS, and diagnostics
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
		warn_unmatched_elements = false,
		exclude_elements: raw_exclude_elements,
		exclude_variables: raw_exclude_variables,
		explicit_elements,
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
	const exclude_elements = raw_exclude_elements ? new Set(raw_exclude_elements) : null;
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
			included_elements.add(element);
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

	// Step 2b: Warn about elements with no matching style rules
	if (warn_unmatched_elements) {
		for (const element of included_elements) {
			const rules = style_rule_index.by_element.get(element);
			if (!rules || rules.length === 0) {
				diagnostics.push({
					phase: 'generation',
					code: 'element_unstyled',
					level: 'warning',
					message: `No style rules found for element "${element}"`,
					suggestion:
						'Element will use browser defaults. Add to additional_elements if intentional.',
					identifier: element,
					locations: null
				});
			}
		}
	}

	// Step 2c: Error for explicit elements (@fuz-elements) with no matching rules
	if (explicit_elements) {
		const known_elements = new Set(style_rule_index.by_element.keys());
		for (const element of explicit_elements) {
			if (exclude_elements?.has(element)) continue;
			const rules = style_rule_index.by_element.get(element);
			if (!rules || rules.length === 0) {
				const similar = find_similar_name(element, known_elements);
				diagnostics.push({
					phase: 'generation',
					code: 'element_unknown',
					level: 'error',
					message: `@fuz-elements: No style rules found for element "${element}"${
						similar ? ` - did you mean "${similar}"?` : ''
					}`,
					suggestion: similar
						? `Check spelling. Similar element: ${similar}`
						: 'Element has no fuz_css styles. Remove from @fuz-elements or add custom styles.',
					identifier: element,
					locations: null
				});
			}
		}
	}

	// Step 2d: Error for explicit variables (@fuz-variables) with no matching theme variable
	if (explicit_variables) {
		const all_var_names = get_all_variable_names(variable_graph);
		for (const variable of explicit_variables) {
			if (exclude_variables?.has(variable)) continue;
			if (!all_var_names.has(variable)) {
				const similar = find_similar_variable(variable_graph, variable);
				diagnostics.push({
					phase: 'generation',
					code: 'variable_unknown',
					level: 'error',
					message: `@fuz-variables: No theme variable found for "${variable}"${
						similar ? ` - did you mean "${similar}"?` : ''
					}`,
					suggestion: similar
						? `Check spelling. Similar variable: ${similar}`
						: 'Variable does not exist in the theme. Remove from @fuz-variables.',
					identifier: variable,
					locations: null
				});
			}
		}
	}

	// Step 3: Collect all variables from multiple sources
	const all_variables: Set<string> = new Set();
	// Subset of `all_variables` actually referenced by shipped CSS (matched rules, generated
	// classes, utilities, source `var()`), as opposed to force-included via additional_variables.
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

	// d) User-specified additional_variables (or all if 'all')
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
		const known_var_names = get_all_variable_names(variable_graph);
		for (const v of exclude_variables) {
			if (!known_var_names.has(v)) continue;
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
	// User-defined variables (not similar to any theme variable) are silently ignored
	for (const name of resolution.missing) {
		const similar = find_similar_variable(variable_graph, name);
		if (similar) {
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
	const section_css = render_scheme_section_css(
		variable_graph,
		resolved_variables,
		color_scheme_variants.filter((scheme) => include_all_base_css || detected_classes.has(scheme))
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
		registrations_css,
		base_css,
		preferences_css,
		resolved_variables,
		included_rule_indices,
		included_elements,
		diagnostics
	};
};

/**
 * Options for bundled CSS output generation.
 */
export interface GenerateBundledCssOptions {
	/** Include theme variables section. @default true */
	include_theme?: boolean;
	/** Include base styles section. @default true */
	include_base?: boolean;
	/**
	 * Include the resolved `fuz.preferences` rules - with base styles, or the
	 * root-level ones `resolve_css` keeps for a theme in effect with none.
	 * @default include_base
	 */
	include_preferences?: boolean;
	/**
	 * A baked theme's own overlay (its variables + stance mirror +
	 * `color-scheme` pin), rendered unlayered - emitted into the
	 * `FUZ_BAKED_THEME_LAYER` sublayer so it outranks the `fuz.preferences` OS
	 * mappings like the runtime renderer's output does, and loses to it.
	 */
	theme_overlay_css?: string | null;
}

/**
 * Generates combined CSS output from resolution result.
 *
 * @param result - resolution result from `resolve_css`
 * @param utility_css - generated utility CSS, already layered (from `generate_classes_css`)
 * @param options - output options
 * @returns combined CSS string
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
