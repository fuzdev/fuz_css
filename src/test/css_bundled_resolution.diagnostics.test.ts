/**
 * Diagnostics tests for bundled CSS resolution.
 *
 * Tests typo detection for variables and unmatched element warnings.
 *
 * @module
 */

import { test, assert, describe } from 'vitest';

import { resolve_css } from '#lib/css_bundled_resolution.ts';
import { create_test_fixtures, empty_detection } from './css_bundled_resolution_fixtures.ts';

describe('resolve_css diagnostics', () => {
	describe('typo detection for variables', () => {
		test('emits warning for typo of known variable', () => {
			const { style_rule_index, variable_graph } = create_test_fixtures(``, [
				{ name: 'color_primary', base: 'blue' }
			]);

			const result = resolve_css({
				style_rule_index,
				variable_graph,
				detected_elements: new Set(),
				detected_classes: new Set(),
				// 'color_primry' is a typo of 'color_primary' (missing 'a')
				detected_css_variables: new Set(['color_primary', 'color_primry']),
				utility_variables_used: new Set()
			});

			assert.strictEqual(result.diagnostics.length, 1);
			assert.strictEqual(result.diagnostics[0]!.level, 'warning');
			assert.include(result.diagnostics[0]!.message, 'color_primry');
			// the subject is the bare name, as exclude_variables takes it
			assert.strictEqual(result.diagnostics[0]!.code, 'variable_misspelled');
			assert.strictEqual(result.diagnostics[0]!.identifier, 'color_primry');
			assert.include(result.diagnostics[0]!.message, 'did you mean');
			assert.include(result.diagnostics[0]!.message, 'color_primary');
			assert.include(result.diagnostics[0]!.suggestion!, 'color_primary');
		});

		test('emits warning for typo in transitive dep', () => {
			// Variable references a typo that's similar to another variable
			const { style_rule_index, variable_graph } = create_test_fixtures(``, [
				{ name: 'main_color', base: 'var(--main_colr)' }, // references typo
				{ name: 'main_colour', base: 'red' } // similar - will be suggested
			]);

			const result = resolve_css({
				style_rule_index,
				variable_graph,
				detected_elements: new Set(),
				detected_classes: new Set(),
				detected_css_variables: new Set(['main_color']),
				utility_variables_used: new Set()
			});

			assert.strictEqual(result.diagnostics.length, 1);
			assert.include(result.diagnostics[0]!.message, 'main_colr');
			// Should suggest the most similar variable (either main_color or main_colour)
			assert.include(result.diagnostics[0]!.message, 'did you mean');
		});

		test('handles multiple typos', () => {
			const { style_rule_index, variable_graph } = create_test_fixtures(``, [
				{ name: 'background_color', base: '#fff' },
				{ name: 'foreground_color', base: '#000' },
				{ name: 'border_radius', base: '4px' }
			]);

			const result = resolve_css({
				style_rule_index,
				variable_graph,
				detected_elements: new Set(),
				detected_classes: new Set(),
				// All typos of known variables
				detected_css_variables: new Set([
					'backgroud_color', // typo of background_color
					'forground_color', // typo of foreground_color
					'boarder_radius' // typo of border_radius
				]),
				utility_variables_used: new Set()
			});

			assert.strictEqual(result.diagnostics.length, 3);
			const messages = result.diagnostics.map((d) => d.message);
			assert.isTrue(messages.some((m) => m.includes('backgroud_color')));
			assert.isTrue(messages.some((m) => m.includes('forground_color')));
			assert.isTrue(messages.some((m) => m.includes('boarder_radius')));
		});

		test('no warning for user-defined variables (not similar to theme vars)', () => {
			const { style_rule_index, variable_graph } = create_test_fixtures(``, [
				{ name: 'color_primary', base: 'blue' },
				{ name: 'spacing_md', base: '16px' }
			]);

			const result = resolve_css({
				style_rule_index,
				variable_graph,
				detected_elements: new Set(),
				detected_classes: new Set(),
				// These are user-defined, not similar to any theme variable
				detected_css_variables: new Set(['fill', 'shadow', 'icon_size', 'my_custom_var']),
				utility_variables_used: new Set()
			});

			// No warnings because these don't look like typos
			assert.strictEqual(result.diagnostics.length, 0);
		});

		test.each([
			['the same rule', '.card { --space_mdd: 1px; padding: var(--space_mdd); }', []],
			['another rule', ':root { --space_mdd: 1px; }\n.card { padding: var(--space_mdd); }', []],
			[
				'a comment',
				'.card { /* a; --space_mdd: 1px; */ padding: var(--space_mdd); }',
				['space_mdd']
			],
			[
				'a rule that does not ship',
				'.other { --space_mdd: 1px; }\n.card { padding: var(--space_mdd); }',
				['space_mdd']
			]
		])('a near name declared in %s', (_label, css, expected) => {
			const result = resolve_css({
				...create_test_fixtures(css, [{ name: 'space_md', base: '16px' }]),
				...empty_detection(),
				detected_classes: new Set(['card'])
			});
			assert.deepEqual(
				result.diagnostics.map((d) => [d.code, d.identifier]),
				expected.map((name) => ['variable_misspelled', name])
			);
		});

		test('no diagnostics when all exist', () => {
			const { style_rule_index, variable_graph } = create_test_fixtures(``, [
				{ name: 'color', base: 'blue' },
				{ name: 'space', base: '16px' }
			]);

			const result = resolve_css({
				style_rule_index,
				variable_graph,
				detected_elements: new Set(),
				detected_classes: new Set(),
				detected_css_variables: new Set(['color', 'space']),
				utility_variables_used: new Set()
			});

			assert.strictEqual(result.diagnostics.length, 0);
		});
	});

	describe('explicit variables (@fuz-variables)', () => {
		test('emits error for explicit variable not in theme', () => {
			const { style_rule_index, variable_graph } = create_test_fixtures(``, [
				{ name: 'palette_a_50', base: 'blue' }
			]);

			const result = resolve_css({
				style_rule_index,
				variable_graph,
				detected_elements: new Set(),
				detected_classes: new Set(),
				detected_css_variables: new Set(),
				utility_variables_used: new Set(),
				explicit_variables: new Set(['nonexistent_var'])
			});

			assert.strictEqual(result.diagnostics.length, 1);
			assert.strictEqual(result.diagnostics[0]!.level, 'error');
			assert.include(result.diagnostics[0]!.message, '@fuz-variables');
			assert.strictEqual(result.diagnostics[0]!.code, 'variable_unknown');
			assert.strictEqual(result.diagnostics[0]!.identifier, 'nonexistent_var');
			assert.include(result.diagnostics[0]!.message, 'nonexistent_var');
			assert.include(result.diagnostics[0]!.message, 'No theme variable found');
			assert.include(result.diagnostics[0]!.suggestion!, 'Remove from @fuz-variables');
		});

		test('no error when explicit variable exists in theme', () => {
			const { style_rule_index, variable_graph } = create_test_fixtures(``, [
				{ name: 'palette_a_50', base: 'blue' },
				{ name: 'shade_40', base: '#ccc' }
			]);

			// Callers (generate_css) add explicit_variables to detected_css_variables
			const result = resolve_css({
				style_rule_index,
				variable_graph,
				detected_elements: new Set(),
				detected_classes: new Set(),
				detected_css_variables: new Set(['palette_a_50', 'shade_40']),
				utility_variables_used: new Set(),
				explicit_variables: new Set(['palette_a_50', 'shade_40'])
			});

			assert.strictEqual(result.diagnostics.length, 0);
			// Valid explicit variables should be resolved
			assert.isTrue(result.resolved_variables.has('palette_a_50'));
			assert.isTrue(result.resolved_variables.has('shade_40'));
		});

		test('suggests similar variable for typo', () => {
			const { style_rule_index, variable_graph } = create_test_fixtures(``, [
				{ name: 'shade_40', base: '#ccc' },
				{ name: 'shade_50', base: '#999' }
			]);

			const result = resolve_css({
				style_rule_index,
				variable_graph,
				detected_elements: new Set(),
				detected_classes: new Set(),
				detected_css_variables: new Set(),
				utility_variables_used: new Set(),
				explicit_variables: new Set(['shade_4']) // typo
			});

			assert.strictEqual(result.diagnostics.length, 1);
			assert.strictEqual(result.diagnostics[0]!.level, 'error');
			assert.include(result.diagnostics[0]!.message, 'shade_4');
			assert.include(result.diagnostics[0]!.message, 'did you mean');
			assert.include(result.diagnostics[0]!.suggestion!, 'Check spelling');
		});

		test('errors for multiple explicit variables with mix of valid and invalid', () => {
			const { style_rule_index, variable_graph } = create_test_fixtures(``, [
				{ name: 'palette_a_50', base: 'blue' },
				{ name: 'shade_40', base: '#ccc' }
			]);

			const result = resolve_css({
				style_rule_index,
				variable_graph,
				detected_elements: new Set(),
				detected_classes: new Set(),
				detected_css_variables: new Set(['palette_a_50', 'shade_40']),
				utility_variables_used: new Set(),
				explicit_variables: new Set(['palette_a_50', 'bad_var_1', 'shade_40', 'bad_var_2'])
			});

			// Only the 2 invalid variables produce errors
			assert.strictEqual(result.diagnostics.length, 2);
			assert.isTrue(result.diagnostics.every((d) => d.level === 'error'));
			const messages = result.diagnostics.map((d) => d.message);
			assert.isTrue(messages.some((m) => m.includes('bad_var_1')));
			assert.isTrue(messages.some((m) => m.includes('bad_var_2')));
			// Valid variables should still be resolved
			assert.isTrue(result.resolved_variables.has('palette_a_50'));
			assert.isTrue(result.resolved_variables.has('shade_40'));
		});

		test('explicit variable resolves transitive dependencies', () => {
			const { style_rule_index, variable_graph } = create_test_fixtures(``, [
				{ name: 'base_hue', base: '210' },
				{ name: 'derived_color', base: 'hsl(var(--base_hue) 50% 50%)' }
			]);

			const result = resolve_css({
				style_rule_index,
				variable_graph,
				detected_elements: new Set(),
				detected_classes: new Set(),
				detected_css_variables: new Set(['derived_color']),
				utility_variables_used: new Set(),
				explicit_variables: new Set(['derived_color'])
			});

			assert.strictEqual(result.diagnostics.length, 0);
			assert.isTrue(result.resolved_variables.has('derived_color'));
			assert.isTrue(result.resolved_variables.has('base_hue'));
		});

		test('exclude_variables suppresses explicit_variables error', () => {
			const { style_rule_index, variable_graph } = create_test_fixtures(``, [
				{ name: 'palette_a_50', base: 'blue' }
			]);

			const result = resolve_css({
				style_rule_index,
				variable_graph,
				detected_elements: new Set(),
				detected_classes: new Set(),
				detected_css_variables: new Set(),
				utility_variables_used: new Set(),
				explicit_variables: new Set(['nonexistent_var', 'also_missing']),
				exclude_variables: ['nonexistent_var']
			});

			// Only 'also_missing' errors - 'nonexistent_var' is suppressed by exclude_variables
			assert.strictEqual(result.diagnostics.length, 1);
			assert.strictEqual(result.diagnostics[0]!.level, 'error');
			assert.include(result.diagnostics[0]!.message, 'also_missing');
		});
	});

	describe('an element no rule targets', () => {
		test('is a no-op, detected or listed', () => {
			const { style_rule_index, variable_graph } = create_test_fixtures(
				`button { color: red; }`,
				[]
			);

			const result = resolve_css({
				...empty_detection(),
				style_rule_index,
				variable_graph,
				detected_elements: new Set(['button', 'dialog', 'buton']),
				additional_elements: ['dilog', 'my-widget']
			});

			assert.deepEqual(result.diagnostics, []);
			assert.deepEqual([...result.included_elements].sort(), [
				'buton',
				'button',
				'dialog',
				'dilog',
				'my-widget'
			]);
		});
	});

	describe('listed variables (additional_variables)', () => {
		const fixtures = () =>
			create_test_fixtures(``, [
				{ name: 'palette_a_50', base: 'blue' },
				{ name: 'shade_40', base: 'gray' }
			]);

		test('a near miss errors with the near name', () => {
			const result = resolve_css({
				...empty_detection(),
				...fixtures(),
				additional_variables: ['shade_4O']
			});

			assert.deepEqual(result.diagnostics, [
				{
					phase: 'generation',
					code: 'variable_unknown',
					level: 'error',
					message:
						'additional_variables: No theme variable found for "shade_4O" - did you mean "shade_40"?',
					suggestion: 'Check spelling. Similar variable: shade_40',
					identifier: 'shade_4O',
					locations: null
				}
			]);
		});

		test('a far miss errors, naming the option to remove it from', () => {
			const result = resolve_css({
				...empty_detection(),
				...fixtures(),
				additional_variables: ['my_brand']
			});

			assert.deepEqual(result.diagnostics, [
				{
					phase: 'generation',
					code: 'variable_unknown',
					level: 'error',
					message: 'additional_variables: No theme variable found for "my_brand"',
					suggestion: 'Variable does not exist in the theme. Remove it from additional_variables.',
					identifier: 'my_brand',
					locations: null
				}
			]);
		});

		test('a known or excluded name raises nothing', () => {
			const result = resolve_css({
				...empty_detection(),
				...fixtures(),
				additional_variables: ['palette_a_50', 'gone'],
				exclude_variables: ['gone']
			});

			assert.deepEqual(result.diagnostics, []);
			assert.isTrue(result.resolved_variables.has('palette_a_50'));
		});

		test('a name both hinted and listed is reported once', () => {
			const result = resolve_css({
				...empty_detection(),
				...fixtures(),
				detected_css_variables: new Set(['shade_4O']),
				explicit_variables: new Set(['shade_4O']),
				additional_variables: ['shade_4O']
			});

			assert.deepEqual(
				result.diagnostics.map((d) => [d.code, d.message]),
				[
					[
						'variable_unknown',
						'@fuz-variables: No theme variable found for "shade_4O" - did you mean "shade_40"?'
					]
				]
			);
		});
	});

	describe('exclude_variables footgun', () => {
		test('warns when an excluded variable is referenced by an included rule', () => {
			const { style_rule_index, variable_graph } = create_test_fixtures(
				`button { color: var(--brand); }`,
				[{ name: 'brand', base: 'blue' }]
			);

			const result = resolve_css({
				...empty_detection(),
				style_rule_index,
				variable_graph,
				detected_elements: new Set(['button']),
				exclude_variables: ['brand']
			});

			assert.strictEqual(result.diagnostics.length, 1);
			assert.strictEqual(result.diagnostics[0]!.level, 'warning');
			assert.strictEqual(
				result.diagnostics[0]!.message,
				'Variable "--brand" is referenced by included styles but excluded via exclude_variables, so something else must define it'
			);
			assert.strictEqual(result.diagnostics[0]!.code, 'variable_excluded_referenced');
			assert.strictEqual(result.diagnostics[0]!.identifier, 'brand');
			// and it's actually dropped from the output
			assert.isFalse(result.resolved_variables.has('brand'));
		});

		test('warns when an excluded variable is referenced directly in source', () => {
			const { style_rule_index, variable_graph } = create_test_fixtures(``, [
				{ name: 'brand', base: 'blue' }
			]);

			const result = resolve_css({
				...empty_detection(),
				style_rule_index,
				variable_graph,
				detected_css_variables: new Set(['brand']),
				exclude_variables: ['brand']
			});

			assert.strictEqual(result.diagnostics.length, 1);
			assert.include(result.diagnostics[0]!.message, 'brand');
		});

		test('an excluded dependency stays out and warns, along with what only it needs', () => {
			const { style_rule_index, variable_graph } = create_test_fixtures(
				`button { color: var(--text_color); }`,
				[
					{ name: 'text_color', base: 'var(--text_80)' },
					{ name: 'text_80', base: 'var(--hue_neutral)' },
					{ name: 'hue_neutral', base: '60' }
				]
			);

			const result = resolve_css({
				...empty_detection(),
				style_rule_index,
				variable_graph,
				detected_elements: new Set(['button']),
				exclude_variables: ['text_80']
			});

			assert.deepEqual([...result.resolved_variables], ['text_color']);
			assert.strictEqual(result.diagnostics.length, 1);
			assert.strictEqual(result.diagnostics[0]!.level, 'warning');
			assert.include(result.diagnostics[0]!.message, '--text_80');
			assert.include(result.diagnostics[0]!.message, 'required by included theme variables');
		});

		test('no warning when the excluded variable is unused', () => {
			const { style_rule_index, variable_graph } = create_test_fixtures(
				`button { color: var(--brand); }`,
				[
					{ name: 'brand', base: 'blue' },
					{ name: 'unused', base: 'red' }
				]
			);

			const result = resolve_css({
				...empty_detection(),
				style_rule_index,
				variable_graph,
				detected_elements: new Set(['button']),
				exclude_variables: ['unused']
			});

			assert.strictEqual(result.diagnostics.length, 0);
		});

		test('no warning when force-included via additional_variables then excluded', () => {
			const { style_rule_index, variable_graph } = create_test_fixtures(``, [
				{ name: 'brand', base: 'blue' }
			]);

			const result = resolve_css({
				...empty_detection(),
				style_rule_index,
				variable_graph,
				// force-included, not referenced by any shipped CSS - exclude is a clean override
				additional_variables: ['brand'],
				exclude_variables: ['brand']
			});

			assert.strictEqual(result.diagnostics.length, 0);
		});

		test('no warning when the excluded name is not a theme variable', () => {
			const { style_rule_index, variable_graph } = create_test_fixtures(``, [
				{ name: 'brand', base: 'blue' }
			]);

			const result = resolve_css({
				...empty_detection(),
				style_rule_index,
				variable_graph,
				// referenced in source but user-defined (not a known theme variable)
				detected_css_variables: new Set(['my_custom']),
				exclude_variables: ['my_custom']
			});

			assert.strictEqual(result.diagnostics.length, 0);
		});
	});

	describe('base stylesheet diagnostics', () => {
		test('forwards the errors the stylesheet parsed to, ahead of its own', () => {
			const { style_rule_index, variable_graph } = create_test_fixtures(
				`@layer reset, components;
				@import "x.css";
				button { color: red; }`,
				[]
			);

			const result = resolve_css({
				...empty_detection(),
				style_rule_index,
				variable_graph,
				detected_elements: new Set(['button']),
				explicit_variables: new Set(['nope'])
			});

			assert.deepEqual(
				result.diagnostics.map((d) => [d.level, d.code, d.identifier]),
				[
					['error', 'base_css_layer', '@layer reset, components'],
					['error', 'base_css_unsupported_at_rule', '@import "x.css"'],
					['error', 'variable_unknown', 'nope']
				]
			);
			// an error never removes CSS: all three ship as written
			assert.strictEqual(
				result.base_css,
				'@layer reset, components;\n\n@import "x.css";\n\nbutton { color: red; }'
			);
		});

		test('forwards them on every resolution of the same index', () => {
			const { style_rule_index, variable_graph } = create_test_fixtures(
				`@layer mine { button { color: red; } }`,
				[]
			);
			const options = {
				...empty_detection(),
				style_rule_index,
				variable_graph
			};

			assert.strictEqual(resolve_css(options).diagnostics.length, 1);
			assert.strictEqual(resolve_css(options).diagnostics.length, 1);
			assert.strictEqual(style_rule_index.diagnostics.length, 1);
		});
	});
});
