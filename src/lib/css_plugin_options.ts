/**
 * Options for `vite_plugin_fuz_css` and the generator core behind it
 * (`css_generator.ts`).
 *
 * By default the generated CSS (`virtual:fuz.css`) bundles three layers, base
 * styles, theme variables, and utility classes, each cut to what the code uses.
 *
 * ## One merge rule
 *
 * The options with a built-in default set, `base_css`, `variables`,
 * `class_definitions`, and `class_interpreters`, share one rule. Omitted, the
 * defaults apply. A value adds to them, a callback returns the whole set from a
 * copy of them (`() => mine` replaces them), and `null` means none.
 *
 * The copy is shallow: return new entries rather than editing the ones it holds,
 * which every caller shares.
 *
 * ## Checks
 *
 * Hinted names (`@fuz-classes`, `@fuz-variables`) and `additional_classes` are
 * checked against the classes, stylesheet, and variables in effect, with the
 * defaults standing in for a layer that isn't bundled. So a typo errors even
 * where the name would ship nothing. `additional_variables` needs a bundled
 * theme, and is checked against it.
 *
 * Some options that another one leaves without effect, such as `theme` with
 * `imported: 'theme'`, throw when the generator is created.
 *
 * @module
 */

import type { Parser } from 'acorn';

import type { FileFilter } from './file_filter.ts';
import type { CssClassDefinition, CssClassInterpreter } from './css_class_definitions.ts';
import type { StyleVariable, Theme } from './variable.ts';
import type { FsDeps } from './deps.ts';

export type AcornPlugin = (BaseParser: typeof Parser) => typeof Parser;

export interface CssExtractionOptions {
	/**
	 * Decides which files are scanned, given each file's absolute id and the
	 * project root. It replaces the default, `filter_file_default`, which takes
	 * `.svelte`, `.html`, `.ts`, `.js`, `.tsx`, `.jsx`, and `.css` files, and skips
	 * tests and `.gen.` files. A `.css` file is scanned only for the variables it
	 * references.
	 *
	 * An id can carry a query. A Svelte component's styles come as
	 * `Foo.svelte?svelte&type=style&lang.css`, which the default skips because
	 * `Foo.svelte` already covers them.
	 */
	filter_file?: FileFilter;
	/**
	 * Parser plugins beyond the built-in TypeScript support. React, Preact, and
	 * Solid projects need `acorn-jsx`. It is applied to `.ts` files too, where it
	 * can't read a generic arrow (`<T>(a: T) => a`) or a `<T>value` cast, and it
	 * can't read a generic arrow in a `.tsx` file (`<T,>(a: T) => a`). A file it
	 * can't read gives no classes, with a warning.
	 *
	 * @example
	 * ```ts
	 * import jsx from 'acorn-jsx';
	 * vite_plugin_fuz_css({ acorn_plugins: [jsx()] });
	 * ```
	 */
	acorn_plugins?: Array<AcornPlugin>;
	/**
	 * A string added to the extraction cache key. Change it to re-extract every
	 * file after changing only an acorn plugin's options
	 * (`jsx({allowNamespaces: false})`), which the key can't see. The key
	 * already covers file content, the source text of `acorn_plugins`, and the
	 * installed versions of fuz_css and its parsers.
	 */
	cache_salt?: string;
}

export type ClassDefinitionsOption =
	| Record<string, CssClassDefinition | undefined>
	| ((
			defaults: Record<string, CssClassDefinition | undefined>
	  ) => Record<string, CssClassDefinition | undefined>)
	| null
	| undefined;

export type ClassInterpretersOption =
	| Array<CssClassInterpreter>
	| ((defaults: Array<CssClassInterpreter>) => Array<CssClassInterpreter>)
	| null
	| undefined;

