import { test, assert, describe } from 'vitest';

import { check_theme } from '#lib/theme_check.ts';
import { compile_theme } from '#lib/theme_compile.ts';
import type { Theme } from '#lib/variable.ts';
import { render_theme_style } from '#lib/theme.ts';
import { compute_scheme_mirror } from '#lib/theme_stance.ts';
import { validate_theme } from '#lib/theme_validate.ts';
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
		assert.sameMembers(Object.keys(compiled), ['theme', 'scheme_mirror', 'report', 'issues']);
	});

	test('reports the gates and the lint over the theme', () => {
		const input: Theme = {
			name: 't',
			variables: [
				{ name: 'chroma_scale', base: '2' },
				{ name: 'not_a_variable', base: '1' }
			]
		};
		const { report, issues } = compile_theme(input);
		assert.deepEqual(report, check_theme(input));
		assert.isFalse(report.passed);
		assert.deepEqual(issues, validate_theme(input));
		assert.isAbove(issues.length, 0);
	});

	test("a stanced theme carries its stance's mirror, a dual one none", () => {
		const input = create_monochrome_theme(145); // dark-stanced
		assert.deepEqual(compile_theme(input).scheme_mirror, compute_scheme_mirror('dark'));
		assert.isUndefined(compile_theme(base_theme).scheme_mirror);
	});

	test('renders as its own options, the mirror deduped against the theme', () => {
		const compiled = compile_theme(create_monochrome_theme(145));
		const css = render_theme_style(compiled.theme, compiled);
		for (const v of compiled.theme.variables) {
			assert.strictEqual(css.split(`--${v.name}:`).length, 2, v.name);
		}
		assert.include(css, '--palette_lightness_00:');
	});
});

describe('compile_theme over configured variables', () => {
	test('the defaults as configured fold nothing', () => {
		for (const theme of shipped_themes) {
			const compiled = compile_theme(theme, { variables: default_variables });
			assert.deepEqual(compiled.report, compile_theme(theme).report, theme.name);
		}
	});

	test('a configured variable no gate reads moves nothing in the report or the lint', () => {
		const variables = configure(
			{ name: 'panel_fill', base: 'gray' },
			{ name: 'caret_color', base: 'rgb(255 0 0)' },
			{ name: 'brand_unread', base: 'color-mix(in oklab, red, blue)' },
			{ name: 'space_md', base: '2rem' }
		);
		for (const theme of [base_theme, marquee_theme]) {
			const compiled = compile_theme(theme, { variables });
			const plain = compile_theme(theme);
			assert.deepEqual(compiled.report, plain.report, theme.name);
			assert.deepEqual(compiled.issues, plain.issues, theme.name);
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
			compile_theme(base_theme, { variables }).report,
			compile_theme(base_theme).report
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
			compile_theme(base_theme, { variables }).report,
			compile_theme(base_theme).report
		);
	});

	test('a configured role is gated at what renders', () => {
		const theme: Theme = { name: 't', variables: [] };
		const compiled = compile_theme(theme, {
			variables: configure({ name: 'text_color', base: 'var(--text_30)' })
		});
		assert.isFalse(compiled.report.passed);
		assert.include(
			compiled.report.failures.map((e) => `${e.scheme} ${e.subject}`),
			'light text_color on shade_00'
		);
		assert.isTrue(compile_theme(theme).report.passed);
		// the theme comes back as authored, and its lint doesn't see the fold
		assert.strictEqual(compiled.theme, theme);
		assert.deepEqual(compiled.issues, validate_theme(theme));
	});

	test('a configured color stop is gated at what renders', () => {
		const { report } = compile_theme(base_theme, {
			variables: configure({ name: 'shade_00', base: 'oklch(0.5 0 0)' })
		});
		assert.isTrue(report.complete);
		assert.include(
			report.failures.map((e) => `${e.scheme} ${e.subject}`),
			'light text_80 on shade_00'
		);
	});

	test('a configured role pointing at a configured variable reads it', () => {
		const variables = configure(
			{ name: 'border_color', base: 'var(--brand_piedra)' },
			{ name: 'brand_piedra', base: '#fbfbfb' }
		);
		const { report } = compile_theme(base_theme, { variables });
		assert.deepEqual(report.unchecked, []);
		const border = report.entries.find(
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
			repointed.report.entries.find(
				(e) => e.scheme === 'light' && e.subject === 'border_color vs shade_00'
			)!.pass
		);
	});
});
