/**
 * The modifiers a utility class of any kind can carry, such as `md:`, `dark:`,
 * `hover:`, and `before:`.
 *
 * `MODIFIERS` lists the ones with a fixed name. `get_modifier` resolves those
 * and the ones that take an argument, such as `min-width(800px):`.
 *
 * @module
 */

/**
 * The kind of a modifier, which fixes its place in a class name:
 * `[media:][ancestor:][state...:][pseudo-element:]class`. A class takes any
 * number of states, in alphabetical order, and at most one of each other type.
 * A class that breaks this generates nothing.
 */
export type ModifierType = 'media' | 'ancestor' | 'state' | 'pseudo-element';

/** A `media` modifier's width bound, which orders its rules (`compare_media_modifiers`). */
export interface ModifierWidthBound {
	/** `min` includes `value` (`width >= value`), and `max` excludes it (`width < value`). */
	bound: 'min' | 'max';
	/** A CSS length, or a math function like `calc()`, as it renders in the media query. */
	value: string;
}

export interface ModifierDefinition {
	/** The prefix in a class name without its colon, arguments included (`md`, `nth-child(2n)`). */
	name: string;
	type: ModifierType;
	/**
	 * The CSS the modifier contributes: the media condition for `media`
	 * (`(width >= 48rem)`, `print`), the selector suffix for `state` and
	 * `pseudo-element` (`:hover`, `::before`), and the color scheme for
	 * `ancestor` (`dark`).
	 */
	css: string;
	/** The width bound of a breakpoint `media` modifier. */
	width?: ModifierWidthBound;
	/**
	 * Where a `state` modifier's rules are emitted, ascending, among rules that tie
	 * on color scheme, media query, and rank (`generate_classes_css`). A class with
	 * several states takes the highest.
	 *
	 * `visited`, the focus states, `hover`, `active`, and `target` ascend in that
	 * order, `disabled` and `enabled` come last, and the other states are at 0.
	 * Every `state` modifier sets it.
	 */
	order?: number;
}

/**
 * The `order` of `disabled` and `enabled`. It must stay above every interaction
 * state's, so that `disabled:opacity:50%` beats `hover:opacity:80%` on a hovered
 * disabled element. The other states that aren't interaction, such as `checked`,
 * `invalid`, and `odd`, stay at 0, so that hover, focus, and active styles still
 * show on them.
 */
const INTERACTIVITY_STATE_ORDER = 8;

const to_width_modifier = (
	name: string,
	bound: 'min' | 'max',
	value: string
): ModifierDefinition => ({
	name,
	type: 'media',
	css: to_width_condition(bound, value),
	width: { bound, value }
});

const to_width_condition = (bound: 'min' | 'max', value: string): string =>
	bound === 'min' ? `(width >= ${value})` : `(width < ${value})`;

/**
 * Every modifier with a fixed name. The ones that take an argument aren't here:
 * the breakpoints `min-width()` and `max-width()` (`parse_arbitrary_breakpoint`),
 * and `nth-child()`, `nth-last-child()`, `nth-of-type()`, and `nth-last-of-type()`
 * (`parse_parameterized_state`).
 */
