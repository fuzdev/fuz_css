/**
 * Variable dependency graph for bundled CSS generation.
 *
 * Builds a dependency graph from style variables to enable transitive
 * resolution of CSS custom properties. When a variable is needed,
 * all variables it depends on are also included. A build-time theme is
 * overlaid onto the variables before the graph is built, by the bake in
 * `theme_bake.ts`.
 *
 * @internal
 *
 * @module
 */

import { levenshtein_distance } from '@fuzdev/fuz_util/string.ts';

import { default_variables } from './variables.ts';
import { COLOR_SCHEME_SECTIONS, render_color_scheme_rules, type ResolvedTheme } from './theme.ts';
import type { StyleVariable, Theme } from './variable.ts';
import { extract_css_variables } from './css_variable_utils.ts';
import { contain_variable } from './css_containment.ts';
import type { GenerationDiagnostic } from './diagnostics.ts';
import { apply_theme_variables, bake_theme } from './theme_bake.ts';
import { dedupe_style_variables } from './theme_compile.ts';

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

// the names fuz_css's defaults define, which an array of the app's own may not reuse
const default_variable_names: ReadonlySet<string> = new Set(default_variables.map((v) => v.name));

/**
 * Resolves the `variables` option to the configured set, with each name
 * once. An array adds the app's own variables to the defaults and refuses a
 * default's name, which a `theme` retunes, or a callback redefines; a
 * callback receives a copy of the defaults and returns the whole set. A
 * repeated name keeps its last entry, at its first position, since the last
 * entry is the one that renders: deduplicating here, before the stance mirror
 * and the gates read the set, keeps them measuring what renders.
 *
 * @param variables - the `variables` option
 * @returns the configured set, or `null` for `variables: null`, which has no theme output
 * @throws Error - if the option is neither an array, a callback, nor null, an array entry names a default variable, or a callback returns something other than an array
 */
export const resolve_variables_option = (
	variables: VariablesOption
): Array<StyleVariable> | null => {
	if (variables === null) return null;
	if (variables === undefined) return default_variables;
	if (typeof variables === 'function') {
		// a copy, so a callback that edits its argument leaves the defaults intact
		const result: unknown = variables([...default_variables]);
		if (!Array.isArray(result)) {
			throw new Error(
				`The variables callback must return an array of variables, got ${
					result === null ? 'null' : typeof result
				}`
			);
		}
		return dedupe_style_variables(result);
	}
	if (!Array.isArray(variables)) {
		throw new Error(
			`The variables option must be an array, a callback, or null, got ${typeof variables}`
		);
	}
	for (const v of variables) {
		const name: unknown = v?.name;
		if (typeof name === 'string' && default_variable_names.has(name)) {
			throw new Error(
				`variables entry "${name}" is a fuz_css variable: set it in theme, or pass a callback to redefine it`
			);
		}
	}
	return [...default_variables, ...dedupe_style_variables(variables)];
};

/**
 * Builds a variable dependency graph from the configured variable set (see
 * `resolve_variables_option`), with a build-time theme baked in through
 * `bake_theme`.
 *
 * @param variables - the configured variable set
 * @param theme - an optional theme to bake onto the variables
 * @returns `VariableDependencyGraph` built from the variables, carrying the baked theme
 */
export const build_baked_variable_graph = (
	variables: Array<StyleVariable>,
	theme?: Theme | null
): VariableDependencyGraph => {
	const theme_diagnostics: Array<GenerationDiagnostic> = [];
	const baked = theme ? bake_theme(theme, variables, theme_diagnostics) : null;
	const graph = build_variable_graph(apply_theme_variables(variables, baked));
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
