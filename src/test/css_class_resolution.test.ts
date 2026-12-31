import { test, assert, describe } from 'vitest';

import {
	resolve_composes,
	resolve_class_definition,
	type CssClassResolutionContext,
	type ResolveComposesOptions
} from '#lib/css_class_resolution.ts';
import type { CssClassDefinition } from '#lib/css_class_definitions.ts';
import { css_class_interpreters } from '#lib/css_class_interpreters.ts';
import {
	assert_resolved_declaration,
	assert_resolution_error,
	count_css_occurrences
} from './test_helpers.ts';

/**
 * Common definitions used across multiple tests.
 */
const BASE_DEFS: Record<string, CssClassDefinition> = {
	p_lg: { declaration: 'padding: var(--space_lg);' },
	m_md: { declaration: 'margin: var(--space_md);' },
	rounded: { declaration: 'border-radius: var(--border_radius_md);' },
	shadow_md: { declaration: 'box-shadow: var(--shadow_md);' },
	gap_sm: { declaration: 'gap: var(--space_sm);' }
};

const resolution_context = (
	class_definitions: Record<string, CssClassDefinition | undefined>
): CssClassResolutionContext => ({
	class_definitions,
	interpreters: css_class_interpreters,
	css_properties: null
});

// the options a top-level resolution of `test_class`'s `composes` starts with
const composes_options = (
	class_definitions: Record<string, CssClassDefinition | undefined>,
	overrides: Partial<ResolveComposesOptions> = {}
): ResolveComposesOptions => ({
	...resolution_context(class_definitions),
	class_name: 'test_class',
	resolution_stack: new Set(),
	visited: new Map(),
	...overrides
});

