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
}

export interface ParsedRuleset {
	rules: Array<ParsedRule>;
}

/**
 * The style rules of a CSS string, in source order. A nested rule stays in its parent's
 * `declarations`.
 *
 * Rules inside an at-rule are listed without it, so a media condition is lost, and the
 * steps of `@keyframes` are listed as rules (`from`, `to`).
 *
 * @throws Error if Svelte's CSS parser rejects the CSS
 */
export const parse_ruleset = (css: string): ParsedRuleset => {
	const ast = parseCss(css);
	const rules: Array<ParsedRule> = [];

	// Walk the CSS AST to find rules
	walk_css_children(ast, css, rules);

	return { rules };
};

const walk_css_children = (
	node: Omit<AST.CSS.StyleSheetFile, 'attributes' | 'content'> | AST.CSS.Atrule,
	original_css: string,
	rules: Array<ParsedRule>
): void => {
	const children = 'children' in node ? node.children : [];

	for (const child of children) {
		if (child.type === 'Rule') {
			extract_rule(child, original_css, rules);
		} else if (child.type === 'Atrule' && child.block) {
			// Recurse into at-rules (like @media) - rules are in block.children
			walk_css_block(child.block, original_css, rules);
		}
	}
};

const walk_css_block = (
	block: AST.CSS.Block,
	original_css: string,
	rules: Array<ParsedRule>
): void => {
	for (const child of block.children) {
		if (child.type === 'Rule') {
			extract_rule(child, original_css, rules);
		} else if (child.type === 'Atrule' && child.block) {
			// Handle nested at-rules
			walk_css_block(child.block, original_css, rules);
		}
	}
};

const extract_rule = (rule: AST.CSS.Rule, original_css: string, rules: Array<ParsedRule>): void => {
	const prelude = rule.prelude;

	// Get the full selector text from the original CSS
	const selector_start = prelude.start;
	const selector_end = prelude.end;
	const selector = original_css.slice(selector_start, selector_end);

	// Get declarations from the block
	const block = rule.block;
	const block_start = block.start;
	const block_end = block.end;

	// Extract just the declarations (content between braces)
	const block_content = original_css.slice(block_start, block_end);
	const declarations = block_content.slice(1, -1).trim(); // Remove { } and trim

	rules.push({
		selector,
		selector_start,
		selector_end,
		declarations,
		rule_start: rule.start,
		rule_end: rule.end
	});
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

/**
 * A selector with each quoted string and comment replaced by slashes, so that positions in
 * the result are positions in the selector. Search this, and slice the selector.
 */
const blank_selector_text = (selector: string): string =>
	// an escape comes first, since the quote or slash in one opens nothing
	selector.replace(/\\[^]|"(?:\\[^]|[^"\\])*"|'(?:\\[^]|[^'\\])*'|\/\*[^]*?\*\//g, (match) =>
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
 * Whether any rule's selector contains the class, `:not(.card)` included, but not in a
 * quoted string or a comment. `.card_x` and `.card-x` don't count for `card`.
 *
 * @param escaped_class_name - from `escape_css_selector`
 */
export const ruleset_contains_class = (
	rules: Array<ParsedRule>,
	escaped_class_name: string
): boolean => {
	const pattern = to_class_pattern(escaped_class_name);
	return rules.some((rule) => pattern.test(blank_selector_text(rule.selector)));
};

//
// Selector Modification
//

