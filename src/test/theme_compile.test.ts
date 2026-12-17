import { test, assert, describe } from 'vitest';

import { check_theme } from '#lib/theme_check.ts';
import { compile_theme } from '#lib/theme_compile.ts';
import type { Theme } from '#lib/variable.ts';
import { render_theme_style } from '#lib/theme.ts';
import { compute_scheme_mirror } from '#lib/theme_stance.ts';
import { validate_theme } from '#lib/theme_validate.ts';
import { create_monochrome_theme } from './theme_test_helpers.ts';
import { base_theme } from '#lib/themes/base.ts';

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
