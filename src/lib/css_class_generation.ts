/**
 * Generates the utility CSS for a set of class names. Each name resolves to a
 * definition (`css_class_resolution.ts`). The definitions become rules here, which are
 * ordered, grouped, and layered.
 *
 * @internal
 *
 * @module
 */

import { to_error_message } from '@fuzdev/fuz_util/error.ts';

import {
	type BaseDiagnostic,
	type DiagnosticCode,
	type SourceLocation,
	type GenerationDiagnostic,
	create_generation_diagnostic
} from './diagnostics.ts';
import {
	parse_ruleset,
	is_single_selector_ruleset,
	ruleset_contains_class,
	modify_ruleset,
	split_selector_list,
	type ModifiedRulesetResult,
	type SkippedModifierInfo
} from './css_ruleset_parser.ts';
import {
	resolve_class_definition,
	resolve_class_name,
	type CssClassResolutionContext,
	type ResolveClassNameResult
} from './css_class_resolution.ts';
import type { CssClassDefinition, CssClassInterpreter } from './css_class_definitions.ts';
import { compare_media_modifiers, type ModifierDefinition } from './modifiers.ts';
import type { ExtractedModifiers } from './css_literal.ts';
import {
	extract_css_variables,
	extract_declared_css_variables,
	strip_css_comments
} from './css_variable_utils.ts';
import { render_color_scheme_rules } from './theme.ts';
import type { ColorScheme } from './variable_data.ts';

//
// CSS Utilities
//

/**
 * The ASCII characters that always take a bare backslash: the space, and all punctuation
 * but `-` and `_`.
 */
const SELECTOR_PUNCTUATION = new Set(' !"#$%&\'()*+,./:;<=>?@[\\]^`{|}~');

/**
 * Escapes a class name for use in a selector, like the browser's `CSS.escape`.
 *
 * @example
 * ```ts
 * escape_css_selector('display:flex') // => 'display\\:flex'
 * escape_css_selector('opacity:80%') // => 'opacity\\:80\\%'
 * escape_css_selector('nth-child(2n)') // => 'nth-child\\(2n\\)'
 * escape_css_selector('2xl:p_md') // => '\\32 xl\\:p_md'
 * ```
 */
export const escape_css_selector = (name: string): string => {
	let out = '';
	for (let i = 0; i < name.length; i++) {
		const code = name.charCodeAt(i);
		const char = name[i]!;
		const leading_digit = code >= 0x30 && code <= 0x39 && (i === 0 || (i === 1 && name[0] === '-'));
		if (code === 0) {
			out += '\\fffd ';
		} else if (leading_digit || code <= 0x1f || code === 0x7f) {
			out += `\\${code.toString(16)} `;
		} else if (i === 0 && char === '-' && name.length === 1) {
			out += '\\-';
		} else if (SELECTOR_PUNCTUATION.has(char)) {
			out += '\\' + char;
		} else {
			out += char;
		}
	}
	return out;
};

/**
 * Ranks for shorthands that the hyphen count of `to_property_rank` gets wrong,
 * because a property they set has no more hyphens than they do. Each is below the ranks of
 * all the properties it sets, and more than half a step above any shorthand that sets it,
 * since `to_declaration_rank` can take off half a step. A shorthand like this that's
 * missing here can be emitted after one of the properties it sets and override it.
 */
