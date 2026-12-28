/**
 * Parsing of a class's `ruleset`, and the selector rewriting that applies modifiers to
 * it (`modify_ruleset`).
 *
 * Svelte's CSS parser splits a ruleset into rules. Their selectors are then scanned as
 * text, not parsed.
 *
 * @internal
 *
 * @module
 */

import { escape_regexp } from '@fuzdev/fuz_util/regexp.ts';
import { parseCss, type AST } from 'svelte/compiler';

import { strip_css_comments } from './css_variable_utils.ts';

//
// Parsing
//

/** A style rule. Positions are string indexes into the CSS parsed, with the end exclusive. */
export interface ParsedRule {
	/** The whole selector list as written, such as `.a, .b:hover`. */
	selector: string;
	selector_start: number;
	selector_end: number;
	/** The text between the braces, trimmed, nested rules included. */
	declarations: string;
	rule_start: number;
	rule_end: number;
	/**
	 * The at-rules around the rule, outermost first, each `prelude` as written up to the
	 * block (`@media print`). The rules of one block share one object, so rules that only
	 * have equal preludes are in different blocks. The difference matters for an unnamed
	 * `@layer`, whose every block is a layer of its own.
	 */
	groups: Array<{ prelude: string }>;
	/** The rules nested directly in this one. Their `groups` are the at-rules between. */
	nested: Array<ParsedRule>;
}

export interface ParsedRuleset {
	/**
	 * The style rules, in source order. A nested rule isn't listed, but is in its parent's
	 * `declarations` and `nested`.
	 */
	rules: Array<ParsedRule>;
	/**
	 * The CSS of each at-rule that holds no style rule, whole and in source order, such as
	 * `@keyframes`, `@font-face`, and `@layer a, b;`. One inside a group that also holds
	 * style rules is wrapped in the group again.
	 */
	at_rules: Array<string>;
}

/**
 * The at-rules whose blocks hold style rules. In any other at-rule, a rule isn't a style
 * rule, like the steps of `@keyframes`.
 */
const GROUP_AT_RULES: ReadonlySet<string> = new Set([
	'media',
	'supports',
	'container',
	'layer',
	'scope',
	'starting-style'
]);

/**
 * Splits a CSS string into its style rules and its other at-rules.
 *
 * @throws Error if Svelte's CSS parser rejects the CSS
 */
export const parse_ruleset = (css: string): ParsedRuleset => {
	const { rules, at_rules } = collect_rules(parseCss(css).children, css);
	return { rules: rules.map((rule) => to_parsed_rule(rule, css)), at_rules };
};

type CssNode = AST.CSS.Block['children'][number];

interface CollectedRules {
	rules: Array<{ node: AST.CSS.Rule; groups: ParsedRule['groups'] }>;
	at_rules: Array<string>;
}

const holds_style_rule = (node: CssNode): boolean =>
	node.type === 'Rule' ||
	(node.type === 'Atrule' &&
		node.block !== null &&
		GROUP_AT_RULES.has(node.name.toLowerCase()) &&
		node.block.children.some(holds_style_rule));

const collect_rules = (
	nodes: Array<CssNode>,
	css: string,
	groups: ParsedRule['groups'] = []
): CollectedRules => {
	const collected: CollectedRules = { rules: [], at_rules: [] };
	for (const node of nodes) {
		if (node.type === 'Rule') {
			collected.rules.push({ node, groups });
		} else if (node.type === 'Atrule') {
			if (node.block && holds_style_rule(node)) {
				const prelude = css.slice(node.start, node.block.start).trim();
				const inner = collect_rules(node.block.children, css, [...groups, { prelude }]);
				collected.rules.push(...inner.rules);
				collected.at_rules.push(...inner.at_rules);
			} else {
				collected.at_rules.push(
					groups.reduceRight(
						(inner, group) => `${group.prelude} { ${inner} }`,
						css.slice(node.start, node.end)
					)
				);
			}
		}
	}
	return collected;
};

const to_parsed_rule = (
	{ node, groups }: CollectedRules['rules'][number],
	css: string
): ParsedRule => {
	const { prelude, block } = node;
	return {
		selector: css.slice(prelude.start, prelude.end),
		selector_start: prelude.start,
		selector_end: prelude.end,
		declarations: css.slice(block.start + 1, block.end - 1).trim(),
		rule_start: node.start,
		rule_end: node.end,
		groups,
		nested: collect_rules(block.children, css).rules.map((rule) => to_parsed_rule(rule, css))
	};
};