export interface CssClassOptions {
	/**
	 * The classes that resolve by name:
	 *
	 * - `Record`: merged over the default token, keyword, and composite classes. A
	 *   definition with a default's name replaces it, and `undefined` removes it.
	 * - callback: returns the whole set from a copy of the defaults
	 * - `null`: no static classes. Literal classes still work.
	 *
	 * When two classes on an element set the same property, a single-purpose class,
	 * like `p_md`, beats a composite, which a definition with a `ruleset` or
	 * `composes` is by default. `generate_classes_css` has the order.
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
	 * The interpreters that resolve a class by pattern, tried in order:
	 *
	 * - `Array`: runs ahead of the default, the CSS-literal interpreter
	 * - callback: returns the interpreters to use from a copy of the defaults
	 * - `null`: no interpreters, so no literal classes
	 *
	 * The CSS-literal interpreter fails any `a:b` name it can't read, which stops
	 * the search, so an interpreter placed after it never sees one.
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

export type BaseCssOption = string | ((default_css: string) => string) | null | undefined;

export type ImportedOption = 'base' | 'theme' | 'all';

export type VariablesOption =
	| Array<StyleVariable>
	| ((defaults: Array<StyleVariable>) => Array<StyleVariable>)
	| null
	| undefined;

export interface CssOutputOptions {
	/**
	 * The base stylesheet:
	 *
	 * - `string`: CSS appended to the default `style.css`
	 * - callback: returns the whole stylesheet from the default CSS
	 * - `null`: no base styles, and the theme leaves out the variables only they
	 *   read. While a theme is in effect, bundled or imported, the default
	 *   stylesheet's `prefers-reduced-motion` and `prefers-contrast` mappings still
	 *   ship, so the theme follows them. For a `style.css` the app imports itself,
	 *   use `imported: 'base'`.
	 *
	 * Styles added here go in the `fuz.base` cascade layer, and the contents of a
	 * top-level `@layer fuz.preferences` block go in that one. Both are below themes,
	 * utility classes, and unlayered styles, so put an override that must win in your
	 * own stylesheet. `@import`, `@namespace`, and `@layer` rules are errors, apart
	 * from the top-level `@layer` rules the default stylesheet uses.
	 *
	 * Most rules ship only when an element or class they target is in use, and a
	 * top-level `@media` rule ships whole or not at all. Some rules always ship, such
	 * as one on `:root` or `[role='button']`, or a `@keyframes`.
	 * `style_rule_parser.ts` has the exact rules.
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
	 * The theme variables:
	 *
	 * - `Array`: the app's own variables, added to the defaults. A default's name
	 *   throws: retune it in `theme`, or redefine it in a callback.
	 * - callback: returns the whole set from a copy of the defaults
	 * - `null`: no theme output. For a `theme.css` the app imports itself, use
	 *   `imported: 'theme'`.
	 *
	 * A name repeated in either form keeps its last entry.
	 *
	 * A variable ships when the base styles in use, a utility class, the scanned
	 * source, or another shipped variable references it, or when a
	 * `@fuz-variables` hint or `additional_variables` names it.
	 *
	 * Configured variables go through the accessibility gates even with no
	 * `theme`, and report as `theme_gate_failed` and `theme_gate_unchecked`
	 * warnings.
	 *
	 * Leaving out a default that the bundled base styles need is the error
	 * `base_css_variables_undefined`. If something else defines the variable, list
	 * it in `exclude_variables`.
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
	 * The fuz_css stylesheets the app loads itself, which are left out of the
	 * output:
	 *
	 * - `'base'`: `style.css`. The theme still carries the variables read by the
	 *   rules that would have shipped, which `additional_elements` and
	 *   `exclude_elements` adjust.
	 * - `'theme'`: `theme.css`. The bundled base styles take every default variable
	 *   as defined.
	 * - `'all'`: both. This is utility-only mode, where only utility classes ship.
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
	 * A theme to bake into the CSS at build time, with no JS at runtime. It
	 * overlays `variables` by name. For a `ResolvedTheme`, pass its `theme`: the
	 * bake derives the scheme mirror itself, from the configured `variables`.
	 *
	 * The theme is checked as it's baked:
	 *
	 * - `gate_theme` reports `theme_gate_failed` and `theme_gate_unchecked`
	 *   warnings, measuring the theme over the configured `variables`
	 * - `lint_theme` reports `theme_lint` diagnostics. An unknown variable is an
	 *   error, and a value outside its knob's range or type a warning.
	 *
	 * `theme_waivers` accepts a failure the theme means to have.
	 *
	 * A runtime theme (fuz_ui's `ThemeRoot`) overrides the baked one by cascade
	 * layer, but the baked values are now the page's defaults, so an empty runtime
	 * theme shows the baked theme. To go back to fuz_css's own defaults at runtime,
	 * render `render_style_variables(default_variables)`. See its comment for what
	 * stays of the baked theme.
	 *
	 * @example
	 * ```ts
	 * import {phosphor_theme} from '@fuzdev/fuz_css/themes/phosphor.ts';
	 * vite_plugin_fuz_css({theme: phosphor_theme});
	 * ```
	 */
	theme?: Theme | null;
	/**
	 * The gate failures and lint warnings to leave unreported, for `theme` or for
	 * `variables` gated without one. Each entry matches exactly:
	 *
	 * - a gate failure, as its `theme_gate_failed` warning prints it without the
	 *   numbers in parentheses: the gate, the scheme, and the subject. The warning
	 *   lists only the worst failures. `compile_theme(theme, {variables})` returns
	 *   them all in `gates.failures`.
	 * - a lint warning's `ThemeLintCode`, which accepts every warning with that
	 *   code
	 *
	 * An entry that matches nothing is reported as a `theme_waiver_unused` warning,
	 * unless part of the theme was refused, since it then isn't checked whole. A lint
	 * error and an input the gates can't evaluate can't be waived.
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
	 * Classes to include whether or not they're detected, for names assembled at
	 * runtime. One that nothing resolves is an error. A class that only the base
	 * styles target, like `selected`, resolves, but ships no rule when they aren't
	 * bundled. With `imported: 'base'` the theme still carries the variables its
	 * rules read.
	 */
	additional_classes?: Iterable<string>;
	/**
	 * Elements to include base styles for whether or not they're detected, such as
	 * ones made with `document.createElement()`. `'all'` includes every base rule.
	 * A name no rule targets is ignored, so a typo is silent.
	 */
	additional_elements?: Iterable<string> | 'all';
	/**
	 * Theme variables to include whether or not they're referenced, or `'all'`. A
	 * name the theme lacks is the error `variable_unknown`, so define the app's own
	 * in `variables` first.
	 */
	additional_variables?: Iterable<string> | 'all';
	/**
	 * Classes to leave out, for false positives from extraction. Wins over
	 * `additional_classes` and `@fuz-classes` hints.
	 */
	exclude_classes?: Iterable<string>;
	/**
	 * Elements to leave out of the base styles. Wins over `additional_elements`,
	 * `'all'` included. A rule still ships if it targets a class in use or another
	 * included element, or if it always ships (see `base_css`), like one on `body`.
	 * Under `additional_elements: 'all'`, a rule that targets any class ships.
	 */
	exclude_elements?: Iterable<string>;
	/**
	 * Variables to leave out of the theme, along with the dependencies only they
	 * pull in. Wins over `additional_variables`, `'all'` included, and
	 * `@fuz-variables` hints. Use it for a variable something else defines: the
	 * `base_css_variables_undefined` check skips the names listed here. Excluding a
	 * theme variable that the output still references is a warning, even when
	 * something else defines it, which the generator can't see.
	 *
	 * @example
	 * ```ts
	 * // a default variable an app stylesheet defines instead
	 * exclude_variables: ['font_family_sans']
	 * ```
	 */
	exclude_variables?: Iterable<string>;
}

