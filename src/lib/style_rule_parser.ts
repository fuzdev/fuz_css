/**
 * Parses a base stylesheet into an index that maps its top-level rules to the
 * HTML elements and classes they style, so the bundled CSS includes only the
 * rules a project uses. The stylesheet is the fuz_css `style.css` with what the
 * `base_css` generator option adds, or what its callback returns.
 *
 * A rule ships as written or not at all.
 *
 * - Top-level style rules and conditional group rules (`@media`, `@supports`,
 *   `@container`) ship when an element or class they target is in use. A group is
 *   one unit. The ones that target only `*` or the document itself (`:root`, `body`),
 *   or that have a selector the index can't match, always ship (`CoreReason`).
 * - Every other at-rule (`@keyframes`, `@font-face`, `@property`, `@scope`, ...)
 *   always ships.
 * - The variables a rule references are collected at any nesting depth, so the
 *   theme includes them (`StyleRuleBase.variables_used`).
 * - The generator owns layering: everything lands in `fuz.base`, except the
 *   contents of a top-level `@layer fuz.preferences` block. A top-level
 *   `@layer fuz.base` block and the shipped layer order statement are accepted
 *   too. Any other `@layer` rule is an error, as are `@import` and
 *   `@namespace`, which are invalid inside a layer block. An error removes
 *   nothing: the construct stays, as written, in the rule it sits in.
 * - Left out at the top level: comments, the layer order statement, which the
 *   bundle emits itself, and `@charset`, an encoding marker that means nothing in
 *   a string.
 *
 * @internal
 *
 * @module
 */

import { fileURLToPath } from 'node:url';
import { parseCss, type AST } from 'svelte/compiler';

import {
	extract_css_variables,
	extract_declared_css_variables,
	extract_required_css_variables,
	strip_css_comments
} from './css_variable_utils.ts';
import { split_selector_list } from './css_ruleset_parser.ts';
import type { GenerationDiagnostic } from './diagnostics.ts';
import type { FsDeps } from './deps.ts';
import { FUZ_LAYER_ORDER_STATEMENT } from './theme.ts';

/**
 * The cascade layer a rule is emitted into in bundled output: `fuz.base`, or
 * `fuz.preferences` for the contents of a top-level `@layer fuz.preferences`
 * block, because the OS user-preference mappings must stay above the `fuz.base`
 * defaults.
 */
export type RuleLayer = 'fuz.base' | 'fuz.preferences';

export interface StyleRuleBase {
	/** The rule's source text, as written. */
	css: string;
	/**
	 * The element names in the rule's selectors, lowercased. A conditional group has
	 * the ones of the rules inside it, and any other at-rule has none. Of
	 * the selectors passed as arguments, only those of `:where()`, `:is()`, and
	 * `:has()` are read. The rules nested in a style rule aren't. `html` and `body` are
	 * left out, since every page has them.
	 */
	elements: Set<string>;
	/**
	 * The class names in the rule's selectors, collected as `elements` are but with
	 * their case kept.
	 */
	classes: Set<string>;
	/**
	 * The CSS variables referenced anywhere in the rule's text, without the `--`:
	 * nested rules, fallbacks, and comments included.
	 *
	 * They're found by a text search (`extract_css_variables`), which can miss one. The
	 * theme then leaves the variable out unless something else references it.
	 */
	variables_used: Set<string>;
	/**
	 * The variables that something outside the rule must define: the ones referenced
	 * with no fallback, outside comments, and declared neither in the same rule nor in one
	 * it's nested in. A nested rule with a bare `&` in its selector list counts as part of the
	 * rule around it. A top-level at-rule requires nothing that is declared anywhere in its
	 * text.
	 */
	variables_required: Set<string>;
	/**
	 * The custom properties taken as defined for the whole document: the ones a style
	 * rule declares, in its nested at-rules too, when a selector in its list is exactly
	 * `:root`, `:host`, `html`, `body`, or `*`. The ones in its nested style rules count only
	 * where a selector in the list is a bare `&`. Empty for every other rule.
	 */
	variables_defined: Set<string>;
	/** The rule's index in `StyleRuleIndex.rules`, which is in source order. */
	order: number;
	layer: RuleLayer;
}

