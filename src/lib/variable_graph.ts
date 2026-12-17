/**
 * Variable dependency graph for bundled CSS generation.
 *
 * Builds a dependency graph from style variables to enable transitive
 * resolution of CSS custom properties. When a variable is needed,
 * all variables it depends on are also included.
 *
 * @internal
 *
 * @module
 */

import { levenshtein_distance } from '@fuzdev/fuz_util/string.ts';

import { default_variables } from './variables.ts';
import {
	COLOR_SCHEME_SECTIONS,
	overlay_style_variable,
	render_color_scheme_rules,
	to_theme_stance,
	type ResolvedTheme
} from './theme.ts';
import type { StyleVariable, Theme } from './variable.ts';
import { compile_theme } from './theme_compile.ts';
import { extract_css_variables } from './css_variable_utils.ts';
import { contain_variable } from './css_containment.ts';
import type { GenerationDiagnostic } from './diagnostics.ts';

import type { VariablesOption } from './css_plugin_options.ts';
import type { ColorScheme } from './variable_data.ts';

/**
 * Information about a single style variable and its dependencies.
 */
export interface StyleVariableInfo {
	/** Variable name (without -- prefix) */
	name: string;
	/** Variables referenced in the base value */
	base_deps: Set<string>;
	/** Variables referenced in the dark value */
	dark_deps: Set<string>;
	/** The base value, rendered on `:root` in both schemes, or undefined if not defined */
	base_value: string | undefined;
	/** The dark value, rendered under the dark scheme over the base, or undefined if not defined */
	dark_value: string | undefined;
}

/**
 * Dependency graph for style variables.
 */
export interface VariableDependencyGraph {
	/** Map from variable name to its info */
	variables: Map<string, StyleVariableInfo>;
	/**
	 * The `variable_value_uncontained` errors for the slots left out of the
	 * graph, and a baked theme's gate warnings, which `resolve_css`
	 * forwards with every resolution.
	 */
	diagnostics: Array<GenerationDiagnostic>;
	/**
	 * The build-time theme baked into the graph's values, with the mirror the
	 * bake derived for it (see `bake_theme`), or `null` for none - what the
	 * baked theme sublayer re-renders.
	 */
	theme: ResolvedTheme | null;
}

/**
 * Builds a dependency graph from an array of style variables.
 *
 * The graph is what the bundled theme CSS renders from, verbatim, so it
 * applies the containment checks `render_theme_style` does: a slot whose
 * value could end its own declaration (or is blank), or a variable whose
 * name isn't a plain identifier, is left out and reported as a
 * `variable_value_uncontained` error rather than written into the stylesheet.
 *
 * @param variables - array of `StyleVariable` objects
 * @returns `VariableDependencyGraph`
 */
export const build_variable_graph = (variables: Array<StyleVariable>): VariableDependencyGraph => {
	const graph: Map<string, StyleVariableInfo> = new Map();
	const diagnostics: Array<GenerationDiagnostic> = [];

	for (const v of variables) {
		const contained = contain_variable(v, diagnostics);
		if (!contained) continue;
		const { base: base_value, dark: dark_value } = contained;
		graph.set(v.name, {
			name: v.name,
			base_deps: base_value ? extract_css_variables(base_value) : new Set(),
			dark_deps: dark_value ? extract_css_variables(dark_value) : new Set(),
			base_value,
			dark_value
		});
	}

	return { variables: graph, diagnostics, theme: null };
};

/**
 * Result from transitive variable resolution.
 */
export interface ResolveVariablesResult {
	/** All resolved variable names. */
	variables: Set<string>;
	/** Names of the variables found on a dependency cycle, each once. */
	cycles: Array<string>;
	/** Variable names that were requested but not found in the graph. */
	missing: Set<string>;
	/** Excluded variable names a resolved variable depends on. */
	excluded: Set<string>;
}

/**
 * Resolves variables transitively using DFS with cycle detection.
 * When a variable is requested, all variables it depends on are included.
 * Both base and dark dependencies are always resolved together.
 *
 * An excluded variable is left out along with the dependencies only it
 * pulls in - whatever defines it in its place defines those too.
 *
 * @param graph - the variable dependency graph
 * @param initial_variables - initial set of variable names to resolve
 * @param excluded - variable names to leave out, and not resolve through
 * @returns `ResolveVariablesResult` with all transitive dependencies
 */
