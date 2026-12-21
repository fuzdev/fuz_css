import { test, assert, describe, expectTypeOf } from 'vitest';
import * as s from '@fuzdev/fuz_schema/schema.ts';

import {
	StyleVariable,
	StyleVariableName,
	Theme,
	ThemeScheme,
	parse_theme,
	to_wire_theme
} from '#lib/variable.ts';
import { resolve_theme_stance } from '#lib/theme_stance.ts';
import { render_theme_style } from '#lib/theme.ts';
import { render_chroma_stop_css } from '#lib/ramps.ts';

describe('StyleVariable', () => {
	describe('valid schemas', () => {
		test('validates base-only', () => {
			const result = s.parse(StyleVariable, { name: 'foo', base: '10px' });
			assert.isTrue(result.ok);
		});

		test('validates dark-only', () => {
			const result = s.parse(StyleVariable, { name: 'foo', dark: '10px' });
			assert.isTrue(result.ok);
		});

		test('validates different base and dark', () => {
			const result = s.parse(StyleVariable, { name: 'foo', base: '10px', dark: '20px' });
			assert.isTrue(result.ok);
		});
	});

	describe('invalid schemas', () => {
		test('rejects missing base and dark', () => {
			const result = s.parse(StyleVariable, { name: 'foo' });
			assert(!result.ok);
			assert.isTrue(
				result.issues.some((i) => i.message === 'must have at least one of base or dark')
			);
		});

		test('rejects identical base and dark', () => {
			const result = s.parse(StyleVariable, { name: 'foo', base: '10px', dark: '10px' });
			assert(!result.ok);
			assert.deepEqual(
				result.issues.map((i) => [i.path, i.message]),
				[[['dark'], 'base and dark must differ when both specified']]
			);
		});

		test('runs the cross-field rules only once the fields pass', () => {
			const result = s.parse(StyleVariable, { name: 'Foo' });
			assert(!result.ok);
			assert.deepEqual(
				result.issues.map((i) => [i.path, i.message]),
				[[['name'], 'invalid style variable name']]
			);
		});

		test('rejects a `light` key - the slot is `base`', () => {
			const result = s.parse(StyleVariable, { name: 'foo', light: '10px' });
			assert(!result.ok);
			assert.isTrue(result.issues.some((i) => i.kind === 'unknown_key' && i.path[0] === 'light'));
		});

		test('rejects a blank slot, which the renderer drops', () => {
			for (const blank of ['', '  ']) {
				const result = s.parse(StyleVariable, { name: 'foo', base: blank });
				assert(!result.ok, JSON.stringify(blank));
				assert.isTrue(result.issues.some((i) => i.message?.includes('blank')));
				assert.strictEqual(
					render_theme_style({ name: 't', variables: [{ name: 'foo', base: blank }] }),
					''
				);
			}
		});
	});
});

describe('StyleVariableName', () => {
	test.each(['foo', 'shade_40', 'palette_a_50', 'a1', 'x'])('accepts valid name "%s"', (name) => {
		assert.isTrue(s.parse(StyleVariableName, name).ok);
	});

	test.each([
		['Uppercase', 'starts with uppercase'],
		['_leading', 'starts with underscore'],
		['trailing_', 'ends with underscore'],
		['123abc', 'starts with digit'],
		['foo-bar', 'contains hyphen'],
		['', 'empty string'],
		['foo bar', 'contains space']
	])('rejects invalid name "%s" (%s)', (name) => {
		assert.isFalse(s.parse(StyleVariableName, name).ok);
	});
});

describe('Theme', () => {
	test('accepts a minimal theme', () => {
		assert.isTrue(s.parse(Theme, { name: 'base', variables: [] }).ok);
	});

	test('rejects a blank name', () => {
		assert.isFalse(s.parse(Theme, { name: '', variables: [] }).ok);
	});

	test('rejects a missing variables array', () => {
		assert.isFalse(s.parse(Theme, { name: 't' }).ok);
	});

	test('rejects an unknown property - the schema is strict', () => {
		assert.isFalse(s.parse(Theme, { name: 't', variables: [], oops: 1 }).ok);
	});

	test('rejects a malformed variable, pathed to its index', () => {
		// base === dark trips the StyleVariable refine
		const result = s.parse(Theme, {
			name: 't',
			variables: [
				{ name: 'chroma_scale', base: '1' },
				{ name: 'radius_scale', base: '1', dark: '1' }
			]
		});
		assert(!result.ok);
		assert.deepEqual(result.issues[0]?.path, ['variables', 1, 'dark']);
	});

	test('keeps the slots rule off an earlier issue past the issue cap', () => {
		// the parse builds a hundred issues, so the same-slot variable's builds none
		const variables = [
			...Array.from({ length: 100 }, (_, i) => ({ name: `Bad${i}`, base: 'x' })),
			{ name: 'radius_scale', base: '1', dark: '1' }
		];
		const result = s.parse(Theme, { name: 't', variables });
		assert(!result.ok);
		assert.strictEqual(result.issues.length, 100);
		assert.deepEqual(result.issues[99]?.path, ['variables', 99, 'name']);
		assert.strictEqual(result.issues[99]?.message, 'invalid style variable name');
	});

	test('accepts every scheme stance and rejects anything else', () => {
		for (const scheme of ['light', 'dark']) {
			assert.isTrue(s.parse(Theme, { name: 't', variables: [], scheme }).ok, scheme);
		}
		assert.isFalse(s.parse(Theme, { name: 't', variables: [], scheme: 'dusk' }).ok);
	});

	test("refuses a 'dual' scheme, which a theme with both schemes writes as no scheme", () => {
		const result = s.parse(Theme, { name: 't', variables: [], scheme: 'dual' });
		assert(!result.ok);
		assert.deepEqual(result.issues[0]?.path, ['scheme']);
		assert.strictEqual(
			result.issues[0]?.message,
			"expected 'light' or 'dark', or no scheme for a theme with both"
		);
		assert.isNull(parse_theme({ name: 't', variables: [], scheme: 'dual' }));
	});

	test('refuses a scheme_mirror - the mirror is derived, never wire data', () => {
		const result = s.parse(Theme, {
			name: 't',
			variables: [],
			scheme: 'dark',
			scheme_mirror: [{ name: 'shade_00', base: '#000' }]
		});
		assert.isFalse(result.ok);
	});
});

