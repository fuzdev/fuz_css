import { test, assert, describe } from 'vitest';

import { apply_theme_variables, bake_theme } from '#lib/theme_bake.ts';
import { build_baked_variable_graph, resolve_variables_option } from '#lib/variable_graph.ts';
import type { StyleVariable, Theme } from '#lib/variable.ts';
import type { GenerationDiagnostic } from '#lib/diagnostics.ts';
import { scheme_adaptive_variables } from '#lib/scheme_adaptive_variables.ts';
import { compute_scheme_mirror } from '#lib/theme_stance.ts';
import { compile_theme } from '#lib/theme_compile.ts';
import { configure } from './theme_bake_helpers.ts';
import { default_variables } from '#lib/variables.ts';
import { marquee_theme } from '#lib/themes/marquee.ts';
import { zine_theme } from '#lib/themes/zine.ts';

describe('bake_theme lint', () => {
	const lint = (diagnostics: Array<GenerationDiagnostic>) =>
		diagnostics.filter((d) => d.code === 'theme_lint').map((d) => [d.level, d.message]);

	const UNKNOWN_MESSAGE =
		'Baked theme "j": unknown variable "not_a_variable" - a theme sets fuz_css\'s variables and those the build configures in `variables`';

	test('an unknown variable is a lint error', () => {
		const diagnostics: Array<GenerationDiagnostic> = [];
		bake_theme(
			{ name: 'j', variables: [{ name: 'not_a_variable', base: '1' }] },
			default_variables,
			diagnostics
		);
		assert.deepEqual(lint(diagnostics), [['error', UNKNOWN_MESSAGE]]);
	});

	test("a lint issue is a theme_lint diagnostic, never carrying the issue's own code", () => {
		const diagnostics: Array<GenerationDiagnostic> = [];
		bake_theme(
			{ name: 'j', variables: [{ name: 'not_a_variable', base: '1' }] },
			default_variables,
			diagnostics
		);
		assert.deepEqual(diagnostics, [
			{
				phase: 'generation',
				code: 'theme_lint',
				level: 'error',
				message: UNKNOWN_MESSAGE,
				suggestion: null,
				identifier: 'j',
				locations: null
			}
		]);
	});

	test('a ramp end with a base alone is a theme_lint warning a waiver accepts', () => {
		const bake = (theme_waivers: Array<string>): Array<GenerationDiagnostic> => {
			const diagnostics: Array<GenerationDiagnostic> = [];
			bake_theme(
				{ name: 'j', variables: [{ name: 'shade_lightness_00', base: '0.95' }] },
				default_variables,
				diagnostics,
				theme_waivers
			);
			return diagnostics;
		};
		const reported = bake([]).filter((d) => d.code === 'theme_lint');
		assert.lengthOf(reported, 1);
		assert.strictEqual(reported[0]!.level, 'warning');
		assert.include(reported[0]!.message, '"shade_lightness_00" has only a base value');
		assert.include(reported[0]!.suggestion!, "'endpoint_base_only'");
		const waived = bake(['endpoint_base_only']);
		assert.deepEqual(lint(waived), []);
		assert.isFalse(waived.some((d) => d.code === 'theme_waiver_unused'));
	});

	test('the lint reads the contained theme, so an uncontained slot is reported once', () => {
		const diagnostics: Array<GenerationDiagnostic> = [];
		bake_theme(
			{ name: 'j', variables: [{ name: 'text_color', base: 'red;' }] },
			default_variables,
			diagnostics
		);
		assert.deepEqual(lint(diagnostics), []);
		assert.strictEqual(diagnostics.length, 1);
	});

	test('an entry with neither slot is a lint error, and withholds the unused waiver', () => {
		const diagnostics: Array<GenerationDiagnostic> = [];
		const theme = {
			name: 'j',
			variables: [{ name: 'hue_accent' }, { name: 'not_a_variable', base: '1' }]
		};
		const baked = bake_theme(theme, default_variables, diagnostics, ['nothing matches this']);
		assert.deepEqual(baked.theme.variables, [{ name: 'not_a_variable', base: '1' }]);
		assert.deepEqual(
			diagnostics.map((d) => [d.code, d.level, d.message]),
			[
				[
					'theme_lint',
					'error',
					'Baked theme "j": invalid variable "hue_accent": must have at least one of base or dark'
				],
				['theme_lint', 'error', UNKNOWN_MESSAGE]
			]
		);
	});

	test('a misspelled slot is a lint error', () => {
		const diagnostics: Array<GenerationDiagnostic> = [];
		bake_theme(
			{ name: 'j', variables: [{ name: 'hue_accent', value: '20' }] } as unknown as Theme,
			default_variables,
			diagnostics
		);
		assert.include(
			lint(diagnostics).map(([, message]) => message),
			'Baked theme "j": invalid variable "hue_accent": unknown key "value"'
		);
		assert(diagnostics.every((d) => d.code === 'theme_lint' && d.level === 'error'));
	});

	test('a variables that is not a list is theme_malformed, and nothing is contained', () => {
		const diagnostics: Array<GenerationDiagnostic> = [];
		const baked = bake_theme(
			{ name: 'j', variables: 'nope' } as unknown as Theme,
			default_variables,
			diagnostics
		);
		assert.deepEqual(diagnostics, [
			{
				phase: 'generation',
				code: 'theme_lint',
				level: 'error',
				message: 'Baked theme "j": variables: expected array, received string',
				suggestion: null,
				identifier: 'j',
				locations: null
			}
		]);
		assert.deepEqual(baked.theme.variables, []);
	});

	test('a lint-clean theme adds no lint diagnostics', () => {
		const diagnostics: Array<GenerationDiagnostic> = [];
		bake_theme(marquee_theme, default_variables, diagnostics);
		assert.deepEqual(lint(diagnostics), []);
	});
});

