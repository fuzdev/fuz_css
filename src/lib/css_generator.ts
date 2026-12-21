/**
 * The generator core the Vite plugin renders through: the options it reads
 * with their defaults, the resources a render needs, and the render itself -
 * from a collection of extracted classes to CSS, with its diagnostics
 * dispatched per `on_error` and `on_warning`. The plugin owns only how it
 * collects the classes and where the CSS goes, so the seam stays open for
 * another integration.
 *
 * @internal
 *
 * @module
 */

import { generate_css } from './generate_css.ts';
import { create_bundled_resources, type BundledCssResources } from './bundled_resources.ts';
import { resolve_class_definitions } from './css_class_definitions.ts';
import { resolve_class_interpreters } from './css_class_interpreters.ts';
import { resolve_variables_option } from './variable_graph.ts';
import { load_css_properties } from './css_literal.ts';
import { is_ci } from './ci.ts';
import { default_fs_deps } from './deps_defaults.ts';
import { CssClasses } from './css_classes.ts';
import { create_diagnostic_dispatcher, type DiagnosticSink } from './diagnostics.ts';
import type { CssGeneratorBaseOptions, ImportedOption } from './css_plugin_options.ts';
import { default_variables } from './variables.ts';

/**
 * What one render reads: the classes extracted so far and the `var()` names
 * scanned from source.
 */
export interface CssRenderInput {
	css_classes: CssClasses;
	/**
	 * The `var(--*)` names referenced in source, unfiltered - names that
	 * aren't theme variables are ignored.
	 */
	detected_css_variables: Iterable<string>;
}

/**
 * A generator's shared core - see `create_css_generator`.
 */
export interface CssGenerator {
	/** Creates an empty class collection. */
	create_css_classes: () => CssClasses;
	/**
	 * Loads what a render needs - the CSS properties literal classes are
	 * validated against, and the stylesheet and variable set in effect, which
	 * render from or, for a layer that doesn't ship, check hints against.
	 * Loads once; safe to call any number of
	 * times, and a failed load is retried on the next call.
	 */
	ensure_ready: () => Promise<void>;
	/**
	 * Renders CSS and dispatches its diagnostics. Before
	 * `ensure_ready` resolves it renders utility classes only.
	 *
	 * @throws CssGenerationError - for a diagnostic level set to `'throw'`
	 */
	render: (input: CssRenderInput) => string;
}

/** Collects an include option into a set, keeping `'all'` as is. */
const to_option_set = (
	option: Iterable<string> | 'all' | undefined
): Set<string> | 'all' | undefined => {
	if (option === undefined) return undefined;
	if (option === 'all') return 'all';
	return new Set(option);
};

// a creation error for an option the combination leaves without effect
const refuse_option = (option: string, other: string, why: string): never => {
	throw new Error(`${option} has no effect with ${other} - ${why}`);
};

const IMPORTED_VALUES: ReadonlySet<unknown> = new Set(['base', 'theme', 'all']);

// a string would otherwise read as a list of its characters
const assert_theme_waivers = (theme_waivers: unknown): void => {
	if (theme_waivers === undefined) return;
	const to_type = (value: unknown): string => (value === null ? 'null' : typeof value);
	const expected = 'The theme_waivers option must be an array of strings, got';
	if (!Array.isArray(theme_waivers)) throw new Error(`${expected} ${to_type(theme_waivers)}`);
	for (const waiver of theme_waivers as Array<unknown>) {
		if (typeof waiver !== 'string') {
			throw new Error(`${expected} an entry of type ${to_type(waiver)}`);
		}
	}
};

/**
 * Throws for an `imported` or `theme_waivers` value of the wrong shape, then
 * for an option that another one leaves without effect, so a configuration
 * that can't mean what it says fails before anything renders. Checked in
 * order, so the first contradiction is the one named.
 */
const assert_options_consistent = (options: CssGeneratorBaseOptions): void => {
	const { imported, base_css, variables, theme } = options;
	if (imported !== undefined && !IMPORTED_VALUES.has(imported)) {
		const unknown_value: unknown = imported;
		throw new Error(
			`The imported option must be 'base', 'theme', or 'all', got ${
				typeof unknown_value === 'string'
					? `'${unknown_value}'`
					: unknown_value === null
						? 'null'
						: typeof unknown_value
			}`
		);
	}
	assert_theme_waivers(options.theme_waivers);
	const base_imported = imported === 'base' || imported === 'all';
	const theme_imported = imported === 'theme' || imported === 'all';
	const imported_label = `imported: '${imported}'`;

	if (base_imported && base_css !== undefined) {
		refuse_option('base_css', imported_label, 'the app imports style.css itself');
	}
	if (theme_imported && variables !== undefined) {
		refuse_option('variables', imported_label, 'the app imports theme.css itself');
	}

	// options that act on the bundled theme
	const no_theme = (option: string): void => {
		if (theme_imported) {
			refuse_option(option, imported_label, 'the app imports theme.css itself, so no theme ships');
		}
		if (variables === null) {
			refuse_option(option, 'variables: null', 'theme output is off');
		}
	};
	if (theme != null) no_theme('theme');
	if (options.additional_variables !== undefined) no_theme('additional_variables');
	if (options.theme_waivers !== undefined) {
		no_theme('theme_waivers');
		if (theme == null && variables === undefined) {
			refuse_option('theme_waivers', 'no theme or variables', 'nothing is gated');
		}
	}

	// excluding a variable names it defined elsewhere, for the bundled theme
	// or the bundled base styles' check
	if (options.exclude_variables !== undefined) {
		if (theme_imported) {
			refuse_option(
				'exclude_variables',
				imported_label,
				'the app imports theme.css itself, so no theme ships'
			);
		}
		if (variables === null && (base_imported || base_css === null)) {
			refuse_option(
				'exclude_variables',
				`${base_imported ? imported_label : 'base_css: null'} and variables: null`,
				'no theme or bundled base styles ship'
			);
		}
	}

	// elements steer the base rules that ship, or the variables imported ones read
	for (const option of ['additional_elements', 'exclude_elements'] as const) {
		if (options[option] === undefined) continue;
		if (base_css === null) {
			refuse_option(option, 'base_css: null', 'no base styles are in effect');
		}
		if (imported === 'all') {
			refuse_option(option, imported_label, 'the app imports both stylesheets, so nothing ships');
		}
		if (imported === 'base' && variables === null) {
			refuse_option(
				option,
				`${imported_label} and variables: null`,
				'neither base styles nor a theme ship'
			);
		}
	}
};

