/**
 * The built-in utility classes (`css_class_definitions`), and the types that custom
 * classes are written with: definitions (`CssClassDefinition`), and interpreters
 * (`CssClassInterpreter`), which make a class from a pattern in its name.
 *
 * The token classes, such as `p_md`, are defined here. The composites and the keyword
 * classes come from `css_class_composites.ts` and `css_class_keywords.ts`.
 *
 * @module
 */

import { to_type_label } from './option_labels.ts';
import type { DiagnosticCode } from './diagnostics.ts';
import type { ClassDefinitionsOption } from './css_plugin_options.ts';
import {
	generate_classes,
	generate_property_classes,
	generate_directional_classes,
	generate_border_radius_corners,
	generate_shadow_classes,
	format_spacing_value
} from './css_class_generators.ts';
import {
	space_variants,
	distance_variants,
	palette_variants,
	intent_variants,
	intensity_variants,
	shade_variants,
	shade_scale_variants,
	text_scale_variants,
	font_size_variants,
	icon_size_variants,
	line_height_variants,
	border_radius_variants,
	border_width_variants,
	shadow_size_variants,
	shadow_semantic_values,
	shadow_alpha_variants,
	alpha_variants
} from './variable_data.ts';
import { css_class_composites } from './css_class_composites.ts';
import { css_class_keywords } from './css_class_keywords.ts';

export interface CssClassDefinitionBase {
	/**
	 * Whether the class is a composite, which renders in the
	 * `fuz.utilities.composites` sublayer, beneath every single-purpose class.
	 * `!important` aside, a token or literal class on the same element wins over it on a
	 * property they both set. That holds when only the composite has a modifier too:
	 * `hidden md:row` stays hidden.
	 *
	 * @default true for a `ruleset` or a non-empty `composes`, and false for a lone `declaration`, however many properties it sets
	 */
	composite?: boolean;
	/**
	 * Whether the class comes after the others it ties with. A tie is on color scheme,
	 * media query, property rank, and state (`generate_classes_css`). At equal specificity
	 * it then wins over them, literals included. `hidden` is one: `display:flex hidden`
	 * hides, and `hidden md:flex` still shows from `md` up.
	 *
	 * It has no effect on a composite in the registry, which orders by its place there.
	 */
	late?: boolean;
}

/** A class made only of other classes. */
export interface CssClassDefinitionComposition extends CssClassDefinitionBase {
	/**
	 * The classes whose declarations to combine, in order. A class reached twice counts
	 * only the last time, as in the cascade. An entry can name any class that the registry
	 * or an interpreter has, CSS literals included, except a modified class or a ruleset. An
	 * entry that can't be used is an error, and the whole class then renders nothing.
	 */
	composes: Array<string>;
	declaration?: never;
	ruleset?: never;
}

/** A class with its own declarations, and optionally those of other classes. */
export interface CssClassDefinitionDeclaration extends CssClassDefinitionBase {
	/** One or more CSS declarations. The last one's semicolon is optional. */
	declaration: string;
	/**
	 * Classes whose declarations go before `declaration`, which wins over them. Entries
	 * are as in `CssClassDefinitionComposition.composes`.
	 */
	composes?: Array<string>;
	ruleset?: never;
}

/** A class with whole CSS rules, for what a declaration can't do, such as styling children. */
export interface CssClassDefinitionRuleset extends CssClassDefinitionBase {
	/**
	 * CSS rules whose selectors name the class: `.card { ... } .card > * { ... }`. They
	 * render as written for the class on its own.
	 *
	 * Escape the class's name in the selectors as `CSS.escape` does (`.w-1\/2`). For a
	 * modified class (`hover:card`), `modify_ruleset` rewrites the selectors and keeps the
	 * at-rules around them as written, so a class in the prelude of `@scope (.card)` isn't
	 * renamed. An at-rule that holds no style rule, like `@keyframes`, renders once for the
	 * class and all its modified ones.
	 */
	ruleset: string;
	composes?: never;
	declaration?: never;
}