export const resolve_variables_transitive = (
	graph: VariableDependencyGraph,
	initial_variables: Iterable<string>,
	excluded?: ReadonlySet<string>
): ResolveVariablesResult => {
	const resolved: Set<string> = new Set();
	const cycles: Array<string> = [];
	const missing: Set<string> = new Set();
	const excluded_reached: Set<string> = new Set();
	const reported_cycles: Set<string> = new Set();

	// DFS with path tracking for cycle detection
	// `path` tracks the current call stack to detect back-edges (cycles)
	const resolve = (name: string, path: Set<string>): void => {
		if (excluded?.has(name)) {
			// a request for one is dropped silently - only a dependency dangles
			if (path.size > 0) excluded_reached.add(name);
			return;
		}

		// Check for cycles FIRST - if we're revisiting a node in the current path, it's a cycle
		if (path.has(name)) {
			// Only report each cycle once
			if (!reported_cycles.has(name)) {
				cycles.push(name);
				reported_cycles.add(name);
			}
			return;
		}

		// Skip if already fully resolved (from a different path)
		if (resolved.has(name)) {
			return;
		}

		// Add to path (current traversal stack)
		path.add(name);

		const info = graph.variables.get(name);
		if (info) {
			// Recursively resolve all dependencies BEFORE marking as resolved
			for (const dep of info.base_deps) {
				resolve(dep, path);
			}
			for (const dep of info.dark_deps) {
				resolve(dep, path);
			}
		} else {
			// Variable not found in graph - track as missing
			missing.add(name);
		}

		// Mark as resolved AFTER processing dependencies
		resolved.add(name);

		// Remove from path (backtrack)
		path.delete(name);
	};

	// Start resolution from each initial variable
	for (const name of initial_variables) {
		resolve(name, new Set());
	}

	return { variables: resolved, cycles, missing, excluded: excluded_reached };
};

/**
 * Generates theme CSS for the resolved variables.
 *
 * @param graph - the variable dependency graph
 * @param resolved_variables - set of variable names to include
 * @returns object with the `:root` block as `root_css` and the dark-scheme rules as `dark_css`
 */
export const render_theme_css = (
	graph: VariableDependencyGraph,
	resolved_variables: Set<string>
): { root_css: string; dark_css: string } => {
	const base_declarations: Array<string> = [];
	const dark_declarations: Array<string> = [];

	// Process variables in a consistent order (alphabetical by name)
	const sorted_names = Array.from(resolved_variables).sort();

	for (const name of sorted_names) {
		const info = graph.variables.get(name);
		if (!info) continue;

		if (info.base_value !== undefined) {
			base_declarations.push(`\t--${name}: ${info.base_value};`);
		}
		if (info.dark_value !== undefined) {
			dark_declarations.push(`\t--${name}: ${info.dark_value};`);
		}
	}

	let root_css = '';
	let dark_css = '';

	if (base_declarations.length > 0) {
		root_css = `:root {\n${base_declarations.join('\n')}\n}`;
	}

	if (dark_declarations.length > 0) {
		const declarations = dark_declarations.join('\n');
		dark_css = render_color_scheme_rules('dark', (root) => `${root} {\n${declarations}\n}`);
	}

	return { root_css, dark_css };
};

/**
 * Renders the variables a `.dark` or `.light` section re-resolves
 * (`COLOR_SCHEME_SECTIONS`): the scheme-adaptive ones at the section's own
 * slot, and everything that depends on them, whose value is otherwise
 * computed on `:root` and inherited as the page's.
 *
 * Nothing else is declared, so the rest - a hue, a chroma scale, spacing -
 * inherits, and a page's own value for one of those holds in its sections.
 * The private numbers behind the declared ones come along, so a knob set on
 * the section itself reaches them.
 *
 * @param graph - the variable dependency graph
 * @param resolved_variables - set of variable names the stylesheet includes
 * @param schemes - the schemes to render sections for
 * @returns the CSS, or an empty string when there's nothing to render
 */
