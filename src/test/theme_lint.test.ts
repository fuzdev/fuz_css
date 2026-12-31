import { test, assert, describe } from 'vitest';
import { readFileSync } from 'node:fs';

import { gate_theme } from '#lib/theme_gates.ts';
import {
	lint_theme,
	known_theme_variable_names,
	ACCENT_STATUS_HUE_SEPARATION,
	type LintThemeOptions,
	type ThemeLintCode
} from '#lib/theme_lint.ts';
import { resolve_theme_stance } from '#lib/theme_stance.ts';
import { compose_themes, render_theme_style } from '#lib/theme.ts';
import { high_contrast_theme } from '#lib/themes/high_contrast.ts';
import {
	shipped_base_themes,
	shipped_themes,
	create_monochrome_theme
} from './theme_test_helpers.ts';
import { PALETTE_HUES, render_chroma_stop_css } from '#lib/ramps.ts';
import { intent_variants } from '#lib/variable_data.ts';
import { INTERNAL_VARIABLE_NAME_MATCHER, type StyleVariable, type Theme } from '#lib/variable.ts';
import { default_variables } from '#lib/variables.ts';
import { css_class_definitions } from '#lib/css_class_definitions.ts';
import { strip_css_comments } from '#lib/css_variable_utils.ts';
import { theme_knobs } from '#lib/knobs.ts';