/**
 * What a utility class renders: other classes' declarations (`composes`), its own
 * (`declaration`), both, or whole rules (`ruleset`). The registry of classes maps names
 * to these, and an interpreter returns one.
 */
export type CssClassDefinition =
	CssClassDefinitionComposition | CssClassDefinitionDeclaration | CssClassDefinitionRuleset;

/**
 * What a `CssClassInterpreter` returns for a class it recognizes. A definition renders
 * like one in the registry. With a failure, the class renders nothing and `message` is
 * reported under `code`, by default `class_interpreter`. It's an error, except that a code
 * in `FOREIGN_SHAPE_CODES` can be a warning.
 *
 * Both results end the search, so an interpreter returns null for a class that isn't its own.
 */
export type CssClassInterpretResult =
	| { ok: true; definition: CssClassDefinition }
	| { ok: false; message: string; suggestion?: string | null; code?: DiagnosticCode };

export interface CssClassInterpreterContext {
	/**
	 * Reports a warning for the class. `code` defaults to `class_interpreter`. The
	 * warning is dropped when the interpreter's result isn't used, such as when it returns
	 * null.
	 */
	warn: (message: string, suggestion?: string | null, code?: DiagnosticCode) => void;
	/** The registry in effect, by class name, with the app's own definitions. */
	class_definitions: Record<string, CssClassDefinition | undefined>;
	/**
	 * The property names a CSS literal can use, or null to check only a name's shape
	 * (`is_valid_css_property`).
	 */
	css_properties: Set<string> | null;
}

/**
 * Makes classes from a pattern in their names, such as `grid-cols-4`. Interpreters run
 * in order on a name the registry lacks, until one returns a result
 * (`CssClassInterpretResult`). One that throws fails the class.
 *
 * A name comes without its modifiers. `md:hover:grid-cols-4` is offered as
 * `grid-cols-4`, and the modifiers, ordering, and layers apply to what's returned as
 * they do to a class in the registry.
 *
 * When nothing takes a name, it's offered again with its last modifier put back, and so
 * on up to the whole name. `marker` is both a modifier and a property, so `marker:none` is offered as `none`, and
 * then whole. Return null for a name like `none` that a broad pattern happens to match,
 * because a failure there would end the search.
 *
 * What's returned isn't checked for containment before it renders. Class names come from
 * markup, so check a value taken from one (`css_value_is_contained`). A returned `ruleset` names the
 * class as it was offered.
 */
export interface CssClassInterpreter {
	/**
	 * Matched anywhere in the name, so anchor it with `^` and `$`. Its `g` and `y` flags are
	 * ignored.
	 */
	pattern: RegExp;
	interpret: (
		matched: RegExpMatchArray,
		ctx: CssClassInterpreterContext
	) => CssClassInterpretResult | null;
}

const format_border_radius_value = (value: string): string =>
	value === '0' ? '0' : `var(--border_radius_${value})`;

// TODO add animation support, either as a separate thing or rename `css_class_definitions` to be more generic, like `css_by_name` - need to collect `animation: foo ...` names like we do classes

/**
 * The built-in class definitions by name: the composites, the keyword classes, and the
 * token classes. The order of the keys decides some ties (`generate_classes_css`).
 */