/**
 * Whether the rules are a single one whose selector is only the class.
 *
 * @param escaped_class_name - from `escape_css_selector`
 */
export const is_single_selector_ruleset = (
	rules: Array<ParsedRule>,
	escaped_class_name: string
): boolean => {
	if (rules.length !== 1) return false;

	const rule = rules[0]!;
	const expected_selector = `.${escaped_class_name}`.trimEnd();

	// Normalize whitespace in selector for comparison
	const normalized_selector = rule.selector.trim();

	return normalized_selector === expected_selector;
};

/** Matches each escape, quoted string, and comment. */
const SELECTOR_TEXT_PATTERN =
	// an escape comes first, since the quote or slash in one opens nothing
	/\\[^]|"(?:\\[^]|[^"\\])*"|'(?:\\[^]|[^'\\])*'|\/\*[^]*?\*\//g;

/**
 * A selector with each quoted string and comment replaced by slashes, so that positions in
 * the result are positions in the selector. Search this, and slice the selector.
 */
const blank_selector_text = (selector: string): string =>
	selector.replace(SELECTOR_TEXT_PATTERN, (match) =>
		match.startsWith('\\') ? match : '/'.repeat(match.length)
	);

/**
 * Matches the class in a selector from `blank_selector_text`. Neither a longer name
 * (`.card_x`, `.card\:x`) nor an escaped dot inside another name (`.x\.card`) counts.
 */
const to_class_pattern = (escaped_class_name: string): RegExp => {
	const name = escape_regexp(escaped_class_name.trimEnd());
	// a hex escape's space can be missing, since selectors are trimmed
	const terminator = escaped_class_name.endsWith(' ') ? '(?:\\s|(?!\\s))' : '';
	return new RegExp(
		`(?<=(?<!\\\\)(?:\\\\\\\\)*)\\.${name}${terminator}(?![\\w\\-\\\\]|[^\\x00-\\x7f])`
	);
};

/**
 * Whether any rule's selector, a nested rule's too, contains the class, `:not(.card)`
 * included, but not in a quoted string or a comment. `.card_x` and `.card-x` don't count for `card`.
 *
 * @param escaped_class_name - from `escape_css_selector`
 */
export const ruleset_contains_class = (
	rules: Array<ParsedRule>,
	escaped_class_name: string
): boolean => {
	const pattern = to_class_pattern(escaped_class_name);
	const contains_class = (rule: ParsedRule): boolean =>
		pattern.test(blank_selector_text(rule.selector)) || rule.nested.some(contains_class);
	return rules.some(contains_class);
};

//
// Selector Modification
//

/** A modifier left off one selector. The selector still renders, without that modifier. */
export interface SkippedModifierInfo {
	/** The one selector as written, not the list it's in. */
	selector: string;
	/**
	 * - `state_conflict` - the compound selector that would take the state already has it
	 * - `pseudo_element_conflict` - the selector already has a pseudo-element
	 * - `pseudo_element_not_last` - more of the selector follows the compound selector that
	 *   would take it, as in `.card .icon`, and a pseudo-element is only valid at the end
	 */
	reason: 'state_conflict' | 'pseudo_element_conflict' | 'pseudo_element_not_last';
	/** The modifier left off, as CSS (`:hover`, `::before`). */
	conflicting_modifier: string;
}

export interface ModifiedSelectorGroupResult {
	/** The whole modified list, one selector to a line. */
	selector: string;
	/** Null when none were skipped. */
	skipped_modifiers: Array<SkippedModifierInfo> | null;
}

const IDENTIFIER_PATTERN = /(?:[\w-]|[\x80-\uffff]|\\(?:[0-9a-fA-F]{1,6}\s?|[^]))*/y;

/** The position after the name at `start`, or `start` when there's none. Escapes are part of it. */
const skip_identifier = (selector: string, start: number): number => {
	IDENTIFIER_PATTERN.lastIndex = start;
	return IDENTIFIER_PATTERN.test(selector) ? IDENTIFIER_PATTERN.lastIndex : start;
};

/** The position after the quoted string that opens at `start`. */
const skip_string = (selector: string, start: number): number => {
	const quote = selector[start];
	let pos = start + 1;
	while (pos < selector.length && selector[pos] !== quote) {
		pos += selector[pos] === '\\' ? 2 : 1;
	}
	return Math.min(pos + 1, selector.length);
};

