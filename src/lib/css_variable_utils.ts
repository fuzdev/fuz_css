/**
 * Finds the CSS variables that a string references or declares, and the known name
 * closest to a misspelled one.
 *
 * The `extract_` functions search text with a regex rather than parse it, so they work on
 * any source code. They also read what's in comments, which `strip_css_comments` removes
 * from CSS.
 *
 * This module imports no other one from the library, so any of them can import it.
 *
 * @internal
 *
 * @module
 */

import { levenshtein_distance } from '@fuzdev/fuz_util/string.ts';

/**
 * Matches a variable's name without the `--`, for use in a larger pattern. It's the rule of
 * `css_custom_property_name_is_contained`, so change them together, or a variable that the
 * `variables` option accepts won't ship. The range includes the halves of surrogate pairs, so
 * the patterns need no `u` flag. With `u` and `i` together, the `style(` in one would also
 * match `ſtyle(`.
 */
const NAME_PATTERN = String.raw`[\w\x80-\uffff-]+`;

/**
 * Matches a character of CSS whitespace, for use in a larger pattern. `\s` also matches
 * characters that `NAME_PATTERN` does, such as U+00A0, and that overlap takes quadratic time.
 */
const SPACE_PATTERN = String.raw`[ \t\n\r\f]`;

/**
 * Matches a `var(` or `style(` up to the end of the variable's name, which it captures without
 * the `--`. Whitespace and comments can come before the name.
 */
const CSS_VARIABLE_PATTERN = new RegExp(
	String.raw`(?:var|style)\((?:${SPACE_PATTERN}|\/\*[^*]*\*+(?:[^/*][^*]*\*+)*\/)*--(${NAME_PATTERN})`,
	'gi'
);

/**
 * The names a string references with `var()` or a `style()` query, without the `--`. The
 * references in a fallback count too.
 *
 * Any name that the `variables` option accepts is read whole. A `style()` query is read only
 * when the name comes first in it, so `style((--a) and (--b))` is missed.
 *
 * @example
 * ```ts
 * extract_css_variables('color: var(--bg_1, var(--bg_2));') // => Set(2) { 'bg_1', 'bg_2' }
 * ```
 */
export const extract_css_variables = (css: string): Set<string> => {
	const variables: Set<string> = new Set();
	for (const match of css.matchAll(CSS_VARIABLE_PATTERN)) {
		variables.add(match[1]!);
	}
	return variables;
};

/**
 * Matches a `var()` reference with no comments in it, and captures its name and the `,` or `)`
 * after the name. A `,` means the reference has a fallback.
 */
const CSS_VARIABLE_REFERENCE_PATTERN = new RegExp(
	String.raw`var\(${SPACE_PATTERN}*--(${NAME_PATTERN})${SPACE_PATTERN}*([,)])?`,
	'gi'
);

/**
 * The names a string references with no fallback, without the `--`. `var(--a, 1px)`
 * requires nothing, and `var(--a, var(--b))` requires `b`, whether or not `a` is defined.
 * The name a `style()` query asks about isn't required, because it can be undefined.
 *
 * @param css - with its comments removed (`strip_css_comments`)
 */
export const extract_required_css_variables = (css: string): Set<string> => {
	const variables: Set<string> = new Set();
	for (const match of css.matchAll(CSS_VARIABLE_REFERENCE_PATTERN)) {
		if (match[2] !== ',') variables.add(match[1]!);
	}
	return variables;
};

/**
 * The names a string needs that `is_known` doesn't know, without the `--`: each reference with
 * no fallback, except inside a fallback that never renders.
 *
 * @param css - with its comments and strings removed
 * @param has_value - whether a name always has a value, so that a fallback after it never renders
 */
export const extract_unknown_css_variables = (
	css: string,
	is_known: (name: string) => boolean,
	has_value: (name: string) => boolean
): Set<string> => {
	const unknown: Set<string> = new Set();
	let skipped_until = 0;
	for (const match of css.matchAll(CSS_VARIABLE_REFERENCE_PATTERN)) {
		if (match.index < skipped_until) continue;
		if (match[2] !== ',') {
			if (!is_known(match[1]!)) unknown.add(match[1]!);
		} else if (has_value(match[1]!)) {
			let depth = 1;
			skipped_until = match.index + match[0].length;
			while (depth > 0 && skipped_until < css.length) {
				if (css[skipped_until] === '(') depth++;
				else if (css[skipped_until] === ')') depth--;
				skipped_until++;
			}
		}
	}
	return unknown;
};