describe('apply_theme_variables', () => {
	const defaults: Array<StyleVariable> = [
		{ name: 'hue_a', base: '210' },
		{ name: 'hue_b', base: '120' },
		{ name: 'shade_00', base: '#fff', dark: '#000' }
	];

	test('returns the input unchanged with no theme', () => {
		assert.strictEqual(apply_theme_variables(defaults, null), defaults);
		assert.strictEqual(apply_theme_variables(defaults, undefined), defaults);
	});

	test("overlays the theme's variables last-wins by name", () => {
		const theme: Theme = { name: 't', variables: [{ name: 'hue_a', base: '30' }] };
		const result = apply_theme_variables(defaults, { theme });
		assert.deepEqual(
			result.find((v) => v.name === 'hue_a'),
			{ name: 'hue_a', base: '30' }
		);
		// untouched names survive, and the set doesn't grow
		assert.lengthOf(result, 3);
		assert.deepEqual(
			result.find((v) => v.name === 'hue_b'),
			{ name: 'hue_b', base: '120' }
		);
	});

	test('appends variables the defaults lack', () => {
		const theme: Theme = { name: 't', variables: [{ name: 'my_brand', base: '#f60' }] };
		const result = apply_theme_variables(defaults, { theme });
		assert.lengthOf(result, 4);
		assert.isDefined(result.find((v) => v.name === 'my_brand'));
	});

	test('the mirror applies first, minus the names the theme sets', () => {
		const result = apply_theme_variables(defaults, {
			theme: {
				name: 't',
				scheme: 'dark',
				variables: [
					{ name: 'shade_00', dark: '#111' },
					{ name: '_hue_a', base: 'x' }
				]
			},
			scheme_mirror: [
				{ name: 'shade_00', base: '#000' },
				{ name: 'hue_a', base: 'mirrored' },
				{ name: 'hue_b', base: 'mirrored' }
			]
		});
		// the theme's dark-only value keeps the default's base beneath it, not
		// the mirror's, which the theme's name shadows
		assert.deepEqual(
			result.find((v) => v.name === 'shade_00'),
			{ name: 'shade_00', base: '#fff', dark: '#111' }
		);
		assert.deepEqual(
			result.find((v) => v.name === 'hue_a'),
			{ name: 'hue_a', base: 'mirrored' }
		);
		assert.deepEqual(
			result.find((v) => v.name === 'hue_b'),
			{ name: 'hue_b', base: 'mirrored' }
		);
		// an internal name in the theme is dropped, as the renderer drops it
		assert.isUndefined(result.find((v) => v.name === '_hue_a'));
	});

	test('build_baked_variable_graph bakes the theme into the graph', () => {
		const theme: Theme = { name: 't', variables: [{ name: 'hue_a', base: '30' }] };
		const graph = build_baked_variable_graph(defaults, theme);
		assert.strictEqual(graph.variables.get('hue_a')!.base_value, '30');
		assert.strictEqual(graph.theme?.theme, theme);
		// a different theme produces a different graph
		const other = build_baked_variable_graph(defaults, {
			name: 't2',
			variables: [{ name: 'hue_a', base: '40' }]
		});
		assert.strictEqual(other.variables.get('hue_a')!.base_value, '40');
	});
});

