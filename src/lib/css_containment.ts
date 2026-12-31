/**
 * Containment checks for text rendered verbatim into a stylesheet.
 *
 * A theme's values land in CSS as written, and a theme restored from storage or sent by
 * someone else is untrusted. Each value has to stay inside the declaration it's rendered
 * into, and inside the `<style>` element when the CSS is injected as HTML. A literal class's
 * value and custom property name render verbatim too, and go through the same checks.
 *
 * These aren't CSS validators: a contained value can still be one the browser discards.
 *
 * Each check takes `unknown` and fails anything that isn't a string, so unvalidated data can
 * be passed as it is.
 *
 * @module
 */

import type { StyleVariable } from './variable.ts';
import type { GenerationDiagnostic } from './diagnostics.ts';

/** The end tag that closes a `<style>` element from inside its text content. */
const STYLE_CLOSER_MATCHER = /<\/style/iu;

/**
 * A whole string, or an unquoted `url(` token.
 *
 * An unescaped newline ends a string early, so a string has none. CSS reads a url token's contents raw:
 * a quote there opens no string, and a malformed token swallows up to the first `)`. A `url(`
 * after a name character, `#`, or `@` ends a longer name (`#url`, `@url`) and opens a plain
 * bracket, which the bracket balance reads. One pass matches both, so the scan reads left to
 * right like the tokenizer.
 */
const INERT_MATCHER =
	/"(?:[^"\\\n\r\f]|\\[^])*"|'(?:[^'\\\n\r\f]|\\[^])*'|(?<![-\w#@\u{80}-\u{10FFFF}])url\((?![ \t\n\r\f]*["'])[ \t\n\r\f]*([^)]*)(\)?)/giu;

/**
 * What a well-formed unquoted url holds past its leading whitespace: printable characters
 * other than a quote, parenthesis, or backslash, with whitespace only before the `)`.
 */
const URL_CONTENTS_MATCHER = /^[!#-&*-[\]-~\u{80}-\u{10FFFF}]*[ \t\n\r\f]*$/u;

/**
 * Replaces each string and unquoted `url()` in a declaration value with an empty string, for
 * a search of the value that their contents would mislead.
 *
 * @internal
 */
export const strip_css_strings = (value: string): string => value.replace(INERT_MATCHER, '""');

/** Outside strings: a block, `!important`, a comment, or a stray quote or escape. */
const ESCAPING_MATCHER = /[{}!"'\\]|\/\*/u;

const INNERMOST_BRACKETS_MATCHER = /\([^()[\]]*\)|\[[^()[\]]*\]/gu;

/**
 * Checks that a declaration value can't end its own declaration or rule. Quotes and brackets
 * have to balance, and a semicolon has to be inside one or the other.
 *
 * It's stricter than CSS, to stay simple. A comment, a backslash, a `!`, or a brace fails
 * outside a string or an unquoted `url()`. An unquoted `url()` fails with a quote, a
 * parenthesis, a backslash, or inner whitespace, so quote a URL that has one. `</style` fails
 * even inside a string. A blank value passes.
 */
export const css_value_is_contained = (value: unknown): boolean => {
	if (typeof value !== 'string' || STYLE_CLOSER_MATCHER.test(value)) return false;
	// strings and well-formed url tokens are inert, so drop them before reading
	// the structure; what survives of either - an unclosed quote - fails next
	let malformed_url = false;
	let rest = value.replace(INERT_MATCHER, (_match, url_contents?: string, url_close?: string) => {
		if (url_contents !== undefined && (!url_close || !URL_CONTENTS_MATCHER.test(url_contents))) {
			malformed_url = true;
		}
		return '';
	});
	if (malformed_url || ESCAPING_MATCHER.test(rest)) return false;
	// collapse balanced brackets from the innermost out, their semicolons with
	// them - inside brackets a semicolon belongs to the block, e.g. a data URL
	let collapsed = rest;
	do {
		rest = collapsed;
		collapsed = rest.replace(INNERMOST_BRACKETS_MATCHER, '');
	} while (collapsed !== rest);
	// what's left is top-level: an unbalanced bracket or a semicolon escapes
	return !/[()[\];]/u.test(rest);
};

/**
 * Checks that text can sit inside a CSS comment without closing it, or closing the `<style>`
 * element around it.
 */
export const css_comment_is_contained = (text: unknown): boolean =>
	typeof text === 'string' && !text.includes('*/') && !STYLE_CLOSER_MATCHER.test(text);

/**
 * Checks that a custom property name is a plain identifier - word
 * characters, hyphens, and non-ASCII (`--aé`, `--Δx`) - so it can't smuggle
 * a value or a second declaration in with it. References are found by the same rule
 * (`NAME_PATTERN` in `css_variable_utils.ts`), so change them together.
 *
 * @param name - the name without its `--` prefix
 */
export const css_custom_property_name_is_contained = (name: unknown): boolean =>
	typeof name === 'string' && /^[\w\u{80}-\u{10FFFF}-]+$/u.test(name);

/**
 * The part of a style variable a stylesheet can hold: its slots with a contained value that
 * isn't blank. That's `null` when no slot is left or the name isn't a plain identifier.
 *
 * @param v - the variable, possibly untyped data
 * @returns `v` itself when nothing is left out, otherwise a copy without its `summary`, or `null`
 * @mutates diagnostics - gets a `variable_value_uncontained` error for each slot or name left out
 */
export const contain_variable = (
	v: StyleVariable,
	diagnostics?: Array<GenerationDiagnostic>
): StyleVariable | null => {
	// untyped data can carry a null entry or one with no name, which reports as ''
	const given: unknown = v?.name;
	const name = typeof given === 'string' ? given : '';
	const report = (detail: string, left_out: string, suggestion: string): void => {
		diagnostics?.push({
			phase: 'generation',
			code: 'variable_value_uncontained',
			level: 'error',
			message: `Theme variable "${name}" ${detail}, so ${left_out} is left out of the generated CSS`,
			suggestion,
			identifier: name,
			locations: null
		});
	};
	const contained_slot = (slot: 'base' | 'dark', value: unknown): string | undefined => {
		if (value === undefined) return undefined;
		if (!css_value_is_contained(value)) {
			report(
				`has a ${slot} value that can't be contained in a declaration`,
				'that value',
				'A value must stay inside its declaration - quote a URL that needs braces, quotes, or semicolons.'
			);
		} else if (!(value as string).trim()) {
			report(`has a blank ${slot} value`, 'that value', 'Give it a value, or remove it.');
		} else {
			return value as string;
		}
		return undefined;
	};
	if (!css_custom_property_name_is_contained(given)) {
		report(
			'has a name that is not a plain identifier',
			'it',
			'Use only letters, digits, underscores, and hyphens in the name, without the leading --.'
		);
		return null;
	}
	const base = contained_slot('base', v.base);
	const dark = contained_slot('dark', v.dark);
	if (base === undefined && dark === undefined) return null;
	if (base === v.base && dark === v.dark) return v;
	return {
		name: v.name,
		...(base !== undefined && { base }),
		...(dark !== undefined && { dark })
	};
};