/**
 * Why a rule always ships, whatever elements and classes are detected:
 *
 * - `universal`, `root`, `host`, `body`, `html`: a selector in the list has `*`,
 *   `:root`, `:host`, `body`, or `html` where `StyleRuleBase.elements` reads names, and
 *   names no element or class that a page can lack. In `.box > *` and `body .x` the class
 *   decides whether the rule ships. A class on the document itself or on an ancestor of
 *   `body` (`:root.dark`, `.dark body`) doesn't, because it's often set by a script that
 *   detection doesn't see.
 * - `conditional_core`: a conditional group (`@media`, `@supports`, `@container`)
 *   holds a rule with one of the reasons above, or an `at_rule`
 * - `at_rule`: it's any other at-rule (`@keyframes`, `@font-face`, `@property`,
 *   `@scope`, ...), and detection has no way to tell whether one is used
 * - `untargetable`: a selector is one the index can't match, so tree-shaking could
 *   drop a rule the project uses. It can match an element that has none of the
 *   names in it (`::selection`, `[hidden]`, `:is(input, [contenteditable])`), or it
 *   has an escape or a non-ASCII character (`.md\:flex`, `.café`). A conditional
 *   group that holds such a rule, or no rule at all, has this reason too, unless
 *   `conditional_core` applies.
 */
export type CoreReason =
	'universal' | 'root' | 'body' | 'conditional_core' | 'html' | 'host' | 'at_rule' | 'untargetable';

/** A rule that ships whatever elements and classes are detected. */
export interface CoreStyleRule extends StyleRuleBase {
	is_core: true;
	core_reason: CoreReason;
}

/** A rule that ships for a detected element or class it targets. */
export interface NonCoreStyleRule extends StyleRuleBase {
	is_core: false;
	core_reason: null;
}

/** A top-level style rule or at-rule of a base stylesheet, which ships whole or not at all. */
export type StyleRule = CoreStyleRule | NonCoreStyleRule;

/** A parsed base stylesheet: its rules, and which of them target an element or a class. */
export interface StyleRuleIndex {
	/** Every rule in source order. */
	rules: Array<StyleRule>;
	/** Indexes into `rules` by lowercase element name. */
	by_element: Map<string, Array<number>>;
	/** Indexes into `rules` by class name. */
	by_class: Map<string, Array<number>>;
	/**
	 * Errors for constructs that don't belong in a base stylesheet
	 * (`base_css_layer`, `base_css_unsupported_at_rule`). The rules that hold them
	 * are still in `rules`.
	 */
	diagnostics: Array<GenerationDiagnostic>;
}

/** The conditional group rules, which tree-shake as one unit by what they target. */
const CONDITIONAL_GROUP_AT_RULES: ReadonlySet<string> = new Set(['media', 'supports', 'container']);

/** At-rules that are invalid inside a layer block, where every base rule is emitted. */
const UNSUPPORTED_AT_RULES: ReadonlySet<string> = new Set(['import', 'namespace']);

/** The layer names of the shipped order statement, which the bundle emits itself. */
const SHIPPED_LAYER_ORDER = FUZ_LAYER_ORDER_STATEMENT.replace(/^@layer\s+|;$/g, '');

const normalize_layer_prelude = (prelude: string): string =>
	prelude
		.split(',')
		.map((name) => name.trim())
		.join(', ');

const is_conditional_group = (
	atrule: AST.CSS.Atrule
): atrule is AST.CSS.Atrule & { block: AST.CSS.Block } =>
	atrule.block !== null && CONDITIONAL_GROUP_AT_RULES.has(atrule.name.toLowerCase());

const DIAGNOSTIC_SNIPPET_LENGTH_MAX = 80;

