import { test, assert, describe } from 'vitest';

import { gate_theme } from '#lib/theme_gates.ts';
import { compile_theme } from '#lib/theme_compile.ts';
import type { StyleVariable, Theme } from '#lib/variable.ts';
import { render_theme_style } from '#lib/theme.ts';
import { compute_scheme_mirror } from '#lib/theme_stance.ts';
import { lint_theme } from '#lib/theme_lint.ts';
import { default_variables } from '#lib/variables.ts';
import { create_monochrome_theme, shipped_themes } from './theme_test_helpers.ts';
import { configure } from './theme_bake_helpers.ts';
import { base_theme } from '#lib/themes/base.ts';
import { marquee_theme } from '#lib/themes/marquee.ts';

describe('compile_theme', () => {
	test('returns the input theme as is, the derived data beside it', () => {
		const input = create_monochrome_theme(145);
		const before = structuredClone(input);
		const compiled = compile_theme(input);
		assert.strictEqual(compiled.theme, input);
		assert.deepEqual(input, before);
		assert.sameMembers(Object.keys(compiled), ['theme', 'scheme_mirror', 'gates', 'lint']);
	});

	test('reports the gates and the lint over the theme', () => {
		const input: Theme = {
			name: 't',
			variables: [
				{ name: 'chroma_scale', base: '2' },
				{ name: 'not_a_variable', base: '1' }
			]
		};
		const { gates, lint } = compile_theme(input);
		assert.deepEqual(gates, gate_theme(input));
		assert.isFalse(gates.passed);
		assert.deepEqual(lint, lint_theme(input));
		assert.isAbove(lint.length, 0);
	});

	test("a stanced theme carries its stance's mirror, a dual one none", () => {
		const input = create_monochrome_theme(145); // dark-stanced
		assert.deepEqual(compile_theme(input).scheme_mirror, compute_scheme_mirror('dark'));
		assert.isUndefined(compile_theme(base_theme).scheme_mirror);
	});

	test('renders as one argument, the mirror deduped against the theme', () => {
		const compiled = compile_theme(create_monochrome_theme(145));
		const css = render_theme_style(compiled);
		for (const v of compiled.theme.variables) {
			assert.strictEqual(css.split(`--${v.name}:`).length, 2, v.name);
		}
		assert.include(css, '--palette_lightness_00:');
	});
});