/** A modifier left off one selector. The selector still renders, without that modifier. */
export interface SkippedModifierInfo {
	/** The one selector as written, not the list it's in. */
	selector: string;
	/**
	 * - `state_conflict` - the class's compound selector already has the state
	 * - `pseudo_element_conflict` - the selector already has a pseudo-element
	 * - `pseudo_element_not_last` - more of the selector follows the class's compound
	 *   selector, as in `.card .icon`, and a pseudo-element is only valid at the end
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
 * @param class_pos - the position of the class's `.`
 */
export const find_compound_end = (selector: string, class_pos: number): number => {
	let pos = skip_identifier(selector, class_pos + 1);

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

/**
 * The start of the compound selector that holds the class at `class_pos`. For a class
 * inside a function, that's the compound in the function's argument.
 */
const find_compound_start = (selector: string, class_pos: number): number => {
	const outer_starts: Array<number> = [];
	let start = 0;
	let pos = 0;
	while (pos < class_pos) {
		const char = selector[pos]!;
		if (char === '\\') {
			pos = skip_identifier(selector, pos);
		} else if (char === '[') {
			pos = skip_brackets(selector, pos);
		} else {
			pos++;
			if (char === '(') {
				outer_starts.push(start);
				start = pos;
			} else if (char === ')') {
				start = outer_starts.pop() ?? 0;
			} else if (/[\s>+~,|]/.test(char)) {
				start = pos;
			}
		}
	}
	return start;
};

/**
 * Renames the first occurrence of a class in one selector, and adds states and a
 * pseudo-element to the compound selector that holds it. A selector without the class
 * returns unchanged.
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
 * ```
 */
export const modify_single_selector = (
	selector: string,
	original_class_escaped: string,
	new_class_escaped: string,
	state_css: string,
	pseudo_element_css: string
): string => {
	// Find the target class (must match the class name exactly, not as part of another class)
	const text = blank_selector_text(selector);
	const match = to_class_pattern(original_class_escaped).exec(text);
	if (!match) return selector; // Class not in this selector

	const class_pos = match.index;

	// Find where the compound selector ends (where to insert state)
	const compound_end = find_compound_end(text, class_pos);

	// Build the modified selector
	// Insert state and pseudo-element at compound_end (before any existing pseudo-element)
	return (
		selector.slice(0, class_pos) +
		`.${new_class_escaped}` +
		selector.slice(class_pos + match[0].length, compound_end) +
		state_css +
		pseudo_element_css +
		selector.slice(compound_end)
	);
};

/**
 * Applies `modify_single_selector` to each selector of a list. A selector goes without a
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
		const match = class_pattern.exec(text);
		if (!match) return selector;

		const compound_end = find_compound_end(text, match.index);
		const compound = text.slice(find_compound_start(text, match.index), compound_end);

		// Filter to the states the compound doesn't have
		const non_conflicting_states: Array<string> = [];
		for (const state of states_to_add) {
			if (compound_has_state(compound, state)) {
				(skipped_modifiers ??= []).push({
					selector,
					reason: 'state_conflict',
					conflicting_modifier: state
				});
			} else {
				non_conflicting_states.push(state);
			}
		}

		// Only the end of a selector takes a pseudo-element
		const skip_pseudo_element =
			pseudo_element_css !== '' && strip_css_comments(selector.slice(compound_end)).trim() !== '';
		if (skip_pseudo_element) {
			(skipped_modifiers ??= []).push({
				selector,
				reason: selector_has_pseudo_element(text)
					? 'pseudo_element_conflict'
					: 'pseudo_element_not_last',
				conflicting_modifier: pseudo_element_css
			});
		}

		// Build effective modifiers for this selector
		const effective_state_css = non_conflicting_states.join('');
		const effective_pseudo_element_css = skip_pseudo_element ? '' : pseudo_element_css;

		return modify_single_selector(
			selector,
			original_class_escaped,
			new_class_escaped,
			effective_state_css,
			effective_pseudo_element_css
		);
	});

	return {
		selector: modified_selectors.join(',\n'),
		skipped_modifiers
	};
};

export interface ModifiedRulesetResult {
	/** Each rule with its selector list rewritten, in source order. */
	rules: Array<{ selector: string; declarations: string }>;
	/** Null when none were skipped. */
	skipped_modifiers: Array<SkippedModifierInfo> | null;
}

/**
 * Rewrites a ruleset's rules for a modified class, such as `hover:card` for the ruleset of
 * `card`. Each selector with the class is renamed and takes the states and the
 * pseudo-element (`modify_selector_group`), and the others come back unchanged. Media and
 * color-scheme modifiers are left to the caller.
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
	const rules: Array<{ selector: string; declarations: string }> = [];
	let skipped_modifiers: Array<SkippedModifierInfo> | null = null;
	for (const rule of parse_ruleset(ruleset).rules) {
		const result = modify_selector_group(
			rule.selector,
			original_class_escaped,
			new_class_escaped,
			states_to_add,
			pseudo_element_css
		);
		if (result.skipped_modifiers) (skipped_modifiers ??= []).push(...result.skipped_modifiers);
		rules.push({ selector: result.selector, declarations: rule.declarations });
	}
	return { rules, skipped_modifiers };
};
