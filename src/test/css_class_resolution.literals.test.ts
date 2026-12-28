import { test, assert, describe } from 'vitest';

import { resolve_composes, type ResolveComposesOptions } from '#lib/css_class_resolution.ts';
import type { CssClassDefinition } from '#lib/css_class_definitions.ts';
import { css_class_interpreters } from '#lib/css_class_interpreters.ts';
import { generate_classes_css } from '#lib/css_class_generation.ts';
import { assert_resolved_declaration, assert_resolution_error } from './test_helpers.ts';

/**
 * Tests for CSS literal class handling in resolve_composes.
 *
 * CSS literals (e.g., "display:flex", "margin:0~auto") can be used in composes arrays
 * for simple unmodified property:value pairs, through the CSS-literal interpreter.
 * Modified literals are rejected.
 */
describe('resolve_composes with CSS literals', () => {
	const css_properties = new Set(['text-align', 'display', 'margin', 'padding', 'opacity']);

	// the options a top-level resolution of `test`'s `composes` starts with,
	// with the CSS-literal interpreter configured
	const composes_options = (
		class_definitions: Record<string, CssClassDefinition | undefined>,
		overrides: Partial<ResolveComposesOptions> = {}
	): ResolveComposesOptions => ({
		class_definitions,
		interpreters: css_class_interpreters,
		css_properties,
		class_name: 'test',
		resolution_stack: new Set(),
		visited: new Map(),
		...overrides
	});

	describe('unmodified literal resolution', () => {
		// Table-driven test cases: [composes, expectedDeclaration, description]
		const success_cases: Array<[Array<string>, string, string]> = [
			[['text-align:center'], 'text-align: center;', 'simple literal'],
			[['margin:0~auto'], 'margin: 0 auto;', 'literal with space encoding'],
			[['--card-bg:blue'], '--card-bg: blue;', 'custom property'],
			[
				['text-align:center', 'display:flex', 'margin:0~auto'],
				'text-align: center; display: flex; margin: 0 auto;',
				'multiple literals'
			]
		];

		test.each(success_cases)('resolves %j → "%s" (%s)', (composes, expectedDeclaration) => {
			const result = resolve_composes(composes, composes_options({}));
			assert.ok(result.ok);
			assert.strictEqual(result.declaration, expectedDeclaration);
		});
	});

	describe('mixed token classes and literals', () => {
		test('resolves mixed token classes and literals', () => {
			const definitions: Record<string, CssClassDefinition> = {
				p_lg: { declaration: 'padding: var(--space_lg);' }
			};
			const result = resolve_composes(['p_lg', 'text-align:center'], composes_options(definitions));

			assert_resolved_declaration(result, 'padding: var(--space_lg); text-align: center;');
		});

		test('resolves literal in nested composes resolution', () => {
			const definitions: Record<string, CssClassDefinition> = {
				base: { composes: ['text-align:center'] },
				card: { composes: ['base'], declaration: 'padding: 1rem;' }
			};
			const result = resolve_composes(['card'], composes_options(definitions));

			assert.ok(result.ok);
			assert.include(result.declaration, 'text-align: center;');
			assert.include(result.declaration, 'padding: 1rem;');
		});
	});

	describe('modified literal errors', () => {
		test('modified literal (hover:opacity:80%) errors', () => {
			const result = resolve_composes(['hover:opacity:80%'], composes_options({}));

			assert_resolution_error(result, 'cannot be used in composes array');
		});

		test('modified known class gives clear error', () => {
			const definitions: Record<string, CssClassDefinition> = {
				box: { declaration: 'display: flex; flex-direction: column;' }
			};
			const result = resolve_composes(
				['hover:box'],
				composes_options(definitions, { class_name: 'card' })
			);

			assert.ok(!result.ok);
			assert.include(result.error.message, 'cannot be used in composes array');
			assert.include(result.error.suggestion, 'directly in markup');
		});

		test('modified token class (md:p_lg) gives clear error', () => {
			const definitions: Record<string, CssClassDefinition> = {
				p_lg: { declaration: 'padding: var(--space_lg);' }
			};
			const result = resolve_composes(
				['md:p_lg'],
				composes_options(definitions, { class_name: 'responsive_card' })
			);

			assert.ok(!result.ok);
			assert.include(result.error.message, 'Modified class "md:p_lg"');
			assert.include(result.error.message, 'cannot be used in composes array');
		});
	});

	describe('an entry fails as the same class in markup does', () => {
		const definitions: Record<string, CssClassDefinition> = {
			box: { declaration: 'display: flex;' },
			p_lg: { declaration: 'padding: var(--space_lg);' }
		};

		test.each([
			['hover:bx', 'class_property_unknown', 'No utility class "bx" for "hover" to modify'],
			['hovr:box', 'class_property_unknown', 'Unknown CSS property "hovr"'],
			['md:hovr:box', 'class_property_unknown', 'Unknown CSS property "hovr"'],
			['xyz:box', 'class_property_unknown', 'Unknown CSS property "xyz"'],
			['hover:md:p_lg', 'class_modifier_order', 'Media modifier must come before state modifiers']
		])('%s', (name, code, message) => {
			const result = resolve_composes(
				[name],
				composes_options(definitions, { class_name: 'card' })
			);
			assert.ok(!result.ok);
			assert.strictEqual(result.error.code, code);
			assert.strictEqual(result.error.message, message);
			assert.strictEqual(result.error.identifier, 'card');

			const markup = generate_classes_css({
				class_names: [name],
				class_definitions: definitions,
				interpreters: css_class_interpreters,
				css_properties,
				explicit_classes: new Set([name])
			});
			assert.deepEqual(
				markup.diagnostics.map((d) => [d.code, d.message]),
				[[code, message]]
			);
		});
	});

	test('a literal with an uncontained value is an error', () => {
		const result = resolve_composes(['content:"x'], composes_options({}, { css_properties: null }));
		assert.ok(!result.ok);
		assert.strictEqual(result.error.code, 'class_value_uncontained');
		assert.strictEqual(result.error.level, 'error');
		assert.include(result.error.message, 'Uncontained CSS value');
	});

	describe('unknown class errors', () => {
		test('unknown class (not literal, not defined) errors', () => {
			const result = resolve_composes(['unknown_class'], composes_options({}));

			assert_resolution_error(result, 'Unknown class');
		});

		test('invalid CSS property with suggestion', () => {
			const result = resolve_composes(
				['disply:flex'],
				composes_options({}, { class_name: 'card' })
			);

			assert.ok(!result.ok);
			assert.include(result.error.message, 'Unknown CSS property');
			assert.include(result.error.suggestion, 'display');
		});
	});

	describe('deduplication', () => {
		test('deduplicates literal classes with warning', () => {
			const result = resolve_composes(
				['text-align:center', 'text-align:center'],
				composes_options({})
			);

			assert.ok(result.ok);
			assert.strictEqual(result.declaration, 'text-align: center;');
			assert.strictEqual(result.warnings?.length, 1);
			assert.strictEqual(
				result.warnings?.[0]?.message,
				'Class "text-align:center" is already included by an earlier entry'
			);
		});

		test('diamond dependency with literals deduplicated silently', () => {
			// Both b and c include text-align:center (diamond), reaching it via different paths
			const definitions: Record<string, CssClassDefinition> = {
				b: { composes: ['text-align:center'], declaration: 'padding: 10px;' },
				c: { composes: ['text-align:center'], declaration: 'margin: 10px;' },
				a: { composes: ['b', 'c'] }
			};
			const result = resolve_composes(['a'], composes_options(definitions));

			assert.ok(result.ok);
			assert.strictEqual(result.declaration, 'padding: 10px; text-align: center; margin: 10px;');
			// No warning for diamond dependencies
			assert.strictEqual(result.warnings, null);
		});
	});
});