/** Renders a rule's head for a diagnostic message: its selector, or an at-rule's name and prelude. */
const format_rule_head = (node: AST.CSS.Rule | AST.CSS.Atrule, css: string): string => {
	const text =
		node.type === 'Rule'
			? css.slice(node.prelude.start, node.prelude.end)
			: `@${node.name} ${node.prelude}`;
	const head = strip_css_comments(text).trim().replace(/\s+/g, ' ');
	return head.length > DIAGNOSTIC_SNIPPET_LENGTH_MAX
		? head.slice(0, DIAGNOSTIC_SNIPPET_LENGTH_MAX) + '...'
		: head;
};

/**
 * Collects the at-rules of a node that don't belong in a base stylesheet:
 * any `@layer`, and the at-rules invalid inside a layer block. Walks the
 * whole subtree, CSS nesting included.
 */
const collect_rejected_at_rules = (
	node: AST.CSS.Rule | AST.CSS.Atrule,
	found: Array<AST.CSS.Atrule>
): void => {
	if (node.type === 'Atrule') {
		const name = node.name.toLowerCase();
		if (name === 'layer' || UNSUPPORTED_AT_RULES.has(name)) {
			found.push(node);
		}
	}
	if (node.block) {
		for (const child of node.block.children) {
			if (child.type === 'Rule' || child.type === 'Atrule') {
				collect_rejected_at_rules(child, found);
			}
		}
	}
};

/**
 * Creates the error for an at-rule that doesn't belong in a base stylesheet,
 * naming it, its line, and the top-level rule it is nested in.
 *
 * @param atrule - the offending at-rule
 * @param container - the top-level rule `atrule` sits in, or `atrule` itself
 * @param css - the stylesheet text both were parsed from
 * @param layer - the cascade layer `container` is emitted into
 * @param line_offset - the lines of `css` ahead of the text the line is counted in
 */
const create_rejected_at_rule_diagnostic = (
	atrule: AST.CSS.Atrule,
	container: AST.CSS.Rule | AST.CSS.Atrule,
	css: string,
	layer: RuleLayer,
	line_offset: number
): GenerationDiagnostic => {
	const line = css.slice(0, atrule.start).split('\n').length - line_offset;
	const where =
		atrule === container
			? `at line ${line},`
			: `at line ${line}, inside \`${format_rule_head(container, css)}\`,`;
	const subject = format_rule_head(atrule, css);
	const head = `\`${subject}\``;
	if (atrule.name.toLowerCase() === 'layer') {
		return {
			phase: 'generation',
			code: 'base_css_layer',
			level: 'error',
			message: `base_css declares a cascade layer with ${head} ${
				where
			} but the generator owns layering - it ships as written, as a sublayer of ${layer}`,
			suggestion:
				'Remove the @layer rule: base_css lands in fuz.base, and only top-level `@layer fuz.base` and `@layer fuz.preferences` blocks are recognized. Styles that need their own layers belong in your own stylesheet, and overridable component defaults in the component stylesheet under `@layer fuz.components`.',
			identifier: subject,
			locations: null
		};
	}
	return {
		phase: 'generation',
		code: 'base_css_unsupported_at_rule',
		level: 'error',
		message: `base_css contains ${head} ${
			where
		} which is invalid inside the cascade layer base styles are emitted in - it ships as written and browsers ignore it`,
		suggestion: 'Move it to your own stylesheet.',
		identifier: subject,
		locations: null
	};
};

/**
 * Parses a base stylesheet, reporting what doesn't belong in one in the index's
 * `diagnostics`. The contents of a top-level `@layer fuz.base` or
 * `@layer fuz.preferences` block become top-level rules, each with its `RuleLayer`.
 *
 * @param line_offset - how many lines to take off the line numbers in the
 *   diagnostics, for a stylesheet appended to another
 * @throws Error if Svelte's CSS parser rejects `css`, which it does for some valid
 *   CSS too, such as `a{color:red;;}`
 */