export const render_scheme_section_css = (
	graph: VariableDependencyGraph,
	resolved_variables: ReadonlySet<string>,
	schemes: Iterable<ColorScheme>
): string => {
	const infos = [...resolved_variables].sort().flatMap((name) => graph.variables.get(name) ?? []);
	const declared = to_scheme_dependent_names(infos);
	const adaptive: Array<StyleVariableInfo> = [];
	const derived: Array<string> = [];
	for (const info of infos) {
		if (!declared.has(info.name)) continue;
		if (info.dark_value !== undefined) adaptive.push(info);
		else derived.push(`\t--${info.name}: ${info.base_value};`);
	}
	if (!adaptive.length) return '';
	const selectors: Array<string> = [];
	const blocks: Array<string> = [];
	for (const scheme of schemes) {
		const selector = COLOR_SCHEME_SECTIONS[scheme];
		selectors.push(selector);
		const declarations = adaptive.map(({ name, base_value, dark_value }) => {
			// a dark-only variable has no value in light, whatever the page inherits
			const value = scheme === 'dark' ? dark_value : (base_value ?? 'initial');
			return `\t--${name}: ${value};`;
		});
		blocks.push(`${selector} {\n${declarations.join('\n')}\n}`);
	}
	if (!selectors.length) return '';
	if (derived.length) blocks.unshift(`${selectors.join(',\n')} {\n${derived.join('\n')}\n}`);
	return blocks.join('\n\n');
};

// the variables whose value moves with the scheme: the adaptive ones, what
// depends on them, and the private derived numbers those read
const to_scheme_dependent_names = (infos: Array<StyleVariableInfo>): Set<string> => {
	const by_name = new Map(infos.map((info) => [info.name, info]));
	const dependents: Map<string, Array<string>> = new Map();
	for (const { name, base_deps, dark_deps } of infos) {
		for (const dep of [...base_deps, ...dark_deps]) {
			const list = dependents.get(dep);
			if (list) list.push(name);
			else dependents.set(dep, [name]);
		}
	}
	const names: Set<string> = new Set();
	const queue = infos.filter((info) => info.dark_value !== undefined).map((info) => info.name);
	for (let name = queue.pop(); name !== undefined; name = queue.pop()) {
		if (names.has(name)) continue;
		names.add(name);
		queue.push(...(dependents.get(name) ?? []));
		const { base_deps, dark_deps } = by_name.get(name)!;
		for (const dep of [...base_deps, ...dark_deps]) {
			const info = dep.startsWith('_') ? by_name.get(dep) : undefined;
			if (info?.base_deps.size) queue.push(dep);
		}
	}
	return names;
};

/**
 * Gets all variable names from the graph.
 *
 * @param graph - the variable dependency graph
 * @returns set of all variable names in the graph
 */
export const get_all_variable_names = (graph: VariableDependencyGraph): Set<string> => {
	return new Set(graph.variables.keys());
};

/**
 * Computes normalized string similarity (0-1, where 1 = identical).
 *
 * Uses Levenshtein distance (rather than Dice coefficient in `css_bundled_resolution.ts`)
 * because variable names are longer and follow consistent naming patterns
 * (e.g., "palette_a_50", "border_radius_md"). Levenshtein is better at detecting
 * single-character insertions/deletions in these longer, structured names.
 *
 * See `css_bundled_resolution.ts` for the Dice-based approach used for elements.
 */
const string_similarity = (a: string, b: string): number => {
	const max_len = Math.max(a.length, b.length);
	if (max_len === 0) return 1;
	return 1 - levenshtein_distance(a, b) / max_len;
};

/**
 * Minimum similarity threshold to consider a variable name a likely typo.
 *
 * Set to 0.85 (higher than `css_bundled_resolution.ts`'s 0.6) because:
 * - Variable names are longer, so small edit distances are more significant
 * - Many variables share prefixes (palette_a_10, palette_a_20, etc.) so a lower
 *   threshold would suggest unrelated variables
 * - User-defined variables shouldn't trigger false "did you mean?" suggestions
 */
const TYPO_SIMILARITY_THRESHOLD = 0.85;

/**
 * Finds the most similar variable in the graph to the given name.
 * Returns null if no variable exceeds the similarity threshold.
 *
 * @param graph - the variable dependency graph
 * @param name - the variable name to find similar matches for
 * @returns the most similar variable name, or null if none are similar enough
 */