const SHORTHAND_RANKS: ReadonlyMap<string, number> = new Map([
	['all', -2], // every property
	['inset', -1], // top, right, bottom, left
	['inset-block', -0.25], // top, bottom
	['inset-inline', -0.25], // left, right
	['margin-block', 0.75], // margin-top, margin-bottom
	['margin-inline', 0.75], // margin-left, margin-right
	['padding-block', 0.75], // padding-top, padding-bottom
	['padding-inline', 0.75], // padding-left, padding-right
	['border-block', 0.75], // border-top, border-bottom
	['border-inline', 0.75], // border-left, border-right
	['border-block-color', 1.75], // border-top-color, border-bottom-color
	['border-block-style', 1.75], // border-top-style, border-bottom-style
	['border-block-width', 1.75], // border-top-width, border-bottom-width
	['border-inline-color', 1.75], // border-left-color, border-right-color
	['border-inline-style', 1.75], // border-left-style, border-right-style
	['border-inline-width', 1.75], // border-left-width, border-right-width
	['border-block-start', 1.75], // border-top-color, border-top-style, border-top-width
	['border-block-end', 1.75], // border-bottom-color, border-bottom-style, border-bottom-width
	['border-inline-start', 1.75], // border-left-color, border-left-style, border-left-width
	['border-inline-end', 1.75], // border-right-color, border-right-style, border-right-width
	['scroll-margin-block', 1.75], // scroll-margin-top, scroll-margin-bottom
	['scroll-margin-inline', 1.75], // scroll-margin-left, scroll-margin-right
	['scroll-padding-block', 1.75], // scroll-padding-top, scroll-padding-bottom
	['scroll-padding-inline', 1.75], // scroll-padding-left, scroll-padding-right
	['contain-intrinsic-size', 1], // contain-intrinsic-width, contain-intrinsic-height
	['text-spacing', 0], // text-autospace, text-spacing-trim
	['vertical-align', 0], // alignment-baseline, baseline-shift, baseline-source
	['item-flow', 0], // item-direction, item-wrap, item-pack, item-tolerance
	['line-clamp', -1], // max-lines, block-ellipsis, continue
	['overflow-clip-margin-block', 2.75], // overflow-clip-margin-top, overflow-clip-margin-bottom
	['overflow-clip-margin-inline', 2.75], // overflow-clip-margin-left, overflow-clip-margin-right
	['border-block-clip', 1.75], // border-top-clip, border-bottom-clip
	['border-inline-clip', 1.75], // border-left-clip, border-right-clip
	['border-block-start-radius', 2.75], // border-top-left-radius, border-top-right-radius
	['border-block-end-radius', 2.75], // border-bottom-left-radius, border-bottom-right-radius
	['border-inline-start-radius', 2.75], // border-top-left-radius, border-bottom-left-radius
	['border-inline-end-radius', 2.75], // border-top-right-radius, border-bottom-right-radius
	['corner-block-start', 1.75], // corner-top-left, corner-top-right
	['corner-block-end', 1.75], // corner-bottom-left, corner-bottom-right
	['corner-inline-start', 1.75], // corner-top-left, corner-bottom-left
	['corner-inline-end', 1.75], // corner-top-right, corner-bottom-right
	['corner-block-start-shape', 2.75], // corner-start-start-shape, corner-start-end-shape
	['corner-block-end-shape', 2.75], // corner-end-start-shape, corner-end-end-shape
	['corner-inline-start-shape', 2.75], // corner-start-start-shape, corner-end-start-shape
	['corner-inline-end-shape', 2.75], // corner-start-end-shape, corner-end-end-shape
	['place-content', 0], // align-content, justify-content
	['place-items', 0], // align-items, justify-items
	['place-self', 0], // align-self, justify-self
	['flex-flow', 0], // flex-direction, flex-wrap
	['grid-area', 0], // grid-row, grid-column
	// legacy names
	['grid-gap', 0], // row-gap, column-gap
	['grid-row-gap', 0.75], // row-gap
	['grid-column-gap', 0.75], // column-gap
	['page-break-after', 0], // break-after
	['page-break-before', 0], // break-before
	['page-break-inside', 0], // break-inside
	['glyph-orientation-vertical', 0] // text-orientation
]);

/**
 * A property's place in the emission order, ascending, so that a shorthand comes
 * before the longhands it sets and the longhand wins. The rank is the number of hyphens
 * in the name without its vendor prefix, except for the shorthands in
 * `SHORTHAND_RANKS`. A custom property ranks 0.
 *
 * @param property - the name in lowercase
 *
 * @example
 * ```ts
 * to_property_rank('padding') // => 0
 * to_property_rank('padding-left') // => 1
 * to_property_rank('inset') // => -1, below `top`
 * ```
 */
export const to_property_rank = (property: string): number => {
	if (property.startsWith('--')) return 0;
	const unprefixed = property.startsWith('-') ? property.replace(/^-[a-z]+-/, '') : property;
	const known = SHORTHAND_RANKS.get(unprefixed);
	if (known !== undefined) return known;
	let depth = 0;
	for (const char of unprefixed) if (char === '-') depth++;
	return depth;
};

const DECLARED_PROPERTY_PATTERN = /(?:^|;)\s*(-{0,2}[a-zA-Z][\w-]*)\s*:/g;

/**
 * The rank of a declaration block: the lowest rank among its properties, or half a step
 * below that when it has several. So an axis pair (`px_md`) comes before one of its
 * longhands (`pl_lg`), and the longhand wins.
 *
 * Custom properties don't count, so a class that sets a longhand and a companion custom
 * property ranks by the longhand.
 */