export const MODIFIERS: Array<ModifierDefinition> = [
	// Media modifiers - viewport breakpoints (mobile-first)
	to_width_modifier('sm', 'min', '40rem'),
	to_width_modifier('md', 'min', '48rem'),
	to_width_modifier('lg', 'min', '64rem'),
	to_width_modifier('xl', 'min', '80rem'),
	to_width_modifier('2xl', 'min', '96rem'),

	// Max-width variants (for targeting below a breakpoint)
	to_width_modifier('max-sm', 'max', '40rem'),
	to_width_modifier('max-md', 'max', '48rem'),
	to_width_modifier('max-lg', 'max', '64rem'),
	to_width_modifier('max-xl', 'max', '80rem'),
	to_width_modifier('max-2xl', 'max', '96rem'),

	// Media modifiers - feature queries
	{ name: 'print', type: 'media', css: 'print' },
	{ name: 'motion-safe', type: 'media', css: '(prefers-reduced-motion: no-preference)' },
	{ name: 'motion-reduce', type: 'media', css: '(prefers-reduced-motion: reduce)' },
	{ name: 'contrast-more', type: 'media', css: '(prefers-contrast: more)' },
	{ name: 'contrast-less', type: 'media', css: '(prefers-contrast: less)' },
	{ name: 'portrait', type: 'media', css: '(orientation: portrait)' },
	{ name: 'landscape', type: 'media', css: '(orientation: landscape)' },
	{ name: 'forced-colors', type: 'media', css: '(forced-colors: active)' },

	// Ancestor modifiers - color scheme, set by the root class or followed
	// from the OS preference (see `render_color_scheme_rules`)
	{ name: 'dark', type: 'ancestor', css: 'dark' },
	{ name: 'light', type: 'ancestor', css: 'light' },
	// State modifiers - interaction (ordered for proper cascade: LVFHA)
	{ name: 'any-link', type: 'state', css: ':any-link', order: 0 },
	{ name: 'link', type: 'state', css: ':link', order: 0 },
	{ name: 'visited', type: 'state', css: ':visited', order: 1 },
	{ name: 'focus-within', type: 'state', css: ':focus-within', order: 2 },
	{ name: 'focus', type: 'state', css: ':focus', order: 3 },
	{ name: 'focus-visible', type: 'state', css: ':focus-visible', order: 4 },
	{ name: 'hover', type: 'state', css: ':hover', order: 5 },
	{ name: 'active', type: 'state', css: ':active', order: 6 },
	{ name: 'target', type: 'state', css: ':target', order: 7 },

	// State modifiers - form states
	{ name: 'autofill', type: 'state', css: ':autofill', order: 0 },
	{ name: 'blank', type: 'state', css: ':blank', order: 0 },
	{ name: 'disabled', type: 'state', css: ':disabled', order: INTERACTIVITY_STATE_ORDER },
	{ name: 'enabled', type: 'state', css: ':enabled', order: INTERACTIVITY_STATE_ORDER },
	{ name: 'checked', type: 'state', css: ':checked', order: 0 },
	{ name: 'indeterminate', type: 'state', css: ':indeterminate', order: 0 },
	{ name: 'default', type: 'state', css: ':default', order: 0 },
	{ name: 'required', type: 'state', css: ':required', order: 0 },
	{ name: 'optional', type: 'state', css: ':optional', order: 0 },
	{ name: 'valid', type: 'state', css: ':valid', order: 0 },
	{ name: 'invalid', type: 'state', css: ':invalid', order: 0 },
	{ name: 'user-valid', type: 'state', css: ':user-valid', order: 0 },
	{ name: 'user-invalid', type: 'state', css: ':user-invalid', order: 0 },
	{ name: 'in-range', type: 'state', css: ':in-range', order: 0 },
	{ name: 'out-of-range', type: 'state', css: ':out-of-range', order: 0 },
	{
		name: 'placeholder-shown',
		type: 'state',
		css: ':placeholder-shown',
		order: 0
	},
	{ name: 'read-only', type: 'state', css: ':read-only', order: 0 },
	{ name: 'read-write', type: 'state', css: ':read-write', order: 0 },

	// State modifiers - structural
	{ name: 'first', type: 'state', css: ':first-child', order: 0 },
	{ name: 'last', type: 'state', css: ':last-child', order: 0 },
	{ name: 'only', type: 'state', css: ':only-child', order: 0 },
	{ name: 'first-of-type', type: 'state', css: ':first-of-type', order: 0 },
	{ name: 'last-of-type', type: 'state', css: ':last-of-type', order: 0 },
	{ name: 'only-of-type', type: 'state', css: ':only-of-type', order: 0 },
	{ name: 'odd', type: 'state', css: ':nth-child(odd)', order: 0 },
	{ name: 'even', type: 'state', css: ':nth-child(even)', order: 0 },
	{ name: 'empty', type: 'state', css: ':empty', order: 0 },

	// State modifiers - UI states
	{ name: 'fullscreen', type: 'state', css: ':fullscreen', order: 0 },
	{ name: 'modal', type: 'state', css: ':modal', order: 0 },
	{ name: 'open', type: 'state', css: ':open', order: 0 },
	{ name: 'popover-open', type: 'state', css: ':popover-open', order: 0 },

	// State modifiers - media states
	{ name: 'paused', type: 'state', css: ':paused', order: 0 },
	{ name: 'playing', type: 'state', css: ':playing', order: 0 },

	// Pseudo-element modifiers - one whose name is also a CSS property goes in
	// `PSEUDO_ELEMENT_PROPERTY_NAMES` too (`css_class_resolution.ts`)
	{ name: 'before', type: 'pseudo-element', css: '::before' },
	{ name: 'after', type: 'pseudo-element', css: '::after' },
	{ name: 'cue', type: 'pseudo-element', css: '::cue' },
	{ name: 'first-letter', type: 'pseudo-element', css: '::first-letter' },
	{ name: 'first-line', type: 'pseudo-element', css: '::first-line' },
	{ name: 'placeholder', type: 'pseudo-element', css: '::placeholder' },
	{ name: 'selection', type: 'pseudo-element', css: '::selection' },
	{ name: 'marker', type: 'pseudo-element', css: '::marker' },
	{ name: 'file', type: 'pseudo-element', css: '::file-selector-button' },
	{ name: 'backdrop', type: 'pseudo-element', css: '::backdrop' }
];