export const parse_style_css = (css: string, line_offset = 0): StyleRuleIndex => {
	// a byte order mark would read as part of the first selector
	if (css.charCodeAt(0) === 0xfeff) return parse_style_css(css.slice(1), line_offset);

	const ast = parseCss(css);
	const rules: Array<StyleRule> = [];
	const by_element: Map<string, Array<number>> = new Map();
	const by_class: Map<string, Array<number>> = new Map();
	const diagnostics: Array<GenerationDiagnostic> = [];

	let order = 0;

	const index_rule = (rule: StyleRule): void => {
		const index = rules.length;
		rules.push(rule);

		// Index by element
		for (const element of rule.elements) {
			const arr = by_element.get(element);
			if (arr) {
				arr.push(index);
			} else {
				by_element.set(element, [index]);
			}
		}

		// Index by class
		for (const cls of rule.classes) {
			const arr = by_class.get(cls);
			if (arr) {
				arr.push(index);
			} else {
				by_class.set(cls, [index]);
			}
		}
	};

	/**
	 * Indexes the rules among `children`. `unwrapped` is true inside a shipped layer
	 * block, where no further `@layer` is recognized, since one there declares a
	 * sublayer.
	 */
	const walk_children = (
		children: Iterable<AST.CSS.Node>,
		layer: RuleLayer,
		unwrapped: boolean
	): void => {
		for (const child of children) {
			if (child.type !== 'Rule' && child.type !== 'Atrule') continue;

			if (child.type === 'Atrule') {
				const name = child.name.toLowerCase();
				if (name === 'charset') continue;
				if (name === 'layer' && !unwrapped) {
					const prelude = normalize_layer_prelude(child.prelude);
					if (child.block) {
						if (prelude === 'fuz.base' || prelude === 'fuz.preferences') {
							walk_children(child.block.children, prelude, true);
							continue;
						}
					} else if (prelude === SHIPPED_LAYER_ORDER) {
						continue;
					}
				}
			}

			const rejected: Array<AST.CSS.Atrule> = [];
			collect_rejected_at_rules(child, rejected);
			for (const atrule of rejected) {
				diagnostics.push(
					create_rejected_at_rule_diagnostic(atrule, child, css, layer, line_offset)
				);
			}

			index_rule(
				child.type === 'Rule'
					? extract_style_rule(child, css, order++, layer)
					: extract_atrule(child, css, order++, layer)
			);
		}
	};

	// Walk the CSS AST
	walk_children(ast.children, 'fuz.base', false);

	return {
		rules,
		by_element,
		by_class,
		diagnostics
	};
};

/**
 * The selectors whose custom properties count as defined for the whole document.
 * `body` counts, though the root element doesn't inherit from it.
 */
const DOCUMENT_SELECTORS: ReadonlySet<string> = new Set([':root', ':host', 'html', 'body', '*']);

/** Whether a nested rule has a bare `&` in its selector list, which matches the parent's own elements. */
const has_bare_nesting_selector = (rule: AST.CSS.Rule, css: string): boolean =>
	split_selector_list(strip_css_comments(css.slice(rule.prelude.start, rule.prelude.end))).some(
		(selector) => selector.trim() === '&'
	);

/**
 * Collects the style rules nested in a block, through its at-rules but not inside each
 * other. A rule with a bare `&` is read as part of the block, and isn't collected.
 */
const collect_nested_rules = (
	block: AST.CSS.Block,
	css: string,
	found: Array<AST.CSS.Rule>
): void => {
	for (const child of block.children) {
		if (child.type === 'Rule' && !has_bare_nesting_selector(child, css)) found.push(child);
		else if (child.type !== 'Declaration' && child.block) {
			collect_nested_rules(child.block, css, found);
		}
	}
};

/**
 * Reads what a rule requires, a nested style rule at a time, so that a declaration counts
 * only for its own rule and the ones nested in it.
 *
 * @param inherited - what the rules around this one declare
 * @returns what the rule declares outside its nested style rules, with `inherited` added
 * @mutates `required` - adds what the rule and its nested ones require
 */
