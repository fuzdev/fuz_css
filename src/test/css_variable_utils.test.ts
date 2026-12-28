import { test, assert, describe } from 'vitest';

import { css_custom_property_name_is_contained } from '#lib/css_containment.ts';
import {
	extract_css_variables,
	extract_declared_css_variables,
	extract_required_css_variables,
	find_similar_variable_name,
	strip_css_comments
} from '#lib/css_variable_utils.ts';

describe('extract_css_variables', () => {
	test('returns empty set for empty string', () => {
		assert.deepEqual(extract_css_variables(''), new Set());
	});

	test('extracts single variable: var(--name)', () => {
		const result = extract_css_variables('color: var(--text_color);');
		assert.deepEqual(result, new Set(['text_color']));
	});

	test('extracts variable with fallback: var(--name, fallback)', () => {
		const result = extract_css_variables('color: var(--primary, blue);');
		assert.deepEqual(result, new Set(['primary']));
	});

	test('extracts nested var(): var(--a, var(--b))', () => {
		const result = extract_css_variables('background: var(--bg_1, var(--bg_2));');
		assert.deepEqual(result, new Set(['bg_1', 'bg_2']));
	});

	test('extracts multiple variables from same string', () => {
		const result = extract_css_variables('border: var(--border_width) solid var(--border_color);');
		assert.deepEqual(result, new Set(['border_width', 'border_color']));
	});

	test('returns empty set for no variables', () => {
		const result = extract_css_variables('padding: 1rem;');
		assert.deepEqual(result, new Set());
	});

	test('handles variable names with hyphens and numbers', () => {
		const result = extract_css_variables(
			'font-size: var(--font-size-md); margin: var(--spacing_2xl);'
		);
		assert.deepEqual(result, new Set(['font-size-md', 'spacing_2xl']));
	});

	test('handles malformed var( patterns', () => {
		// var( with no closing paren - still matches (regex doesn't require closing paren)
		assert.deepEqual(extract_css_variables('color: var(--incomplete'), new Set(['incomplete']));

		// var() with nothing inside - no match
		assert.deepEqual(extract_css_variables('color: var();'), new Set());

		// var(--) with empty name - no match (requires at least one char after --)
		assert.deepEqual(extract_css_variables('color: var(--);'), new Set());
	});

	test('deduplicates same variable appearing multiple times', () => {
		const result = extract_css_variables('color: var(--primary); background: var(--primary);');
		assert.deepEqual(result, new Set(['primary']));
		assert.strictEqual(result.size, 1);
	});

	test('lastIndex reset between calls (global regex safety)', () => {
		// First call
		const result1 = extract_css_variables('color: var(--a);');
		assert.deepEqual(result1, new Set(['a']));

		// Second call should still work correctly
		const result2 = extract_css_variables('color: var(--b);');
		assert.deepEqual(result2, new Set(['b']));

		// Third call with different input
		const result3 = extract_css_variables('margin: var(--c); padding: var(--d);');
		assert.deepEqual(result3, new Set(['c', 'd']));
	});

	test('handles complex nested fallbacks', () => {
		const result = extract_css_variables(
			'color: var(--primary, var(--secondary, var(--tertiary)));'
		);
		assert.deepEqual(result, new Set(['primary', 'secondary', 'tertiary']));
	});

	test('handles variables in multiline CSS', () => {
		const css = `
			.box {
				color: var(--text_color);
				background: var(--bg_color);
				border: 1px solid var(--border_color);
			}
		`;
		const result = extract_css_variables(css);
		assert.deepEqual(result, new Set(['text_color', 'bg_color', 'border_color']));
	});

	test('accepts variable names starting with a digit or a hyphen', () => {
		// any characters of an identifier can follow the two hyphens
		assert.deepEqual(extract_css_variables('color: var(--9);'), new Set(['9']));
		assert.deepEqual(extract_css_variables('color: var(---a);'), new Set(['-a']));
	});

	test('accepts variable names starting with underscore', () => {
		const result = extract_css_variables('color: var(--_private);');
		assert.deepEqual(result, new Set(['_private']));
	});

	test('matches the function name in any case, as CSS does, and keeps the case of the variable', () => {
		assert.deepEqual(extract_css_variables('color: VAR(--primary);'), new Set(['primary']));
		assert.deepEqual(extract_css_variables('color: Var(--Primary);'), new Set(['Primary']));
	});

	test.each([
		['var(/* c */ --a)', ['a']],
		['var( /* c */ /* ** / */\n--a)', ['a']],
		['var(/***/--a)', ['a']],
		['var(/* --a */)', []],
		['var(/* unterminated --a)', []]
	])('reads past comments before the name: %s', (css, expected) => {
		assert.deepEqual([...extract_css_variables(css)], expected);
	});

	test.each([
		['@container style(--a: 1) { p { top: 0 } }', ['a']],
		['@container card STYLE( --a ) { p { top: 0 } }', ['a']],
		['@container style(display: grid) { p { top: 0 } }', []]
	])('extracts the variable a style query names: %s', (css, expected) => {
		assert.deepEqual([...extract_css_variables(css)], expected);
	});

	test('handles whitespace inside var()', () => {
		// CSS allows whitespace: `var( --name )` is valid per spec
		assert.deepEqual(extract_css_variables('color: var( --spaced );'), new Set(['spaced']));
		assert.deepEqual(
			extract_css_variables('color: var(  --double_space );'),
			new Set(['double_space'])
		);
		assert.deepEqual(extract_css_variables('color: var(\t--tabbed );'), new Set(['tabbed']));
		assert.deepEqual(extract_css_variables('color: var(\n--newline );'), new Set(['newline']));
	});

	test('extracts variables inside calc()', () => {
		const result = extract_css_variables('width: calc(var(--base) * 2);');
		assert.deepEqual(result, new Set(['base']));
	});

	test('extracts variables inside other functions', () => {
		const result = extract_css_variables('color: hsl(var(--hue) var(--sat) var(--light));');
		assert.deepEqual(result, new Set(['hue', 'sat', 'light']));
	});

	test('extracts variables from component props (motivating use case)', () => {
		// This is why we use simple regex scanning instead of AST-based extraction:
		// variables in component props like <MdnLink size="var(--icon_size_xs)" />
		// aren't in style attributes but still reference theme variables
		const svelte_component = `<MdnLink size="var(--icon_size_xs)" color="var(--palette_a_5)" />`;
		const result = extract_css_variables(svelte_component);
		assert.deepEqual(result, new Set(['icon_size_xs', 'palette_a_5']));
	});

	test('extracts variables from JSX props', () => {
		const jsx_component = `<Icon size={styles.size || "var(--icon_size_md)"} />`;
		const result = extract_css_variables(jsx_component);
		assert.deepEqual(result, new Set(['icon_size_md']));
	});
});

