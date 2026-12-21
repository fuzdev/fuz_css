/**
 * Options for CSS generation: the core options `vite_plugin_fuz_css` takes
 * for extraction, generation, and bundled CSS, which the generator core
 * (`css_generator.ts`) reads.
 *
 * ## Bundled mode (default)
 *
 * By default, the generated CSS (`virtual:fuz.css`) includes
 * only the content your code uses from all three layers:
 * - Base styles (element defaults)
 * - Theme variables (CSS custom properties)
 * - Utility classes
 *
 * ## `undefined` vs `null` Convention
 *
 * Configuration options that accept both `undefined` and `null` follow this pattern:
 *
 * - **`undefined`** - Use framework defaults. The feature is enabled with standard behavior.
 * - **`null`** - Explicitly omit the set: no base styles or theme for that
 *   layer anywhere, and no static classes or interpreters for the class
 *   options.
 *
 * This applies to `BaseCssOption`, `VariablesOption`,
 * `ClassDefinitionsOption`, and `ClassInterpretersOption`.
 *
 * ## Imported stylesheets
 *
 * `imported` says the app loads fuz_css's own `style.css`, `theme.css`, or
 * both itself, so the generator ships no output for that layer while still
 * knowing it is there: `imported: 'base'` keeps pulling the theme variables
 * the default rules for detected elements and classes read, and
 * `imported: 'theme'` takes every default variable as defined. `imported:
 * 'all'` is utility-only mode, where the generator ships utility classes
 * alone over the two imported stylesheets (`@fuzdev/fuz_css/style.css` and
 * `theme.css`, which include all content).
 *
 * `null` and `imported` differ in what the generator assumes: `base_css:
 * null` means no base styles at all, so the theme ships only what the
 * utility classes and the source read, while `imported: 'base'` means the
 * default ones are present.
 *
 * Class and variable hints and `additional_classes` are checked the same
 * way in every mode, against the stylesheet and variable set in effect: the
 * configured ones when a layer is bundled, the defaults otherwise. A typo
 * errors in every mode, and a valid name never does; the mode decides only
 * what ships. `additional_variables` is checked the same way where it is
 * allowed, with a bundled theme. Element names are never checked:
 * they are the platform's, and fuz_css knows only the ones it styles, so an
 * element hint or `additional_elements` entry with no rule is a no-op.
 *
 * ## Contradictions
 *
 * An option that a combination leaves without effect fails generator
 * creation, naming the two and why: an option for a layer `imported` names
 * (`base_css: null` and `variables: null` included), `theme`,
 * `theme_waivers`, or `additional_variables` with no theme output,
 * `theme_waivers` with neither `theme` nor `variables` to gate,
 * `exclude_variables` with neither a theme nor bundled base styles to apply
 * to, and `additional_elements` or `exclude_elements` with no base styles in
 * effect or nothing for them to steer.
 *
 * The bundled layers are checked against each other: base styles that
 * reference a theme variable nothing defines raise the
 * `base_css_variables_undefined` error, whether `variables` is `null` or a
 * callback's set missing some of the defaults. To bundle every variable
 * instead, keep `variables` and set `additional_variables: 'all'`.
 *
 * ## One merge rule
 *
 * Every option with a built-in default set - `base_css`, `variables`,
 * `class_definitions`, and `class_interpreters` - follows one rule: a value
 * adds to the defaults, a callback derives the whole set from a copy of
 * them, and `null` omits the set. So a project extends the defaults by
 * passing its own additions, and filters or replaces them with a callback
 * (`() => mine` replaces them outright), without importing the defaults
 * itself. The copy is shallow, so mutate the returned set rather than a
 * default's definition object, which the registry shares.
 *
 * What a value adds to differs by option: `base_css` appends its string to
 * the default stylesheet, `variables` adds the app's own variables (a
 * default's name is refused, since a retune belongs in `theme`),
 * `class_definitions` merges its record over the defaults, and
 * `class_interpreters` puts its interpreters ahead of the defaults.
 *
 * @module
 */

import type { Parser } from 'acorn';

import type { FileFilter } from './file_filter.ts';
import type { CssClassDefinition, CssClassInterpreter } from './css_class_definitions.ts';
import type { StyleVariable, Theme } from './variable.ts';
import type { FsDeps } from './deps.ts';

/**
 * Acorn plugin type - a function that extends the Parser class.
 */
export type AcornPlugin = (BaseParser: typeof Parser) => typeof Parser;