/** The position after the bracket that closes the `(` or `[` at `start`. */
const skip_brackets = (selector: string, start: number): number => {
	let pos = start;
	let depth = 0;
	while (pos < selector.length) {
		const char = selector[pos]!;
		if (char === '"' || char === "'") {
			pos = skip_string(selector, pos);
			continue;
		}
		if (char === '\\') {
			pos += 2;
			continue;
		}
		pos++;
		if (char === '(' || char === '[') depth++;
		else if ((char === ')' || char === ']') && --depth === 0) return pos;
	}
	return selector.length;
};

/** Matches the pseudo-elements CSS still accepts with a single colon, from CSS2. */
const CSS2_PSEUDO_ELEMENTS = /:(before|after|first-letter|first-line)(?![\w-])/;

const CSS2_PSEUDO_ELEMENT_START = new RegExp(`^${CSS2_PSEUDO_ELEMENTS.source}`);

/** A selector from `blank_selector_text` without its escapes, where a `:` is only text. */
const strip_selector_text = (selector: string): string => selector.replace(/\\[^]/g, '');

const selector_has_pseudo_element = (selector: string): boolean => {
	const stripped = strip_selector_text(selector);
	return stripped.includes('::') || CSS2_PSEUDO_ELEMENTS.test(stripped);
};

/**
 * Whether a compound selector has a state such as `:hover`, inside a function too
 * (`:not(:hover)`), except `:has()`, whose states are on other elements.
 */