/**
 * Matches a `--name:` at the start of the text, or after a `{`, a `}`, or a `;`, and
 * captures the name. The `}` is for a declaration after a nested rule. A name
 * after a parenthesis is a query, as in `@container style(--a: 1)`, and doesn't match.
 */
const CSS_VARIABLE_DECLARATION_PATTERN = new RegExp(
	String.raw`(?:^|[{};])${SPACE_PATTERN}*--(${NAME_PATTERN})${SPACE_PATTERN}*:`,
	'g'
);

/**
 * The custom properties a CSS string declares, at any depth, without the `--`.
 *
 * @param css - with its comments removed (`strip_css_comments`)
 */
export const extract_declared_css_variables = (css: string): Set<string> => {
	const variables: Set<string> = new Set();
	for (const match of css.matchAll(CSS_VARIABLE_DECLARATION_PATTERN)) {
		variables.add(match[1]!);
	}
	return variables;
};

/**
 * Whether a `url(` starts at `index`, for a quoted or an unquoted url, and isn't the end of
 * a longer name (`myurl(`, `#url(`, `@url(`).
 */
const is_css_url_start = (css: string, index: number): boolean =>
	css.slice(index, index + 4).toLowerCase() === 'url(' &&
	(index === 0 || !/[-\w#@\u{80}-\u{10FFFF}]/u.test(css[index - 1]!));

/**
 * Replaces each comment in a CSS string with a space, which keeps the tokens on either side
 * apart. A `/*` inside a quoted string or an
 * unquoted `url()` isn't a comment, and stays.
 *
 * The result is for analysis, not for output, because the space can change what the CSS
 * means: `.a` and `.b` with only a comment between them become a descendant selector.
 */
export const strip_css_comments = (css: string): string => {
	if (!css.includes('/*')) return css;
	let result = '';
	let kept_from = 0;
	let quote: string | null = null;
	let i = 0;
	while (i < css.length) {
		const char = css[i]!;
		if (quote !== null) {
			if (char === '\\') {
				i++; // skip the escaped character
			} else if (char === quote) {
				quote = null;
			}
		} else if (char === '"' || char === "'") {
			quote = char;
		} else if ((char === 'u' || char === 'U') && is_css_url_start(css, i)) {
			// an unquoted url runs to its closing paren; a quoted one is a
			// string, which the next iteration reads as one
			let j = i + 4;
			while (css[j] === ' ' || css[j] === '\t' || css[j] === '\n') j++;
			if (css[j] !== '"' && css[j] !== "'") {
				const end = css.indexOf(')', j);
				i = end === -1 ? css.length : end + 1;
				continue;
			}
			i = j;
			continue;
		} else if (char === '/' && css[i + 1] === '*') {
			const end = css.indexOf('*/', i + 2);
			result += css.slice(kept_from, i) + ' ';
			i = end === -1 ? css.length : end + 2;
			kept_from = i;
			continue;
		}
		i++;
	}
	return result + css.slice(kept_from);
};

/**
 * How similar two strings are, from 0 to 1 for identical: 1 minus their Levenshtein
 * distance divided by the longer one's length.
 */
const string_similarity = (a: string, b: string): number => {
	const max_len = Math.max(a.length, b.length);
	if (max_len === 0) return 1;
	return 1 - levenshtein_distance(a, b) / max_len;
};

/**
 * The similarity that a suggested name must exceed. At 0.85, the two names can be one edit
 * apart when the longer one has at least 7 characters, and two edits apart from 14. A lower
 * bar would take more of an app's own variables for typos.
 */
const TYPO_SIMILARITY_THRESHOLD = 0.85;

/**
 * The one of `names` most similar to a misspelled name, or null when none is close enough
 * to suggest (`TYPO_SIMILARITY_THRESHOLD`). The first one wins a tie.
 */
export const find_similar_variable_name = (
	name: string,
	names: Iterable<string>
): string | null => {
	let best_match: string | null = null;
	let best_similarity = TYPO_SIMILARITY_THRESHOLD;

	for (const known of names) {
		const similarity = string_similarity(name, known);
		if (similarity > best_similarity) {
			best_similarity = similarity;
			best_match = known;
		}
	}

	return best_match;
};
