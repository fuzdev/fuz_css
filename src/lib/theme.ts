import type { StyleVariable, Theme } from './variable.ts';
import { color_scheme_variants, type ColorScheme } from './variable_data.ts';
import {
	css_comment_is_contained,
	css_custom_property_name_is_contained,
	css_value_is_contained
} from './css_containment.ts';

/**
 * A color scheme setting: a rendered `ColorScheme`, or `auto` to follow the
 * OS preference (`prefers-color-scheme`).
 */
export type ColorSchemePreference = ColorScheme | 'auto';

/** The color scheme settings, in the order a picker shows them. */
export const color_scheme_preferences: Array<ColorSchemePreference> = ['light', 'auto', 'dark'];

/** Returns `value` when it's a color scheme setting, or `null` for anything else. */
export const parse_color_scheme_preference = (value: unknown): ColorSchemePreference | null =>
	color_scheme_preferences.find((preference) => preference === value) ?? null;

/**
 * Declares the fuz_css cascade layers. Each beats the ones before it, whatever
 * the specificity or source order:
 *
 * - `fuz.base`: variable defaults and element styles
 * - `fuz.components`: a component library's defaults that a class on the
 *   component should override. fuz_css ships none.
 * - `fuz.preferences`: OS preference mappings (`prefers-contrast`,
 *   `forced-colors`, `prefers-reduced-motion`), above components so that none
 *   can erase a forced-colors focus ring
 * - `fuz.theme`: theme overrides
 * - `fuz.utilities`: generated utility classes
 *
 * Unlayered styles beat every layer, so a component default written unlayered
 * can't be overridden by a utility class, even at zero specificity. Two
 * `!important` declarations beat later layers and unlayered styles: `[hidden]`,
 * and the `prefers-reduced-motion` mapping, so a theme's durations can't re-enable
 * motion the user turned off.
 *
 * Start a stylesheet that uses one of these layers with this statement, so the
 * order holds whichever sheet loads first.
 */
export const FUZ_LAYER_ORDER_STATEMENT =
	'@layer fuz.base, fuz.components, fuz.preferences, fuz.theme, fuz.utilities;';

/**
 * The root selectors that put a page in each color scheme. `explicit` matches
 * a root with the scheme's class. `preferred` matches a root without the other
 * scheme's class, and belongs inside a `prefers-color-scheme` query, where it
 * makes a root with neither class follow the OS without JS.
 */
export const COLOR_SCHEME_ROOTS = {
	dark: { explicit: ':root.dark', preferred: ':root:not(.light)' },
	light: { explicit: ':root.light', preferred: ':root:not(.dark)' }
} as const;

/**
 * Renders a color scheme's rules twice: once under the scheme's root class,
 * and once inside `@media (prefers-color-scheme: …)` for a root without the
 * other scheme's class. Both can match at once, so `to_rules` must return the
 * same declarations for each.
 *
 * @param to_rules - called once per rendering, with its root selector
 * @param media - an outer media condition for both renderings, like `(width >= 48rem)`
 */
export const render_color_scheme_rules = (
	scheme: ColorScheme,
	to_rules: (root: string) => string,
	media: string | null = null
): string => {
	const roots = COLOR_SCHEME_ROOTS[scheme];
	const explicit = to_rules(roots.explicit);
	const preferred = indent_css(to_rules(roots.preferred));
	const preference = `(prefers-color-scheme: ${scheme})`;
	return media
		? `@media ${media} {\n${indent_css(explicit)}\n}\n@media ${media} and ${preference} {\n${preferred}\n}`
		: `${explicit}\n@media ${preference} {\n${preferred}\n}`;
};

/**
 * The selectors that put a section of a page in a color scheme: the root's
 * scheme classes on any other element. The stylesheet re-declares only its
 * scheme-dependent variables on a section (`render_scheme_section_css`), which
 * inherits the rest from the page.
 */
export const COLOR_SCHEME_SECTIONS: Readonly<Record<ColorScheme, string>> = {
	dark: '.dark:not(:root)',
	light: '.light:not(:root)'
};

const indent_css = (css: string): string => css.replace(/^(?=.)/gm, '\t');

/**
 * The sublayer a build-time theme's own overlay renders into. A layer's
 * direct styles outrank its sublayers, so a runtime theme rendered into
 * `fuz.theme` wins over the baked one whatever their selectors' specificity,
 * while the baked overlay still sits above `fuz.preferences`.
 */