describe('apply_theme_variables slot semantics', () => {
	const defaults: Array<StyleVariable> = [{ name: 'shade_00', base: '#fff', dark: '#000' }];

	test('a base-only theme value replaces both slots, matching the runtime cascade', () => {
		// at runtime a fuz.theme :root declaration beats the fuz.base :root.dark
		// default by layer order, so the baked entry drops the dark slot
		const result = apply_theme_variables(defaults, {
			theme: { name: 't', variables: [{ name: 'shade_00', base: '#eee' }] }
		});
		assert.deepEqual(result, [{ name: 'shade_00', base: '#eee' }]);
	});

	test("a dark-only theme value keeps the default's base slot", () => {
		// at runtime the theme's :root.dark only shadows under `.dark`, so the
		// light scheme still resolves the default - the baked entry must too
		const result = apply_theme_variables(defaults, {
			theme: { name: 't', variables: [{ name: 'shade_00', dark: '#111' }] }
		});
		assert.deepEqual(result, [{ name: 'shade_00', base: '#fff', dark: '#111' }]);
	});

	test('a name the theme repeats keeps each slot, in either order', () => {
		const repeated: Array<StyleVariable> = [
			{ name: 'text_color', dark: 'var(--brand_dark)' },
			{ name: 'text_color', base: '#111' }
		];
		for (const variables of [repeated, repeated.toReversed()]) {
			const applied = apply_theme_variables(default_variables, { theme: { name: 't', variables } });
			const text_color = applied.find((v) => v.name === 'text_color')!;
			assert.strictEqual(text_color.base, '#111');
			assert.strictEqual(text_color.dark, 'var(--brand_dark)');
		}
	});
});