// Generated lookup maps for efficient access

/** The `media` modifiers of `MODIFIERS` by name, so without the arbitrary breakpoints. */
export const MEDIA_MODIFIERS: Map<string, ModifierDefinition> = new Map();
export const ANCESTOR_MODIFIERS: Map<string, ModifierDefinition> = new Map();
/** The `state` modifiers of `MODIFIERS` by name, so without `nth-child()` and its kin. */
export const STATE_MODIFIERS: Map<string, ModifierDefinition> = new Map();
export const PSEUDO_ELEMENT_MODIFIERS: Map<string, ModifierDefinition> = new Map();
/** @internal */
export const ALL_MODIFIER_NAMES: Set<string> = new Set();

for (const m of MODIFIERS) {
	ALL_MODIFIER_NAMES.add(m.name);
	if (m.type === 'media') MEDIA_MODIFIERS.set(m.name, m);
	else if (m.type === 'ancestor') ANCESTOR_MODIFIERS.set(m.name, m);
	else if (m.type === 'state') STATE_MODIFIERS.set(m.name, m);
	else if (m.type === 'pseudo-element') PSEUDO_ELEMENT_MODIFIERS.set(m.name, m);
}

/**
 * The An+B argument the nth patterns take (`odd`, `even`, `2n+1`, `-n+3`, `+5`),
 * lowercase and without spaces. It renders verbatim into the selector, so this
 * must admit nothing that could end it.
 */
const AN_PLUS_B = String.raw`(odd|even|[+-]?\d*n(?:[+-]\d+)?|[+-]?\d+)`;

/** @internal */
export const NTH_CHILD_PATTERN = new RegExp(`^nth-child\\(${AN_PLUS_B}\\)$`);

/** @internal */
export const NTH_LAST_CHILD_PATTERN = new RegExp(`^nth-last-child\\(${AN_PLUS_B}\\)$`);

/** @internal */
export const NTH_OF_TYPE_PATTERN = new RegExp(`^nth-of-type\\(${AN_PLUS_B}\\)$`);

/** @internal */
export const NTH_LAST_OF_TYPE_PATTERN = new RegExp(`^nth-last-of-type\\(${AN_PLUS_B}\\)$`);

/**
 * The argument of a segment written `prefix(argument)`, nested parentheses
 * included. Null for a segment of any other shape, or when the argument is empty.
 *
 * @example
 * ```ts
 * extract_balanced_parens('min-width(calc(100vw - 20px))', 'min-width') // => 'calc(100vw - 20px)'
 * extract_balanced_parens('min-width(calc(100vw)', 'min-width') // => null, unbalanced
 * ```
 */
