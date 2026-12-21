import { test, assert, describe } from 'vitest';

import {
	COMPOSES_DEPTH_MAX,
	resolve_class_definition,
	resolve_composes,
	type CssClassResolutionContext
} from '#lib/css_class_resolution.ts';
import type { CssClassDefinition, CssClassInterpreter } from '#lib/css_class_definitions.ts';
import { css_class_interpreters } from '#lib/css_class_interpreters.ts';
import { generate_classes_css } from '#lib/css_class_generation.ts';
import { assert_resolved_declaration } from './test_helpers.ts';

/**
 * Tests for `composes` entries resolved through the configured interpreters,
 * as classes in markup are.
 */

const order_interpreter: CssClassInterpreter = {
	pattern: /^order-(\d+)$/,
	interpret: (matched, ctx) => {
		const n = Number(matched[1]);
		if (n > 9) return { ok: false, message: `order ${n} is out of range` };
		if (n === 0) ctx.warn('order 0 is the default');
		return { ok: true, definition: { declaration: `order: ${n};` } };
	}
};

const context = (
	class_definitions: Record<string, CssClassDefinition | undefined>,
	interpreters: Array<CssClassInterpreter> = [order_interpreter, ...css_class_interpreters]
): CssClassResolutionContext => ({ class_definitions, interpreters, css_properties: null });

// resolves the definition of a class named `card`
const resolve = (
	definition: CssClassDefinition,
	ctx: CssClassResolutionContext = context({})
): ReturnType<typeof resolve_class_definition> => resolve_class_definition(definition, 'card', ctx);

describe('composes through the interpreters', () => {
	test('an entry an interpreter matches resolves to its definition', () => {
		const result = resolve({ composes: ['order-3', 'text-align:center'] });
		assert_resolved_declaration(result, 'order: 3; text-align: center;');
	});

	test('the interpreter warnings of an entry are kept', () => {
		const result = resolve({ composes: ['order-0'] });
		assert.ok(result.ok);
		assert.deepEqual(
			result.warnings?.map((w) => [w.code, w.message]),
			[['class_interpreter', 'order 0 is the default']]
		);
	});

	test('an interpreter failing an entry fails the class with its error', () => {
		const result = resolve({ composes: ['order-12'] });
		assert.ok(!result.ok);
		assert.strictEqual(result.error.code, 'class_interpreter');
		assert.strictEqual(result.error.level, 'error');
		assert.strictEqual(result.error.identifier, 'card');
		assert.strictEqual(result.error.message, 'order 12 is out of range');
	});

	test('a literal needs the CSS-literal interpreter configured', () => {
		const result = resolve({ composes: ['text-align:center'] }, context({}, []));
		assert.ok(!result.ok);
		assert.strictEqual(result.error.code, 'class_composes_unknown');
		assert.strictEqual(result.error.message, 'Unknown class "text-align:center" in composes array');
		assert.strictEqual(
			result.error.suggestion,
			'Check that "text-align:center" is defined in class_definitions or matched by a class interpreter'
		);
	});

	test('a modified interpreted entry is refused', () => {
		const result = resolve({ composes: ['hover:order-3'] });
		assert.ok(!result.ok);
		assert.strictEqual(result.error.code, 'class_composes_modified');
		assert.strictEqual(
			result.error.message,
			'Modified class "hover:order-3" cannot be used in composes array'
		);
	});

	test('an entry an interpreter resolves to a ruleset is refused', () => {
		const ruleset_interpreter: CssClassInterpreter = {
			pattern: /^stack$/,
			interpret: () => ({
				ok: true,
				definition: { ruleset: '.stack > * + * { margin-top: 1rem; }' }
			})
		};
		const result = resolve({ composes: ['stack'] }, context({}, [ruleset_interpreter]));
		assert.ok(!result.ok);
		assert.strictEqual(result.error.code, 'class_composes_ruleset');
	});

	test('an interpreted entry that composes resolves recursively', () => {
		const nesting: CssClassInterpreter = {
			pattern: /^stacked-(\d+)$/,
			interpret: (matched) => ({
				ok: true,
				definition: { composes: ['p_md', `order-${matched[1]}`], declaration: 'display: flex;' }
			})
		};
		const result = resolve(
			{ composes: ['stacked-2'] },
			context({ p_md: { declaration: 'padding: var(--space_md);' } }, [nesting, order_interpreter])
		);
		assert_resolved_declaration(result, 'padding: var(--space_md); order: 2; display: flex;');
	});

	test('a cycle through an interpreter is detected', () => {
		const looping: CssClassInterpreter = {
			pattern: /^loop$/,
			interpret: () => ({ ok: true, definition: { composes: ['card'] } })
		};
		const result = resolve({ composes: ['loop'] }, context({}, [looping]));
		assert.ok(!result.ok);
		assert.strictEqual(result.error.code, 'class_composes_cycle');
		assert.strictEqual(result.error.message, 'Circular reference detected: card → loop → card');
	});
});

