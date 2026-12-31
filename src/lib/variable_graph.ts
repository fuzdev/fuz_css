/**
 * The dependency graph of the style variables. It decides what the bundled theme CSS
 * carries, since a variable that ships brings along every variable its values reference.
 *
 * A build-time theme is overlaid onto the variables before the graph is built
 * (`theme_bake.ts`), so what the theme references ships too.
 *
 * @internal
 *
 * @module
 */

import { default_variables } from './variables.ts';
import { COLOR_SCHEME_SECTIONS, render_color_scheme_rules, type ResolvedTheme } from './theme.ts';
import type { StyleVariable, Theme } from './variable.ts';
import { extract_css_variables, find_similar_variable_name } from './css_variable_utils.ts';
import { contain_variable } from './css_containment.ts';
import type { GenerationDiagnostic } from './diagnostics.ts';
import { apply_theme_variables, bake_theme, gate_configured_variables } from './theme_bake.ts';
import { dedupe_style_variables } from './theme_compile.ts';

import type { VariablesOption } from './css_plugin_options.ts';
import type { ColorScheme } from './variable_data.ts';

/**
 * A style variable and the names its values reference, all without the `--` prefix. The
 * references include the ones in a `var()` fallback and names the graph lacks.
 */
export interface StyleVariableInfo {
	name: string;
	base_deps: Set<string>;
	dark_deps: Set<string>;
	base_value: string | undefined;
	dark_value: string | undefined;
}

export interface VariableDependencyGraph {
	variables: Map<string, StyleVariableInfo>;
	/**
	 * What building the graph reported: the `variable_value_uncontained` errors, and what
	 * `bake_theme` or `gate_configured_variables` found. `resolve_css` repeats them in every
	 * result.
	 */
	diagnostics: Array<GenerationDiagnostic>;
	/**
	 * The build-time theme already overlaid on the graph's values, from `bake_theme`, or
	 * `null` for none. The `fuz.theme.baked` sublayer renders it again.
	 */
	theme: ResolvedTheme | null;
}

/**
 * Builds the graph of a variable set. The theme CSS renders its values verbatim, so
 * whatever `contain_variable` refuses is left out and reported in the graph's
 * `diagnostics`. An entry that repeats a name replaces the earlier one whole, unless it's
 * refused whole.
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

export interface ResolveVariablesResult {
	/** The requested names and all they depend on, `missing` ones included and excluded ones not. */
	variables: Set<string>;
	/**
	 * The variables where dependency cycles closed, each once: the one the walk came back to,
	 * not every variable on the cycle. The two schemes are walked separately, light first, and a
	 * cycle through the same variables in both is listed for light alone.
	 */
	cycles: Array<string>;
	/** The names in `variables` that the graph lacks. */
	missing: Set<string>;
	/** The excluded names that a resolved variable references. */
	excluded: Set<string>;
}

/**
 * Collects the requested variables and everything they depend on, through both their base
 * and dark values, by depth-first search.
 *
 * @param excluded - names to leave out, along with the dependencies that only they pull in
 */
export const resolve_variables_transitive = (
	graph: VariableDependencyGraph,
	initial_variables: Iterable<string>,
	excluded?: ReadonlySet<string>
): ResolveVariablesResult => {
	const resolved: Set<string> = new Set();
	const missing: Set<string> = new Set();
	const excluded_reached: Set<string> = new Set();

	const resolve = (name: string, requested: boolean): void => {
		if (excluded?.has(name)) {
			// a request for one is dropped silently - only a dependency dangles
			if (!requested) excluded_reached.add(name);
			return;
		}
		if (resolved.has(name)) return;
		resolved.add(name);

		const info = graph.variables.get(name);
		if (!info) {
			missing.add(name);
			return;
		}
		for (const dep of info.base_deps) resolve(dep, false);
		for (const dep of info.dark_deps) resolve(dep, false);
	};

	for (const name of initial_variables) resolve(name, true);

	return {
		variables: resolved,
		cycles: find_cycles(graph, resolved),
		missing,
		excluded: excluded_reached
	};
};

/**
 * Finds what `ResolveVariablesResult.cycles` lists, by a depth-first search in each scheme.
 *
 * @param names - the variables to search from, in order, which the search never leaves
 */