describe('lint_theme', () => {
	test('registry and exemplar themes produce no errors', () => {
		const themes = [
			...shipped_base_themes,
			create_monochrome_theme(70) // amber, exercises the palette collapse
		];
		for (const theme of themes) {
			const errors = lint_theme(theme).filter((issue) => issue.level === 'error');
			assert.deepEqual(errors, [], `${theme.name}: ${JSON.stringify(errors)}`);
		}
	});

	test('an empty theme is valid', () => {
		assert.deepEqual(lint_theme({ name: 'base', variables: [] }), []);
	});

	test('a blank name is an error', () => {
		assert.isTrue(
			lint_theme({ name: '', variables: [] }).some(
				(i) => i.level === 'error' && i.code === 'theme_malformed'
			)
		);
	});

	test('a refusal of the variables list itself reads as its path', () => {
		for (const [variables, received] of [
			['nope', 'string'],
			[null, 'null'],
			[3, 'number']
		] as const) {
			assert.deepEqual(lint_theme({ name: 't', variables }), [
				{
					level: 'error',
					code: 'theme_malformed',
					message: `variables: expected array, received ${received}`
				}
			]);
		}
	});

	test('an unknown variable name is an error', () => {
		const issues = lint_theme({
			name: 't',
			variables: [{ name: 'not_a_real_var', base: '1' }]
		});
		assert.isTrue(
			issues.some(
				(i) =>
					i.level === 'error' && i.code === 'variable_unknown' && i.variable === 'not_a_real_var'
			)
		);
	});

	test("an unknown variable's message names the nearest known one", () => {
		const message = (name: string, options?: LintThemeOptions): string | undefined =>
			lint_theme({ name: 't', variables: [{ name, base: '1' }] }, options).find(
				(i) => i.code === 'variable_unknown'
			)?.message;

		assert.strictEqual(
			message('shade_lightnes_00'),
			'unknown variable "shade_lightnes_00" - did you mean "shade_lightness_00"?'
		);
		// with none close, the message says which names a theme sets
		assert.strictEqual(
			message('brand_red'),
			'unknown variable "brand_red" - a theme sets fuz_css\'s variables and those the build configures in `variables`'
		);
		// a configured name is suggested too
		assert.strictEqual(
			message('brand_pedra', { variables: [{ name: 'brand_piedra', base: '#333' }] }),
			'unknown variable "brand_pedra" - did you mean "brand_piedra"?'
		);
		// an internal intermediate's public spelling gets the pointer to the knobs alone
		assert.strictEqual(
			message('palette_lightness_30'),
			'unknown variable "palette_lightness_30" - the ramp intermediates are internal (--_palette_lightness_30), so a theme steers the ramps through their knobs and color stops instead'
		);
	});

	test("a configured set's names are known, its internal ones aside", () => {
		const theme = { name: 't', variables: [{ name: 'brand_piedra', base: '#333' }] };
		const unknown = (options?: LintThemeOptions) =>
			lint_theme(theme, options)
				.filter((i) => i.code === 'variable_unknown')
				.map((i) => i.variable);

		assert.deepEqual(unknown(), ['brand_piedra']);
		assert.deepEqual(unknown({ variables: [{ name: 'brand_piedra', base: '#444' }] }), []);
		// an internal configured name doesn't make its public spelling settable
		assert.deepEqual(unknown({ variables: [{ name: '_brand_piedra', base: '#444' }] }), [
			'brand_piedra'
		]);
	});

	test('a malformed StyleVariable is an error', () => {
		// light === dark trips the schema refine
		const issues = lint_theme({
			name: 't',
			variables: [{ name: 'chroma_scale', base: '1', dark: '1' }]
		});
		assert.isTrue(
			issues.some(
				(i) =>
					i.level === 'error' && i.code === 'variable_malformed' && i.variable === 'chroma_scale'
			)
		);
	});

	test('an out-of-range number is a warning, not an error', () => {
		const issues = lint_theme({ name: 't', variables: [{ name: 'chroma_scale', base: '5' }] });
		assert.isTrue(
			issues.some(
				(i) =>
					i.level === 'warning' && i.code === 'value_out_of_range' && i.variable === 'chroma_scale'
			)
		);
		assert.isFalse(issues.some((i) => i.level === 'error'));
	});

	test('a knob warning names the slot it read', () => {
		const messages = (variable: StyleVariable): Array<string> =>
			lint_theme({ name: 't', variables: [variable] }).map((i) => i.message);
		assert.isTrue(
			messages({ name: 'chroma_scale', base: '5' }).some((m) =>
				m.startsWith("chroma_scale base 5 is outside the knob's range")
			)
		);
		assert.isTrue(
			messages({ name: 'chroma_scale', base: '1', dark: '5' }).some((m) =>
				m.startsWith("chroma_scale dark 5 is outside the knob's range")
			)
		);
	});

	test('a bad enum value is a warning', () => {
		const issues = lint_theme({
			name: 't',
			variables: [{ name: 'border_style', base: 'wavy' }]
		});
		assert.isTrue(
			issues.some(
				(i) => i.level === 'warning' && i.code === 'value_invalid' && i.variable === 'border_style'
			)
		);
		assert.isFalse(issues.some((i) => i.level === 'error'));
	});

	test('a var(--hue_X) binding on a hue knob is accepted', () => {
		assert.deepEqual(
			lint_theme({ name: 't', variables: [{ name: 'hue_accent', base: 'var(--hue_d)' }] }),
			[]
		);
	});

	test('the default variables lint clean', () => {
		// the defaults are the reference values, so a warning here is a lint
		// false positive (derived defaults are var() references and calc()s);
		// the intermediates are left out, since a theme can't set them
		const variables = default_variables.filter((v) => !INTERNAL_VARIABLE_NAME_MATCHER.test(v.name));
		assert.deepEqual(lint_theme({ name: 't', variables }), []);
	});

	test('setting a ramp intermediate is an error naming it', () => {
		for (const name of ['_palette_lightness_30', '_chroma_shape_50', '_text_lightness_95']) {
			const issues = lint_theme({ name: 't', variables: [{ name, base: '0.5' }] });
			assert.strictEqual(issues.length, 1, name);
			assert.strictEqual(issues[0]!.level, 'error');
			assert.strictEqual(issues[0]!.code, 'variable_malformed');
			assert.strictEqual(issues[0]!.variable, name);
			assert.include(issues[0]!.message, 'internal ramp variable');
		}
	});

	test('a palette chroma intermediate is an error, the declared form included', () => {
		for (const base of ['0.05', render_chroma_stop_css('50')]) {
			const issues = lint_theme({
				name: 't',
				variables: [{ name: '_palette_chroma_50', base }]
			});
			assert.strictEqual(issues.length, 1, base);
			assert.strictEqual(issues[0]!.level, 'error');
			assert.strictEqual(issues[0]!.code, 'variable_malformed');
			assert.include(issues[0]!.message, 'internal ramp variable');
		}
	});

	test('a contextual hook is a warning, not an unknown variable', () => {
		const local = lint_theme({
			name: 't',
			variables: [{ name: 'button_fill', base: 'red' }]
		});
		assert.strictEqual(local.length, 1);
		assert.strictEqual(local[0]!.level, 'warning');
		assert.strictEqual(local[0]!.code, 'variable_hook');
		assert.strictEqual(local[0]!.variable, 'button_fill');
		assert.include(local[0]!.message, 'never reaches');
		const inherited = lint_theme({
			name: 't',
			variables: [{ name: 'flow_margin', base: '0' }]
		});
		assert.strictEqual(inherited.length, 1);
		assert.strictEqual(inherited[0]!.level, 'warning');
		assert.strictEqual(inherited[0]!.code, 'variable_hook');
		assert.include(inherited[0]!.message, 'retunes every element');
		// the knob-tier hook is a theme variable
		assert.deepEqual(
			lint_theme({ name: 't', variables: [{ name: 'heading_font_weight', base: '700' }] }),
			[]
		);
		assert.isFalse(known_theme_variable_names.has('flow_margin'));
	});

	test('the known names leave out the intermediates', () => {
		for (const name of known_theme_variable_names) {
			assert.notMatch(name, INTERNAL_VARIABLE_NAME_MATCHER, name);
		}
		assert.isTrue(known_theme_variable_names.has('palette_lightness_00'));
		assert.isTrue(known_theme_variable_names.has('palette_a_50'));
	});

	test('the public spelling of an intermediate is unknown, with a pointer', () => {
		const issues = lint_theme({
			name: 't',
			variables: [{ name: 'palette_lightness_30', base: '0.5' }]
		});
		assert.strictEqual(issues.length, 1);
		assert.strictEqual(issues[0]!.level, 'error');
		assert.strictEqual(issues[0]!.code, 'variable_unknown');
		assert.include(issues[0]!.message, 'unknown variable "palette_lightness_30"');
		assert.include(issues[0]!.message, '--_palette_lightness_30');
	});

	test('a var() reference passes the hue, enum, and time lints', () => {
		assert.deepEqual(
			lint_theme({
				name: 't',
				variables: [
					{ name: 'hue_positive', base: 'var(--hue_j)' },
					{ name: 'button_border_style', base: 'var(--border_style)' },
					{ name: 'duration_xs', base: 'var(--duration_sm)' }
				]
			}),
			[]
		);
	});

	test('a time knob takes milliseconds, range-checked in seconds', () => {
		assert.deepEqual(
			lint_theme({ name: 't', variables: [{ name: 'duration_xs', base: '80ms' }] }),
			[]
		);
		const issues = lint_theme({
			name: 't',
			variables: [{ name: 'duration_xs', base: '90000ms' }]
		});
		assert.isTrue(
			issues.some(
				(i) =>
					i.level === 'warning' && i.code === 'value_out_of_range' && i.variable === 'duration_xs'
			)
		);
	});

	test('a number form CSS lacks is not a numeric knob value, and never resolves', () => {
		for (const value of ['0x10', '0b11', 'Infinity', '1.']) {
			const issues = lint_theme({
				name: 't',
				variables: [{ name: 'chroma_scale', base: value }]
			});
			assert.isTrue(
				issues.some(
					(i) =>
						i.level === 'warning' && i.code === 'value_invalid' && i.variable === 'chroma_scale'
				),
				value
			);
			// the gates agree with the lint: the value is unchecked, not read as a number
			const report = gate_theme({ name: 't', variables: [{ name: 'hue_a', base: value }] });
			assert.deepEqual(
				report.unchecked.map((u) => u.variable),
				['hue_a'],
				value
			);
		}
	});

	test('every CSS number form is a numeric knob value', () => {
		for (const value of ['1e0', '+1', '.9', '1.0', '1E0']) {
			assert.deepEqual(
				lint_theme({ name: 't', variables: [{ name: 'chroma_scale', base: value }] }),
				[],
				value
			);
		}
	});

	test('scheme stance values lint clean, a stance needing nothing beside it', () => {
		for (const scheme of ['light', 'dark'] as const) {
			assert.deepEqual(lint_theme({ name: 't', variables: [], scheme }), []);
		}
		const issues = lint_theme({ name: 't', variables: [], scheme: 'dusk' as 'dark' });
		assert.isTrue(issues.some((i) => i.level === 'error' && i.code === 'theme_malformed'));
	});

	test("a 'dual' scheme is malformed, since a theme with both schemes has none", () => {
		assert.deepEqual(lint_theme({ name: 't', variables: [], scheme: 'dual' }), [
			{
				level: 'error',
				code: 'theme_malformed',
				message: "scheme: expected 'light' or 'dark', or no scheme for a theme with both"
			}
		]);
	});

	test('a scheme_mirror on a theme is an error - the mirror is derived, never wire data', () => {
		const { theme, scheme_mirror } = resolve_theme_stance({
			name: 't',
			variables: [],
			scheme: 'dark'
		});
		const issues = lint_theme({ ...theme, scheme_mirror });
		assert.isTrue(
			issues.some(
				(i) =>
					i.level === 'error' && i.code === 'theme_malformed' && i.message.includes('scheme_mirror')
			)
		);
	});

	test('a dark slot under a single-scheme stance is a warning, not an error', () => {
		for (const scheme of ['light', 'dark'] as const) {
			const issues = lint_theme({
				name: 't',
				scheme,
				variables: [{ name: 'neutral_chroma', base: '0.02', dark: '0.03' }]
			});
			assert.isTrue(
				issues.some(
					(i) =>
						i.level === 'warning' &&
						i.code === 'stance_dark_slot' &&
						i.variable === 'neutral_chroma'
				)
			);
			assert.isFalse(issues.some((i) => i.level === 'error'));
		}
		// single-slot stanced and dual-slot unstanced themes stay clean
		assert.deepEqual(
			lint_theme({
				name: 't',
				scheme: 'dark',
				variables: [{ name: 'neutral_chroma', base: '0.02' }]
			}),
			[]
		);
		assert.deepEqual(
			lint_theme({
				name: 't',
				variables: [{ name: 'neutral_chroma', base: '0.02', dark: '0.03' }]
			}),
			[]
		);
	});

	test('an intent has no chroma multiplier to set', () => {
		for (const intent of intent_variants) {
			const name = `${intent}_chroma_scale`;
			const issues = lint_theme({ name: 't', variables: [{ name, base: '0.5' }] });
			assert.deepEqual(
				issues.map((i) => [i.level, i.code, i.variable]),
				[['error', 'variable_unknown', name]]
			);
		}
	});

	test('binding an intent to a muted letter is no issue', () => {
		assert.deepEqual(
			lint_theme({
				name: 't',
				variables: [
					{ name: 'hue_accent', base: 'var(--hue_f)' },
					// brown sits near the default orange caution
					{ name: 'hue_caution', base: 'var(--hue_e)' },
					{ name: 'palette_c_chroma_scale', base: '0.5' }
				]
			}),
			[]
		);
	});

	const separation_warnings = (theme: Theme): Array<string> =>
		lint_theme(theme)
			.filter((i) => i.level === 'warning' && i.code === 'accent_on_status_hue')
			.map((i) => i.message);

	test('an accent bound to a status slot warns that the two render alike', () => {
		// hue_positive defaults to var(--hue_b)
		const warnings = separation_warnings({
			name: 't',
			variables: [{ name: 'hue_accent', base: 'var(--hue_b)' }]
		});
		assert.strictEqual(warnings.length, 1);
		assert.include(warnings[0], 'hue_positive');
	});

	test('rebinding the status clears the accent separation warning', () => {
		assert.deepEqual(
			separation_warnings({
				name: 't',
				variables: [
					{ name: 'hue_accent', base: 'var(--hue_c)' },
					{ name: 'hue_negative', base: 'var(--hue_g)' },
					// red is also near the default orange caution
					{ name: 'hue_caution', base: 'var(--hue_e)' }
				]
			}),
			[]
		);
	});

	test('a unitless length warns, and a bare 0 only where the styles need its unit', () => {
		const length_warnings = (name: string, base: string): number =>
			lint_theme({ name: 't', variables: [{ name, base }] }).filter(
				(i) =>
					i.level === 'warning' && i.code === 'value_invalid' && i.message.includes('needs a unit')
			).length;
		assert.strictEqual(length_warnings('border_radius_min', '0'), 1);
		assert.strictEqual(length_warnings('space_lg', '0'), 1);
		assert.strictEqual(length_warnings('space_lg', '0px'), 0);
		assert.strictEqual(length_warnings('border_radius_min', '0rem'), 0);
		assert.strictEqual(length_warnings('border_radius_min', '0.5rem'), 0);
		assert.strictEqual(length_warnings('outline_offset', '0'), 0);
		assert.strictEqual(length_warnings('outline_offset', '2'), 1);
		assert.strictEqual(length_warnings('control_radius', 'var(--border_radius_md)'), 0);
	});

	test('the accent separation threshold splits a near-clone from a neighbor', () => {
		const distance = (a: number, b: number): number =>
			Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
		// a red accent beside the default orange caution warns
		assert.isAbove(ACCENT_STATUS_HUE_SEPARATION, distance(PALETTE_HUES.c, PALETTE_HUES.h));
		// a pink accent beside the default red negative doesn't
		assert.isAtMost(ACCENT_STATUS_HUE_SEPARATION, distance(PALETTE_HUES.g, PALETTE_HUES.c));
		// and the default theme clears it
		assert.deepEqual(separation_warnings({ name: 't', variables: [] }), []);
		const at = (angle: number): Array<string> =>
			separation_warnings({ name: 't', variables: [{ name: 'hue_accent', base: String(angle) }] });
		// hue_info defaults to var(--hue_i)
		assert.strictEqual(at(PALETTE_HUES.i + ACCENT_STATUS_HUE_SEPARATION - 1).length, 1);
		assert.deepEqual(at(PALETTE_HUES.i + ACCENT_STATUS_HUE_SEPARATION), []);
	});

	test('the accent separation distance wraps the hue circle in any range', () => {
		// hue_negative bound to pink, which sits just under a full turn
		const near_pink = (angle: number): number =>
			separation_warnings({
				name: 't',
				variables: [
					{ name: 'hue_accent', base: String(angle) },
					{ name: 'hue_negative', base: 'var(--hue_g)' }
				]
			}).length;
		assert.strictEqual(near_pink((PALETTE_HUES.g + 5) % 360), 1);
		// the same angle a turn or two away, on either side of zero
		assert.strictEqual(near_pink(PALETTE_HUES.g - 720), 1);
		assert.strictEqual(near_pink(PALETTE_HUES.g + 720), 1);
		assert.strictEqual(near_pink(PALETTE_HUES.g - 180), 0);
	});

	test('a stanced theme names its one scheme in the separation warning', () => {
		const warnings = separation_warnings({
			name: 't',
			scheme: 'dark',
			variables: [{ name: 'hue_accent', base: 'var(--hue_b)' }]
		});
		assert.strictEqual(warnings.length, 1);
		assert.include(warnings[0], 'hue_positive in dark');
	});

	test('a hue that resolves to no number is skipped by the separation lint', () => {
		assert.deepEqual(
			separation_warnings({
				name: 't',
				variables: [{ name: 'hue_accent', base: `${PALETTE_HUES.c}deg` }]
			}),
			[]
		);
	});

	test('a monochrome or grayscale palette draws no separation warning', () => {
		// every slot at one angle is monochrome on purpose, and a palette with
		// no chroma has no hue for two intents to collide on
		assert.deepEqual(separation_warnings(create_monochrome_theme(70)), []);
		assert.deepEqual(
			separation_warnings({
				name: 't',
				variables: [
					{ name: 'hue_accent', base: 'var(--hue_c)' },
					{ name: 'chroma_scale', base: '0' }
				]
			}),
			[]
		);
	});

	test('an accent that collides in one scheme only still warns, naming that scheme', () => {
		const warnings = separation_warnings({
			name: 't',
			variables: [{ name: 'hue_accent', base: 'var(--hue_a)', dark: 'var(--hue_b)' }]
		});
		assert.strictEqual(warnings.length, 1);
		assert.include(warnings[0], 'hue_positive in dark');
	});

	test('the separation lint reads the configured set beneath the theme', () => {
		const lint_over = (theme: Theme, ...variables: Array<StyleVariable>): Array<string> =>
			lint_theme(theme, { variables })
				.filter((i) => i.code === 'accent_on_status_hue')
				.map((i) => i.message);
		const empty: Theme = { name: 't', variables: [] };
		// red turned blue, beside the default accent
		const collides = { name: 'hue_c', base: '250' };
		const expected = separation_warnings({ name: 't', variables: [collides] });
		assert.lengthOf(expected, 1);
		assert.deepEqual(lint_over(empty, collides), expected);
		// the theme's own value wins over the set's
		const apart = { name: 'hue_c', base: String(PALETTE_HUES.c) };
		assert.deepEqual(lint_over({ name: 't', variables: [apart] }, collides), []);
		// a reference to a variable of the set resolves
		const red = String(PALETTE_HUES.c);
		const on_red = separation_warnings({
			name: 't',
			variables: [{ name: 'hue_accent', base: red }]
		});
		assert.isAbove(on_red.length, 0);
		assert.deepEqual(
			lint_over(
				{ name: 't', variables: [{ name: 'hue_accent', base: 'var(--brand_hue)' }] },
				{ name: 'brand_hue', base: red }
			),
			on_red
		);
	});

	test('the separation lint reads a repeated name slot by slot', () => {
		const repeated: Array<StyleVariable> = [
			{ name: 'hue_accent', dark: String(PALETTE_HUES.c) },
			{ name: 'hue_accent', base: '250' }
		];
		for (const variables of [repeated, repeated.toReversed()]) {
			const warnings = separation_warnings({ name: 't', variables });
			assert.isAbove(warnings.length, 0);
			assert.isTrue(warnings.every((w) => w.includes(' in dark ')));
		}
	});

	test('no shipped theme puts its accent on a status hue', () => {
		for (const theme of shipped_base_themes) {
			assert.deepEqual(separation_warnings(theme), [], theme.name);
		}
	});
});