describe('the composes depth limit', () => {
	// `c0` composes `c1`, and so on, each `composes` one level deeper, with
	// `c{levels}` holding the declaration
	const chain = (levels: number): Record<string, CssClassDefinition> => {
		const definitions: Record<string, CssClassDefinition> = {};
		for (let i = 0; i < levels; i++) definitions[`c${i}`] = { composes: [`c${i + 1}`] };
		definitions[`c${levels}`] = { declaration: 'color: red;' };
		return definitions;
	};

	test('composes nests as deep as the limit', () => {
		const definitions = chain(COMPOSES_DEPTH_MAX);
		const result = resolve_class_definition(definitions.c0!, 'c0', context(definitions));
		assert_resolved_declaration(result, 'color: red;');
	});

	test('composes nested past the limit fails, naming the chain', () => {
		const definitions = chain(COMPOSES_DEPTH_MAX + 1);
		const result = resolve_class_definition(definitions.c0!, 'c0', context(definitions));
		assert.ok(!result.ok);
		assert.strictEqual(result.error.code, 'class_composes_depth');
		assert.strictEqual(result.error.identifier, 'c0');
		const names = Array.from({ length: COMPOSES_DEPTH_MAX + 1 }, (_, i) => `c${i}`);
		assert.strictEqual(
			result.error.message,
			`Composes nesting exceeds ${COMPOSES_DEPTH_MAX} levels: ${names.join(' → ')}`
		);
	});

	test('an interpreter composing the next class it interprets stops at the limit', () => {
		const generative: CssClassInterpreter = {
			pattern: /^y-(\d+)$/,
			interpret: (matched) => ({
				ok: true,
				definition: { composes: [`y-${Number(matched[1]) + 1}`] }
			})
		};
		const result = generate_classes_css({
			class_names: ['y-1', 'p_md'],
			class_definitions: { p_md: { declaration: 'padding: var(--space_md);' } },
			interpreters: [generative],
			css_properties: null
		});
		assert.include(result.css, '.p_md');
		assert.notInclude(result.css, '.y-1');
		assert.deepEqual(
			result.diagnostics.map((d) => [d.code, d.level, d.identifier]),
			[['class_composes_depth', 'error', 'y-1']]
		);
		assert.include(result.diagnostics[0]!.message, 'y-1 → y-2 → y-3');
	});

	test('resolve_composes counts the levels from its own resolution stack', () => {
		const definitions = chain(1);
		const result = resolve_composes(['c0'], {
			...context(definitions),
			class_name: 'card',
			resolution_stack: new Set(Array.from({ length: COMPOSES_DEPTH_MAX }, (_, i) => `x${i}`)),
			visited: new Set()
		});
		assert.ok(!result.ok);
		assert.strictEqual(result.error.code, 'class_composes_depth');
	});
});