const to_declaration_rank = (declaration: string): number => {
	let rank: number | null = null;
	const properties: Set<string> = new Set();
	for (const match of strip_css_comments(declaration).matchAll(DECLARED_PROPERTY_PATTERN)) {
		const property = match[1]!.toLowerCase();
		if (property.startsWith('--')) continue;
		properties.add(property);
		const property_rank = to_property_rank(property);
		if (rank === null || property_rank < rank) rank = property_rank;
	}
	return (rank ?? 0) - (properties.size > 1 ? 0.5 : 0);
};

//
// CSS Generation
//

export interface GenerateClassesCssResult {
	/** An empty string when no class renders a rule. */
	css: string;
	diagnostics: Array<GenerationDiagnostic>;
	/** CSS variables used by the generated classes (without -- prefix) */
	variables_used: Set<string>;
	/** The ones a generated class declares, which something has to set for a reference to resolve. */
	variables_declared: Set<string>;
}

export interface GenerateClassesCssOptions {
	class_names: Iterable<string>;
	class_definitions: Record<string, CssClassDefinition | undefined>;
	interpreters: Array<CssClassInterpreter>;
	/**
	 * The property names a CSS literal can use, or null to check only a name's shape
	 * (`is_valid_css_property`).
	 */
	css_properties: Set<string> | null;
	class_locations?: Map<string, Array<SourceLocation> | null>;
	/**
	 * The classes that the app named itself, in a `@fuz-classes` hint or
	 * `additional_classes`. Only the ones also in `class_names` count. One that no
	 * definition or interpreter claims is the error `class_unresolved`, unless
	 * `is_base_style_class` claims it.
	 *
	 * Any other class that none claims is skipped silently. One that may belong to
	 * another CSS framework, such as `hover:bg-blue-500`, gets a warning where an
	 * explicit class gets an error.
	 */
	explicit_classes?: Set<string> | null;
	/**
	 * Whether the base styles in effect have a rule for a class, which is enough for an
	 * explicit class to count as resolved. Without this function, such a class is an
	 * error.
	 */
	is_base_style_class?: ((class_name: string) => boolean) | null;
}

/**
 * The error codes reported as warnings when the name of a class that isn't explicit draws
 * them, since it may belong to another CSS framework. Misordered or conflicting modifiers
 * are downgraded too, through `malformed`.
 */
const FOREIGN_SHAPE_CODES: ReadonlySet<DiagnosticCode> = new Set([
	'class_literal_syntax', // bg-[url(a:b)]
	'class_property_unknown',
	'class_modifier_unknown', // has-[:checked]:flex
	'class_value_uncontained' // an unclosed quote or bracket
]);

/**
 * Generates the utility CSS for a set of class names, in the `fuz.utilities` cascade
 * layer.
 *
 * Composites go in the `fuz.utilities.composites` sublayer, beneath every
 * single-purpose class. Within each of the two tiers, the later rule wins at equal
 * specificity, and rules are in this order:
 *
 * 1. color scheme: none, then `dark:`, then `light:`, which add no specificity
 * 2. media query (`compare_media_modifiers`)
 * 3. property rank, with shorthands before longhands (`to_property_rank`) and 0 for a
 *    `ruleset`, or for a composite, its place in the registry
 * 4. state (`ModifierDefinition.order`)
 * 5. `late` classes after the others (`CssClassDefinitionBase.late`)
 * 6. place in the registry, with interpreted classes after all of it
 * 7. name, by code units, so two literals that tie on all the rest resolve by name
 *    (`opacity:50% opacity:80%`)
 */