describe('names', () => {
	const extractors: Array<[label: string, extract: (name: string) => Set<string>]> = [
		['extract_css_variables', (name) => extract_css_variables(`var(--${name})`)],
		['extract_css_variables, style()', (name) => extract_css_variables(`style(--${name}: 1)`)],
		['extract_required_css_variables', (name) => extract_required_css_variables(`var(--${name})`)],
		['extract_declared_css_variables', (name) => extract_declared_css_variables(`a{--${name}:1}`)]
	];

	test.each(extractors)('%s reads a non-ASCII name whole', (_label, extract) => {
		for (const name of ['Δx', 'aé', 'a_é_b-1', '色', '🪴', 'ſ']) {
			assert.deepEqual([...extract(name)], [name]);
		}
	});

	test.each(extractors)(
		'%s reads the names a variable can have, and no others',
		(_label, extract) => {
			const wrong: Array<string> = [];
			for (let code = 0; code <= 0xffff; code++) {
				const name = `a${String.fromCharCode(code)}b`;
				if (extract(name).has(name) !== css_custom_property_name_is_contained(name))
					wrong.push(name);
			}
			assert.deepEqual(wrong, []);
		}
	);
});

describe('whitespace', () => {
	test('a character that can be in a name is not whitespace around it', () => {
		assert.deepEqual([...extract_css_variables('var(\u00a0--a)')], []);
		assert.deepEqual([...extract_required_css_variables('var(--a\u00a0)')], ['a\u00a0']);
		assert.deepEqual([...extract_declared_css_variables('a{\n\t--a\r\f :1}')], ['a']);
		assert.deepEqual([...extract_css_variables('var(\r\n\t\f --a)')], ['a']);
	});

	test('a long run of non-ASCII spaces is read in linear time', () => {
		const css = `{--a${'\u00a0'.repeat(80_000)}`;
		const start = performance.now();
		assert.deepEqual([...extract_declared_css_variables(css)], []);
		// quadratic time takes several seconds
		assert.isBelow(performance.now() - start, 1000);
	});
});