describe('compile_theme over configured variables', () => {
	test('a repeated name mirrors and renders as its last entry under a stance', () => {
		const default_text_80 = default_variables.find((v) => v.name === 'text_80')!;
		// an earlier entry with a dark slot, then the default, which has none
		const repeated = [
			...default_variables,
			{ name: 'text_80', base: 'oklch(0.5 0 0)', dark: 'oklch(0.25 0 0)' },
			default_text_80
		];
		const theme: Theme = { name: 't', scheme: 'dark', variables: [] };
		const compiled = compile_theme(theme, { variables: repeated });
		const lone = compile_theme(theme, { variables: default_variables });

		assert.deepEqual(compiled.scheme_mirror, lone.scheme_mirror);
		assert.strictEqual(render_theme_style(compiled), render_theme_style(lone));
	});

	test('the defaults as configured fold nothing', () => {
		for (const theme of shipped_themes) {
			const compiled = compile_theme(theme, { variables: default_variables });
			assert.deepEqual(compiled.gates, compile_theme(theme).gates, theme.name);
		}
	});

	test('a configured variable no gate reads moves nothing in the report or the lint', () => {
		const variables = configure(
			{ name: 'caret_color', base: 'rgb(255 0 0)' },
			{ name: 'brand_unread', base: 'color-mix(in oklab, red, blue)' },
			{ name: 'space_md', base: '2rem' }
		);
		for (const theme of [base_theme, marquee_theme]) {
			const compiled = compile_theme(theme, { variables });
			const plain = compile_theme(theme);
			assert.deepEqual(compiled.gates, plain.gates, theme.name);
			assert.deepEqual(compiled.lint, plain.lint, theme.name);
		}
	});

	test('a name the configured set repeats folds its last entry, as the build renders it', () => {
		const text_color = default_variables.find((v) => v.name === 'text_color')!;
		const variables = [
			...default_variables,
			{ name: 'text_color', base: 'var(--text_30)' },
			text_color
		];
		assert.deepEqual(
			compile_theme(base_theme, { variables }).gates,
			compile_theme(base_theme).gates
		);
	});

	test('a repeated name whose last entry is uncontained folds neither entry', () => {
		// the build keeps the last entry for a name and then leaves it out
		const variables = [
			...default_variables,
			{ name: 'text_color', base: 'var(--text_30)' },
			{ name: 'text_color', base: 'red; }' }
		];
		assert.deepEqual(
			compile_theme(base_theme, { variables }).gates,
			compile_theme(base_theme).gates
		);
	});

	test('a name the theme repeats folds slot by slot, as it renders', () => {
		const variables = configure({ name: 'chroma_scale', base: '0.9' });
		const gates = (...own: Theme['variables']) =>
			compile_theme({ name: 't', variables: own }, { variables }).gates;
		const both = gates({ name: 'text_color', base: '#eee', dark: '#fff' });
		assert.isFalse(both.passed);
		assert.deepEqual(
			gates({ name: 'text_color', base: '#eee' }, { name: 'text_color', dark: '#fff' }),
			both
		);
	});

	test('a slot the theme leaves out as null keeps the configured value beneath it', () => {
		const variables = configure({ name: 'text_color', base: '#eee', dark: '#111' });
		const gates = (...own: Array<unknown>) =>
			compile_theme({ name: 't', variables: own } as Theme, { variables }).gates;
		const configured = gates();
		assert.isFalse(configured.passed);
		assert.deepEqual(gates({ name: 'text_color', base: null }), configured);
		assert.deepEqual(gates({ name: 'text_color' }), configured);
		const dark_only = gates({ name: 'text_color', dark: '#fff' });
		assert.isFalse(dark_only.passed);
		assert.deepEqual(gates({ name: 'text_color', base: null, dark: '#fff' }), dark_only);
	});

	test('a null configured variable is ignored', () => {
		const variables = [...default_variables, null] as Array<StyleVariable>;
		for (const theme of [base_theme, create_monochrome_theme(145)]) {
			const compiled = compile_theme(theme, { variables });
			assert.deepEqual(compiled, compile_theme(theme, { variables: default_variables }));
		}
	});

	test('a configured role is gated at what renders', () => {
		const theme: Theme = { name: 't', variables: [] };
		const compiled = compile_theme(theme, {
			variables: configure({ name: 'text_color', base: 'var(--text_30)' })
		});
		assert.isFalse(compiled.gates.passed);
		assert.include(
			compiled.gates.failures.map((e) => `${e.scheme} ${e.subject}`),
			'light text_color on shade_00'
		);
		assert.isTrue(compile_theme(theme).gates.passed);
		// the theme comes back as authored, and its lint doesn't see the fold
		assert.strictEqual(compiled.theme, theme);
		assert.deepEqual(compiled.lint, lint_theme(theme));
	});

	test('a configured panel or input fill is a ground the gates read', () => {
		const { gates } = compile_theme(base_theme, {
			variables: configure(
				{ name: 'panel_fill', base: '#fff', dark: 'var(--shade_10)' },
				{ name: 'input_fill', base: 'color-mix(in oklab, red, blue)' }
			)
		});
		for (const scheme of ['light', 'dark']) {
			assert.isTrue(
				gates.entries.some((e) => e.scheme === scheme && e.subject === 'text_80 on panel_fill'),
				scheme
			);
		}
		assert.isFalse(gates.entries.some((e) => e.subject.endsWith(' on input_fill')));
		assert.deepEqual(
			gates.unchecked.map((u) => u.variable),
			['input_fill']
		);
	});

	test("a stanced theme's dark-only name splits from the configured light value", () => {
		const { gates } = compile_theme(
			{ name: 't', scheme: 'dark', variables: [{ name: 'shade_00', dark: '#222' }] },
			{ variables: configure({ name: 'shade_00', base: '#ccc', dark: '#111' }) }
		);
		// the mirror yields to the name, so light renders the configured base
		// and not the stance's configured dark
		const written = gate_theme({
			name: 't',
			scheme: 'dark',
			variables: [{ name: 'shade_00', base: '#ccc', dark: '#222' }]
		});
		assert.deepEqual(gates, written);
		assert.isTrue(gates.failures.some((e) => e.scheme === 'light'));
	});

	test('a configured color stop is gated at what renders', () => {
		const { gates } = compile_theme(base_theme, {
			variables: configure({ name: 'shade_00', base: 'oklch(0.5 0 0)' })
		});
		assert.isTrue(gates.complete);
		assert.include(
			gates.failures.map((e) => `${e.scheme} ${e.subject}`),
			'light text_80 on shade_00'
		);
	});

	test('a configured role pointing at a configured variable reads it', () => {
		const variables = configure(
			{ name: 'border_color', base: 'var(--brand_piedra)' },
			{ name: 'brand_piedra', base: '#fbfbfb' }
		);
		const { gates } = compile_theme(base_theme, { variables });
		assert.deepEqual(gates.unchecked, []);
		const border = gates.entries.find(
			(e) => e.scheme === 'light' && e.subject === 'border_color vs shade_00'
		);
		assert(border);
		assert.isFalse(border.pass);
		// a theme's own value for the variable wins over the configured one
		const repointed = compile_theme(
			{ name: 't', variables: [{ name: 'brand_piedra', base: '#333' }] },
			{ variables }
		);
		assert.isTrue(
			repointed.gates.entries.find(
				(e) => e.scheme === 'light' && e.subject === 'border_color vs shade_00'
			)!.pass
		);
	});
});