export const generate_classes_css = (
	options: GenerateClassesCssOptions
): GenerateClassesCssResult => {
	const {
		class_names,
		class_definitions,
		interpreters,
		css_properties,
		class_locations,
		explicit_classes,
		is_base_style_class
	} = options;
	const diagnostics: Array<GenerationDiagnostic> = [];
	const variables_used: Set<string> = new Set();
	const variables_declared: Set<string> = new Set();

	const definition_indexes: Map<string, number> = new Map();
	const keys = Object.keys(class_definitions);
	for (let i = 0; i < keys.length; i++) definition_indexes.set(keys[i]!, i);

	const composite_rules: Array<CssClassRule> = [];
	const atomic_rules: Array<CssClassRule> = [];

	const ctx: CssClassResolutionContext = { class_definitions, interpreters, css_properties };

	for (const class_name of class_names) {
		const locations = class_locations?.get(class_name) ?? null;
		const resolved = resolve_class_name(class_name, ctx);

		// convert the resolution diagnostics, naming the full class
		const is_explicit = explicit_classes?.has(class_name) ?? false;
		for (const diag of resolved.diagnostics) {
			const is_foreign_shape =
				diag.level === 'error' &&
				((!resolved.ok && resolved.malformed) || FOREIGN_SHAPE_CODES.has(diag.code));
			const level = is_foreign_shape && !is_explicit ? 'warning' : diag.level;
			diagnostics.push(
				create_generation_diagnostic({ ...diag, identifier: class_name, level }, locations)
			);
		}

		if (!resolved.ok) {
			// an explicit class nothing resolves is an error, unless an attempt
			// already reported why or the base styles in effect target it
			if (is_explicit && !resolved.diagnostics.length && !is_base_style_class?.(class_name)) {
				diagnostics.push({
					phase: 'generation',
					code: 'class_unresolved',
					level: 'error',
					message: 'No matching class definition found',
					identifier: class_name,
					suggestion: 'Check spelling or add a custom class definition',
					locations
				});
			}
			continue;
		}

		const rule = to_class_rule(
			class_name,
			resolved,
			ctx,
			resolved.from_interpreter
				? keys.length
				: (definition_indexes.get(resolved.base_class_name) ?? keys.length),
			(diag) =>
				diagnostics.push({
					phase: 'generation',
					code: diag.code,
					level: diag.level,
					message: diag.message,
					suggestion: diag.suggestion,
					identifier: class_name,
					locations
				})
		);
		if (!rule) continue;
		const body_css = to_rule_body_css(rule.body);
		for (const variable of extract_css_variables(body_css)) variables_used.add(variable);
		for (const variable of extract_declared_css_variables(strip_css_comments(body_css))) {
			variables_declared.add(variable);
		}
		(rule.composite ? composite_rules : atomic_rules).push(rule);
	}

	const composites_css = render_class_rules(composite_rules.sort(compare_class_rules));
	const atomic_css = render_class_rules(atomic_rules.sort(compare_class_rules));
	const layered = [composites_css ? `@layer composites {\n${composites_css}\n}` : '', atomic_css]
		.filter(Boolean)
		.join('\n');
	const css = layered ? `@layer fuz.utilities {\n${layered}\n}\n` : '';

	return { css, diagnostics, variables_used, variables_declared };
};

/**
 * A utility class resolved to the rule it renders, before it's written as
 * CSS - what `generate_classes_css` orders, groups, and layers.
 */
export interface CssClassRule {
	class_name: string;
	modifiers: ExtractedModifiers;
	/** Renders in the `fuz.utilities.composites` sublayer. */
	composite: boolean;
	/**
	 * Order within a color scheme and media query: the definition index for a
	 * composite, the rank of the declarations (`to_declaration_rank`) for a
	 * single-purpose class, or 0 when that class is a ruleset.
	 */
	rank: number;
	/**
	 * The definition's position in the registry. Every interpreted class has the same
	 * one, after the last definition.
	 */
	definition_index: number;
	/** Orders after the rules it ties with on rank and state (`CssClassDefinitionBase.late`). */
	late: boolean;
	body: CssClassRuleBody;
}

/**
 * What a class rule renders: a declaration block on the class selector, a
 * set of rules with their selectors already rewritten for the class and its
 * state and pseudo-element modifiers, or an unmodified ruleset as written.
 *
 * A ruleset's `at_rules` are the ones that hold no style rule (`ParsedRuleset.at_rules`),
 * like `@keyframes`. An unmodified ruleset has them in its `css` too.
 */
export type CssClassRuleBody =
	| { type: 'declaration'; selector: string; declaration: string }
	| { type: 'rules'; rules: ModifiedRulesetResult['rules']; at_rules: Array<string> }
	| { type: 'verbatim'; css: string; at_rules: Array<string> };

/**
 * The rule a resolved class renders, or null when it renders nothing. The reason is
 * reported, unless it's only that no `declaration` was given, its own or through `composes`.
 */