describe('bake_theme', () => {
	test('a null entry is reported, not thrown on', () => {
		const diagnostics: Array<GenerationDiagnostic> = [];
		const baked = bake_theme(
			{ name: 'j', variables: [null, { name: 'hue_a', base: '250' }] } as unknown as Theme,
			default_variables,
			diagnostics
		);
		assert.deepEqual(baked.theme.variables, [{ name: 'hue_a', base: '250' }]);
		assert.deepEqual(
			diagnostics.map((d) => [d.code, d.level]),
			[['variable_value_uncontained', 'error']]
		);
	});

	test('a null configured variable is reported, not thrown on', () => {
		const variables = resolve_variables_option([null] as unknown as Array<StyleVariable>)!;
		for (const theme of [
			null,
			{ name: 'j', variables: [] },
			{ name: 'j', scheme: 'dark', variables: [] }
		] satisfies Array<Theme | null>) {
			const graph = build_baked_variable_graph(variables, theme, true);
			assert.deepEqual(
				graph.diagnostics.map((d) => [d.code, d.level]),
				[['variable_value_uncontained', 'error']],
				theme?.scheme
			);
			assert.strictEqual(graph.variables.size, default_variables.length);
		}
	});

	test('a stanced theme mirrors the configured variables, not the defaults', () => {
		const adaptive = scheme_adaptive_variables.find((v) => v.name === 'shade_lightness_00')!;
		const custom: StyleVariable = { name: adaptive.name, base: '0.97', dark: '0.11' };
		const configured = [...default_variables.filter((v) => v.name !== adaptive.name), custom];
		const baked = bake_theme({ name: 't', scheme: 'dark', variables: [] }, configured);
		assert.deepEqual(baked.scheme_mirror, compute_scheme_mirror('dark', configured));
		assert.deepEqual(
			baked.scheme_mirror!.find((v) => v.name === adaptive.name),
			{ name: adaptive.name, base: '0.11' }
		);
		// the graph carries the custom value under the stance, in both schemes
		const graph = build_baked_variable_graph(configured, {
			name: 't',
			scheme: 'dark',
			variables: []
		});
		const info = graph.variables.get(adaptive.name)!;
		assert.strictEqual(info.base_value, '0.11');
		assert.isUndefined(info.dark_value);
	});

	test('a dual theme gets no mirror', () => {
		const theme: Theme = { name: 't', variables: [{ name: 'chroma_scale', base: '0.9' }] };
		assert.deepEqual(bake_theme(theme, default_variables), { theme });
	});

	test('the gates report as warnings', () => {
		const diagnostics: Array<GenerationDiagnostic> = [];
		bake_theme(
			{
				name: 'loud',
				variables: [
					{ name: 'chroma_scale', base: '2' },
					{ name: 'hue_j', base: '170deg' }
				]
			},
			default_variables,
			diagnostics
		);
		assert.isTrue(diagnostics.every((d) => d.level === 'warning'));
		// the lint warns on the unitless-hue rule the gates also can't read
		assert.sameMembers(
			[...new Set(diagnostics.map((d) => d.code))],
			['theme_gate_failed', 'theme_gate_unchecked', 'theme_lint']
		);
		// the subject of a baked theme's diagnostics is the theme
		assert.deepEqual([...new Set(diagnostics.map((d) => d.identifier))], ['loud']);
		const failed = diagnostics.find((d) => d.code === 'theme_gate_failed')!;
		// the list leads with the worst contrast failures, ahead of the many
		// gamut ones a vivid theme clips
		assert.match(failed.message, /^Baked theme "loud" fails accessibility gates: contrast /);
		assert.include(failed.message, 'more');
		const unchecked = diagnostics.find((d) => d.code === 'theme_gate_unchecked')!;
		assert.include(unchecked.message, 'hue_j: 170deg');
	});

	const gate_messages = (theme: Theme, configured: Array<StyleVariable>): Array<string> => {
		const diagnostics: Array<GenerationDiagnostic> = [];
		const baked = bake_theme(theme, configured, diagnostics);
		// the baked theme itself stays what was authored
		assert.strictEqual(baked.theme, theme);
		return diagnostics.filter((d) => d.code === 'theme_gate_failed').map((d) => d.message);
	};

	test("the gates measure the configured set's retuned knobs", () => {
		const theme: Theme = { name: 'rot', variables: [{ name: 'hue_a', base: '120' }] };
		const retune: StyleVariable = { name: 'chroma_scale', base: '2' };
		const configured = default_variables.map((v) => (v.name === retune.name ? retune : v));
		assert.deepEqual(gate_messages(theme, default_variables), []);
		const [message] = gate_messages(theme, configured);
		assert.include(message, 'contrast light palette_');
	});

	test("the gates measure the configured set's roles, stops, and what a role points at", () => {
		const theme: Theme = { name: 'plain', variables: [] };
		assert.deepEqual(gate_messages(theme, default_variables), []);
		const cases: Array<[overrides: Array<StyleVariable>, failure: string]> = [
			[[{ name: 'text_color', base: 'var(--text_30)' }], 'contrast light text_color on shade_00'],
			[[{ name: 'text_80', base: 'oklch(0.8 0 0)' }], 'contrast light text_80 on shade_00'],
			[
				[
					{ name: 'border_color', base: 'var(--brand_piedra)' },
					{ name: 'brand_piedra', base: '#fbfbfb' }
				],
				'contrast light border_color vs shade_00'
			]
		];
		for (const [overrides, failure] of cases) {
			const diagnostics: Array<GenerationDiagnostic> = [];
			bake_theme(theme, configure(...overrides), diagnostics);
			assert.deepEqual(
				diagnostics.map((d) => d.code),
				['theme_gate_failed'],
				failure
			);
			assert.include(diagnostics[0]!.message, failure);
		}
	});

	test("the failure list is the report's failures, in order", () => {
		const theme: Theme = { name: 'loud', variables: [{ name: 'chroma_scale', base: '2' }] };
		const [message] = gate_messages(theme, default_variables);
		const { failures } = compile_theme(theme, { variables: default_variables }).gates;
		assert.isAbove(failures.length, 8);
		const listed = failures
			.slice(0, 8)
			.map((e) => `${e.gate} ${e.scheme} ${e.subject} (`)
			.map((prefix) => message!.indexOf(prefix));
		assert.notInclude(listed, -1);
		assert.deepEqual(
			listed,
			listed.toSorted((a, b) => a - b)
		);
		assert.match(message!, new RegExp(`; and ${failures.length - 8} more$`));
	});

	test('a retuned knob folds in re-slotted for a stance', () => {
		const fallback = default_variables.find((v) => v.name === 'palette_lightness_100')!;
		// washes the dark scheme's palette out against its ground
		const retune: StyleVariable = { ...fallback, dark: '0.3' };
		const configured = default_variables.map((v) => (v.name === retune.name ? retune : v));
		const hue: StyleVariable = { name: 'hue_a', base: '120' };
		// the light stance renders the unchanged base slot in both schemes, and
		// the dark stance the retuned dark slot
		assert.deepEqual(
			gate_messages({ name: 'l', scheme: 'light', variables: [hue] }, configured),
			[]
		);
		const dark: Theme = { name: 'd', scheme: 'dark', variables: [hue] };
		assert.deepEqual(gate_messages(dark, default_variables), []);
		assert.lengthOf(gate_messages(dark, configured), 1);
	});

	test("a stanced theme's gates list only the stanced scheme", () => {
		// marquee clips gamut by design, and that's the whole of its bake warning
		const diagnostics: Array<GenerationDiagnostic> = [];
		bake_theme(marquee_theme, default_variables, diagnostics);
		assert.deepEqual(
			diagnostics.map((d) => [d.code, d.identifier]),
			[['theme_gate_failed', 'marquee']]
		);
		const { message } = diagnostics[0]!;
		assert.match(message, /^Baked theme "marquee" fails accessibility gates: gamut dark /);
		assert.notInclude(message, ' light ');
		assert.notInclude(message, 'contrast');
	});

	test("a stanced theme's dark slot that fails is listed in its scheme", () => {
		const [message] = gate_messages(
			{ name: 'split', scheme: 'light', variables: [{ name: 'text_80', dark: '#eeeeee' }] },
			default_variables
		);
		assert.include(message, 'contrast dark text_80 on shade_00');
	});

	test('a transparent input_fill bakes silently', () => {
		const diagnostics: Array<GenerationDiagnostic> = [];
		bake_theme(zine_theme, default_variables, diagnostics);
		assert.deepEqual(diagnostics, []);
	});

	test('a theme that passes everything bakes silently', () => {
		const diagnostics: Array<GenerationDiagnostic> = [];
		bake_theme({ name: 'quiet', variables: [] }, default_variables, diagnostics);
		assert.deepEqual(diagnostics, []);
	});
});