const collect_required_variables = (
	rule: AST.CSS.Rule,
	css: string,
	inherited: ReadonlySet<string>,
	required: Set<string>
): Set<string> => {
	const nested: Array<AST.CSS.Rule> = [];
	collect_nested_rules(rule.block, css, nested);
	let own_css = '';
	let kept_from = rule.start;
	for (const child of nested) {
		own_css += css.slice(kept_from, child.start) + ' ';
		kept_from = child.end;
	}
	own_css = strip_css_comments(own_css + css.slice(kept_from, rule.end));

	const in_scope = inherited.union(extract_declared_css_variables(own_css));
	for (const v of extract_required_css_variables(own_css)) {
		if (!in_scope.has(v)) required.add(v);
	}
	for (const child of nested) collect_required_variables(child, css, in_scope, required);
	return in_scope;
};

type RuleVariables = Pick<
	StyleRuleBase,
	'variables_used' | 'variables_required' | 'variables_defined'
>;

/**
 * The variable sets of a top-level style rule. `variables_used` is read from the raw
 * text, since a variable that only a comment names does no harm in the theme. The others
 * feed a diagnostic, so they're read with the comments removed.
 */
const extract_style_rule_variables = (rule: AST.CSS.Rule, css: string): RuleVariables => {
	const variables_required: Set<string> = new Set();
	const declared = collect_required_variables(rule, css, new Set(), variables_required);
	const selector_css = strip_css_comments(css.slice(rule.prelude.start, rule.prelude.end));
	const defines_for_document = split_selector_list(selector_css).some((selector) =>
		DOCUMENT_SELECTORS.has(selector.trim().toLowerCase())
	);
	return {
		variables_used: extract_css_variables(css.slice(rule.start, rule.end)),
		variables_required,
		variables_defined: defines_for_document ? declared : new Set()
	};
};

/** The variable sets of a top-level at-rule, which defines nothing for the document. */
const extract_atrule_variables = (atrule: AST.CSS.Atrule, css: string): RuleVariables => {
	const atrule_css = css.slice(atrule.start, atrule.end);
	const text = strip_css_comments(atrule_css);
	return {
		variables_used: extract_css_variables(atrule_css),
		variables_required: extract_required_css_variables(text).difference(
			extract_declared_css_variables(text)
		),
		variables_defined: new Set()
	};
};

const extract_style_rule = (
	rule: AST.CSS.Rule,
	css: string,
	order: number,
	layer: RuleLayer
): StyleRule => {
	const rule_css = css.slice(rule.start, rule.end);
	const elements: Set<string> = new Set();
	const classes: Set<string> = new Set();

	const scan = scan_selector_list(rule.prelude, css, elements, classes);
	// a rule with a selector the index can't match could be dropped though the
	// project uses it, so it must always ship
	const core_reason = scan.core_reason ?? (scan.targetable ? null : 'untargetable');

	const base = {
		css: rule_css,
		elements,
		classes,
		...extract_style_rule_variables(rule, css),
		order,
		layer
	};
	return core_reason === null
		? { ...base, is_core: false, core_reason: null }
		: { ...base, is_core: true, core_reason };
};

/** What a conditional group's contents say about whether the group must ship. */
interface ConditionalGroupScan {
	elements: Set<string>;
	classes: Set<string>;
	/**
	 * Something inside always ships for what it names (`*`, `body`), or as an at-rule
	 * that isn't a conditional group.
	 */
	has_core: boolean;
	/** A rule inside has a selector the index can't match, so detection alone could drop it. */
	has_untargetable: boolean;
}

/**
 * Reads what a conditional group's block holds, nested conditional groups included.
 *
 * @mutates `scan` - adds the names found and sets its flags
 */