describe('resolve_composes', () => {
	describe('simple token class references', () => {
		test('resolves a single token class', () => {
			const result = resolve_composes(['p_lg'], composes_options(BASE_DEFS));
			assert_resolved_declaration(result, 'padding: var(--space_lg);');
			assert.isTrue(result.ok);
			assert.strictEqual(result.warnings, null);
		});

		test('resolves multiple token classes', () => {
			const result = resolve_composes(['p_lg', 'm_md', 'gap_sm'], composes_options(BASE_DEFS));
			assert_resolved_declaration(
				result,
				'padding: var(--space_lg); margin: var(--space_md); gap: var(--space_sm);'
			);
		});
	});

	describe('composite class references', () => {
		test('resolves a composite with declaration', () => {
			const definitions: Record<string, CssClassDefinition> = {
				box: { declaration: 'display: flex; flex-direction: column;' }
			};
			const result = resolve_composes(['box'], composes_options(definitions));
			assert_resolved_declaration(result, 'display: flex; flex-direction: column;');
		});
	});

	describe('nested composes resolution', () => {
		test('resolves nested composes', () => {
			const definitions: Record<string, CssClassDefinition> = {
				...BASE_DEFS,
				panel_base: { composes: ['p_lg', 'rounded'] }
			};
			const result = resolve_composes(['panel_base'], composes_options(definitions));
			assert_resolved_declaration(
				result,
				'padding: var(--space_lg); border-radius: var(--border_radius_md);'
			);
		});

		test('resolves deeply nested composes', () => {
			const definitions: Record<string, CssClassDefinition> = {
				...BASE_DEFS,
				panel_base: { composes: ['p_lg', 'rounded'] },
				panel: { composes: ['panel_base', 'shadow_md'] }
			};
			const result = resolve_composes(['panel'], composes_options(definitions));
			assert_resolved_declaration(
				result,
				'padding: var(--space_lg); border-radius: var(--border_radius_md); box-shadow: var(--shadow_md);'
			);
		});
	});

	describe('composes + declaration combination', () => {
		test('resolves composes with additional declaration', () => {
			const definitions: Record<string, CssClassDefinition> = {
				...BASE_DEFS,
				card: { composes: ['p_lg', 'rounded'], declaration: '--card-bg: var(--shade_10);' }
			};
			const result = resolve_composes(['card'], composes_options(definitions));
			assert_resolved_declaration(
				result,
				'padding: var(--space_lg); border-radius: var(--border_radius_md); --card-bg: var(--shade_10);'
			);
		});
	});

	describe('cycle detection', () => {
		// Table-driven cycle detection tests
		const cycle_cases: Array<[string, Record<string, CssClassDefinition>, string, string]> = [
			[
				'direct cycle (a → b → a)',
				{ a: { composes: ['b'] }, b: { composes: ['a'] } },
				'a → b → a',
				'detects direct cycle'
			],
			[
				'self-reference',
				{ self_ref: { composes: ['self_ref'] } },
				'Circular reference detected',
				'detects self-reference'
			],
			[
				'longer cycle (a → b → c → a)',
				{ a: { composes: ['b'] }, b: { composes: ['c'] }, c: { composes: ['a'] } },
				'a → b → c → a',
				'detects longer cycle'
			]
		];

		test.each(cycle_cases)('%s', (_name, definitions, expectedMessage) => {
			const firstClass = Object.keys(definitions)[0]!;
			const result = resolve_composes([firstClass], composes_options(definitions));

			assert.isFalse(result.ok);
			assert.strictEqual(result.error.level, 'error');
			assert.include(result.error.message, 'Circular reference detected');
			assert.include(result.error.message, expectedMessage);
		});
	});

	describe('unknown class in composes error', () => {
		test('returns error for unknown class', () => {
			const result = resolve_composes(['p_lg', 'unknown_class'], composes_options(BASE_DEFS));

			assert.isFalse(result.ok);
			assert.strictEqual(result.error.level, 'error');
			assert.include(result.error.message, 'Unknown class "unknown_class" in composes array');
			assert.strictEqual(result.error.identifier, 'test_class');
		});

		test('returns error for unknown nested composes', () => {
			const definitions: Record<string, CssClassDefinition> = {
				wrapper: { composes: ['nonexistent'] }
			};
			const result = resolve_composes(['wrapper'], composes_options(definitions));

			assert_resolution_error(result, 'Unknown class "nonexistent" in composes array');
		});
	});

	describe('ruleset class in composes error', () => {
		test('returns error for ruleset class', () => {
			const definitions: Record<string, CssClassDefinition> = {
				clickable: {
					ruleset: `.clickable { cursor: pointer; }
.clickable:hover { opacity: 0.8; }`
				}
			};
			const result = resolve_composes(['clickable'], composes_options(definitions));

			assert.isFalse(result.ok);
			assert.strictEqual(result.error.level, 'error');
			assert.include(
				result.error.message,
				'Cannot reference ruleset class "clickable" in composes array'
			);
			assert.include(result.error.suggestion, 'multiple selectors');
		});
	});

	test('an entry with an empty ruleset is refused as any ruleset is', () => {
		const definitions: Record<string, CssClassDefinition> = {
			blank: { ruleset: '' },
			p_lg: BASE_DEFS.p_lg!
		};
		const result = resolve_composes(['p_lg', 'blank'], composes_options(definitions));
		assert.ok(!result.ok);
		assert.strictEqual(result.error.code, 'class_composes_ruleset');
	});

	test.each(['constructor', 'toString', '__proto__'])(
		'an entry named like a member of Object.prototype is unknown: %s',
		(name) => {
			const result = resolve_composes([name], composes_options(BASE_DEFS));
			assert.ok(!result.ok);
			assert.strictEqual(result.error.code, 'class_composes_unknown');
		}
	);

	describe('empty composes array', () => {
		test('handles empty composes array', () => {
			const result = resolve_composes([], composes_options({}));

			assert.isTrue(result.ok);
			assert.strictEqual(result.declaration, '');
			assert.strictEqual(result.warnings, null);
		});
	});

	describe('composes-only definition', () => {
		test('resolves composes-only definition', () => {
			const definitions: Record<string, CssClassDefinition> = {
				...BASE_DEFS,
				flex_center: { composes: ['p_lg'] }
			};
			const result = resolve_composes(['flex_center'], composes_options(definitions));
			assert_resolved_declaration(result, 'padding: var(--space_lg);');
		});
	});

	describe('diamond-shaped dependencies', () => {
		test('deduplicates diamond dependency silently', () => {
			// A → B, A → C, B → D, C → D (D reached twice via different paths)
			const definitions: Record<string, CssClassDefinition> = {
				d: { declaration: 'color: red;' },
				b: { composes: ['d'], declaration: 'padding: 10px;' },
				c: { composes: ['d'], declaration: 'margin: 10px;' },
				a: { composes: ['b', 'c'] }
			};
			const result = resolve_composes(['a'], composes_options(definitions));

			assert.isTrue(result.ok);
			assert.strictEqual(result.declaration, 'padding: 10px; color: red; margin: 10px;');
			assert.strictEqual(result.warnings, null);
		});

		test('deduplicates deeper diamond silently', () => {
			const definitions: Record<string, CssClassDefinition> = {
				e: { declaration: 'font-size: 16px;' },
				d: { composes: ['e'], declaration: 'color: blue;' },
				f: { composes: ['e'], declaration: 'color: green;' },
				c: { composes: ['d', 'f'] }
			};
			const result = resolve_composes(['c'], composes_options(definitions));

			assert.isTrue(result.ok);
			assert.strictEqual(result.declaration, 'color: blue; font-size: 16px; color: green;');
			assert.strictEqual(result.warnings, null);
		});

		test('a class reached twice has its declarations where the last one puts them', () => {
			const definitions: Record<string, CssClassDefinition> = {
				p_a: { declaration: 'padding: 1px;' },
				p_c: { declaration: 'padding: 9px;' },
				p_b: { composes: ['p_c', 'p_a'] }
			};
			for (const composes of [
				['p_a', 'p_b'],
				['p_b', 'p_c', 'p_a']
			]) {
				const result = resolve_composes(composes, composes_options(definitions));
				assert_resolved_declaration(result, 'padding: 9px; padding: 1px;');
			}
		});

		test('warns on a class an earlier entry composes', () => {
			// b composes d, so listing d after b repeats it
			const definitions: Record<string, CssClassDefinition> = {
				d: { declaration: 'color: red;' },
				b: { composes: ['d'], declaration: 'padding: 10px;' },
				a: { composes: ['b', 'd'] }
			};
			const result = resolve_composes(['a'], composes_options(definitions));

			assert.isTrue(result.ok);
			assert.strictEqual(result.declaration, 'padding: 10px; color: red;');
			assert.strictEqual(result.warnings?.length, 1);
			assert.strictEqual(
				result.warnings?.[0]?.message,
				'Class "d" is already included by an earlier entry'
			);
			assert.strictEqual(
				result.warnings?.[0]?.suggestion,
				'Remove it, unless it is repeated so its declarations come last'
			);
		});

		test('warns on each repeated class', () => {
			const definitions: Record<string, CssClassDefinition> = {
				d: { declaration: 'color: red;' },
				b: { composes: ['d'], declaration: 'padding: 10px;' },
				a: { composes: ['b', 'd', 'b'] }
			};
			const result = resolve_composes(['a'], composes_options(definitions));

			assert.isTrue(result.ok);
			assert.strictEqual(result.declaration, 'color: red; padding: 10px;');
			assert.strictEqual(result.warnings?.length, 2);
			assert.strictEqual(
				result.warnings?.[0]?.message,
				'Class "d" is already included by an earlier entry'
			);
			assert.strictEqual(
				result.warnings?.[1]?.message,
				'Class "b" is already included by an earlier entry'
			);
		});

		test('warns on explicit duplicate in composes array', () => {
			const definitions: Record<string, CssClassDefinition> = {
				p_lg: { declaration: 'padding: var(--space_lg);' },
				dup: { composes: ['p_lg', 'p_lg'] }
			};
			const result = resolve_composes(['dup'], composes_options(definitions));

			assert.isTrue(result.ok);
			assert.strictEqual(result.declaration, 'padding: var(--space_lg);');
			assert.strictEqual(result.warnings?.length, 1);
			assert.strictEqual(
				result.warnings?.[0]?.message,
				'Class "p_lg" is already included by an earlier entry'
			);
		});

		test('warns on explicit class after diamond deps include it', () => {
			const definitions: Record<string, CssClassDefinition> = {
				d: { declaration: 'color: red;' },
				b: { composes: ['d'], declaration: 'padding: 10px;' },
				c: { composes: ['d'], declaration: 'margin: 10px;' },
				a: { composes: ['b', 'c', 'd'] }
			};
			const result = resolve_composes(['a'], composes_options(definitions));

			assert.isTrue(result.ok);
			assert.strictEqual(result.declaration, 'padding: 10px; margin: 10px; color: red;');
			assert.strictEqual(result.warnings?.length, 1);
			assert.strictEqual(
				result.warnings?.[0]?.message,
				'Class "d" is already included by an earlier entry'
			);
		});
	});

	describe('empty nested composes array', () => {
		test('handles class with empty composes array', () => {
			const definitions: Record<string, CssClassDefinition> = {
				empty_classes: { composes: [] }
			};
			const result = resolve_composes(['empty_classes'], composes_options(definitions));

			assert.isTrue(result.ok);
			assert.strictEqual(result.declaration, '');
		});

		test('handles class with empty composes array and declaration', () => {
			const definitions: Record<string, CssClassDefinition> = {
				with_decl: { composes: [], declaration: 'color: blue;' }
			};
			const result = resolve_composes(['with_decl'], composes_options(definitions));
			assert_resolved_declaration(result, 'color: blue;');
		});
	});

	describe('multi-level nested composes with declarations', () => {
		test('resolves nested composes with declarations at each level', () => {
			const definitions: Record<string, CssClassDefinition> = {
				c: { declaration: 'color: red;' },
				b: { composes: ['c'], declaration: 'padding: 10px;' },
				a: { composes: ['b'], declaration: 'margin: 20px;' }
			};
			const result = resolve_composes(['a'], composes_options(definitions));
			assert_resolved_declaration(result, 'color: red; padding: 10px; margin: 20px;');
		});
	});

	describe('duplicate properties via composition', () => {
		test('keeps duplicate properties for CSS cascade', () => {
			const definitions: Record<string, CssClassDefinition> = {
				base_padding: { declaration: 'padding: 10px;' },
				override_padding: { composes: ['base_padding'], declaration: 'padding: 20px;' }
			};
			const result = resolve_composes(['override_padding'], composes_options(definitions));
			assert_resolved_declaration(result, 'padding: 10px; padding: 20px;');
		});
	});

	describe('whitespace handling', () => {
		test('trims whitespace from declarations', () => {
			const definitions: Record<string, CssClassDefinition> = {
				spaced: { declaration: '  padding: 10px;  ' }
			};
			const result = resolve_composes(['spaced'], composes_options(definitions));
			assert_resolved_declaration(result, 'padding: 10px;');
		});

		test('joins declarations with single space', () => {
			const definitions: Record<string, CssClassDefinition> = {
				a: { declaration: 'color: red;' },
				b: { declaration: 'padding: 10px;' }
			};
			const result = resolve_composes(['a', 'b'], composes_options(definitions));
			assert_resolved_declaration(result, 'color: red; padding: 10px;');
		});

		const join_cases: Array<[label: string, first: string, expected: string]> = [
			['no semicolon', 'color: red', 'color: red; top: 0;'],
			['a semicolon', 'color: red;', 'color: red; top: 0;'],
			['a nested rule', '&:hover { color: red }', '&:hover { color: red }; top: 0;'],
			['a braced value', '--x: {a: b}', '--x: {a: b}; top: 0;'],
			['a comment after a semicolon', 'color: red; /* note */', 'color: red; /* note */ top: 0;'],
			['a comment after a value', 'color: red /* a; */', 'color: red /* a; */; top: 0;']
		];
		test.each(join_cases)(
			'a declaration ending in %s stays apart from the next',
			(_label, first, expected) => {
				const definitions: Record<string, CssClassDefinition> = {
					a: { declaration: first },
					b: { declaration: 'top: 0;' }
				};
				assert_resolved_declaration(
					resolve_composes(['a', 'b'], composes_options(definitions)),
					expected
				);
				assert_resolved_declaration(
					resolve_class_definition(
						{ composes: ['a'], declaration: 'top: 0;' },
						'card',
						resolution_context(definitions)
					),
					expected
				);
			}
		);

		test('trims whitespace-only declarations and warns', () => {
			const definitions: Record<string, CssClassDefinition> = {
				whitespace_only: { declaration: '   ' }
			};
			const result = resolve_composes(['whitespace_only'], composes_options(definitions));

			assert.isTrue(result.ok);
			assert.strictEqual(result.declaration, '');
			assert.notStrictEqual(result.warnings, null);
			assert.include(result.warnings?.[0]?.message, 'empty declaration');
		});

		test('warns of an empty composes with no declaration, at any depth', () => {
			const definitions: Record<string, CssClassDefinition> = {
				nothing: { composes: [] },
				own: { composes: [], declaration: 'top: 0;' }
			};
			const messages = (def: CssClassDefinition): Array<string> => {
				const result = resolve_class_definition(def, 'card', resolution_context(definitions));
				assert(result.ok);
				return (result.warnings ?? []).map((w) => `${w.code}: ${w.message}`);
			};
			assert.deepEqual(messages({ composes: [] }), [
				'class_declaration_empty: Class "card" has an empty composes array'
			]);
			assert.deepEqual(messages({ composes: ['nothing'] }), [
				'class_declaration_empty: Class "nothing" has an empty composes array'
			]);
			assert.deepEqual(messages({ composes: ['own'] }), []);
			// the warnings of what it composes come before its own
			assert.deepEqual(messages({ composes: ['nothing'], declaration: ' ' }), [
				'class_declaration_empty: Class "nothing" has an empty composes array',
				'class_declaration_empty: Class "card" has an empty declaration'
			]);
			// untyped data
			assert.deepEqual(messages({ declaration: null as never }), [
				'class_declaration_empty: Class "card" has an empty declaration'
			]);
		});
	});

	describe('pre-populated resolution stack', () => {
		test('detects cycle with pre-populated stack', () => {
			const definitions: Record<string, CssClassDefinition> = {
				inner: { declaration: 'color: red;' }
			};
			// Simulate being called mid-resolution where 'outer' is already in stack
			const result = resolve_composes(
				['inner', 'outer'],
				composes_options(definitions, { resolution_stack: new Set(['outer']) })
			);

			assert.isFalse(result.ok);
			assert.include(result.error.message, 'Circular reference detected');
			assert.include(result.error.message, 'outer');
		});
	});

	describe('deep nested ruleset error', () => {
		test('propagates ruleset error from deeply nested class', () => {
			const definitions: Record<string, CssClassDefinition> = {
				clickable: { ruleset: '.clickable { cursor: pointer; }' },
				wrapper: { composes: ['clickable'] },
				outer: { composes: ['wrapper'] }
			};
			const result = resolve_composes(['outer'], composes_options(definitions));

			assert_resolution_error(
				result,
				'Cannot reference ruleset class "clickable" in composes array'
			);
		});
	});

	describe('empty declaration string', () => {
		test('warns about empty declaration string', () => {
			const definitions: Record<string, CssClassDefinition> = {
				empty_decl: { declaration: '' }
			};
			const result = resolve_composes(['empty_decl'], composes_options(definitions));

			assert.isTrue(result.ok);
			assert.strictEqual(result.declaration, '');
			assert.notStrictEqual(result.warnings, null);
			assert.strictEqual(result.warnings?.[0]?.level, 'warning');
			assert.include(result.warnings?.[0]?.message, 'empty declaration');
			assert.strictEqual(result.warnings?.[0]?.identifier, 'empty_decl');
		});

		test('skips empty declarations when joining and warns', () => {
			const definitions: Record<string, CssClassDefinition> = {
				empty: { declaration: '' },
				filled: { declaration: 'color: red;' }
			};
			const result = resolve_composes(['empty', 'filled'], composes_options(definitions));

			assert.isTrue(result.ok);
			assert.strictEqual(result.declaration, 'color: red;');
			assert.notStrictEqual(result.warnings, null);
			assert.strictEqual(result.warnings?.length, 1);
			assert.strictEqual(result.warnings?.[0]?.identifier, 'empty');
		});

		test('collects multiple empty declaration warnings', () => {
			const definitions: Record<string, CssClassDefinition> = {
				empty1: { declaration: '' },
				empty2: { declaration: '   ' },
				filled: { declaration: 'color: red;' }
			};
			const result = resolve_composes(
				['empty1', 'filled', 'empty2'],
				composes_options(definitions)
			);

			assert.isTrue(result.ok);
			assert.strictEqual(result.declaration, 'color: red;');
			assert.strictEqual(result.warnings?.length, 2);
			assert.strictEqual(result.warnings?.[0]?.identifier, 'empty1');
			assert.strictEqual(result.warnings?.[1]?.identifier, 'empty2');
		});
	});

	describe('fail-fast behavior', () => {
		test('fails on first invalid class in array', () => {
			const definitions: Record<string, CssClassDefinition> = {
				valid: { declaration: 'color: red;' },
				ruleset_class: { ruleset: '.ruleset_class { cursor: pointer; }' }
			};
			const result = resolve_composes(
				['valid', 'ruleset_class', 'valid'],
				composes_options(definitions)
			);

			assert.isFalse(result.ok);
			assert.include(result.error.message, 'ruleset_class');
		});
	});

	describe('deep composition chains', () => {
		test('resolves 10-level deep chain', () => {
			const definitions: Record<string, CssClassDefinition> = {
				l10: { declaration: 'color: red;' },
				l9: { composes: ['l10'] },
				l8: { composes: ['l9'] },
				l7: { composes: ['l8'] },
				l6: { composes: ['l7'] },
				l5: { composes: ['l6'] },
				l4: { composes: ['l5'] },
				l3: { composes: ['l4'] },
				l2: { composes: ['l3'] },
				l1: { composes: ['l2'] }
			};
			const result = resolve_composes(
				['l1'],
				composes_options(definitions, { class_name: 'test' })
			);
			assert_resolved_declaration(result, 'color: red;');
		});

		test('error on missing class mid-chain', () => {
			const definitions: Record<string, CssClassDefinition> = {
				c: { composes: ['b'] },
				a: { composes: ['c'] }
				// 'b' is missing
			};
			const result = resolve_composes(['a'], composes_options(definitions, { class_name: 'test' }));
			assert_resolution_error(result, 'Unknown class "b"');
		});

		test('diamond with deep shared node', () => {
			// a → b,c → d → e → f (f is shared deeply nested)
			const definitions: Record<string, CssClassDefinition> = {
				f: { declaration: 'font-size: 16px;' },
				e: { composes: ['f'], declaration: 'font-weight: bold;' },
				d: { composes: ['e'], declaration: 'color: blue;' },
				b: { composes: ['d'], declaration: 'padding: 10px;' },
				c: { composes: ['d'], declaration: 'margin: 10px;' },
				a: { composes: ['b', 'c'] }
			};
			const result = resolve_composes(['a'], composes_options(definitions, { class_name: 'test' }));

			assert.isTrue(result.ok);
			// f, e, d should appear once despite diamond
			assert.strictEqual(count_css_occurrences(result.declaration, 'font-size'), 1);
			assert.strictEqual(count_css_occurrences(result.declaration, 'color: blue'), 1);
		});

		test('wide diamond with many branches', () => {
			// 4 branches all depending on a shared base
			const definitions: Record<string, CssClassDefinition> = {
				base: { declaration: 'color: red;' },
				branch1: { composes: ['base'], declaration: 'padding: 1px;' },
				branch2: { composes: ['base'], declaration: 'padding: 2px;' },
				branch3: { composes: ['base'], declaration: 'padding: 3px;' },
				branch4: { composes: ['base'], declaration: 'padding: 4px;' },
				top: { composes: ['branch1', 'branch2', 'branch3', 'branch4'] }
			};
			const result = resolve_composes(
				['top'],
				composes_options(definitions, { class_name: 'test' })
			);

			assert.isTrue(result.ok);
			// base should only appear once
			assert.strictEqual(count_css_occurrences(result.declaration, 'color: red'), 1);
			// all branches should be present
			assert.include(result.declaration, 'padding: 1px');
			assert.include(result.declaration, 'padding: 4px');
		});
	});
});