describe('extract_required_css_variables', () => {
	test.each([
		['var(--a)', ['a']],
		['var( --a )', ['a']],
		['var(--a, 1px)', []],
		['var(--a , 1px)', []],
		['var(--a, var(--b))', ['b']],
		['var(--a, var(--b, var(--c)))', ['c']],
		['calc(var(--a) * var(--b, 2))', ['a']],
		['var(--a) var(--a, 1px)', ['a']],
		['VAR(--a)', ['a']],
		['@container style(--a: 1) { p { top: 0 } }', []],
		['1px solid red', []]
	])('%s', (css, expected) => {
		assert.deepEqual([...extract_required_css_variables(css)], expected);
	});
});

describe('extract_declared_css_variables', () => {
	test.each([
		['--a: 1px', ['a']],
		[':root { --a: 1px; --b_c: red; }', ['a', 'b_c']],
		['a{--tight:1}', ['tight']],
		['a { --spaced : 1; }', ['spaced']],
		['a{color:red;--after:1}', ['after']],
		['p{a{top:0}--after_nested:1px}', ['after_nested']],
		['a { color: var(--a); }', []],
		['@container style(--a: 1) { p { --b: 2 } }', ['b']],
		['@container style( --a: 1) { p { --b: 2 } }', ['b']],
		['@supports ( --a: 1 ) { p { --b: 2 } }', ['b']],
		['a { color: red;  --after_space: 1 }', ['after_space']],
		['@property --a { syntax: "*"; inherits: false; }', []]
	])('%s', (css, expected) => {
		assert.deepEqual([...extract_declared_css_variables(css)], expected);
	});
});

describe('strip_css_comments', () => {
	test.each([
		['a { color: red; }', 'a { color: red; }'],
		['a { /* x */ color: red; }', 'a {   color: red; }'],
		['a/**/b', 'a b'],
		['/* one */a/* two */', ' a '],
		['a { content: "/* kept */"; }', 'a { content: "/* kept */"; }'],
		["a { content: '\\'/* kept */'; }", "a { content: '\\'/* kept */'; }"],
		['a { color: red; /* unterminated', 'a { color: red;  '],
		['a { content: "x"; /* gone */ }', 'a { content: "x";   }'],
		['a { b: url("x)/* kept */"); }', 'a { b: url("x)/* kept */"); }'],
		['p { background: url(//x/*.png); /* gone */ }', 'p { background: url(//x/*.png);   }'],
		['p { background: URL( /a/*/b.png ) /* gone */; }', 'p { background: URL( /a/*/b.png )  ; }'],
		['p { background: url("/*") /* gone */; }', 'p { background: url("/*")  ; }'],
		['p { --curl: 1; a: curl(/* gone */); }', 'p { --curl: 1; a: curl( ); }'],
		['p { a: #url(/* gone */); }', 'p { a: #url( ); }']
	])('%s', (css, expected) => {
		assert.strictEqual(strip_css_comments(css), expected);
	});

	test('returns the same string when there is nothing to strip', () => {
		const css = 'a { margin: calc(1px / 2); }';
		assert.strictEqual(strip_css_comments(css), css);
	});
});

describe('find_similar_variable_name', () => {
	const NAMES = ['shade_lightness_00', 'hue_accent', 'text_color', 'brand_piedra', 'palette_a_50'];

	test.each([
		['shade_lightnes_00', 'shade_lightness_00'],
		['hue_acent', 'hue_accent'],
		['text_colour', 'text_color'],
		['brand_pedra', 'brand_piedra']
	])('suggests a near name for %s', (name, expected) => {
		assert.strictEqual(find_similar_variable_name(name, NAMES), expected);
	});

	test.each([['hue_q'], ['not_a_variable'], ['palette_b_60']])(
		'suggests nothing for a far name %s',
		(name) => {
			assert.isNull(find_similar_variable_name(name, NAMES));
		}
	);
});