export const extract_balanced_parens = (segment: string, prefix: string): string | null => {
	const expected_start = prefix + '(';
	if (!segment.startsWith(expected_start)) return null;

	let depth = 1;
	const start = expected_start.length;

	for (let i = start; i < segment.length; i++) {
		const char = segment[i];
		if (char === '(') {
			depth++;
		} else if (char === ')') {
			depth--;
			if (depth === 0) {
				// Must be at end of string (no trailing characters)
				if (i !== segment.length - 1) return null;
				const content = segment.slice(start, i);
				// Return null for empty content
				return content || null;
			}
		}
	}

	// Unbalanced - never closed
	return null;
};

/** Class names can't hold spaces, so `~` stands for one, as in `format_css_value`. */
const decode_spaces = (value: string): string => value.replaceAll('~', ' ');

/**
 * The length units a breakpoint takes, lowercase only. `%` stays out: a percentage
 * isn't a length in a media query, and lightningcss fails the build on one.
 */
const BREAKPOINT_LENGTH_UNITS: ReadonlySet<string> = new Set(
	(
		'px cm mm q in pt pc em rem ex rex cap rcap ch rch ic ric lh rlh ' +
		'vw vh vi vb vmin vmax svw svh svi svb svmin svmax lvw lvh lvi lvb lvmin lvmax ' +
		'dvw dvh dvi dvb dvmin dvmax cqw cqh cqi cqb cqmin cqmax'
	).split(' ')
);

/**
 * A plain breakpoint length: `800px`, `50rem`, `1.5em`, `.5rem`, or a unitless `0`.
 * The unit is captured, and still has to be checked against `BREAKPOINT_LENGTH_UNITS`.
 */
const BREAKPOINT_LENGTH_MATCHER = /^(?:0|(?:\d+(?:\.\d+)?|\.\d+)([a-z]+))$/;

/**
 * The math functions a breakpoint may open with. `BREAKPOINT_TOKEN_MATCHER` repeats
 * the list, and `breakpoint_math_is_valid` gives each its arity and evaluation.
 */