export const FUZ_BAKED_THEME_LAYER = 'fuz.theme.baked';

/**
 * What a theme's stance implies, computed by `resolve_theme_stance` or
 * `compile_theme` rather than authored. It travels beside the `Theme` in a
 * `ResolvedTheme` and never inside it, so a persisted theme can't carry stale
 * derived values.
 */
export interface ThemeDerived {
	/**
	 * The scheme-adaptive variables with the stanced scheme's value in the
	 * `base` slot, so a single-scheme theme looks the same in both color
	 * schemes. It renders only under a stance, before the theme's variables and
	 * without any name they set.
	 */
	scheme_mirror?: Array<StyleVariable>;
}

/**
 * A theme with its derived data beside it, for `render_theme_style`. Persist
 * its `theme` alone.
 */
export interface ResolvedTheme extends ThemeDerived {
	theme: Theme;
}

export interface RenderStyleVariablesOptions {
	/**
	 * Whether to add each variable's `summary` as a CSS comment after its
	 * declaration.
	 * @default false
	 */
	comments?: boolean;
	/**
	 * The cascade layer to wrap the variables in, or `null` to render them
	 * unlayered. A value that isn't a dotted layer name (`fuz.theme.baked`)
	 * falls back to the default.
	 * @default 'fuz.theme'
	 */
	layer?: string | null;
	/**
	 * Whether the variables also render on the page's `.dark` and `.light`
	 * sections (`COLOR_SCHEME_SECTIONS`), which declare the scheme-dependent
	 * defaults themselves and so don't inherit a theme's values for them.
	 * @default true
	 */
	sections?: boolean;
}

/**
 * Reads a theme's `scheme`: the one scheme a single-scheme theme is made for, or
 * `null` for any other value, which means a dual-scheme theme.
 */
export const to_theme_stance = (scheme: unknown): ColorScheme | null =>
	scheme === 'light' || scheme === 'dark' ? scheme : null;

/**
 * The value a variable takes under a single-scheme stance. Dark falls back to
 * `base`, and light reads `base` alone, so a dark-only variable has no value
 * under a light stance.
 */
export const pick_stance_slot = (
	v: { base?: string; dark?: string } | undefined,
	stance: ColorScheme
): string | undefined => (stance === 'dark' ? (v?.dark ?? v?.base) : v?.base);

/**
 * Overlays one variable onto the same-named variable beneath it. The overlay
 * replaces it wholesale, except that a dark-only overlay keeps the base slot
 * beneath it, so the variable doesn't lose its light-scheme value.
 */
export const overlay_style_variable = (
	existing: StyleVariable | undefined,
	overlay: StyleVariable
): StyleVariable =>
	overlay.base === undefined && overlay.dark !== undefined && existing?.base !== undefined
		? { ...overlay, base: existing.base }
		: overlay;

/**
 * A theme's variables by name, with a repeated name merged slot by slot: each slot from the
 * last entry that has one, at the name's first position. `render_theme_style` renders the
 * same, except that what it drops still counts here, such as a value `css_containment.ts`
 * refuses. An entry without a string name (untyped data) is left out.
 *
 * @internal
 */
export const merge_repeated_names = (
	variables: ReadonlyArray<StyleVariable>
): Map<string, StyleVariable> => {
	const merged: Map<string, StyleVariable> = new Map();
	for (const v of variables) {
		const name: unknown = v?.name;
		if (typeof name !== 'string') continue;
		const earlier = merged.get(name);
		merged.set(
			name,
			earlier ? { ...v, base: v.base ?? earlier.base, dark: v.dark ?? earlier.dark } : v
		);
	}
	return merged;
};

/**
 * Composes a base theme with overlays, such as `high_contrast_theme`. Later
 * variables replace same-named earlier ones, as `overlay_style_variable` does.
 * Give each theme one entry for a name: a repeated one can lose a slot its
 * earlier entry set, which `render_theme_style` would keep.
 *
 * The base's `scheme` and `summary` carry through, and the overlays' are
 * ignored. Over a single-scheme base, each overlay variable is reduced to the
 * stanced scheme's value, so the other scheme's appearance can't leak in. The
 * result is a plain `Theme`, so a single-scheme one still has to be resolved
 * before rendering (see `render_theme_style`).
 *
 * The result has a name of its own, like `base (overlay_a, overlay_b)`, so
 * pickers and renderers keyed by name don't confuse it with the base. With no
 * overlays, the base itself is returned.
 */