const scan_conditional_group = (
	block: AST.CSS.Block,
	css: string,
	scan: ConditionalGroupScan
): void => {
	for (const child of block.children) {
		if (child.type === 'Rule') {
			const rule_scan = scan_selector_list(child.prelude, css, scan.elements, scan.classes);
			if (rule_scan.core_reason !== null) {
				scan.has_core = true;
			} else if (!rule_scan.targetable) {
				scan.has_untargetable = true;
			}
		} else if (child.type === 'Atrule') {
			if (is_conditional_group(child)) {
				scan_conditional_group(child.block, css, scan);
			} else {
				scan.has_core = true;
			}
		}
	}
};

const extract_atrule = (
	atrule: AST.CSS.Atrule,
	css: string,
	order: number,
	layer: RuleLayer
): StyleRule => {
	const rule_css = css.slice(atrule.start, atrule.end);
	// the whole text, so references at any nesting depth are tracked
	const variables = extract_atrule_variables(atrule, css);

	if (!is_conditional_group(atrule)) {
		// detection can't tell whether `@keyframes`, `@font-face`, `@property`
		// and the rest are used - the stylesheets, utility classes, and scripts
		// that reference them by name aren't all visible here - and leaving one
		// out silently breaks whatever does
		return {
			css: rule_css,
			elements: new Set(),
			classes: new Set(),
			...variables,
			order,
			layer,
			is_core: true,
			core_reason: 'at_rule'
		};
	}

	const scan: ConditionalGroupScan = {
		elements: new Set(),
		classes: new Set(),
		has_core: false,
		has_untargetable: false
	};
	scan_conditional_group(atrule.block, css, scan);
	const { elements, classes } = scan;

	// the group ships whole when anything inside it would always ship on its
	// own - the OS user-preference mappings (`prefers-contrast`,
	// `prefers-reduced-motion`) target `:root`, so they ride the same rule as
	// bare `:root` blocks
	if (scan.has_core) {
		return {
			css: rule_css,
			elements,
			classes,
			...variables,
			order,
			layer,
			is_core: true,
			core_reason: 'conditional_core'
		};
	}

	// likewise for a rule with a selector the index can't match (e.g.
	// `::selection`), and for a group with no hooks at all - the same fallback
	// `extract_style_rule` applies at the top level
	if (scan.has_untargetable || (elements.size === 0 && classes.size === 0)) {
		return {
			css: rule_css,
			elements,
			classes,
			...variables,
			order,
			layer,
			is_core: true,
			core_reason: 'untargetable'
		};
	}

	return {
		css: rule_css,
		elements,
		classes,
		...variables,
		order,
		layer,
		is_core: false,
		core_reason: null
	};
};

/**
 * Matches a selector with an escape (`.md\:flex`) or a character outside
 * printable ASCII (`.café`), whose rule always ships. The parser keeps the
 * backslash of an escape like `\:` in the class name, so it never equals the
 * `md:flex` the extractor detects.
 */
const UNINDEXABLE_SELECTOR_PATTERN = /\\|[^\t\n\r -~]/;

/**
 * The functional pseudo-classes whose arguments are selectors the index reads
 * into. `:not()` is left out: an element it matches lacks the names in its
 * argument, so they can't decide whether the rule ships.
 */
const SELECTOR_ARG_PSEUDO_CLASSES: ReadonlySet<string> = new Set(['where', 'is', 'has']);

/** What a selector list holds that decides whether its rule always ships. */
interface SelectorListScan {
	/**
	 * Whether the index can match every selector in the list: `false` when one can
	 * match on a page with none of the elements and classes it names, or has an
	 * escape or a non-ASCII character.
	 */
	targetable: boolean;
	/**
	 * What a selector in the list matches on every page, or `null` when there's no such
	 * selector. A rule that isn't `targetable` ships anyway.
	 */
	core_reason: DocumentReason | 'universal' | null;
}

/** What a selector names for the document itself, which every page has. */
type DocumentReason = Extract<CoreReason, 'root' | 'host' | 'body' | 'html'>;