describe('resolve_class_definition', () => {
	describe('declaration-only definitions', () => {
		test('returns declaration directly', () => {
			const def: CssClassDefinition = { declaration: 'color: red;' };
			const result = resolve_class_definition(def, 'test', resolution_context({}));

			assert.isTrue(result.ok);
			assert.strictEqual(result.declaration, 'color: red;');
			assert.strictEqual(result.warnings, null);
		});

		test('trims declaration whitespace', () => {
			const def: CssClassDefinition = { declaration: '  color: red;  ' };
			const result = resolve_class_definition(def, 'test', resolution_context({}));
			assert_resolved_declaration(result, 'color: red;');
		});

		test('warns about empty declaration', () => {
			const def: CssClassDefinition = { declaration: '' };
			const result = resolve_class_definition(def, 'test', resolution_context({}));

			assert.isTrue(result.ok);
			assert.strictEqual(result.declaration, '');
			assert.notStrictEqual(result.warnings, null);
			assert.include(result.warnings?.[0]?.message, 'empty declaration');
		});
	});

	describe('composes-only definitions', () => {
		test('resolves composes array', () => {
			const definitions: Record<string, CssClassDefinition> = {
				p_lg: { declaration: 'padding: var(--space_lg);' }
			};
			const def: CssClassDefinition = { composes: ['p_lg'] };
			const result = resolve_class_definition(def, 'test', resolution_context(definitions));
			assert_resolved_declaration(result, 'padding: var(--space_lg);');
		});
	});

	describe('composes + declaration definitions', () => {
		test('combines resolved composes with declaration', () => {
			const definitions: Record<string, CssClassDefinition> = {
				p_lg: { declaration: 'padding: var(--space_lg);' }
			};
			const def: CssClassDefinition = {
				composes: ['p_lg'],
				declaration: 'margin: 10px;'
			};
			const result = resolve_class_definition(def, 'test', resolution_context(definitions));
			assert_resolved_declaration(result, 'padding: var(--space_lg); margin: 10px;');
		});

		test('trims declaration in combined output', () => {
			const definitions: Record<string, CssClassDefinition> = {
				p_lg: { declaration: 'padding: var(--space_lg);' }
			};
			const def: CssClassDefinition = {
				composes: ['p_lg'],
				declaration: '  margin: 10px;  '
			};
			const result = resolve_class_definition(def, 'test', resolution_context(definitions));
			assert_resolved_declaration(result, 'padding: var(--space_lg); margin: 10px;');
		});

		test('warns about empty declaration with composes', () => {
			const definitions: Record<string, CssClassDefinition> = {
				p_lg: { declaration: 'padding: var(--space_lg);' }
			};
			const def: CssClassDefinition = {
				composes: ['p_lg'],
				declaration: ''
			};
			const result = resolve_class_definition(def, 'test', resolution_context(definitions));

			assert.isTrue(result.ok);
			assert.strictEqual(result.declaration, 'padding: var(--space_lg);');
			assert.notStrictEqual(result.warnings, null);
			assert.include(result.warnings?.[0]?.message, 'empty declaration');
		});
	});

	describe('ruleset definitions', () => {
		test('returns empty declaration for ruleset', () => {
			const def: CssClassDefinition = { ruleset: '.test { color: red; }' };
			const result = resolve_class_definition(def, 'test', resolution_context({}));
			assert_resolved_declaration(result, '');
		});
	});

	describe('self-reference prevention', () => {
		test('detects self-reference in composes', () => {
			const definitions: Record<string, CssClassDefinition> = {
				self_ref: { composes: ['self_ref'] }
			};
			const def: CssClassDefinition = { composes: ['self_ref'] };
			const result = resolve_class_definition(def, 'self_ref', resolution_context(definitions));

			assert_resolution_error(result, 'Circular reference');
		});
	});

	describe('error propagation', () => {
		test('propagates unknown class error', () => {
			const def: CssClassDefinition = { composes: ['nonexistent'] };
			const result = resolve_class_definition(def, 'test', resolution_context({}));

			assert_resolution_error(result, 'Unknown class "nonexistent" in composes array');
		});
	});
});