export const compose_themes = (base: Theme, ...overlays: Array<Theme>): Theme => {
	if (!overlays.length) return base;
	const stance = to_theme_stance(base.scheme);
	const by_name = new Map<string, StyleVariable>();
	for (const v of base.variables) by_name.set(v.name, v);
	for (const overlay of overlays) {
		for (const v of overlay.variables) {
			if (stance) {
				// single-slot in the base position, like stanced themes author their own
				const value = pick_stance_slot(v, stance);
				if (value === undefined) continue;
				by_name.set(v.name, {
					name: v.name,
					base: value,
					...(v.summary !== undefined && { summary: v.summary })
				});
			} else {
				by_name.set(v.name, overlay_style_variable(by_name.get(v.name), v));
			}
		}
	}
	return {
		name: `${base.name} (${overlays.map((o) => o.name).join(', ')})`,
		...(base.summary !== undefined && { summary: base.summary }),
		...(base.scheme !== undefined && { scheme: base.scheme }),
		variables: [...by_name.values()]
	};
};

/**
 * Renders a theme's variables as CSS, in the `fuz.theme` cascade layer unless
 * `options.layer` says otherwise. The result is an empty string when there's
 * nothing to render. A single-scheme theme always renders at least its
 * `color-scheme`.
 *
 * Resolve a single-scheme theme first, with `resolve_theme_stance` or
 * `compile_theme`, and pass the result. A bare theme renders no mirror, so the
 * variables it doesn't set still follow the page's scheme.
 *
 * Internal `_`-prefixed names in `theme.variables` are dropped, and those in
 * the `scheme_mirror` render. For a variable set that isn't a theme, like the
 * full defaults, use `render_style_variables`.
 *
 * Safe on any JSON value, since a theme restored from storage may not have
 * passed the schema. Malformed data doesn't throw. It's left out, and so is text
 * that could escape its declaration (`css_containment.ts`).
 *
 * @example
 * ```ts
 * render_theme_style(resolve_theme_stance(theme));
 * // an overlay composed after resolving keeps the mirror
 * render_theme_style({ ...resolved, theme: compose_themes(resolved.theme, overlay) });
 * ```
 */
export const render_theme_style = (
	theme: Theme | ResolvedTheme,
	options: RenderStyleVariablesOptions = {}
): string => render_theme(theme, options, to_section_schemes(options));

/**
 * Renders a baked theme as `render_theme_style` does, but unlayered, on the root
 * and the sections of `section_schemes`. Those must be the schemes whose
 * sections the stylesheet declares its defaults on. On any other, a section
 * would get the theme's values without the scheme's defaults.
 *
 * @internal
 */
export const render_baked_theme_style = (
	theme: ResolvedTheme,
	section_schemes: ReadonlyArray<ColorScheme>
): string => render_theme(theme, { layer: null }, section_schemes);

const render_theme = (
	theme: Theme | ResolvedTheme,
	options: RenderStyleVariablesOptions,
	section_schemes: ReadonlyArray<ColorScheme>
): string => {
	// read as unchecked data: only null and undefined throw on a property read
	const first = (theme ?? {}) as Unchecked<ResolvedTheme>;
	// a parsed `Theme` can't carry a `theme` key, so an object there marks a resolved one
	const resolved =
		typeof first.theme === 'object' && first.theme !== null && !Array.isArray(first.theme);
	const { scheme, variables } = (resolved ? first.theme : (theme ?? {})) as Unchecked<Theme>;
	const stance = to_theme_stance(scheme);
	// a theme can't set an intermediate; the derived data carries them by design
	const own = to_array(variables).filter((v) => !to_entry_name(v)?.startsWith('_'));
	// the mirror belongs to the stance, so a dual theme renders without it, and
	// it yields every name the theme sets
	const shadowed = new Set(own.map(to_entry_name));
	const mirror =
		resolved && stance
			? to_array(first.scheme_mirror).filter((v) => !shadowed.has(to_entry_name(v)))
			: [];
	return render_variables([...mirror, ...own], stance, options, section_schemes);
};