const to_document_reason = (selector: AST.CSS.SimpleSelector): DocumentReason | null => {
	if (selector.type === 'TypeSelector') {
		const name = selector.name.toLowerCase();
		return name === 'body' || name === 'html' ? name : null;
	}
	if (selector.type !== 'PseudoClassSelector') return null;
	return selector.name === 'root' ? 'root' : selector.name.startsWith('host') ? 'host' : null;
};

/**
 * Reads a rule's selector list for the element and class names in it and for what
 * makes the rule always ship. The arguments of a pseudo-class count only for
 * `SELECTOR_ARG_PSEUDO_CLASSES`, so a name that appears only in a negation or an
 * attribute value is never indexed.
 *
 * @param css - the stylesheet the node positions index into
 * @mutates `elements`, `classes` - adds the names found
 */
const scan_selector_list = (
	prelude: AST.CSS.SelectorList,
	css: string,
	elements: Set<string>,
	classes: Set<string>
): SelectorListScan => {
	let targetable = true;
	let core_reason: SelectorListScan['core_reason'] = null;

	/**
	 * Collects a complex selector's names, returning whether it can match only on a
	 * page that has one of them (`named`), and otherwise what of the document or `*` it
	 * matches, if any (`reason`).
	 */
	const visit = (
		complex: AST.CSS.ComplexSelector
	): { named: boolean; reason: SelectorListScan['core_reason'] } => {
		let named = false;
		let document_reason: DocumentReason | null = null;
		let universal = false;
		for (const relative of complex.children) {
			let compound_reason: DocumentReason | null = null;
			let has_named = false;
			for (const selector of relative.selectors) {
				const reason = to_document_reason(selector);
				if (reason) {
					compound_reason = reason;
				} else if (selector.type === 'TypeSelector') {
					if (selector.name === '*') universal = true;
					else {
						elements.add(selector.name.toLowerCase());
						named = true;
					}
				} else if (selector.type === 'ClassSelector') {
					classes.add(selector.name);
					named = true;
				} else if (
					selector.type === 'PseudoClassSelector' &&
					selector.args &&
					SELECTOR_ARG_PSEUDO_CLASSES.has(selector.name)
				) {
					// an argument's names count toward the selector holding it, and
					// require a name only when every branch of the list does -
					// `:is(input, [contenteditable])` also matches with no name
					let every_branch_named = true;
					for (const arg of selector.args.children) {
						const branch = visit(arg);
						if (branch.named) continue;
						every_branch_named = false;
						if (branch.reason === 'universal') universal = true;
						else if (selector.name !== 'has') compound_reason ??= branch.reason;
					}
					if (every_branch_named) {
						if (selector.name === 'has') has_named = true;
						else named = true;
					}
				}
			}
			// the names up to here are on the document's own elements, where detection
			// can miss them, but not what one of those elements has inside it
			if (compound_reason) {
				document_reason = compound_reason;
				named = false;
			}
			if (has_named) named = true;
		}
		return { named, reason: document_reason ?? (universal ? 'universal' : null) };
	};

	for (const complex of prelude.children) {
		const { named, reason } = visit(complex);
		if (!named) core_reason ??= reason;
		if (!named || UNINDEXABLE_SELECTOR_PATTERN.test(css.slice(complex.start, complex.end))) {
			targetable = false;
		}
	}

	return { targetable, core_reason };
};

/** Loads and parses the package's default `style.css` (`load_default_style_css`). */
export const load_style_rule_index = async (deps: FsDeps): Promise<StyleRuleIndex> =>
	parse_style_css(await load_default_style_css(deps));

/**
 * Parses the stylesheet a `base_css` option supplies. A `base_css` string is an
 * addition: it's parsed after `appended_to` as one sheet, and the lines in its
 * errors and diagnostics count from its own first line.
 *
 * @param css - the `base_css` string, or the string its callback returned
 * @param appended_to - the default stylesheet for a `base_css` string, omitted for a
 *   callback's result
 * @throws Error if the parser rejects the stylesheet (`parse_style_css`), with its error as the `cause`
 */
