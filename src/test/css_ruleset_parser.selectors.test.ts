import { test, assert, describe } from 'vitest';

import { split_selector_list, find_compound_end } from '#lib/css_ruleset_parser.ts';

/**
 * Tests for selector parsing utilities: split_selector_list and find_compound_end.
 */
describe('split_selector_list', () => {
	// Table-driven test cases: [input, expected]
	const cases: Array<[string, Array<string>]> = [
		// Simple cases
		['.a, .b, .c', ['.a', '.b', '.c']],
		['.a', ['.a']],
		['', []],
		['   ', []],

		// Parentheses handling
		['.a:not(.b), .c', ['.a:not(.b)', '.c']],
		['.a:not(:is(.b, .c)), .d', ['.a:not(:is(.b, .c))', '.d']],

		// Attribute selector handling
		['.foo[data-x="a,b"], .bar', ['.foo[data-x="a,b"]', '.bar']],
		[".foo[data-x='a,b'], .bar", [".foo[data-x='a,b']", '.bar']],
		['.foo[data-x=value], .bar', ['.foo[data-x=value]', '.bar']],
		['.foo[data-x="a\\"b,c"], .bar', ['.foo[data-x="a\\"b,c"]', '.bar']],
		['.foo[data-x="a"]:not(.b), .bar', ['.foo[data-x="a"]:not(.b)', '.bar']],

		// Escapes
		['.a\\,b, .c', ['.a\\,b', '.c']],
		['.foo[data-x="\\\\"], .bar', ['.foo[data-x="\\\\"]', '.bar']],
		['.a\\"b, .c', ['.a\\"b', '.c']],

		// Comments
		["/* it's */ .a, .b", ["/* it's */ .a", '.b']],
		['.a /* , ( */, .b', ['.a /* , ( */', '.b']],
		['.a[x="/*"], .b', ['.a[x="/*"]', '.b']]
	];

	test.each(cases)('split_selector_list("%s") → %j', (input, expected) => {
		assert.deepEqual(split_selector_list(input), expected);
	});
});

describe('find_compound_end', () => {
	// Table-driven test cases: [selector, startPos, expected]
	const cases: Array<[string, number, number, string]> = [
		// Basic cases
		['.menuitem', 0, 9, 'simple class'],
		['.menuitem .content', 0, 9, 'descendant combinator'],
		['.menuitem.selected', 0, 18, 'compound selector'],
		['.chevron::before', 0, 8, 'pseudo-element'],
		['.selectable:hover', 0, 17, 'pseudo-class'],
		['.plain:not(:hover)', 0, 18, 'functional pseudo-class'],

		// Combinators
		['.foo + .bar', 0, 4, 'adjacent sibling'],
		['.foo ~ .bar', 0, 4, 'general sibling'],

		// Attribute selectors
		['.foo[type="button"]', 0, 19, 'attribute selector'],
		['.foo[data-x].bar', 0, 16, 'attribute with class after'],
		['.foo[data-x="]"]', 0, 16, 'attribute with ] in quoted value'],
		[".foo[data-x=']']", 0, 16, 'attribute with ] in single-quoted value'],
		['.foo[data-x="\\""]', 0, 17, 'attribute with escaped quote'],
		['.foo[data-x="\\\\"].bar', 0, 21, 'attribute with escaped backslash'],
		['.foo:not([x=")"]).bar', 0, 21, 'quoted ) inside a function'],
		['.foo:not(.a\\)).bar', 0, 18, 'escaped ) inside a function'],

		// Names
		['.w-1\\/2.a', 0, 9, 'escaped class'],
		['.\\32 xl.a', 0, 9, 'hex escape ending in a space'],
		['.a.é', 0, 4, 'non-ASCII class'],
		['.a\\:before.b', 0, 12, 'escaped colon before a CSS2 pseudo-element name'],
		['.foo:hover:before', 0, 10, 'state before a CSS2 pseudo-element'],
		['.foo:not(:hover).bar:before', 0, 20, 'class before a CSS2 pseudo-element'],

		// Misc
		['.foo123', 0, 7, 'class with numbers'],
		['.foo-bar-baz', 0, 12, 'class with hyphens'],
		['.foo#bar', 0, 8, 'ID selector after class'],
		['#bar.foo', 4, 8, 'class after ID selector'],
		['', 0, 0, 'empty selector'],
		['a:where(.foo) .b', 1, 13, 'a pseudo-class'],
		['.btn:hover:focus', 0, 16, 'multiple pseudo-classes'],
		['.chevron:before', 0, 8, 'CSS2 single-colon pseudo-element'],
		['.foo*', 0, 4, 'universal selector after class']
	];

	test.each(cases)('find_compound_end("%s", %d) → %d (%s)', (selector, startPos, expected) => {
		assert.strictEqual(find_compound_end(selector, startPos), expected);
	});
});