export const css_class_definitions: Record<string, CssClassDefinition | undefined> = {
	// These go first so that the single-purpose ones, like `mb_flow`, lose a tie to a token
	// class. The composites are in a lower layer wherever they go.
	...css_class_composites,

	// Keyword classes - bare CSS value keywords like `flex` and `sticky`, plus `hidden`
	...css_class_keywords,

	/*

	typography

	*/
	font_family_sans: { declaration: 'font-family: var(--font_family_sans);' },
	font_family_serif: { declaration: 'font-family: var(--font_family_serif);' },
	font_family_mono: { declaration: 'font-family: var(--font_family_mono);' },

	...generate_property_classes(
		'line-height',
		line_height_variants,
		(v) => `var(--line_height_${v})`
	),
	...generate_property_classes(
		'font-size',
		font_size_variants,
		(v) => `var(--font_size_${v}); --font_size: var(--font_size_${v})`
	),
	...generate_property_classes(
		'font-size',
		icon_size_variants,
		(v) =>
			`var(--icon_size_${v}); --font_size: var(--icon_size_${v}); --icon_size: var(--icon_size_${v})`,
		'icon_size'
	),

	/*

	colors

	*/
	// Text colors (low numbers = subtle, high numbers = bold)
	...generate_property_classes(
		'color',
		text_scale_variants,
		(v) => `var(--text_${v}); --text_color: var(--text_${v})`,
		'text'
	),
	// The role for captions and hints
	text_muted: { declaration: 'color: var(--text_muted); --text_color: var(--text_muted);' },
	// Shade scale (tinted backgrounds)
	...generate_property_classes(
		'background-color',
		shade_scale_variants,
		(v) => `var(--shade_${v})`,
		'shade'
	),
	// Palette intensity classes (text color); property-first like the other
	// applications of the palette variables (`bg_`, `border_`, `outline_`,
	// `shadow_`) - the letter alone implies the palette
	...generate_classes(
		(letter: string, intensity: string) => ({
			name: `color_${letter}_${intensity}`,
			css: `color: var(--palette_${letter}_${intensity}); --text_color: var(--palette_${letter}_${
				intensity
			});`
		}),
		palette_variants,
		intensity_variants
	),
	// Palette intensity classes (background color)
	...generate_classes(
		(letter: string, intensity: string) => ({
			name: `bg_${letter}_${intensity}`,
			css: `background-color: var(--palette_${letter}_${intensity});`
		}),
		palette_variants,
		intensity_variants
	),
	// Intent intensity classes (text color) - meaning-first twins of the palette classes
	...generate_classes(
		(intent: string, intensity: string) => ({
			name: `${intent}_${intensity}`,
			css: `color: var(--${intent}_${intensity}); --text_color: var(--${intent}_${intensity});`
		}),
		intent_variants,
		intensity_variants
	),
	// Intent intensity classes (background color)
	...generate_classes(
		(intent: string, intensity: string) => ({
			name: `bg_${intent}_${intensity}`,
			css: `background-color: var(--${intent}_${intensity});`
		}),
		intent_variants,
		intensity_variants
	),
	// Surface roles - the fills of an embedded box, a hovered item, and a pressed one
	surface: { declaration: 'background-color: var(--surface);' },
	surface_hover: { declaration: 'background-color: var(--surface_hover);' },
	surface_active: { declaration: 'background-color: var(--surface_active);' },
	// Darken/lighten overlays (non-adaptive, alpha-based)
	...generate_property_classes(
		'background-color',
		alpha_variants,
		(v) => `var(--darken_${v})`,
		'darken'
	),
	...generate_property_classes(
		'background-color',
		alpha_variants,
		(v) => `var(--lighten_${v})`,
		'lighten'
	),
	// Ink/paper overlays (scheme-adaptive, alpha-based), a wash toward the text color
	// and toward the ground. No overlay class takes the `bg_` prefix, which is opaque.
	...generate_property_classes('background-color', alpha_variants, (v) => `var(--ink_${v})`, 'ink'),
	...generate_property_classes(
		'background-color',
		alpha_variants,
		(v) => `var(--paper_${v})`,
		'paper'
	),
	/*

	borders

	*/
	// Border color alpha ramp - the letterless `border_color_NN` family sets both
	// the property and the contextual variable (`outline_shade_NN` is the opaque shade ramp)
	...generate_property_classes(
		'border-color',
		alpha_variants,
		(v) => `var(--border_color_${v}); --border_color: var(--border_color_${v})`,
		'border_color'
	),
	// Border colors using palette hue + intensity (sets both property and contextual variable);
	// `border_color_NN` is the alpha-ramp family
	...generate_classes(
		(letter: string, intensity: string) => ({
			name: `border_${letter}_${intensity}`,
			css: `border-color: var(--palette_${letter}_${intensity}); --border_color: var(--palette_${
				letter
			}_${intensity});`
		}),
		palette_variants,
		intensity_variants
	),
	// Intent border colors - meaning-first twins of the palette border classes
	...generate_classes(
		(intent: string, intensity: string) => ({
			name: `border_${intent}_${intensity}`,
			css: `border-color: var(--${intent}_${intensity}); --border_color: var(--${intent}_${intensity});`
		}),
		intent_variants,
		intensity_variants
	),
	// Outline colors using shade scale (sets both property and contextual variable,
	// so hover and focus borders follow it like the palette family)
	...generate_property_classes(
		'outline-color',
		shade_variants,
		(v) => `var(--shade_${v}); --outline_color: var(--shade_${v})`,
		'outline_shade'
	),
	// Outline colors using palette hue + intensity (sets both property and contextual variable);
	// `outline_shade_NN` is the shade family
	...generate_classes(
		(letter: string, intensity: string) => ({
			name: `outline_${letter}_${intensity}`,
			css: `outline-color: var(--palette_${letter}_${intensity}); --outline_color: var(--palette_${
				letter
			}_${intensity});`
		}),
		palette_variants,
		intensity_variants
	),
	// Intent outline colors - meaning-first twins of the palette outline classes
	...generate_classes(
		(intent: string, intensity: string) => ({
			name: `outline_${intent}_${intensity}`,
			css: `outline-color: var(--${intent}_${intensity}); --outline_color: var(--${intent}_${intensity});`
		}),
		intent_variants,
		intensity_variants
	),

	...generate_property_classes(
		'border-width',
		border_width_variants.map(String),
		(v) => `var(--border_width_${v})`
	),
	...generate_property_classes(
		'outline-width',
		border_width_variants.map(String),
		(v) => `var(--border_width_${v})`
	),
	outline_width_focus: { declaration: 'outline-width: var(--outline_width_focus);' },
	outline_width_active: { declaration: 'outline-width: var(--outline_width_active);' },

	...generate_property_classes(
		'border-radius',
		['0', ...border_radius_variants],
		format_border_radius_value
	),
	...generate_border_radius_corners(['0', ...border_radius_variants], format_border_radius_value),

	/*

	shadows

	*/
	...generate_shadow_classes(shadow_size_variants, {
		xs: '30',
		sm: '40',
		md: '50',
		lg: '60',
		xl: '70'
	}),
	...generate_classes(
		(value: string) => ({
			name: `shadow_color_${value}`,
			css: `--shadow_color: var(--shadow_color_${value});`
		}),
		shadow_semantic_values
	),
	...generate_classes(
		(alpha: string) => ({
			name: `shadow_alpha_${alpha}`,
			css: `--shadow_alpha: var(--shadow_alpha_${alpha});`
		}),
		shadow_alpha_variants
	),
	// Shadow colors using palette hue + intensity (sets contextual variable only);
	// semantic colors are `shadow_color_umbra` etc.
	...generate_classes(
		(letter: string, intensity: string) => ({
			name: `shadow_${letter}_${intensity}`,
			css: `--shadow_color: var(--palette_${letter}_${intensity});`
		}),
		palette_variants,
		intensity_variants
	),
	// Intent shadow colors - meaning-first twins of the palette shadow classes
	...generate_classes(
		(intent: string, intensity: string) => ({
			name: `shadow_${intent}_${intensity}`,
			css: `--shadow_color: var(--${intent}_${intensity});`
		}),
		intent_variants,
		intensity_variants
	),

	/*

	layout

	*/
	...generate_classes(
		(v: string) => ({
			name: `width_atmost_${v}`,
			css: `width: 100%; max-width: var(--distance_${v});`
		}),
		distance_variants
	),
	...generate_classes(
		(v: string) => ({
			name: `width_atleast_${v}`,
			css: `width: 100%; min-width: var(--distance_${v});`
		}),
		distance_variants
	),
	...generate_classes(
		(v: string) => ({
			name: `height_atmost_${v}`,
			css: `height: 100%; max-height: var(--distance_${v});`
		}),
		distance_variants
	),
	...generate_classes(
		(v: string) => ({
			name: `height_atleast_${v}`,
			css: `height: 100%; min-height: var(--distance_${v});`
		}),
		distance_variants
	),

	...generate_directional_classes('padding', ['0', ...space_variants], format_spacing_value),
	...generate_directional_classes('margin', ['0', 'auto', ...space_variants], format_spacing_value),
	...generate_property_classes('gap', ['0', ...space_variants], format_spacing_value),
	...generate_property_classes('column-gap', ['0', ...space_variants], format_spacing_value),
	...generate_property_classes('row-gap', ['0', ...space_variants], format_spacing_value)
};