/**
 * Options for CSS class extraction from source files.
 * Controls which files to scan and how to parse them.
 */
export interface CssExtractionOptions {
	/**
	 * Filter function to determine which files to extract classes from,
	 * called with each file's absolute id and the project root. By default,
	 * extracts from .svelte, .html, .ts, .js, .tsx, .jsx files, excluding
	 * test files, .gen files, and test directories inside the project or a
	 * dependency's package (see `to_filter_scope`).
	 */
	filter_file?: FileFilter;
	/**
	 * Additional acorn plugins for parsing.
	 * Use `acorn-jsx` for React/Preact/Solid projects.
	 *
	 * @example
	 * ```ts
	 * import jsx from 'acorn-jsx';
	 * vite_plugin_fuz_css({ acorn_plugins: [jsx()] });
	 * ```
	 */
	acorn_plugins?: Array<AcornPlugin>;
	/**
	 * A string folded into the extraction cache key. The key already covers
	 * file content, the `acorn_plugins` source text, and the installed
	 * versions of fuz_css and its parsers, but a plugin's options
	 * live in its closure, so change this when only a plugin's options change
	 * (`jsx({allowNamespaces: false})`) to re-extract every file.
	 */
	cache_salt?: string;
}

/**
 * Type for the class_definitions option used by the generator.
 *
 * Supports four forms:
 * - `undefined` - Use the default token and composite classes
 * - `Record` - Definitions merged over the defaults (a definition with a
 *   default's name replaces it)
 * - `(defaults) => Record` - Callback returning the whole set, which receives
 *   a copy of the defaults; `() => my_definitions` uses only your own
 * - `null` - No static class definitions
 */
export type ClassDefinitionsOption =
	| Record<string, CssClassDefinition | undefined>
	| ((
			defaults: Record<string, CssClassDefinition | undefined>
	  ) => Record<string, CssClassDefinition | undefined>)
	| null
	| undefined;

/**
 * Type for the class_interpreters option used by the generator.
 *
 * Supports four forms:
 * - `undefined` - Use the default interpreters (the CSS-literal interpreter)
 * - `Array<CssClassInterpreter>` - Interpreters run ahead of the defaults
 * - `(defaults) => Array<CssClassInterpreter>` - Callback returning
 *   the interpreters to use, which receives a copy of the defaults
 * - `null` - No interpreters, so no literal classes
 */
export type ClassInterpretersOption =
	| Array<CssClassInterpreter>
	| ((defaults: Array<CssClassInterpreter>) => Array<CssClassInterpreter>)
	| null
	| undefined;

/**
 * Options for CSS class definitions and interpretation.
 * Controls how classes are defined and how dynamic classes are generated.
 */
export interface CssClassOptions {
	/**
	 * Class definitions, merged over the default token and composite classes
	 * as a record, or a callback over the defaults returning the whole set;
	 * `null` is no static classes. A record's definition takes precedence
	 * over a default with the same name.
	 *
	 * Registry order breaks ties between single-purpose classes of equal
	 * rank, and for composites it is their order, so where a definition
	 * lands matters: one with a new name is
	 * ordered after the defaults, so it beats a built-in token it ties with on
	 * the same property (though not a literal like `padding:0`, which orders
	 * after every static definition), while one overriding a default's name
	 * keeps that default's position. A callback's result is the registry in
	 * the order it returns, and a callback that doesn't return an object fails
	 * generator creation.
	 *
	 * @example
	 * ```ts
	 * // add composites over the defaults
	 * class_definitions: custom_composites
	 *
	 * // only your own definitions, none of the defaults
	 * class_definitions: () => custom_composites
	 * ```
	 */
	class_definitions?: ClassDefinitionsOption;
	/**
	 * Interpreters for dynamic class generation. An array runs ahead of the
	 * builtin interpreters, a callback over them returns the interpreters to
	 * use, and `null` is none. The builtins are the CSS-literal interpreter,
	 * whose failure for a colon-shaped name stops the search, so an
	 * interpreter placed after it never sees one; keep the builtins to keep
	 * literal classes.
	 *
	 * A callback that doesn't return an array fails generator creation.
	 *
	 * @example
	 * ```ts
	 * // run a custom interpreter before the CSS-literal one
	 * class_interpreters: [grid_cols_interpreter]
	 *
	 * // only your own, with no literal classes
	 * class_interpreters: () => [grid_cols_interpreter]
	 * ```
	 */
	class_interpreters?: ClassInterpretersOption;
}