const compound_has_state = (compound: string, state: string): boolean => {
	// Match the state exactly, not when followed by word characters or hyphens
	// e.g., `:focus` matches `:focus` and `:focus)` but not `:focus-within`
	const pattern = new RegExp(escape_regexp(state) + '(?![\\w-])');
	let text = strip_selector_text(compound);
	let has_start: number;
	while ((has_start = text.search(/:has\(/i)) !== -1) {
		text = text.slice(0, has_start) + text.slice(skip_brackets(text, has_start + 4));
	}
	return pattern.test(text);
};

/**
 * Splits a selector list at its commas, except those escaped or inside parentheses,
 * brackets, a quoted string, or a comment, and trims each selector.
 *
 * @example
 * ```ts
 * split_selector_list('.a:not(.b, .c), .d') // => ['.a:not(.b, .c)', '.d']
 * ```
 */
export const split_selector_list = (selector_group: string): Array<string> => {
	const selectors: Array<string> = [];
	let current = '';
	let paren_depth = 0;
	let bracket_depth = 0;
	let in_string: '"' | "'" | null = null;

	for (let i = 0; i < selector_group.length; i++) {
		const char = selector_group[i]!;

		if (char === '\\') {
			// An escape - keep the next character with it, whatever it is
			current += char + (selector_group[++i] ?? '');
		} else if (in_string === null && selector_group.startsWith('/*', i)) {
			// A comment - keep it whole, since a quote or bracket in it opens nothing
			const close = selector_group.indexOf('*/', i + 2);
			const end = close === -1 ? selector_group.length : close + 2;
			current += selector_group.slice(i, end);
			i = end - 1;
		} else if (char === '"' || char === "'") {
			if (in_string === null) {
				in_string = char;
			} else if (in_string === char) {
				in_string = null;
			}
			current += char;
		} else if (in_string !== null) {
			// Inside a string - just accumulate
			current += char;
		} else if (char === '(') {
			paren_depth++;
			current += char;
		} else if (char === ')') {
			paren_depth--;
			current += char;
		} else if (char === '[') {
			bracket_depth++;
			current += char;
		} else if (char === ']') {
			bracket_depth--;
			current += char;
		} else if (char === ',' && paren_depth === 0 && bracket_depth === 0) {
			selectors.push(current.trim());
			current = '';
		} else {
			current += char;
		}
	}

	if (current.trim()) {
		selectors.push(current.trim());
	}

	return selectors;
};

/**
 * The position to insert a state at in the compound selector (simple selectors with no
 * combinator between) that holds the class at `class_pos`. It's before the compound's
 * pseudo-element, if it has one.
 *
 * @param class_pos - the position of the class's `.`, or of a pseudo-class's `:`
 */
export const find_compound_end = (selector: string, class_pos: number): number => {
	let pos = class_pos;

	// Continue scanning while we see parts of the same compound selector
	while (pos < selector.length) {
		const char = selector[pos]!;

		if (char === '.' || char === '#') {
			pos = skip_identifier(selector, pos + 1);
		} else if (char === '[') {
			pos = skip_brackets(selector, pos);
		} else if (char === ':') {
			// a state comes before a pseudo-element, `::before` or CSS2's `:before`
			if (selector[pos + 1] === ':' || CSS2_PSEUDO_ELEMENT_START.test(selector.slice(pos))) break;
			pos = skip_identifier(selector, pos + 1);
			if (selector[pos] === '(') pos = skip_brackets(selector, pos);
		} else {
			// Hit whitespace, combinator, or something else - compound ends here
			break;
		}
	}

	return pos;
};

/** A part of a selector from `blank_selector_text`, as positions in it. The end is exclusive. */
interface SelectorPart {
	start: number;
	end: number;
}

/** Splits part of a selector at each character that `separator` matches outside brackets, and drops the empty parts. */
const split_selector_part = (
	text: string,
	{ start, end }: SelectorPart,
	separator: RegExp
): Array<SelectorPart> => {
	const parts: Array<SelectorPart> = [];
	let part_start = start;
	let pos = start;
	while (pos < end) {
		const char = text[pos]!;
		if (separator.test(char)) {
			if (pos > part_start) parts.push({ start: part_start, end: pos });
			part_start = ++pos;
		} else if (char === '\\') {
			pos = skip_identifier(text, pos);
		} else {
			pos = char === '(' || char === '[' ? skip_brackets(text, pos) : pos + 1;
		}
	}
	if (end > part_start) parts.push({ start: part_start, end });
	return parts;
};

const split_compounds = (text: string, part: SelectorPart): Array<SelectorPart> =>
	split_selector_part(text, part, /[\s>+~|]/);

/** A function in a compound selector, like `:is(.a, .b)`. */
interface SelectorFunction extends SelectorPart {
	/** Lowercase, without the colons. */
	name: string;
	args: Array<SelectorPart>;
}

const find_functions = (text: string, compound: SelectorPart): Array<SelectorFunction> => {
	const functions: Array<SelectorFunction> = [];
	let pos = compound.start;
	while (pos < compound.end) {
		const char = text[pos]!;
		if (char === '(') {
			const end = skip_brackets(text, pos);
			const name = /::?([\w-]+)$/.exec(text.slice(compound.start, pos));
			if (name) {
				functions.push({
					start: compound.start + name.index,
					end,
					name: name[1]!.toLowerCase(),
					args: split_selector_part(text, { start: pos + 1, end: end - 1 }, /,/)
				});
			}
			pos = end;
		} else if (char === '[') {
			pos = skip_brackets(text, pos);
		} else {
			pos = char === '\\' ? skip_identifier(text, pos) : pos + 1;
		}
	}
	return functions;
};

/**
 * The position in a compound selector of what makes `pattern` hold for every element it
 * matches, or null when nothing does. That's a match outside functions, or an `:is()` or
 * `:where()` whose every selector ends in a compound that needs it.
 */
const find_required = (text: string, compound: SelectorPart, pattern: RegExp): number | null => {
	const functions = find_functions(text, compound);
	let own_text = text.slice(compound.start, compound.end);
	for (const { start, end } of functions) {
		const offset = start - compound.start;
		own_text =
			own_text.slice(0, offset) + '/'.repeat(end - start) + own_text.slice(end - compound.start);
	}
	const match = pattern.exec(own_text);
	if (match) return compound.start + match.index;
	const required = functions.find(
		({ name, args }) =>
			(name === 'is' || name === 'where') &&
			args.length > 0 &&
			args.every((arg) => {
				const last = split_compounds(text, arg).at(-1);
				return last !== undefined && find_required(text, last, pattern) !== null;
			})
	);
	return required?.start ?? null;
};

/** A place in a selector that takes the modifiers. */
interface ModifierTarget {
	/** The start of the compound selector. */
	start: number;
	/** Where to insert the modifiers, before the compound's pseudo-element. */
	position: number;
}

/**
 * Finds where one selector takes a class's modifiers: the last compound selector whose
 * elements all have the class, which for `.card + .card` is the element being styled.
 *
 * When there's none, the class is only in functions that match without it, as in
 * `:is(.card, .x)` and `.x:has(.card)`. Then the target is inside them, once for each
 * selector there that has the class. `:not()` is the last choice, since a modifier in it
 * narrows only what the selector excludes.
 */
const find_modifier_targets = (
	text: string,
	class_pattern: RegExp,
	part: SelectorPart = { start: 0, end: text.length }
): Array<ModifierTarget> => {
	const compounds = split_compounds(text, part).reverse();
	for (const compound of compounds) {
		const found = find_required(text, compound, class_pattern);
		if (found !== null) {
			return [{ start: compound.start, position: find_compound_end(text, found) }];
		}
	}
	const holders = compounds
		.map((compound) =>
			find_functions(text, compound).filter(({ start, end }) =>
				class_pattern.test(text.slice(start, end))
			)
		)
		.filter((functions) => functions.length > 0);
	const functions =
		holders.map((f) => f.filter(({ name }) => name !== 'not')).find((f) => f.length > 0) ??
		holders[0] ??
		[];
	return functions.flatMap(({ args }) =>
		args.flatMap((arg) => find_modifier_targets(text, class_pattern, arg))
	);
};

/** Renames every occurrence of the class that `pattern` (`to_class_pattern`) matches. */
const rename_class = (selector: string, pattern: RegExp, new_class_escaped: string): string => {
	let renamed = '';
	let kept_from = 0;
	for (const match of blank_selector_text(selector).matchAll(new RegExp(pattern, 'g'))) {
		renamed += `${selector.slice(kept_from, match.index)}.${new_class_escaped}`;
		kept_from = match.index + match[0].length;
	}
	return renamed + selector.slice(kept_from);
};

/** Renames the class in one selector and inserts CSS at each target. */
const insert_modifiers = (
	selector: string,
	class_pattern: RegExp,
	new_class_escaped: string,
	insertions: Array<{ position: number; css: string }>
): string => {
	let modified = '';
	let kept_from = 0;
	for (const { position, css } of insertions) {
		modified +=
			rename_class(selector.slice(kept_from, position), class_pattern, new_class_escaped) + css;
		kept_from = position;
	}
	return modified + rename_class(selector.slice(kept_from), class_pattern, new_class_escaped);
};

/**
 * Renames every occurrence of a class in one selector, and adds states and a
 * pseudo-element to the last compound selector that has the class itself. That's the
 * element being styled in `.card + .card`. A class that's only in a function, as in
 * `:is(.card, .x)`, takes them there. A selector without the class returns unchanged.
 *
 * @param selector - one selector, not a list
 * @param original_class_escaped - as in `modify_ruleset`
 * @param new_class_escaped - from `escape_css_selector`
 * @param state_css - every state to add, joined (`:focus:hover`), or `''`
 * @param pseudo_element_css - the pseudo-element to add (`::before`), or `''`
 *
 * @example
 * ```ts
 * modify_single_selector('.card .icon', 'card', 'hover\\:card', ':hover', '')
 * // => '.hover\\:card:hover .icon'
 *
 * modify_single_selector('.menuitem.selected', 'menuitem', 'hover\\:menuitem', ':hover', '')
 * // => '.hover\\:menuitem.selected:hover'
 *
 * modify_single_selector('.card + .card', 'card', 'hover\\:card', ':hover', '')
 * // => '.hover\\:card + .hover\\:card:hover'
 * ```
 */
export const modify_single_selector = (
	selector: string,
	original_class_escaped: string,
	new_class_escaped: string,
	state_css: string,
	pseudo_element_css: string
): string => {
	const class_pattern = to_class_pattern(original_class_escaped);
	return insert_modifiers(
		selector,
		class_pattern,
		new_class_escaped,
		find_modifier_targets(blank_selector_text(selector), class_pattern).map(({ position }) => ({
			position,
			css: state_css + pseudo_element_css
		}))
	);
};

/**
 * Modifies each selector of a list as `modify_single_selector` does. A selector goes without a
 * modifier it can't take (`SkippedModifierInfo.reason`), and the others in the list still
 * get it. One without the class has nothing skipped.
 *
 * @param states_to_add - one state to an entry (`[':focus', ':hover']`)
 */
export const modify_selector_group = (
	selector_group: string,
	original_class_escaped: string,
	new_class_escaped: string,
	states_to_add: Array<string>,
	pseudo_element_css: string
): ModifiedSelectorGroupResult => {
	const selectors = split_selector_list(selector_group);
	let skipped_modifiers: Array<SkippedModifierInfo> | null = null;
	const class_pattern = to_class_pattern(original_class_escaped);

	const modified_selectors = selectors.map((selector) => {
		const text = blank_selector_text(selector);
		const targets = find_modifier_targets(text, class_pattern);
		const skip = (reason: SkippedModifierInfo['reason'], conflicting_modifier: string): void => {
			(skipped_modifiers ??= []).push({ selector, reason, conflicting_modifier });
		};

		// Only the end of a selector takes a pseudo-element
		const last = targets.at(-1);
		const skip_pseudo_element =
			pseudo_element_css !== '' &&
			last !== undefined &&
			strip_css_comments(selector.slice(last.position)).trim() !== '';

		const insertions = targets.map(({ start, position }) => {
			let css = '';
			for (const state of states_to_add) {
				if (compound_has_state(text.slice(start, position), state)) {
					skip('state_conflict', state);
				} else {
					css += state;
				}
			}
			return { position, css: skip_pseudo_element ? css : css + pseudo_element_css };
		});

		if (skip_pseudo_element) {
			skip(
				selector_has_pseudo_element(text) ? 'pseudo_element_conflict' : 'pseudo_element_not_last',
				pseudo_element_css
			);
		}
		return insert_modifiers(selector, class_pattern, new_class_escaped, insertions);
	});

	return {
		selector: modified_selectors.join(',\n'),
		skipped_modifiers
	};
};

export interface ModifiedRulesetResult {
	/** Each rule with its selector lists rewritten, in source order. */
	rules: Array<Pick<ParsedRule, 'selector' | 'declarations' | 'groups'>>;
	/** As in `ParsedRuleset.at_rules`, unmodified. */
	at_rules: Array<string>;
	/** Null when none were skipped. */
	skipped_modifiers: Array<SkippedModifierInfo> | null;
}

/**
 * Rewrites a ruleset's rules for a modified class, such as `hover:card` for the ruleset of
 * `card`. Each selector with the class is renamed and takes the states and the
 * pseudo-element (`modify_selector_group`), and the others come back unchanged. Media and
 * color-scheme modifiers are left to the caller.
 *
 * Nested rules are written out in full first, one rule for each run of declarations, so
 * `.card { & + .card {} }` is modified as `.card + .card {}` is. A parent list is written out
 * one selector at a time, so each has its own specificity, not the list's highest. A
 * `@scope` nested in a rule stays there as written, so the class isn't renamed in it.
 *
 * @param original_class_escaped - the class the ruleset is written for, from
 * `escape_css_selector`
 * @param new_class_escaped - the modified class name, from `escape_css_selector`
 * @param states_to_add - one state to an entry (`[':focus', ':hover']`)
 * @param pseudo_element_css - the pseudo-element to add (`::before`), or `''`
 * @throws Error if Svelte's CSS parser rejects the ruleset
 */
export const modify_ruleset = (
	ruleset: string,
	original_class_escaped: string,
	new_class_escaped: string,
	states_to_add: Array<string>,
	pseudo_element_css: string
): ModifiedRulesetResult => {
	const class_pattern = to_class_pattern(original_class_escaped);
	const skipped_modifiers: Array<SkippedModifierInfo> = [];

	const modify = (selector: string): string => {
		if (!class_pattern.test(blank_selector_text(selector))) return selector;
		const result = modify_selector_group(
			selector,
			original_class_escaped,
			new_class_escaped,
			states_to_add,
			pseudo_element_css
		);
		if (result.skipped_modifiers) skipped_modifiers.push(...result.skipped_modifiers);
		return result.selector;
	};

	const { rules, at_rules } = collect_rules(parseCss(ruleset).children, ruleset);
	return {
		rules: rules.flatMap((rule) => flatten_rule(rule, ruleset, null, modify)),
		at_rules,
		skipped_modifiers: skipped_modifiers.length ? skipped_modifiers : null
	};
};

/**
 * Writes a rule and the rules nested in it out as rules with no rule inside, in source
 * order. A rule with declarations after a nested one comes out once for each run of them.
 *
 * An at-rule that holds only declarations stays in its run, and so does `@scope`, where `&`
 * is the scope's root.
 *
 * @param parents - the written-out selectors of the rule around this one, or null
 * @param modify_selector - called with each list that's rendered, once for all its runs
 */
const flatten_rule = (
	{ node, groups }: CollectedRules['rules'][number],
	css: string,
	parents: Array<string> | null,
	modify_selector: (selector: string) => string
): ModifiedRulesetResult['rules'] => {
	const as_written = css.slice(node.prelude.start, node.prelude.end);
	// without comments, since the space before one at the end would be a combinator in `&:hover`
	let selectors = split_selector_list(
		as_written.replace(SELECTOR_TEXT_PATTERN, (match) => (match.startsWith('/*') ? '' : match))
	);
	if (parents) selectors = selectors.flatMap((s) => write_out_selector(s, parents));
	const selector = parents ? selectors.join(',\n') : as_written;
	// Written out, a nested selector is an `@scope`'s own, which can match only inside the scope
	// unless it names the scope. So name it, as `&` does.
	if (!parents && groups.some(({ prelude }) => /^@scope(?![\w-])/i.test(prelude))) {
		selectors = selectors.map((s) =>
			/&|:scope(?![\w-])/i.test(strip_selector_text(blank_selector_text(s)))
				? s
				: `:where(:scope) ${s}`
		);
	}
	let modified: string | null = null;

	const flat: ModifiedRulesetResult['rules'] = [];
	const add_block = (block: AST.CSS.Block, groups: ParsedRule['groups']): void => {
		let run_start = block.start + 1;
		const add_run = (end: number): void => {
			const declarations = css.slice(run_start, end).trim();
			const is_whole_rule =
				block === node.block && run_start === block.start + 1 && end === block.end - 1;
			if (is_whole_rule || /[^\s;]/.test(strip_css_comments(declarations))) {
				flat.push({ selector: (modified ??= modify_selector(selector)), declarations, groups });
			}
		};
		for (const child of block.children) {
			const is_scope = child.type === 'Atrule' && child.name.toLowerCase() === 'scope';
			if (is_scope || !holds_style_rule(child)) continue;
			add_run(child.start);
			run_start = child.end;
			if (child.type === 'Rule') {
				flat.push(...flatten_rule({ node: child, groups }, css, selectors, modify_selector));
			} else if (child.type === 'Atrule' && child.block) {
				const prelude = css.slice(child.start, child.block.start).trim();
				add_block(child.block, [...groups, { prelude }]);
			}
		}
		add_run(block.end - 1);
	};
	add_block(node.block, groups);
	return flat;
};

/**
 * Writes out one selector of a nested rule, once for each parent selector that a `&` can
 * stand for. In a function, `&` is the whole list instead, since `:not(&)` excludes every
 * parent at once.
 *
 * @example
 * ```ts
 * write_out_selector('&:hover', ['.a', '.b']) // => ['.a:hover', '.b:hover']
 * write_out_selector('+ &', ['.a']) // => ['.a + :is(.a)']
 * write_out_selector('.x:not(&)', ['.a', '.b']) // => ['.x:not(:is(.a, .b))']
 * ```
 */
const write_out_selector = (selector: string, parents: Array<string>): Array<string> => {
	const find_tokens = (css: string): Array<RegExpExecArray> =>
		Array.from(blank_selector_text(css).matchAll(/\\[^]|[&()[\]]/g));
	const is_relative = /^[>+~]/.test(selector) || !find_tokens(selector).some(([t]) => t === '&');
	const full = is_relative ? `& ${selector}` : selector;
	// `&` can't stand for a pseudo-element, and `&-x` is invalid, not the class `.card-x`
	const is_plain = (parent: string): boolean =>
		!selector_has_pseudo_element(blank_selector_text(parent)) && skip_identifier(full, 1) === 1;

	let written = [''];
	let kept_from = 0;
	let depth = 0;
	for (const { 0: token, index } of find_tokens(full)) {
		if (token === '(' || token === '[') depth++;
		else if (token === ')' || token === ']') depth--;
		else if (token === '&') {
			const before = full.slice(kept_from, index);
			const replacements = depth
				? [`:is(${parents.join(', ')})`]
				: parents.map((parent) => (index === 0 && is_plain(parent) ? parent : `:is(${parent})`));
			written = written.flatMap((start) => replacements.map((r) => start + before + r));
			kept_from = index + 1;
		}
	}
	return written.map((start) => start + full.slice(kept_from));
};