const find_cycles = (graph: VariableDependencyGraph, names: ReadonlySet<string>): Array<string> => {
	const cycles: Set<string> = new Set();
	/** The members of each light cycle, sorted and joined, so that dark doesn't repeat it. */
	const light_cycles: Set<string> = new Set();

	for (const scheme of ['light', 'dark'] as const) {
		const visited: Set<string> = new Set();
		// the names from the start of the walk to the current one
		const path: Set<string> = new Set();

		const visit = (name: string): void => {
			if (path.has(name)) {
				const on_path = [...path];
				const members = on_path.slice(on_path.indexOf(name)).sort().join();
				if (scheme === 'light') light_cycles.add(members);
				else if (light_cycles.has(members)) return;
				cycles.add(name);
				return;
			}
			if (visited.has(name) || !names.has(name)) return;
			visited.add(name);
			const info = graph.variables.get(name);
			if (!info) return;
			path.add(name);
			const is_dark = scheme === 'dark' && info.dark_value !== undefined;
			for (const dep of is_dark ? info.dark_deps : info.base_deps) visit(dep);
			path.delete(name);
		};

		for (const name of names) visit(name);
	}

	return [...cycles];
};

/**
 * Renders the variables' declarations, sorted by name: the base values on `:root` as
 * `root_css`, and the dark values under the dark scheme as `dark_css`. Either is empty
 * when it declares nothing. A name the graph lacks is skipped.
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
 * Renders the variables that a `.dark` or `.light` section declares again
 * (`COLOR_SCHEME_SECTIONS`): the ones with a dark value, each at the section's scheme, and
 * everything that depends on them. A dependent's value is computed where it's declared, so
 * without this a section would inherit the one computed for the page.
 *
 * The private numbers derived from knobs that those variables read are declared too, so a
 * knob set on the section itself reaches them. What isn't declared, such as a hue or a space, is inherited,
 * so the page's own value for it holds in the sections.
 *
 * The result is empty when none of `resolved_variables` has a dark value, or `schemes` is
 * empty.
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

/**
 * The names a section declares: the variables with a dark value and what depends on them,
 * then the derived private numbers any of those read, with what depends on these in turn.
 * A private number that references nothing is left to inherit: a constant
 * (`_chroma_shape_50`), or the input `_contrast_preference`.
 */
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

export const get_all_variable_names = (graph: VariableDependencyGraph): Set<string> => {
	return new Set(graph.variables.keys());
};

/**
 * The graph's variable name most similar to `name`, or `null` when none is close enough to
 * suggest (`find_similar_variable_name`).
 */
export const find_similar_variable = (
	graph: VariableDependencyGraph,
	name: string
): string | null => find_similar_variable_name(name, graph.variables.keys());

/**
 * The names fuz_css's defaults define, which a `variables` array may not reuse.
 *
 * @internal
 */
export const default_variable_names: ReadonlySet<string> = new Set(
	default_variables.map((v) => v.name)
);

/**
 * Resolves the `variables` option, whose contract is on `CssOutputOptions`, to the
 * configured set, or `null` for no theme output.
 *
 * A repeated name keeps its last entry, the one that renders. That is settled here so that
 * the stance mirror and the gates, which read this set, see what renders.
 *
 * @throws Error when the option or a callback's result has the wrong type, or an array entry
 *   has a default variable's name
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
 * Builds the graph of the configured variables (`resolve_variables_option`) with a
 * build-time theme baked onto them (`bake_theme`).
 *
 * @param gate_variables - whether to gate `variables` when there's no theme, for a set the
 *   app configured (`gate_configured_variables`)
 * @param declared - the names the stylesheet declares, as `bake_theme` takes them
 */
export const build_baked_variable_graph = (
	variables: Array<StyleVariable>,
	theme?: Theme | null,
	gate_variables = false,
	theme_waivers?: ReadonlyArray<string>,
	declared?: ReadonlySet<string>
): VariableDependencyGraph => {
	const theme_diagnostics: Array<GenerationDiagnostic> = [];
	const baked = theme
		? bake_theme(theme, variables, theme_diagnostics, theme_waivers, declared)
		: null;
	if (!theme && gate_variables) {
		gate_configured_variables(variables, theme_diagnostics, theme_waivers);
	}
	const graph = build_variable_graph(apply_theme_variables(variables, baked));
	graph.theme = baked;
	// the theme's own uncontained slots never reach the graph, so the bake
	// reports them - once, when the configured variables carry the same one -
	// with its gates, or the configured set's own
	if (theme_diagnostics.length) {
		const reported = new Set(graph.diagnostics.map((d) => d.message));
		for (const d of theme_diagnostics) {
			if (reported.has(d.message)) continue;
			reported.add(d.message);
			graph.diagnostics.push(d);
		}
	}
	return graph;
};