const BREAKPOINT_FUNCTION_MATCHER = /^(?:calc|clamp|min|max)\(/;

/**
 * One token of a breakpoint math function: whitespace, a function opening, a
 * number with its sign and unit, or a symbol.
 */
const BREAKPOINT_TOKEN_MATCHER =
	/\s+|(calc|clamp|min|max)\(|([+-]?(?:\d+(?:\.\d+)?|\.\d+))([a-z]*)|[-+*/(),]/y;

/** `spaced` marks a token that follows whitespace. */
type BreakpointToken =
	| { kind: 'function'; name: string; spaced: boolean }
	| { kind: 'number'; value: number; unit: string; spaced: boolean }
	| { kind: 'symbol'; symbol: string; spaced: boolean };

/**
 * What a part of the math evaluates to. A number is always a constant, since
 * `var()` isn't admitted, so it carries its value for the division by zero check.
 */
type BreakpointMath = { type: 'number'; value: number } | { type: 'length' };

/** The tokens of `value`, or null when some text in it isn't a token. */
const tokenize_breakpoint_math = (value: string): Array<BreakpointToken> | null => {
	const tokens: Array<BreakpointToken> = [];
	let spaced = false;
	BREAKPOINT_TOKEN_MATCHER.lastIndex = 0;
	while (BREAKPOINT_TOKEN_MATCHER.lastIndex < value.length) {
		const match = BREAKPOINT_TOKEN_MATCHER.exec(value);
		if (!match) return null;
		const [text, name, number, unit] = match;
		if (/^\s/.test(text)) {
			spaced = true;
			continue;
		}
		if (name !== undefined) tokens.push({ kind: 'function', name, spaced });
		else if (number !== undefined) {
			tokens.push({ kind: 'number', value: Math.fround(Number(number)), unit: unit ?? '', spaced });
		} else tokens.push({ kind: 'symbol', symbol: text, spaced });
		spaced = false;
	}
	return tokens;
};

const is_symbol = (token: BreakpointToken | undefined, symbol: string): boolean =>
	token?.kind === 'symbol' && token.symbol === symbol;

/**
 * Whether `value` is one `calc()`, `clamp()`, `min()`, or `max()` that evaluates to
 * a length by the CSS math grammar. Spaces are required around a binary `+` or `-`.
 * Multiplying two lengths fails, and so does dividing by a length or by zero.
 *
 * The value renders verbatim, so the tokens admitted must not be able to end the
 * media query. The math is checked because lightningcss fails the build on a media
 * query where it's invalid. It evaluates in single precision, so a divisor that rounds
 * to zero there counts as zero here.
 */
const breakpoint_math_is_valid = (value: string): boolean => {
	if (!BREAKPOINT_FUNCTION_MATCHER.test(value)) return false;
	const tokens = tokenize_breakpoint_math(value);
	if (!tokens) return false;
	let i = 0;

	const parse_value = (): BreakpointMath | null => {
		const token = tokens[i++];
		if (!token) return null;
		if (token.kind === 'number') {
			if (!token.unit) return { type: 'number', value: token.value };
			return BREAKPOINT_LENGTH_UNITS.has(token.unit) ? { type: 'length' } : null;
		}
		if (token.kind === 'symbol') {
			if (token.symbol !== '(') return null;
			const node = parse_sum();
			return node && is_symbol(tokens[i++], ')') ? node : null;
		}
		const args: Array<BreakpointMath> = [];
		for (;;) {
			const node = parse_sum();
			if (!node) return null;
			args.push(node);
			const separator = tokens[i++];
			if (is_symbol(separator, ')')) break;
			if (!is_symbol(separator, ',')) return null;
		}
		const arity = token.name === 'calc' ? 1 : token.name === 'clamp' ? 3 : null;
		if (arity !== null && args.length !== arity) return null;
		if (!args.every((node) => node.type === args[0]!.type)) return null;
		if (args[0]!.type === 'length') return args[0]!;
		const values = args.map((node) => (node as { value: number }).value);
		const value =
			token.name === 'calc'
				? values[0]!
				: token.name === 'min'
					? Math.min(...values)
					: token.name === 'max'
						? Math.max(...values)
						: Math.max(values[0]!, Math.min(values[1]!, values[2]!));
		return { type: 'number', value: Math.fround(value) };
	};

	const parse_product = (): BreakpointMath | null => {
		let node = parse_value();
		while (node && (is_symbol(tokens[i], '*') || is_symbol(tokens[i], '/'))) {
			const divide = is_symbol(tokens[i++], '/');
			const right = parse_value();
			if (!right) return null;
			if (divide) {
				// a divisor must be a number, and one that folds to zero fails the math
				if (right.type !== 'number' || right.value === 0) return null;
				if (node.type === 'number') {
					node = { type: 'number', value: Math.fround(node.value / right.value) };
				}
			} else if (node.type === 'number' && right.type === 'number') {
				node = { type: 'number', value: Math.fround(node.value * right.value) };
			} else if (node.type === 'length' && right.type === 'length') {
				return null;
			} else {
				node = { type: 'length' };
			}
		}
		return node;
	};

	const parse_sum = (): BreakpointMath | null => {
		let node = parse_product();
		if (!node) return null;
		while (is_symbol(tokens[i], '+') || is_symbol(tokens[i], '-')) {
			if (!tokens[i]!.spaced || !tokens[i + 1]?.spaced) return null;
			const subtract = is_symbol(tokens[i++], '-');
			const right = parse_product();
			if (!right || right.type !== node.type) return null;
			if (node.type === 'number' && right.type === 'number') {
				node = {
					type: 'number',
					value: Math.fround(subtract ? node.value - right.value : node.value + right.value)
				};
			}
		}
		return node;
	};

	return parse_value()?.type === 'length' && i === tokens.length;
};

const is_valid_breakpoint_value = (value: string): boolean => {
	const decoded = decode_spaces(value);
	const length = BREAKPOINT_LENGTH_MATCHER.exec(decoded);
	if (length) return length[1] === undefined || BREAKPOINT_LENGTH_UNITS.has(length[1]);
	return breakpoint_math_is_valid(decoded);
};

/**
 * The width bound of a `min-width(...)` or `max-width(...)` segment, or null when it
 * isn't one or its argument isn't valid.
 *
 * The argument is an unsigned length, or a `calc()`, `clamp()`, `min()`, or `max()`
 * that evaluates to a length, with `~` for spaces. A length needs a lowercase unit,
 * except a `0` on its own. Other CSS isn't accepted, such as a percentage, `var()`,
 * `round()`, or an exponent (`1e3px`).
 *
 * @example
 * ```ts
 * parse_arbitrary_breakpoint('min-width(800px)') // => {bound: 'min', value: '800px'}
 * parse_arbitrary_breakpoint('max-width(calc(100vw~-~200px))') // => {bound: 'max', value: 'calc(100vw - 200px)'}
 * parse_arbitrary_breakpoint('min-width(800)') // => null, no unit
 * ```
 */
export const parse_arbitrary_breakpoint = (segment: string): ModifierWidthBound | null => {
	const min_value = extract_balanced_parens(segment, 'min-width');
	if (min_value !== null && is_valid_breakpoint_value(min_value)) {
		return { bound: 'min', value: decode_spaces(min_value) };
	}

	const max_value = extract_balanced_parens(segment, 'max-width');
	if (max_value !== null && is_valid_breakpoint_value(max_value)) {
		return { bound: 'max', value: decode_spaces(max_value) };
	}

	return null;
};

/**
 * A hint at the argument a modifier takes, for a segment that starts like one with an
 * argument (`min-width(`, `nth-child(`), or null for any other. It doesn't check the
 * argument, so ask only about a segment `get_modifier` returned null for.
 */
export const to_modifier_argument_hint = (segment: string): string | null => {
	if (/^(?:min|max)-width\(/.test(segment)) {
		return 'A breakpoint takes a length (`800px`, `50rem`) or a `calc()`, `clamp()`, `min()`, or `max()` of lengths, with `~` for spaces - CSS requires them around `+` and `-`';
	}
	if (/^nth-(?:last-)?(?:child|of-type)\(/.test(segment)) {
		return 'An nth modifier takes An+B: `odd`, `even`, `3`, `2n`, `2n+1`, or `-n+3`';
	}
	return null;
};

/**
 * The modifier for an `nth-child()`, `nth-last-child()`, `nth-of-type()`, or
 * `nth-last-of-type()` segment, or null when it isn't one or its argument isn't valid.
 * The argument is `odd`, `even`, or An+B without spaces (`3`, `2n+1`, `-n+3`).
 */
export const parse_parameterized_state = (
	segment: string
): { name: string; css: string; type: 'state'; order: number } | null => {
	const nth_child_match = NTH_CHILD_PATTERN.exec(segment);
	if (nth_child_match) {
		return {
			name: segment,
			css: `:nth-child(${nth_child_match[1]})`,
			type: 'state',
			order: 0
		};
	}

	const nth_last_child_match = NTH_LAST_CHILD_PATTERN.exec(segment);
	if (nth_last_child_match) {
		return {
			name: segment,
			css: `:nth-last-child(${nth_last_child_match[1]})`,
			type: 'state',
			order: 0
		};
	}

	const nth_of_type_match = NTH_OF_TYPE_PATTERN.exec(segment);
	if (nth_of_type_match) {
		return {
			name: segment,
			css: `:nth-of-type(${nth_of_type_match[1]})`,
			type: 'state',
			order: 0
		};
	}

	const nth_last_of_type_match = NTH_LAST_OF_TYPE_PATTERN.exec(segment);
	if (nth_last_of_type_match) {
		return {
			name: segment,
			css: `:nth-last-of-type(${nth_last_of_type_match[1]})`,
			type: 'state',
			order: 0
		};
	}

	return null;
};

/**
 * The modifier a class name segment stands for, given without its colon (`hover`,
 * `min-width(800px)`), or null when it isn't one or its argument isn't valid.
 * `is_arbitrary` is set on a modifier that takes an argument.
 */
export const get_modifier = (
	segment: string
): (ModifierDefinition & { is_arbitrary?: boolean }) | null => {
	// Check static modifiers first
	const media = MEDIA_MODIFIERS.get(segment);
	if (media) return media;

	const ancestor = ANCESTOR_MODIFIERS.get(segment);
	if (ancestor) return ancestor;

	const state = STATE_MODIFIERS.get(segment);
	if (state) return state;

	const pseudo = PSEUDO_ELEMENT_MODIFIERS.get(segment);
	if (pseudo) return pseudo;

	// Check arbitrary breakpoints
	const arbitrary = parse_arbitrary_breakpoint(segment);
	if (arbitrary) {
		return { ...to_width_modifier(segment, arbitrary.bound, arbitrary.value), is_arbitrary: true };
	}

	// Check parameterized state modifiers
	const parameterized = parse_parameterized_state(segment);
	if (parameterized) {
		return {
			...parameterized,
			is_arbitrary: true
		};
	}

	return null;
};

/**
 * The units a width can be ordered by, in px. `rem` and `em` count as 16px, the usual initial
 * font size. Media queries resolve them against that, not against the page's root font size.
 */
const WIDTH_UNIT_PX: ReadonlyMap<string, number> = new Map([
	['px', 1],
	['rem', 16],
	['em', 16],
	['in', 96],
	['cm', 96 / 2.54],
	['mm', 96 / 25.4],
	['q', 96 / 101.6],
	['pt', 96 / 72],
	['pc', 16]
]);

/** A width in px, for ordering, or null when it has none, as for `20vw` or `calc()`. */
const to_width_px = (value: string): number | null => {
	const match = BREAKPOINT_LENGTH_MATCHER.exec(value);
	if (!match) return null;
	const n = Number.parseFloat(value);
	if (n === 0) return 0;
	const unit_px = WIDTH_UNIT_PX.get(match[1]!);
	return unit_px === undefined ? null : n * unit_px;
};

/**
 * Sorts `media` modifiers in the order their rules are emitted, where the later rule
 * wins if two apply. Null, for no media modifier, is first. Then come `min` widths
 * ascending, `max` widths descending, and feature queries in `MODIFIERS` order.
 *
 * Lengths in `rem`, `em`, and the absolute units compare by size, and so does any `0`. Any
 * other width, such as `20vw` or `calc()`, sorts after those of its bound, by its text in code
 * units.
 */
export const compare_media_modifiers = (
	a: ModifierDefinition | null,
	b: ModifierDefinition | null
): number => {
	if (a === b) return 0;
	if (!a) return -1;
	if (!b) return 1;
	const rank_a = to_media_rank(a);
	const rank_b = to_media_rank(b);
	if (rank_a !== rank_b) return rank_a - rank_b;
	if (a.width && b.width) {
		const px_a = to_width_px(a.width.value);
		const px_b = to_width_px(b.width.value);
		if (px_a !== null && px_b !== null && px_a !== px_b) {
			return a.width.bound === 'min' ? px_a - px_b : px_b - px_a;
		}
		if (px_a === null && px_b !== null) return 1;
		if (px_b === null && px_a !== null) return -1;
		// not `localeCompare`, whose order depends on the machine's locale
		return a.width.value < b.width.value ? -1 : a.width.value > b.width.value ? 1 : 0;
	}
	return MEDIA_ORDER.get(a.name)! - MEDIA_ORDER.get(b.name)!;
};

const to_media_rank = (m: ModifierDefinition): number =>
	m.width ? (m.width.bound === 'min' ? 0 : 1) : 2;

const MEDIA_ORDER: Map<string, number> = new Map(
	MODIFIERS.filter((m) => m.type === 'media').map((m, i) => [m.name, i])
);

/** The names in `MODIFIERS`, sorted. */
export const get_all_modifier_names = (): Array<string> => {
	return Array.from(ALL_MODIFIER_NAMES).sort();
};