export const create_style_rule_index = (css: string, appended_to?: string): StyleRuleIndex => {
	// a byte order mark mid-sheet would read as part of the addition's first selector
	const addition = appended_to === undefined ? css : css.replace(/^\uFEFF/u, '');
	const line_offset = appended_to === undefined ? 0 : appended_to.split('\n').length;
	try {
		return parse_style_css(
			appended_to === undefined ? addition : `${appended_to}\n${addition}`,
			line_offset
		);
	} catch (cause) {
		throw new Error(`base_css is not valid CSS: ${format_css_parse_error(cause, line_offset)}`, {
			cause
		});
	}
};

/**
 * Renders a CSS parser error as its first message line plus its position,
 * when it has one, with `line_offset` lines taken off the line.
 */
const format_css_parse_error = (error: unknown, line_offset: number): string => {
	const message = (error instanceof Error ? error.message : String(error)).split('\n', 1)[0]!;
	const start = (error as { start?: { line?: unknown; column?: unknown } } | null)?.start;
	return typeof start?.line === 'number' && typeof start.column === 'number'
		? `${message} (line ${start.line - line_offset}, column ${start.column})`
		: message;
};

/**
 * Loads the text of the package's default `style.css`.
 *
 * @throws Error if the file can't be read
 */
export const load_default_style_css = async (deps: FsDeps): Promise<string> => {
	// a file path, not the URL's `pathname`, which keeps percent-encoding (a
	// space as `%20`) and a Windows drive's leading slash
	const path = fileURLToPath(new URL('./style.css', import.meta.url));
	const r = await deps.read_text({ path });
	if (!r.ok) {
		throw new Error(`Failed to read style.css from ${path}: ${r.message}`);
	}
	return r.value;
};

/**
 * The rules that ship for the detected elements and classes, as indexes into
 * `index.rules`: every core rule, and each other rule that targets one of them.
 *
 * @param detected_elements - in lowercase, as the index has them
 */
export const get_matching_rules = (
	index: StyleRuleIndex,
	detected_elements: Set<string>,
	detected_classes: Set<string>
): Set<number> => {
	const included: Set<number> = new Set();

	// Always include core rules
	for (let i = 0; i < index.rules.length; i++) {
		if (index.rules[i]!.is_core) {
			included.add(i);
		}
	}

	// Include rules matching detected elements
	for (const element of detected_elements) {
		const rule_indices = index.by_element.get(element);
		if (rule_indices) {
			for (const idx of rule_indices) {
				included.add(idx);
			}
		}
	}

	// Include rules matching detected classes
	for (const cls of detected_classes) {
		const rule_indices = index.by_class.get(cls);
		if (rule_indices) {
			for (const idx of rule_indices) {
				included.add(idx);
			}
		}
	}

	return included;
};

/**
 * The CSS of the included rules by cascade layer, each in source order and without
 * its `@layer` wrapper. A layer with no included rule is an empty string.
 */
export const render_base_css_by_layer = (
	index: StyleRuleIndex,
	included_indices: Set<number>
): Record<RuleLayer, string> => {
	// Sort by order to preserve cascade
	const sorted_indices = Array.from(included_indices).sort((a, b) => a - b);

	const parts: Record<RuleLayer, Array<string>> = { 'fuz.base': [], 'fuz.preferences': [] };
	for (const idx of sorted_indices) {
		const rule = index.rules[idx]!;
		parts[rule.layer].push(rule.css);
	}

	return {
		'fuz.base': parts['fuz.base'].join('\n\n'),
		'fuz.preferences': parts['fuz.preferences'].join('\n\n')
	};
};

/** Every variable the included rules reference, from their `variables_used`. */
export const collect_rule_variables = (
	index: StyleRuleIndex,
	included_indices: Set<number>
): Set<string> => {
	const variables: Set<string> = new Set();

	for (const idx of included_indices) {
		const rule = index.rules[idx]!;
		for (const v of rule.variables_used) {
			variables.add(v);
		}
	}

	return variables;
};