const to_class_rule = (
	class_name: string,
	resolved: Extract<ResolveClassNameResult, { ok: true }>,
	ctx: CssClassResolutionContext,
	definition_index: number,
	report: (diag: BaseDiagnostic) => void
): CssClassRule | null => {
	const { definition, base_class_name, modifiers, from_interpreter } = resolved;
	const escaped = escape_css_selector(class_name);
	const composite =
		definition.composite ??
		(definition.ruleset !== undefined ||
			(definition.composes !== undefined && definition.composes.length > 0));
	const late = definition.late ?? false;
	const selector_suffix =
		modifiers.states.map((s) => s.css).join('') + (modifiers.pseudo_element?.css ?? '');

	if ('ruleset' in definition && definition.ruleset !== undefined) {
		if (!definition.ruleset.trim()) {
			report({
				code: 'class_ruleset_empty',
				level: 'warning',
				message: `Ruleset "${base_class_name}" is empty`,
				suggestion: `Add CSS rules or remove the empty ruleset definition`
			});
			return null;
		}
		let parsed;
		try {
			parsed = parse_ruleset(definition.ruleset);
		} catch (e) {
			report({
				code: 'class_ruleset_invalid',
				level: 'warning',
				message: `Failed to parse ruleset for "${base_class_name}": ${to_error_message(e)}`,
				suggestion: 'Check for CSS syntax errors in the ruleset'
			});
			return null;
		}
		// validated against the definition's own class name, before any
		// modifier renames it
		const escaped_base = escape_css_selector(base_class_name);
		if (!ruleset_contains_class(parsed.rules, escaped_base)) {
			report({
				code: 'class_ruleset_unselected',
				level: 'warning',
				message: `Ruleset "${base_class_name}" has no selectors containing ".${base_class_name}"`,
				suggestion: `Ensure at least one selector uses ".${base_class_name}" so the class works when applied`
			});
		}
		if (
			!from_interpreter &&
			!parsed.at_rules.length &&
			!parsed.rules[0]?.groups.length &&
			is_single_selector_ruleset(parsed.rules, escaped_base)
		) {
			report({
				code: 'class_ruleset_single',
				level: 'warning',
				message: `Ruleset "${base_class_name}" has a single selector and could be a declaration, which orders by its property and can be used in composes`,
				suggestion: `Convert to: { declaration: '${parsed.rules[0]?.declarations
					.replace(/\s+/g, ' ')
					.trim()}' }`
			});
		}
		const modified = class_name !== base_class_name;
		if (!modified) {
			return {
				class_name,
				modifiers,
				composite,
				rank: composite ? definition_index : 0,
				definition_index,
				late,
				body: {
					type: 'verbatim',
					css: definition.ruleset.trim(),
					at_rules: parsed.at_rules
				}
			};
		}
		const { rules, at_rules, skipped_modifiers } = modify_ruleset(
			definition.ruleset,
			escaped_base,
			escaped,
			modifiers.states.map((s) => s.css),
			modifiers.pseudo_element?.css ?? ''
		);
		if (skipped_modifiers) {
			for (const skipped of skipped_modifiers) report(to_skipped_diagnostic(skipped));
		}
		return {
			class_name,
			modifiers,
			composite,
			rank: composite ? definition_index : 0,
			definition_index,
			late,
			body: { type: 'rules', rules, at_rules }
		};
	}

	const resolution = resolve_class_definition(definition, base_class_name, ctx);
	if (!resolution.ok) {
		report(resolution.error);
		return null;
	}
	if (resolution.warnings) {
		for (const warning of resolution.warnings) report(warning);
	}
	if (!resolution.declaration) return null;
	return {
		class_name,
		modifiers,
		composite,
		rank: composite ? definition_index : to_declaration_rank(resolution.declaration),
		definition_index,
		late,
		body: {
			type: 'declaration',
			selector: `.${escaped}${selector_suffix}`,
			declaration: resolution.declaration
		}
	};
};

const to_skipped_diagnostic = (skipped: SkippedModifierInfo): BaseDiagnostic => {
	const { selector, reason, conflicting_modifier } = skipped;
	const suggestion = 'The rule is included without that modifier';
	if (reason === 'pseudo_element_not_last') {
		return {
			code: 'class_modifier_skipped',
			level: 'warning',
			message: `Rule "${selector}" continues past the class, where "${conflicting_modifier}" isn't valid; modifier was not applied`,
			suggestion
		};
	}
	return {
		code: 'class_modifier_skipped',
		level: 'warning',
		message:
			reason === 'pseudo_element_conflict'
				? `Rule "${selector}" already contains a pseudo-element; "${conflicting_modifier}" modifier was not applied`
				: `Rule "${selector}" already contains "${conflicting_modifier}"; modifier was not applied to avoid redundancy`,
		suggestion
	};
};

const to_rule_body_css = (body: CssClassRuleBody): string => {
	switch (body.type) {
		case 'declaration':
			return body.declaration;
		case 'rules':
			return [
				...body.rules.flatMap((r) => [...r.groups.map((g) => g.prelude), r.declarations]),
				...body.at_rules
			].join('\n');
		case 'verbatim':
			return body.css;
	}
};