/**
 * Type for the base_css option used by the generator.
 *
 * Supports four forms:
 * - `undefined` - Use default `style.css` (framework defaults)
 * - `null` - No base styles at all (for a stylesheet the app imports, use
 *   `imported: 'base'`)
 * - `string` - CSS appended to the defaults
 * - `(default_css) => string` - Callback returning the whole stylesheet,
 *   which receives the default CSS; `() => my_css` replaces it
 *
 * See module documentation for the `undefined` vs `null` convention, and
 * `CssOutputOptions.base_css` for what the generator does with the stylesheet.
 */
export type BaseCssOption = string | ((default_css: string) => string) | null | undefined;

/**
 * Type for the imported option: which of fuz_css's own stylesheets the app
 * loads itself, `style.css` (`'base'`), `theme.css` (`'theme'`), or both
 * (`'all'`).
 */
export type ImportedOption = 'base' | 'theme' | 'all';

/**
 * Type for the variables option used by the generator.
 *
 * Supports four forms:
 * - `undefined` - Use default variables (framework defaults)
 * - `null` - No theme output (for a stylesheet the app imports, use
 *   `imported: 'theme'`)
 * - `Array<StyleVariable>` - The app's own variables, added to the defaults
 * - `(defaults) => Array<StyleVariable>` - Callback returning the whole set,
 *   which receives a copy of the defaults
 *
 * See module documentation for the `undefined` vs `null` convention.
 */
export type VariablesOption =
	| Array<StyleVariable>
	| ((defaults: Array<StyleVariable>) => Array<StyleVariable>)
	| null
	| undefined;

/**
 * Options for CSS output generation (theme + base + utilities).
 * Controls how the three CSS layers are combined.
 */