describe('to_wire_theme', () => {
	test('drops every top-level key the wire Theme lacks', () => {
		const theme: Theme = {
			name: 't',
			summary: 's',
			scheme: 'dark',
			variables: [{ name: 'chroma_scale', base: '2' }]
		};
		const resolved = resolve_theme_stance(theme);
		const riding = { ...theme, scheme_mirror: resolved.scheme_mirror, selected: true };
		const wire = to_wire_theme(riding);
		assert.deepEqual(wire, theme);
		assert.deepEqual(Object.keys(wire).sort(), ['name', 'scheme', 'summary', 'variables']);
		assert.notStrictEqual(wire, riding);
		assert.isTrue(s.parse(Theme, riding).ok === false);
		assert.deepEqual(parse_theme(wire), theme);
	});

	test('leaves absent optionals absent, and an undefined field out', () => {
		const wire = to_wire_theme({ name: 't', variables: [], summary: undefined });
		assert.deepEqual(Object.keys(wire).sort(), ['name', 'variables']);
		assert.isFalse('scheme' in wire);
		assert.isFalse('summary' in wire);
	});

	test('passes variables through by reference, without validating', () => {
		const variables = [{ name: 'not a name', base: '1', extra: 1 }];
		const theme = { name: '', variables, scheme_mirror: [] } as unknown as Theme;
		const wire = to_wire_theme(theme);
		assert.strictEqual(wire.variables, variables);
		assert.deepEqual(wire, { name: '', variables } as unknown as Theme);
		// a wire 'dual' is kept as it is, for the schema to refuse
		const dual = to_wire_theme({ name: 't', variables: [], scheme: 'dual' } as unknown as Theme);
		assert.strictEqual((dual as { scheme?: unknown }).scheme, 'dual');
		assert.isNull(parse_theme(dual));
	});

	test('an object missing wire fields comes back with what it has, for the schema to refuse', () => {
		const wire = to_wire_theme({ name: 't', other: 1 } as unknown as Theme);
		assert.deepEqual(wire, { name: 't' } as unknown as Theme);
		assert.isNull(parse_theme(wire));
	});

	test('copies exactly the fields of the Theme schema', () => {
		const full: Record<keyof Theme, unknown> = {
			name: 'n',
			summary: 's',
			variables: [],
			scheme: 'light'
		};
		assert.sameMembers(Object.keys(to_wire_theme(full as Theme)), Object.keys(Theme.def));
		assert.sameMembers(Object.keys(full), Object.keys(Theme.def));
	});
});

describe('parse_theme', () => {
	test('returns the theme when it matches', () => {
		const theme = parse_theme({ name: 't', variables: [{ name: 'chroma_scale', base: '1' }] });
		assert.deepEqual(theme, { name: 't', variables: [{ name: 'chroma_scale', base: '1' }] });
	});

	test('returns null rather than throwing on anything that does not', () => {
		// the storage/wire boundary this exists for: a malformed value falls back
		// to a default instead of taking the caller down
		for (const value of [null, undefined, 'a theme', 42, {}, { name: 't' }, { variables: [] }]) {
			assert.isNull(parse_theme(value), JSON.stringify(value ?? null));
		}
	});
	test('refuses a theme that sets a ramp intermediate', () => {
		for (const variable of [
			{ name: '_palette_lightness_30', base: '0.5' },
			{ name: '_chroma_shape_50', base: '0.5' },
			{ name: '_palette_chroma_50', base: '0.05' },
			// the form the defaults declare too
			{ name: '_palette_chroma_50', base: render_chroma_stop_css('50') }
		]) {
			assert.isNull(parse_theme({ name: 't', variables: [variable] }), JSON.stringify(variable));
		}
	});
});

describe('inferred types', () => {
	test('match the theme data shapes', () => {
		expectTypeOf<StyleVariable>().toEqualTypeOf<{
			name: string;
			base?: string | undefined;
			dark?: string | undefined;
			summary?: string | undefined;
		}>();
		expectTypeOf<ThemeScheme>().toEqualTypeOf<'light' | 'dark'>();
		expectTypeOf<StyleVariableName>().toEqualTypeOf<string>();
		expectTypeOf<Theme>().toEqualTypeOf<{
			name: string;
			summary?: string | undefined;
			variables: Array<StyleVariable>;
			scheme?: 'light' | 'dark' | undefined;
		}>();
	});
});