describe('lint_theme ramp endpoints', () => {
	const endpoint_issues = (
		variables: Array<StyleVariable>,
		options?: LintThemeOptions,
		scheme?: Theme['scheme']
	): Array<string> =>
		lint_theme({ name: 't', variables, ...(scheme && { scheme }) }, options)
			.filter((i) => i.code === 'endpoint_base_only')
			.map((i) => i.message);

	const message = (name: string, dark: string): string =>
		`"${name}" has only a base value, so it applies in dark too, where this end of the ramp is at the opposite extreme - add a dark value (the default's is ${dark})`;

	const endpoints = default_variables.filter((v) =>
		/^(?:palette|shade|text)_lightness_(?:00|100)$/u.test(v.name)
	);

	test('a base alone warns on each end of each ramp, naming the default dark value', () => {
		assert.lengthOf(endpoints, 6);
		for (const { name, base, dark } of endpoints) {
			assert.ok(base);
			assert.ok(dark);
			assert.deepEqual(lint_theme({ name: 't', variables: [{ name, base }] }), [
				{
					level: 'warning',
					code: 'endpoint_base_only',
					message: message(name, dark),
					variable: name
				}
			]);
		}
	});

	test('the message reads as written', () => {
		assert.deepEqual(endpoint_issues([{ name: 'shade_lightness_00', base: '0.95' }]), [
			'"shade_lightness_00" has only a base value, so it applies in dark too, where this end of the ramp is at the opposite extreme - add a dark value (the default\'s is 0.171)'
		]);
	});

	test('both slots, a dark slot alone, and a stance are silent', () => {
		assert.deepEqual(
			endpoint_issues([{ name: 'shade_lightness_00', base: '0.95', dark: '0.2' }]),
			[]
		);
		assert.deepEqual(endpoint_issues([{ name: 'shade_lightness_00', dark: '0.2' }]), []);
		for (const scheme of ['light', 'dark'] as const) {
			assert.deepEqual(
				endpoint_issues([{ name: 'shade_lightness_00', base: '0.5' }], {}, scheme),
				[]
			);
		}
	});

	test('a curve is no endpoint', () => {
		assert.deepEqual(endpoint_issues([{ name: 'shade_lightness_curve', base: '1' }]), []);
	});

	test('a repeated name is read slot by slot, as it renders', () => {
		const name = 'shade_lightness_00';
		// the earlier entry's dark value still renders, so nothing is missing
		const repeated = [
			{ name, base: '0.96', dark: '0.2' },
			{ name, base: '0.95' }
		];
		const css = render_theme_style({ name: 't', variables: repeated });
		assert.match(css, /:root\.dark[^{]*\{\s*--shade_lightness_00: 0\.2;/u);
		assert.deepEqual(endpoint_issues(repeated), []);
		assert.deepEqual(endpoint_issues(repeated.toReversed()), []);
		// with no dark value in any entry it warns, once
		assert.deepEqual(
			endpoint_issues([
				{ name, base: '0.96' },
				{ name, base: '0.95' }
			]),
			[message(name, '0.171')]
		);
	});

	test('a base that references a variable warns only when both schemes resolve alike', () => {
		const name = 'shade_lightness_00';
		// this end differs per scheme, so the reference does too
		assert.deepEqual(endpoint_issues([{ name, base: 'var(--text_lightness_00)' }]), []);
		// a reference to one value for both is the same mistake as a literal
		assert.deepEqual(
			endpoint_issues([
				{ name, base: 'var(--text_lightness_00)' },
				{ name: 'text_lightness_00', base: '0.95' }
			]),
			[message(name, '0.171'), message('text_lightness_00', '0.146')]
		);
		// one the lint can't evaluate isn't guessed at
		assert.deepEqual(endpoint_issues([{ name, base: 'var(--brand_ground)' }]), []);
	});

	test("a reference resolves through the configured set, as a build's does", () => {
		const name = 'shade_lightness_00';
		const brand = [{ name, base: 'var(--brand_ground)' }];
		const text = [{ name, base: 'var(--text_lightness_00)' }];
		const text_dark = [...text, { name: 'text_lightness_00', dark: '0.3' }];
		const warns = [message(name, '0.171')];
		const cases: Array<
			[
				label: string,
				theme_variables: Array<StyleVariable>,
				variables: Array<StyleVariable>,
				expected: Array<string>
			]
		> = [
			["one value of the build's own", brand, [{ name: 'brand_ground', base: '0.95' }], warns],
			[
				"a value per scheme of the build's own",
				brand,
				[{ name: 'brand_ground', base: '0.95', dark: '0.2' }],
				[]
			],
			[
				'a default the set flattens to one value',
				text,
				[...default_variables, { name: 'text_lightness_00', base: '0.95' }],
				warns
			],
			[
				'a default the set splits per scheme',
				[{ name, base: 'var(--chroma_scale)' }],
				[...default_variables, { name: 'chroma_scale', base: '0.95', dark: '0.2' }],
				[]
			],
			[
				'a base in the theme replaces both slots of the set',
				[...brand, { name: 'brand_ground', base: '0.9' }],
				[{ name: 'brand_ground', base: '0.95', dark: '0.2' }],
				warns
			],
			// the set's base stays beneath a dark slot alone, and here equals it
			[
				'a dark slot alone in the theme keeps the base of the set',
				text_dark,
				[{ name: 'text_lightness_00', base: '0.3' }],
				warns
			],
			[
				'a repeated name in the set counts as its last entry',
				brand,
				[
					{ name: 'brand_ground', base: '0.95', dark: '0.2' },
					{ name: 'brand_ground', base: '0.95' }
				],
				warns
			]
		];
		for (const [label, theme_variables, variables, expected] of cases) {
			assert.deepEqual(endpoint_issues(theme_variables, { variables }), expected, label);
		}
		// a referenced name the theme repeats merges slot by slot
		assert.deepEqual(
			endpoint_issues([
				...text,
				{ name: 'text_lightness_00', base: '0.9', dark: '0.2' },
				{ name: 'text_lightness_00', base: '0.95' }
			]),
			[]
		);
		// an entry that spells out an undefined slot keeps the earlier one's value
		assert.deepEqual(
			endpoint_issues([
				{ name, base: 'var(--text_lightness_00)' },
				{ name: 'text_lightness_00', base: '0.9', dark: '0.2' },
				{ name: 'text_lightness_00', base: '0.95', dark: undefined }
			]),
			[]
		);
	});

	test('a malformed entry in the configured set is passed over', () => {
		const name = 'shade_lightness_00';
		const variables = [
			null,
			{ base: '1' },
			{ name: 3, base: '1' },
			{ name: 'brand_ground', base: 0.95 },
			{ name: 'text_lightness_00', dark: null }
		] as unknown as Array<StyleVariable>;
		// a value a stylesheet can't hold is none, so the reference to it isn't guessed at
		assert.deepEqual(endpoint_issues([{ name, base: 'var(--brand_ground)' }], { variables }), []);
		assert.deepEqual(endpoint_issues([{ name, base: '0.95' }], { variables }), [
			message(name, '0.171')
		]);
	});

	test('a configured set changes the default the message names', () => {
		const name = 'shade_lightness_00';
		const theme_variables = [{ name, base: '0.95' }];
		assert.deepEqual(
			endpoint_issues(theme_variables, {
				variables: [...default_variables, { name, base: '0.98', dark: '0.12' }]
			}),
			[message(name, '0.12')]
		);
		// a set that leaves the name out, or gives it no dark value a stylesheet
		// can hold, falls back
		for (const variables of [
			[],
			[{ name, base: '0.98' }],
			[{ name, base: '0.98', dark: '' }],
			[{ name, base: '0.98', dark: ' ' }],
			[{ name, base: '0.98', dark: '0.1; }' }]
		]) {
			assert.deepEqual(endpoint_issues(theme_variables, { variables }), [message(name, '0.171')]);
		}
	});

	test('no shipped theme trips it, alone or under high contrast', () => {
		for (const theme of shipped_themes) {
			for (const t of [theme, compose_themes(theme, high_contrast_theme)]) {
				assert.deepEqual(endpoint_issues(t.variables, {}, t.scheme), [], t.name);
			}
		}
	});
});

describe('lint_theme references', () => {
	const references = (
		variables: Array<StyleVariable>,
		options?: LintThemeOptions
	): Array<[string | undefined, string]> =>
		lint_theme({ name: 't', variables }, options)
			.filter((i) => i.code === 'value_reference_unknown')
			.map((i) => [i.variable, i.message]);

	test('an unknown variable is reported by slot, with a near name when there is one', () => {
		const start = (slot: string, name: string): string =>
			`text_color ${slot} references "--${name}", which isn't one of fuz_css's variables, the build's \`variables\`, or the theme's own - `;
		assert.deepEqual(
			references([{ name: 'text_color', base: 'var(--shade_4O)', dark: 'var( --brand )' }]),
			[
				['text_color', start('base', 'shade_4O') + 'did you mean "--shade_40"?'],
				[
					'text_color',
					start('dark', 'brand') + 'add it to `variables`, or give the reference a fallback'
				]
			]
		);
	});

	test.each([
		['a default', 'var(--shade_40)'],
		['an internal default', 'calc(var(--_shade_lightness_30) * 1)'],
		['a hook', 'var(--heading_font_weight) var(--font_size)'],
		['a fallback', 'var(--brand, red)'],
		['a fallback that never renders', 'var(--shade_40, color-mix(in oklab, var(--brand), red))'],
		[
			'a reference after a call in such a fallback',
			'var(--shade_40, color-mix(in oklab, rgb(1 2 3), var(--brand)))'
		],
		['a string or url', '"var(--brand)" url(var--brand) url("var(--brand)")']
	])('%s is not reported', (_label, base) => {
		assert.deepEqual(references([{ name: 'text_color', base }]), []);
	});

	test("the build's variables and the theme's own are known", () => {
		const variables = [{ name: 'text_color', base: 'var(--brand)' }];
		assert.lengthOf(references(variables), 1);
		assert.deepEqual(references(variables, { variables: [{ name: 'brand', base: 'red' }] }), []);
		assert.deepEqual(references([...variables, { name: 'brand', base: 'red' }]), []);
	});

	test('a reference beside or inside a fallback is still read', () => {
		for (const base of [
			'calc(var(--shade_40, (1px)) + var(--brand))',
			'var(--other, var(--brand))',
			// a hook has no value until something sets it
			'var(--heading_font_weight, var(--brand))'
		]) {
			const names = references([{ name: 'text_color', base }]).map(
				([, message]) => /"--(\w+)"/.exec(message)![1]
			);
			assert.deepEqual(names, ['brand']);
		}
	});

	test('no shipped theme has one', () => {
		for (const theme of shipped_themes) assert.deepEqual(references(theme.variables), []);
	});
});

describe('the lengths where a bare 0 needs a unit', () => {
	/** Each declaration of the shipped CSS and variables, with the variable it sets, if any. */
	const declarations: Array<[name: string | null, value: string]> = [
		...default_variables.flatMap((v): Array<[string, string]> =>
			[v.base, v.dark].flatMap((value) => (value ? [[v.name, value]] : []))
		),
		...[
			readFileSync('src/lib/style.css', 'utf8'),
			...Object.values(css_class_definitions).flatMap((d) => [
				(d as { declaration?: string }).declaration ?? '',
				(d as { ruleset?: string }).ruleset ?? ''
			])
		].flatMap((css) =>
			[...strip_css_comments(css).matchAll(/([-\w]+)\s*:\s*([^;{}]+)(?=[;}]|$)/g)].map(
				(m): [string | null, string] => [m[1]!.startsWith('--') ? m[1]!.slice(2) : null, m[2]!]
			)
		)
	];

	const to_references = (value: string): Array<string> =>
		[...value.matchAll(/var\(\s*--([\w-]+)/g)].map((m) => m[1]!);

	/** The variables a value reads in a `min()`, `max()`, or `clamp()`, or a bracket with a sum. */
	const to_summed_references = (value: string): Array<string> => {
		const names: Array<string> = [];
		const opened: Array<number> = [];
		for (let i = 0; i < value.length; i++) {
			if (value[i] === '(') opened.push(i);
			if (value[i] !== ')') continue;
			const start = opened.pop()!;
			const inner = value.slice(start + 1, i);
			let own = inner;
			while (own !== (own = own.replace(/\([^()]*\)/g, '')));
			if (/\b(?:min|max|clamp)$/.test(value.slice(0, start)) || /\s[-+]\s/.test(own)) {
				names.push(...to_references(inner));
			}
		}
		return names;
	};

	test('are the ones the shipped CSS reads in a sum, max(), min(), or clamp()', () => {
		const needed = new Set(declarations.flatMap(([, value]) => to_summed_references(value)));
		// a variable that's read there passes its own references on; the set grows as it's read
		for (const needed_name of needed) {
			for (const [name, value] of declarations) {
				if (name === needed_name) for (const r of to_references(value)) needed.add(r);
			}
		}
		const lengths = theme_knobs.flatMap((k) => (k.kind === 'length' ? k.name : []));
		assert.sameMembers(
			lengths.filter((name) =>
				lint_theme({ name: 't', variables: [{ name, base: '0' }] }).some(
					(i) => i.code === 'value_invalid'
				)
			),
			lengths.filter((name) => needed.has(name))
		);
		assert.isTrue(needed.has('border_radius_min'));
	});

	test('the message says why a 0 needs one', () => {
		assert.deepEqual(
			lint_theme({ name: 't', variables: [{ name: 'space_lg', base: '0' }] }).map((i) => i.message),
			[
				'space_lg base "0" needs a unit, like 0px - the styles read it in a calc() or max() that a bare 0 makes invalid'
			]
		);
	});
});

describe('lint_theme codes', () => {
	// every code with its one level, typed so a new code must be listed
	const code_levels: Record<ThemeLintCode, 'error' | 'warning'> = {
		theme_malformed: 'error',
		variable_malformed: 'error',
		variable_unknown: 'error',
		variable_hook: 'warning',
		stance_dark_slot: 'warning',
		endpoint_base_only: 'warning',
		value_out_of_range: 'warning',
		value_invalid: 'warning',
		value_reference_unknown: 'warning',
		accent_on_status_hue: 'warning'
	};

	// one row per producer, each naming the code it must produce
	const cases: Array<[label: string, theme: unknown, code: ThemeLintCode]> = [
		['a blank name', { name: '', variables: [] }, 'theme_malformed'],
		['an unknown top-level key', { name: 't', variables: [], extra: 1 }, 'theme_malformed'],
		['not an object', 'theme', 'theme_malformed'],
		['a variables that is not an array', { name: 't', variables: 'x' }, 'theme_malformed'],
		['a missing variables', { name: 't' }, 'theme_malformed'],
		['a bad entry', { name: 't', variables: [{ name: 'hue_a', base: 1 }] }, 'variable_malformed'],
		[
			'an internal name',
			{ name: 't', variables: [{ name: '_x', base: '1' }] },
			'variable_malformed'
		],
		[
			'a blank value',
			{ name: 't', variables: [{ name: 'hue_a', base: ' ' }] },
			'variable_malformed'
		],
		[
			'an uncontained value',
			{ name: 't', variables: [{ name: 'hue_a', base: '1; } x {' }] },
			'variable_malformed'
		],
		[
			'equal slots',
			{ name: 't', variables: [{ name: 'hue_a', base: '1', dark: '1' }] },
			'variable_malformed'
		],
		['neither slot', { name: 't', variables: [{ name: 'hue_a' }] }, 'variable_malformed'],
		[
			'an unknown key on an entry',
			{ name: 't', variables: [{ name: 'hue_a', base: '1', x: 1 }] },
			'variable_malformed'
		],
		[
			'an unknown name',
			{ name: 't', variables: [{ name: 'nope', base: '1' }] },
			'variable_unknown'
		],
		[
			'the public spelling of an intermediate',
			{ name: 't', variables: [{ name: 'palette_lightness_30', base: '0.5' }] },
			'variable_unknown'
		],
		[
			'a local hook',
			{ name: 't', variables: [{ name: 'button_fill', base: 'red' }] },
			'variable_hook'
		],
		[
			'an inherited hook',
			{ name: 't', variables: [{ name: 'flow_margin', base: '0' }] },
			'variable_hook'
		],
		[
			'a dark slot under a stance',
			{
				name: 't',
				scheme: 'dark',
				variables: [{ name: 'neutral_chroma', base: '0.02', dark: '0.03' }]
			},
			'stance_dark_slot'
		],
		[
			'an end of a ramp with a base alone',
			{ name: 't', variables: [{ name: 'shade_lightness_00', base: '0.95' }] },
			'endpoint_base_only'
		],
		[
			'a number out of range',
			{ name: 't', variables: [{ name: 'chroma_scale', base: '5' }] },
			'value_out_of_range'
		],
		[
			'a number',
			{ name: 't', variables: [{ name: 'chroma_scale', base: 'big' }] },
			'value_invalid'
		],
		[
			'a percent',
			{ name: 't', variables: [{ name: 'disabled_opacity', base: '0.5' }] },
			'value_invalid'
		],
		['a hue', { name: 't', variables: [{ name: 'hue_a', base: '20deg' }] }, 'value_invalid'],
		['a time', { name: 't', variables: [{ name: 'duration_xs', base: 'fast' }] }, 'value_invalid'],
		[
			'an enum',
			{ name: 't', variables: [{ name: 'border_style', base: 'wavy' }] },
			'value_invalid'
		],
		[
			'a unitless length',
			{ name: 't', variables: [{ name: 'outline_offset', base: '2' }] },
			'value_invalid'
		],
		[
			'an unknown reference',
			{ name: 't', variables: [{ name: 'text_color', base: 'var(--nope)' }] },
			'value_reference_unknown'
		],
		[
			'an accent on a status hue',
			{ name: 't', variables: [{ name: 'hue_accent', base: 'var(--hue_b)' }] },
			'accent_on_status_hue'
		]
	];

	test.each(cases)('%s produces its code', (_label, theme, code) => {
		const issues = lint_theme(theme);
		assert.isTrue(
			issues.some((i) => i.code === code),
			JSON.stringify(issues)
		);
	});

	test('each code is produced, always at its one level', () => {
		const produced: Set<ThemeLintCode> = new Set();
		for (const [label, theme] of cases) {
			for (const issue of lint_theme(theme)) {
				produced.add(issue.code);
				assert.strictEqual(issue.level, code_levels[issue.code], `${label}: ${issue.message}`);
			}
		}
		assert.sameMembers([...produced], Object.keys(code_levels));
	});
});