/**
 * The class registry for a `class_definitions` option (`CssClassOptions`). When a record
 * replaces a built-in definition, the new one keeps its place in the order
 * (`generate_classes_css`).
 *
 * @throws Error if the option, a callback's result, or an entry has the wrong type, or an entry is an interpreter
 */
export const resolve_class_definitions = (
	option: ClassDefinitionsOption
): Record<string, CssClassDefinition | undefined> => {
	// whatever the merge becomes, the definitions it takes from the consumer
	// must pass `assert_definition_entries`
	if (typeof option === 'function') {
		const result: unknown = option({ ...css_class_definitions });
		if (typeof result !== 'object' || result === null || Array.isArray(result)) {
			throw new Error(
				`The class_definitions callback must return an object of definitions, got ${to_type_label(result)}`
			);
		}
		const definitions = result as Record<string, CssClassDefinition | undefined>;
		assert_definition_entries(definitions);
		return definitions;
	}
	if (option === null) return {};
	if (option === undefined) return css_class_definitions;
	if (typeof option !== 'object' || Array.isArray(option)) {
		throw new Error(
			`The class_definitions option must be an object, a callback, or null, got ${to_type_label(option)}`
		);
	}
	assert_definition_entries(option);
	return { ...css_class_definitions, ...option };
};