export interface CssDiagnosticsOptions {
	/**
	 * What a render does with the errors it finds:
	 *
	 * - `'log'`: logs them and still renders, without the classes that are invalid
	 * - `'throw'`: throws one `CssGenerationError` with all of them, which fails a
	 *   build
	 *
	 * When `on_warning` is `'throw'` too, the one error also has the warnings.
	 *
	 * A diagnostic that stays the same is logged once, not on each re-render. If it
	 * goes away and comes back, it's logged again.
	 *
	 * @default 'throw' in CI (`CI` set to anything but empty, `false`, or `0`), 'log' otherwise
	 */
	on_error?: 'log' | 'throw';
	/**
	 * What a render does with the warnings it finds:
	 *
	 * - `'log'`: logs them and still renders. Repeats are skipped as for `on_error`.
	 * - `'throw'`: throws one `CssGenerationError` with all of them, which fails a
	 *   build
	 * - `'ignore'`: drops them
	 *
	 * @default 'log'
	 */
	on_warning?: 'log' | 'throw' | 'ignore';
}

export interface CssCacheOptions {
	/**
	 * The extraction cache directory, relative to the project root. The cache is
	 * off in CI. In Vite's `test` mode, Vitest's default, it's read but not written.
	 *
	 * @default '.fuz/cache/css'
	 */
	cache_dir?: string;
	/**
	 * The filesystem operations to use, the real ones when omitted.
	 *
	 * @internal A test seam, not stable API.
	 */
	deps?: FsDeps;
}

/**
 * The options that `vite_plugin_fuz_css` and `create_css_generator` share. The
 * plugin applies `CssExtractionOptions` and `cache_dir` itself, and the generator
 * ignores them.
 */
export interface CssGeneratorBaseOptions
	extends
		CssExtractionOptions,
		CssClassOptions,
		CssOutputOptions,
		CssDiagnosticsOptions,
		CssCacheOptions {}