/**
 * Renders a variable set that isn't a theme as CSS, internal ramp variables
 * included, or an empty string when there's nothing to render. Safe on any
 * JSON value, like `render_theme_style`.
 *
 * `render_style_variables(default_variables)` restores the defaults at runtime
 * over a theme baked in at build time. A variable the defaults lack stays, and so
 * does the `color-scheme` a single-scheme theme pins. The defaults also override
 * the stylesheet's `prefers-contrast` mapping, so the page stops following that
 * preference.
 */
export const render_style_variables = (
	variables: Array<StyleVariable>,
	options: RenderStyleVariablesOptions = {}
): string => render_variables(to_array(variables), null, options, to_section_schemes(options));

/** The schemes whose sections the `sections` option renders on: both or neither. */
const to_section_schemes = (options: unknown): ReadonlyArray<ColorScheme> =>
	((options ?? {}) as Unchecked<RenderStyleVariablesOptions>).sections === false
		? []
		: color_scheme_variants;

/** A dotted layer name, as `@layer` takes one. */
const LAYER_NAME_MATCHER = /^[a-z_][a-z0-9_-]*(?:\.[a-z_][a-z0-9_-]*)*$/iu;

const render_variables = (
	variables: Array<unknown>,
	stance: ColorScheme | null,
	options: unknown,
	section_schemes: ReadonlyArray<ColorScheme>
): string => {
	const { comments, layer: layer_option } = (options ??
		{}) as Unchecked<RenderStyleVariablesOptions>;
	const with_comments = comments === true;
	const layer =
		layer_option === null
			? null
			: typeof layer_option === 'string' && LAYER_NAME_MATCHER.test(layer_option)
				? layer_option
				: 'fuz.theme';
	const rendered_base = variables
		.map((v) => render_theme_variable(v, false, with_comments))
		.filter(Boolean);
	if (stance) rendered_base.unshift(`color-scheme: ${stance};`);
	const rendered_dark = variables
		.map((v) => render_theme_variable(v, true, with_comments))
		.filter(Boolean);
	// nothing declared - no variables, or every one of them empty or dropped
	if (!rendered_base.length && !rendered_dark.length) return '';
	const { dark, light } = COLOR_SCHEME_SECTIONS;
	const with_dark = section_schemes.includes('dark');
	const base_scope = `:root${with_dark ? `, ${dark}` : ''}${
		section_schemes.includes('light') ? `, ${light}` : ''
	}`;
	const dark_declarations = rendered_dark.join('\n\t');
	const blocks = [
		rendered_base.length ? `${base_scope} {\n\t${rendered_base.join('\n\t')}\n}` : '',
		rendered_dark.length
			? render_color_scheme_rules('dark', (root) => {
					// a section names its scheme, so it never follows the OS preference
					const section = with_dark && root === COLOR_SCHEME_ROOTS.dark.explicit ? `, ${dark}` : '';
					return `${root}${section} {\n\t${dark_declarations}\n}`;
				})
			: ''
	]
		.filter(Boolean)
		.join('\n');
	if (layer === null) return blocks;
	return `${FUZ_LAYER_ORDER_STATEMENT}
@layer ${layer} {
${blocks}
}`;
};

/** A type's properties before anything has checked them. */
type Unchecked<T> = { [K in keyof T]?: unknown };

const to_array = (value: unknown): Array<unknown> => (Array.isArray(value) ? value : []);

/** An entry's name when it's a string, read as unchecked data. */
const to_entry_name = (entry: unknown): string | undefined => {
	const name =
		typeof entry === 'object' && entry !== null
			? (entry as Unchecked<StyleVariable>).name
			: undefined;
	return typeof name === 'string' ? name : undefined;
};

/**
 * One variable's declaration for a scheme slot, or `''` when the slot is blank
 * or can't be rendered without escaping its declaration. A theme may be
 * untrusted data that skipped the schema, and this is where it becomes CSS.
 */
const render_theme_variable = (variable: unknown, dark: boolean, comments: boolean): string => {
	const { name, base, dark: dark_slot, summary } = (variable ?? {}) as Unchecked<StyleVariable>;
	const value = dark ? dark_slot : base;
	// the containment checks pass strings only, which is what makes the
	// concatenation below safe
	if (
		!css_value_is_contained(value) ||
		!(value as string).trim() ||
		!css_custom_property_name_is_contained(name)
	) {
		return '';
	}
	return (
		'--' +
		(name as string) +
		': ' +
		(value as string) +
		';' +
		(comments && summary && css_comment_is_contained(summary)
			? ' /* ' + (summary as string) + ' */'
			: '')
	);
};