export interface CssOutputOptions {
	/**
	 * Base styles (element defaults) configuration.
	 * - `undefined` (default): Use default style.css
	 * - `null`: No base styles at all, so the theme ships only what the
	 *   utility classes and the source read. With a theme in effect, bundled
	 *   or imported, the default stylesheet's root-level OS preference
	 *   mappings still ship, so the theme follows `prefers-reduced-motion` and
	 *   `prefers-contrast`; the forced-colors restatements of element rules
	 *   go with the base styles
	 * - `string`: CSS appended to the defaults
	 * - `(default_css) => string`: Callback returning the whole stylesheet
	 *
	 * The stylesheet is any CSS the parser accepts (`parseCss` from
	 * `svelte/compiler`), which the generator places in the `fuz.base` cascade
	 * layer, below themes and utility classes:
	 *
	 * - Top-level style rules and top-level `@media`, `@supports`, and
	 *   `@container` rules are tree-shaken by the elements and classes they
	 *   target. A conditional rule ships whole or not at all. Rules that target
	 *   `:root`, `:host`, `html`, `body`, or `*` always ship, and so does a
	 *   rule with a selector that can't be matched against detected usage: one
	 *   naming no element or class (`[role='button']`, `::selection`), or with
	 *   an escaped or non-ASCII name (`.md\:flex`).
	 * - Every other at-rule ships as written (`@keyframes`, `@font-face`,
	 *   `@property`, `@scope`, ...), used or not.
	 * - Every `var()` reference in CSS that ships is tracked, however deeply
	 *   it is nested, so the theme includes the variables it needs.
	 * - The generator owns layering. A callback's additions land in `fuz.base`
	 *   with everything else, so they lose to themes, utility classes, and
	 *   unlayered styles - put overrides that must win in your own stylesheet.
	 *   Top-level `@layer fuz.base` and `@layer fuz.preferences` blocks are
	 *   recognized as the default stylesheet uses them; any other `@layer`
	 *   rule is the error `base_css_layer`.
	 * - `@import` and `@namespace` are invalid inside a layer and are the
	 *   error `base_css_unsupported_at_rule`.
	 *
	 * An error never removes CSS: the construct ships as written (a layer
	 * becomes a sublayer of `fuz.base`, and browsers ignore the other two),
	 * and the error names it and its line, counted in an appended string from
	 * its own first line. The one construct left out is a
	 * top-level `@charset`, which means nothing in a string. A stylesheet the
	 * parser rejects, or a callback that doesn't return a string, fails
	 * generation with an error naming `base_css`.
	 *
	 * @example
	 * ```ts
	 * // Append custom styles
	 * base_css: '.prose { max-width: 65ch; }'
	 *
	 * // Prepend custom styles
	 * base_css: (css) => '.my-reset { margin: 0; }\n\n' + css
	 *
	 * // Replace the default stylesheet
	 * base_css: () => my_reset_css
	 * ```
	 */
	base_css?: BaseCssOption;
	/**
	 * Theme variables configuration.
	 * - `undefined` (default): Use default variables from fuz_css
	 * - `null`: No theme output
	 * - `Array<StyleVariable>`: The app's own variables, added to the defaults
	 * - `(defaults) => Array<StyleVariable>`: Callback returning the whole set
	 *
	 * An array is for variables of the app's own: an entry with a default's
	 * name fails generator creation, since a retune of a fuz_css variable
	 * belongs in `theme`, which lints and gates it. A callback receives a
	 * copy of the defaults and may redefine or drop any of them; one that
	 * doesn't return an array fails generator creation. A name repeated in
	 * either form keeps its last entry.
	 *
	 * A configured set is gated as a theme is, with no `theme` too: a
	 * callback's retunes render like the same retunes in a theme, so the
	 * accessibility gates measure them and report `theme_gate_failed` and
	 * `theme_gate_unchecked` warnings with the subject `variables`. They
	 * aren't linted, since a retune belongs in `theme`, where the lint checks
	 * it by name.
	 *
	 * The resolved set is the whole theme: only variables in it are emitted,
	 * and only the ones the output references. Base styles that reference a
	 * variable the fuz_css defaults define but this set lacks - with `null`,
	 * or a callback result missing some - raise the error
	 * `base_css_variables_undefined`, because a `var()` with no fallback would
	 * resolve to nothing. A reference with a fallback (`var(--x, 1px)`) is
	 * never an error, nor is a name the base styles declare themselves: in the
	 * rule that references it, or in a top-level rule with a selector that is
	 * exactly `:root`, `:host`, `html`, `body`, or `*`.
	 * Custom property names of your own are never checked.
	 *
	 * To fix the error, define the variables here (keep the defaults a
	 * callback receives unless you replace what they style), or list the
	 * ones something else defines in `exclude_variables`. To pair bundled base
	 * styles with fuz_css's `theme.css` imported separately, set
	 * `imported: 'theme'` instead of `variables`.
	 *
	 * @example
	 * ```ts
	 * // Add variables of your own
	 * variables: [{ name: 'my_brand', base: '#ff6600', dark: '#ff8833' }]
	 *
	 * // Redefine a default (a theme is the place for a retune)
	 * variables: (defaults) => defaults.map(v =>
	 *     v.name === 'hue_a' ? { ...v, base: '30' } : v
	 * )
	 * ```
	 */
	variables?: VariablesOption;
	/**
	 * Which of fuz_css's own stylesheets the app imports itself, so the
	 * generator ships no output for that layer:
	 * - `'base'`: `style.css` - the theme still carries the variables the
	 *   default rules for detected elements and classes read, and
	 *   `additional_elements` and `exclude_elements` still steer which
	 * - `'theme'`: `theme.css` - the bundled base styles take every default
	 *   variable as defined; with `base_css: null`, the default stylesheet's
	 *   root-level OS preference mappings still ship, since `theme.css` reads
	 *   the inputs they set and has none of its own
	 * - `'all'`: both, for utility-only mode
	 *
	 * An imported layer's own option (`base_css` for `'base'`, and
	 * `variables`, `theme`, `theme_waivers`, `additional_variables`, and
	 * `exclude_variables` for `'theme'`) fails generator creation, `base_css: null` and
	 * `variables: null` included, as does `additional_elements` or
	 * `exclude_elements` with `'all'`, or with `'base'` and `variables: null`.
	 *
	 * @example
	 * ```ts
	 * // vite.config.ts - utility-only mode
	 * vite_plugin_fuz_css({ imported: 'all' });
	 *
	 * // the entry file
	 * import '@fuzdev/fuz_css/style.css';
	 * import '@fuzdev/fuz_css/theme.css';
	 * import 'virtual:fuz.css';
	 * ```
	 */
	imported?: ImportedOption;
	/**
	 * A theme to bake into the generated CSS, overlaid onto `variables`
	 * last-wins by name. This is how a project picks a theme statically: no JS
	 * theme rendering at runtime, and the output stays tree-shaken because the
	 * overlay happens before the dependency graph is built, so a theme's
	 * referenced variables are pulled in transitively.
	 *
	 * For runtime switching use fuz_ui's `ThemeRoot`; the two compose, with the
	 * runtime theme winning by cascade layer. The theme's own overlay also
	 * renders into the `fuz.theme.baked` sublayer - above the
	 * `fuz.preferences` OS mappings, with `color-scheme` pinned for a stance,
	 * and below a runtime theme's direct `fuz.theme` styles - so the baked
	 * theme behaves like the same theme at runtime until one overrides it.
	 *
	 * The option is a plain `Theme` (from a `ResolvedTheme`, pass its
	 * `theme`), since the bake derives what the theme renders with and reports
	 * what it finds:
	 *
	 * - a single-scheme theme's stance mirror, re-slotted from the configured
	 *   `variables`, so a customized scheme-adaptive variable keeps its own
	 *   value under the stance
	 * - the gates: `gate_theme` runs over the theme and reports as warnings,
	 *   `theme_gate_failed` and `theme_gate_unchecked`, measured against the
	 *   shipped defaults' numeric twin with the configured `variables` folded
	 *   in beneath the theme wherever they differ from the defaults or add a
	 *   variable, so they measure what renders - a retuned role or color stop,
	 *   and a build's own variable a role points at, included. Failures list
	 *   worst first, and a stanced theme lists only its stanced scheme's
	 *   unless a variable with a `dark` slot splits the two. A theme can fail
	 *   a gate knowingly, as marquee leaves sRGB on purpose, and
	 *   `theme_waivers` accepts what it fails
	 * - the lint: `lint_theme` runs over the theme, knowing the configured
	 *   `variables`' names, each issue a `theme_lint` diagnostic at its own
	 *   level - an unknown variable is an error naming the nearest known one,
	 *   the knob range and type checks are warnings
	 *
	 * The baked values become the output's defaults, so a runtime theme can't
	 * revert to the pre-bake appearance by being empty - the base theme
	 * renders nothing. To offer "back to fuz defaults" at runtime, render the
	 * defaults explicitly, internal ramp variables included:
	 * `render_style_variables(default_variables)`.
	 *
	 * @example
	 * ```ts
	 * import {phosphor_theme} from '@fuzdev/fuz_css/themes/phosphor.ts';
	 * vite_plugin_fuz_css({theme: phosphor_theme});
	 * ```
	 */
	theme?: Theme | null;
	/**
	 * The gate failures and lint warnings the build accepts knowingly, so they
	 * aren't reported, while the rest still are. It applies to `theme`, or
	 * to `variables` gated with no theme. Each entry matches exactly:
	 *
	 * - a gate failure as its `theme_gate_failed` warning prints it, without
	 *   the numbers in parentheses: the gate, the scheme, and the subject.
	 *   The warning lists the worst failures and counts the rest, so read them
	 *   all from the `gates.failures` that `compile_theme(theme, {variables})`
	 *   returns
	 * - a lint warning's code (`ThemeLintCode`), which accepts every warning
	 *   with that code
	 *
	 * A lint error and an input the gates can't evaluate can't be waived. An
	 * entry that matches nothing - a typo, a failure since fixed, an error's
	 * code, or any lint code with no `theme`, since `variables` alone aren't
	 * linted - is the `theme_waiver_unused` warning. An empty array accepts
	 * nothing. With nothing gated (no `theme` and no `variables`,
	 * `variables: null`, or an imported theme), the option fails generator
	 * creation, empty or not.
	 *
	 * @example
	 * ```ts
	 * vite_plugin_fuz_css({
	 * 	theme: brand_theme,
	 * 	theme_waivers: ['contrast light border_color vs shade_00', 'accent_on_status_hue']
	 * });
	 * ```
	 */
	theme_waivers?: Array<string>;
	/**
	 * Classes to always include in the output, regardless of detection.
	 * Useful for dynamically generated class names that can't be statically extracted.
	 * A class no class definition resolves is an error, as with a
	 * `@fuz-classes` hint, unless a rule in the base stylesheet in effect
	 * targets it (like `selected` or `palette_a`) - the bundled one, or the
	 * default one when base styles are imported or off, where it ships
	 * nothing.
	 */
	additional_classes?: Iterable<string>;
	/**
	 * Additional HTML elements to always include base styles for.
	 * Use `'all'` to include all base styles regardless of detection.
	 * Useful for elements generated at runtime via `document.createElement()`.
	 * An element no rule targets is a no-op, as with an `@fuz-elements` hint.
	 * With `imported: 'base'` it steers which theme variables ship for the
	 * imported rules; with no base styles in effect (`base_css: null`, or
	 * `imported: 'all'`), or with `imported: 'base'` and `variables: null`,
	 * where it has nothing to steer, it fails generator creation.
	 */
	additional_elements?: Iterable<string> | 'all';
	/**
	 * Additional CSS variables to always include in theme output.
	 * Use `'all'` to include all theme variables regardless of detection.
	 * Useful for variables referenced dynamically. A name the theme lacks is
	 * the error `variable_unknown`, as with an `@fuz-variables` hint, so the
	 * app's own variables go in `variables` first. With no theme output
	 * (`variables: null`, or an imported theme) it fails generator creation.
	 */
	additional_variables?: Iterable<string> | 'all';
	/**
	 * Classes to exclude from the output, even if detected.
	 * Useful for filtering out false positives from extraction.
	 */
	exclude_classes?: Iterable<string>;
	/**
	 * Elements to exclude from base CSS output, even if detected.
	 * Useful for filtering out elements you don't want styles for. It
	 * applies under `additional_elements: 'all'` too: a rule drops when every
	 * element it targets is excluded and it targets no class. With no
	 * base styles in effect (`base_css: null`, or `imported: 'all'`), or with
	 * `imported: 'base'` and `variables: null`, where it has nothing to steer,
	 * it fails generator creation.
	 */
	exclude_elements?: Iterable<string>;
	/**
	 * CSS variables to exclude from theme output, even if referenced.
	 * Useful for filtering out variables you don't want in the theme, and for
	 * declaring that something else defines one: an excluded variable leaves
	 * out the dependencies only it pulls in, excluding one the output
	 * references or a shipped variable depends on is a warning when the theme
	 * has it, and a name listed here is skipped by the
	 * `base_css_variables_undefined` check, so with `variables: null` it names
	 * the variables something else defines for the bundled base styles. With an
	 * imported theme, or with neither a bundled theme nor bundled base styles,
	 * it fails generator creation.
	 *
	 * @example
	 * ```ts
	 * // a default variable an app stylesheet defines instead
	 * exclude_variables: ['font_family_sans']
	 * ```
	 */
	exclude_variables?: Iterable<string>;
}