const to_state_order = (rule: CssClassRule): number => {
	let order = 0;
	for (const state of rule.modifiers.states) {
		if (state.order !== undefined && state.order > order) order = state.order;
	}
	return order;
};

const compare_ancestors = (a: ModifierDefinition | null, b: ModifierDefinition | null): number => {
	if (a?.name === b?.name) return 0;
	if (!a) return -1;
	if (!b) return 1;
	return a.name.localeCompare(b.name);
};

/** Compares two rules of one tier by the order `generate_classes_css` lists. */
const compare_class_rules = (a: CssClassRule, b: CssClassRule): number =>
	compare_ancestors(a.modifiers.ancestor, b.modifiers.ancestor) ||
	compare_media_modifiers(a.modifiers.media, b.modifiers.media) ||
	a.rank - b.rank ||
	to_state_order(a) - to_state_order(b) ||
	Number(a.late) - Number(b.late) ||
	a.definition_index - b.definition_index ||
	(a.class_name < b.class_name ? -1 : a.class_name > b.class_name ? 1 : 0);

/**
 * The at-rules of the modified rulesets, each once, without the ones that an unmodified
 * ruleset renders.
 */
const collect_modified_at_rules = (rules: Array<CssClassRule>): Array<string> => {
	const modified: Set<string> = new Set();
	const unmodified: Set<string> = new Set();
	for (const { body } of rules) {
		if (body.type === 'declaration') continue;
		const at_rules = body.type === 'rules' ? modified : unmodified;
		for (const at_rule of body.at_rules) at_rules.add(at_rule);
	}
	return Array.from(modified.difference(unmodified));
};

/**
 * Renders sorted rules, grouping each run that shares a color scheme and media query. The
 * at-rules of modified rulesets come first, outside the modifiers' own conditions.
 */
const render_class_rules = (rules: Array<CssClassRule>): string => {
	const blocks = collect_modified_at_rules(rules);
	let i = 0;
	while (i < rules.length) {
		const { ancestor, media } = rules[i]!.modifiers;
		let j = i + 1;
		while (
			j < rules.length &&
			rules[j]!.modifiers.ancestor?.name === ancestor?.name &&
			rules[j]!.modifiers.media?.css === media?.css
		) {
			j++;
		}
		blocks.push(render_rule_group(rules.slice(i, j), ancestor, media));
		i = j;
	}
	return blocks.join('\n');
};

const render_rule_group = (
	rules: Array<CssClassRule>,
	ancestor: ModifierDefinition | null,
	media: ModifierDefinition | null
): string => {
	if (ancestor) {
		return render_color_scheme_rules(
			ancestor.css as ColorScheme,
			(root) => rules.map((rule) => render_class_rule(rule, `:where(${root}) `)).join('\n'),
			media?.css ?? null
		);
	}
	const css = rules.map((rule) => render_class_rule(rule, '')).join('\n');
	return media ? `@media ${media.css} {\n${indent_css(css)}\n}` : css;
};

const indent_css = (css: string): string => css.replace(/^(?=.)/gm, '\t');

/** Renders a modified ruleset's rules in their groups, from the group at `depth` inward. */
const render_ruleset_rules = (
	rules: ModifiedRulesetResult['rules'],
	selector_prefix: string,
	depth: number
): string => {
	const blocks: Array<string> = [];
	let i = 0;
	while (i < rules.length) {
		const rule = rules[i]!;
		const group = rule.groups[depth];
		if (!group) {
			const selector = split_selector_list(rule.selector)
				.map((s) => selector_prefix + s)
				.join(',\n');
			blocks.push(`${selector} { ${rule.declarations} }`);
			i++;
			continue;
		}
		let j = i + 1;
		while (j < rules.length && rules[j]!.groups[depth] === group) j++;
		const css = render_ruleset_rules(rules.slice(i, j), selector_prefix, depth + 1);
		blocks.push(`${group.prelude} {\n${indent_css(css)}\n}`);
		i = j;
	}
	return blocks.join('\n');
};

const render_class_rule = (rule: CssClassRule, selector_prefix: string): string => {
	const { body } = rule;
	switch (body.type) {
		case 'declaration':
			return `${selector_prefix}${body.selector} { ${body.declaration} }`;
		case 'rules':
			return render_ruleset_rules(body.rules, selector_prefix, 0);
		case 'verbatim':
			return body.css;
	}
};