/** Where a layer's stylesheet comes from: the bundle, the app's own import, or nowhere. */
type LayerSource = 'bundled' | 'imported' | 'none';

const to_layer_sources = (
	imported: ImportedOption | undefined,
	base_css_omitted: boolean,
	variables_omitted: boolean
): { base: LayerSource; theme: LayerSource } => ({
	base:
		imported === 'base' || imported === 'all' ? 'imported' : base_css_omitted ? 'none' : 'bundled',
	theme:
		imported === 'theme' || imported === 'all' ? 'imported' : variables_omitted ? 'none' : 'bundled'
});

/**
 * Creates the core a generator renders through.
 *
 * @param options - the generator's options
 * @param sink - where logged diagnostics go
 * @throws Error - for options a combination leaves without effect (see `css_plugin_options.ts`), a refused `variables` or `class_definitions` entry, or a callback returning the wrong shape
 */
export const create_css_generator = (
	options: CssGeneratorBaseOptions,
	sink: DiagnosticSink
): CssGenerator => {
	const {
		class_definitions: class_definitions_option,
		class_interpreters: class_interpreters_option,
		additional_classes,
		exclude_classes,
		on_error = is_ci ? 'throw' : 'log',
		on_warning = 'log',
		base_css,
		variables,
		theme,
		theme_waivers,
		imported,
		additional_elements,
		additional_variables,
		exclude_elements,
		exclude_variables,
		deps = default_fs_deps
	} = options;

	assert_options_consistent(options);

	// resolved up front, so a refused entry or a callback returning the wrong
	// shape fails at creation - the base_css callback needs the default
	// stylesheet's text, so it runs when the resources load
	const class_definitions = resolve_class_definitions(class_definitions_option);
	const class_interpreters = resolve_class_interpreters(class_interpreters_option);
	const configured_variables = resolve_variables_option(variables);

	const sources = to_layer_sources(imported, base_css === null, configured_variables === null);
	const include_base = sources.base === 'bundled';
	const include_theme = sources.theme === 'bundled';

	// collected once, so an option given as a one-shot iterable serves every render
	const additional_class_set = additional_classes ? new Set(additional_classes) : undefined;
	const exclude_class_set = exclude_classes ? new Set(exclude_classes) : undefined;
	const additional_element_set = to_option_set(additional_elements);
	const additional_variable_set = to_option_set(additional_variables);
	const exclude_element_set = exclude_elements ? new Set(exclude_elements) : undefined;
	const exclude_variable_set = exclude_variables ? new Set(exclude_variables) : undefined;

	const dispatch = create_diagnostic_dispatcher({ on_error, on_warning }, sink);

	let css_properties: Set<string> | null = null;
	let resources: BundledCssResources | null = null;
	let ready_promise: Promise<void> | null = null;

	const ensure_ready = (): Promise<void> =>
		(ready_promise ??= (async () => {
			// always loaded: a layer that doesn't ship is still checked against,
			// its default stylesheet or variables in place of a bundled one
			const [properties, loaded] = await Promise.all([
				load_css_properties(),
				create_bundled_resources({
					base_css: include_base ? base_css : undefined,
					variables:
						include_theme && configured_variables ? configured_variables : default_variables,
					theme: include_theme ? theme : null,
					// a set the app configured is gated even with no theme to bake
					gate_variables: include_theme && variables != null,
					theme_waivers,
					deps
				})
			]);
			css_properties = properties;
			resources = loaded;
		})().catch((error: unknown) => {
			// a failed load isn't kept, so the next call retries it
			ready_promise = null;
			throw error;
		}));

	const render = (input: CssRenderInput): string => {
		const { css_classes, detected_css_variables } = input;
		const {
			all_classes,
			all_classes_with_locations,
			explicit_classes,
			all_elements,
			explicit_variables
		} = css_classes.get_all();
		const { css, diagnostics } = generate_css({
			all_classes,
			all_classes_with_locations,
			explicit_classes,
			all_elements,
			explicit_variables,
			extraction_diagnostics: css_classes.get_diagnostics(),
			detected_css_variables,
			class_definitions,
			interpreters: class_interpreters,
			css_properties,
			include_base,
			include_theme,
			imported,
			resources,
			additional_classes: additional_class_set,
			additional_elements: additional_element_set,
			additional_variables: additional_variable_set,
			exclude_classes: exclude_class_set,
			exclude_elements: exclude_element_set,
			exclude_variables: exclude_variable_set
		});
		dispatch(diagnostics);
		return css;
	};

	return {
		create_css_classes: () => new CssClasses(),
		ensure_ready,
		render
	};
};