export const find_similar_variable = (
	graph: VariableDependencyGraph,
	name: string
): string | null => {
	let best_match: string | null = null;
	let best_similarity = TYPO_SIMILARITY_THRESHOLD;

	for (const known of graph.variables.keys()) {
		const similarity = string_similarity(name, known);
		if (similarity > best_similarity) {
			best_similarity = similarity;
			best_match = known;
		}
	}

	return best_match;
};

/**
 * Resolves a variables option to a concrete array of style variables.
 *
 * @param variables - the variables option (undefined, null, array, or callback)
 * @returns resolved array of style variables, or empty array if null
 */
const resolve_variables_option = (variables: VariablesOption): Array<StyleVariable> => {
	if (variables === null) return [];
	return typeof variables === 'function'
		? variables(default_variables)
		: (variables ?? default_variables);
};

// how many gate entries or unchecked inputs a diagnostic lists before summarizing
const DIAGNOSTIC_LIST_LIMIT = 8;

const to_list = (items: Array<string>): string =>
	items.length > DIAGNOSTIC_LIST_LIMIT
		? `${items.slice(0, DIAGNOSTIC_LIST_LIMIT).join('; ')}; and ${
				items.length - DIAGNOSTIC_LIST_LIMIT
			} more`
		: items.join('; ');

/**
 * Bakes a build-time theme: contains it, compiles it over the configured
 * variable set (`compile_theme` with `variables`), and reports what the
 * compile found as diagnostics. The result is what the theme renders with -
 * the stance mirror re-slotted from the configured `variables`, so a build
 * that customizes a scheme-adaptive variable mirrors its own value, not the
 * default.
 *
 * The theme's variables pass the containment checks first, as
 * `build_variable_graph` applies them: a slot the stylesheet can't hold, or
 * an entry without a plain-identifier name, is reported as a
 * `variable_value_uncontained` error and left out, and the gates and the
 * overlay both see the contained theme - what renders.
 *
 * The gates report as warnings, since a theme can knowingly give up a gate:
 * `theme_gate_failed` lists the failing gate entries and
 * `theme_gate_unchecked` the inputs the gates couldn't evaluate. A stanced
 * theme renders its one appearance in both schemes, so only the stanced
 * scheme's entries are listed. The lint runs over the contained theme, so a
 * slot reported as uncontained isn't reported again: each issue is a
 * `theme_lint` diagnostic at the issue's level, so an unknown variable fails
 * a build that throws on errors.
 *
 * @param theme - the configured `theme` option
 * @param variables - the configured variable set the theme overlays
 * @param diagnostics - collects the containment errors, the lint issues, and the gate warnings, when given
 * @returns the contained wire theme with its mirror
 */
export const bake_theme = (
	theme: Theme,
	variables: Array<StyleVariable>,
	diagnostics?: Array<GenerationDiagnostic>
): ResolvedTheme => {
	const wire = contain_theme(theme, diagnostics);
	const { scheme_mirror, report, issues } = compile_theme(wire, { variables });
	if (diagnostics) {
		for (const issue of issues) {
			diagnostics.push({
				phase: 'generation',
				code: 'theme_lint',
				level: issue.level,
				message: `Baked theme "${wire.name}": ${issue.message}`,
				suggestion: null,
				identifier: wire.name,
				locations: null
			});
		}
		const warn = (
			code: 'theme_gate_failed' | 'theme_gate_unchecked',
			message: string,
			suggestion: string
		): void => {
			diagnostics.push({
				phase: 'generation',
				code,
				level: 'warning',
				message,
				suggestion,
				identifier: wire.name,
				locations: null
			});
		};
		// under a stance both schemes resolve the same, so the other's entries repeat
		const stance = to_theme_stance(wire.scheme);
		const failed = report.entries.filter((e) => !e.pass && (!stance || e.scheme === stance));
		if (failed.length) {
			warn(
				'theme_gate_failed',
				`Baked theme "${wire.name}" fails accessibility gates: ${to_list(
					failed.map(
						(e) =>
							`${e.gate} ${e.scheme} ${e.subject} (${round_gate_value(e.value)} against ${e.threshold})`
					)
				)}`,
				'Run compile_theme on the theme and read its report, then retune its knobs, or keep the failures if the theme gives them up knowingly.'
			);
		}
		if (report.unchecked.length) {
			warn(
				'theme_gate_unchecked',
				`Baked theme "${wire.name}" has gate inputs the checker can't evaluate: ${to_list(
					report.unchecked.map((u) => `${u.variable}: ${u.value} (${u.reason})`)
				)}`,
				'Author those values as numbers, var() references, or oklch() literals so the gates can read them.'
			);
		}
	}
	return { theme: wire, ...(scheme_mirror && { scheme_mirror }) };
};