/**
 * Options for error and warning handling. Each diagnostic carries a `code`
 * (`DiagnosticCode`) naming what went wrong, and a generation diagnostic an
 * `identifier` naming its subject.
 */
export interface CssDiagnosticsOptions {
	/**
	 * How to handle errors during generation: unresolvable comment hints,
	 * invalid CSS literals, and the base stylesheet and theme variable checks.
	 * - 'log': Log errors, skip invalid classes, continue
	 * - 'throw': Fail the render with every error it found, failing the build
	 *
	 * A logged diagnostic is logged once while it persists - a dev server or
	 * watch mode re-rendering on each edit doesn't repeat it - and again if it
	 * goes away and comes back.
	 * @default 'throw' in CI (`CI` set to anything but empty, `false`, or `0`), 'log' otherwise
	 */
	on_error?: 'log' | 'throw';
	/**
	 * How to handle warnings during generation.
	 * - 'log': Log warnings, continue (once while each persists, like errors)
	 * - 'throw': Fail the render with every warning it found, failing the build
	 * - 'ignore': Suppress warnings entirely
	 * @default 'log'
	 */
	on_warning?: 'log' | 'throw' | 'ignore';
}

/**
 * Options for cache behavior.
 */
export interface CssCacheOptions {
	/**
	 * Cache directory relative to project root. The Vite plugin keeps the dev
	 * server from watching it, and only reads it in Vite's `test` mode
	 * (Vitest's default), never writing it there.
	 * @default '.fuz/cache/css'
	 */
	cache_dir?: string;
	/**
	 * Filesystem deps for the extraction cache and the default `style.css` load.
	 * Defaults to production implementation. Override for testing.
	 *
	 * @internal A test seam, not stable API.
	 */
	deps?: FsDeps;
}

/**
 * The combined options the generator core reads, which
 * `VitePluginFuzCssOptions` extends.
 */
export interface CssGeneratorBaseOptions
	extends
		CssExtractionOptions,
		CssClassOptions,
		CssOutputOptions,
		CssDiagnosticsOptions,
		CssCacheOptions {}