/**
 * Throws for an interpreter among the definitions, where it would never run, and for an
 * entry, `declaration`, `ruleset`, or `composes` of the wrong type, which could fail a render
 * with a bare `TypeError`. The types forbid both, but plain JS or a cast can put one there.
 */
const assert_definition_entries = (definitions: Record<string, unknown>): void => {
	for (const [name, definition] of Object.entries(definitions)) {
		if (definition === undefined || definition === null) continue; // no class by that name
		const label = `class_definitions entry "${name}"`;
		if (typeof definition === 'object' && 'pattern' in definition) {
			throw new Error(`${label} has a pattern: interpreters go in class_interpreters`);
		}
		const fault = find_definition_fault(definition);
		if (fault) throw new Error(`${label} ${fault}`);
	}
};

/**
 * What's wrong with the shape of a value given as a definition, as the end of a sentence that
 * names it, or null when a render can read it.
 *
 * @internal
 */
export const find_definition_fault = (definition: unknown): string | null => {
	if (typeof definition !== 'object' || definition === null || Array.isArray(definition)) {
		return `must be a definition object, got ${to_type_label(definition)}`;
	}
	const { declaration, ruleset, composes } = definition as Record<string, unknown>;
	for (const [key, value] of Object.entries({ declaration, ruleset })) {
		if (value !== undefined && typeof value !== 'string') {
			return `must have a string ${key}, got ${to_type_label(value)}`;
		}
	}
	if (
		composes !== undefined &&
		!(Array.isArray(composes) && composes.every((c) => typeof c === 'string'))
	) {
		return 'must have an array of strings for composes';
	}
	return null;
};