const round_gate_value = (value: number): string => String(Math.round(value * 1000) / 1000);

// the theme with its variables contained, reporting what's left out - the same
// reference when nothing is
const contain_theme = (theme: Theme, diagnostics?: Array<GenerationDiagnostic>): Theme => {
	const contained: Array<StyleVariable> = [];
	let changed = false;
	for (const v of theme.variables) {
		const c = contain_variable(v, diagnostics);
		if (c !== v) changed = true;
		if (c) contained.push(c);
	}
	return changed ? { ...theme, variables: contained } : theme;
};

/**
 * Overlays a baked theme onto a resolved variable set, last-wins by name.
 *
 * This is how a theme is baked in at build time: the overlaid values flow
 * through the dependency graph like any other, so the variables a theme
 * references are pulled in transitively and the output stays tree-shaken.
 * The overlay follows `render_theme_style`'s order - the stance mirror
 * (minus the names the theme sets), then the theme's own variables (minus
 * any internal name, which a theme can't set). A slot the stylesheet can't
 * hold is dropped before it overlays, as `render_theme_style` drops it, so the
 * value beneath it stays.
 *
 * @param variables - the resolved default or custom variables
 * @param theme - the baked theme to overlay (see `bake_theme`), or null/undefined for none
 * @returns the composed variables, or `variables` unchanged when there's no theme
 */
export const apply_theme_variables = (
	variables: Array<StyleVariable>,
	theme: ResolvedTheme | null | undefined
): Array<StyleVariable> => {
	if (!theme) return variables;
	// contained first, so a nameless entry (untyped data) never reaches the name check
	const own = theme.theme.variables.flatMap((v) => {
		const contained = contain_variable(v);
		return contained && !contained.name.startsWith('_') ? [contained] : [];
	});
	const shadowed = new Set(own.map((v) => v.name));
	const by_name = new Map(variables.map((v) => [v.name, v]));
	// Replacement mirrors the runtime cascade: a base-slot theme value beats
	// the base default's dark slot by layer order, so it replaces wholesale,
	// while a dark-only value keeps the default's base slot.
	// a slot the stylesheet can't hold is dropped before the overlay, as the
	// runtime renderer drops it, so the default beneath it survives
	const overlay = (v: StyleVariable): void => {
		const contained = contain_variable(v);
		if (contained) by_name.set(v.name, overlay_style_variable(by_name.get(v.name), contained));
	};
	for (const v of theme.scheme_mirror ?? []) if (!shadowed.has(v.name)) overlay(v);
	for (const v of own) overlay(v);
	return [...by_name.values()];
};

/**
 * Builds a variable dependency graph from a variables option, with a
 * build-time theme baked in through `bake_theme`.
 * Handles all option forms: undefined (defaults), null (disabled), array, or callback.
 *
 * @param variables - the variables option from generator config
 * @param theme - an optional theme to bake onto the resolved variables
 * @returns `VariableDependencyGraph` built from the resolved variables, carrying the baked theme
 */
export const build_variable_graph_from_options = (
	variables: VariablesOption,
	theme?: Theme | null
): VariableDependencyGraph => {
	const configured = resolve_variables_option(variables);
	const theme_diagnostics: Array<GenerationDiagnostic> = [];
	const baked = theme ? bake_theme(theme, configured, theme_diagnostics) : null;
	const graph = build_variable_graph(apply_theme_variables(configured, baked));
	graph.theme = baked;
	// the theme's own uncontained slots never reach the graph, so the bake
	// reports them - once, when the configured variables carry the same one
	if (baked) {
		const reported = new Set(graph.diagnostics.map((d) => d.message));
		for (const d of theme_diagnostics) {
			if (reported.has(d.message)) continue;
			reported.add(d.message);
			graph.diagnostics.push(d);
		}
	}
	return graph;
};
