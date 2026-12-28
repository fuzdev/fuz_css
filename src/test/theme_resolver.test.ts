import { test, assert, describe } from 'vitest';

import { gate_theme } from '#lib/theme_gates.ts';
import { create_theme_resolver } from '#lib/theme_resolver.ts';
import { compile_theme } from '#lib/theme_compile.ts';
import type { StyleVariable, Theme } from '#lib/variable.ts';
import { base_theme } from '#lib/themes/base.ts';
import { marquee_theme } from '#lib/themes/marquee.ts';
import type { ColorScheme } from '#lib/variable_data.ts';
import {
	PALETTE_HUES,
	PALETTE_CHROMA_MULTIPLIERS,
	LIGHTNESS_KNOBS,
	PALETTE_CHROMA_KNOBS,
	NEUTRAL_CHROMA,
	BORDER_CHROMA_MULTIPLIER,
	ramp_lightness,
	ramp_chroma,
	ramp_chroma_shape,
	gamut_chroma
} from '#lib/ramps.ts';

// per-call resolver over the shared resolution core, for direct tests of the
// resolution rules (binding chains, cycles, unresolvable expressions)
const resolve_theme_knob = (theme: Theme, name: string, scheme: ColorScheme): number | null =>
	create_theme_resolver(theme).resolve(name, scheme);

describe('resolution', () => {
	test('intent hues follow their default letter binding', () => {
		assert.strictEqual(resolve_theme_knob(base_theme, 'hue_accent', 'light'), PALETTE_HUES.a);
		assert.strictEqual(resolve_theme_knob(base_theme, 'hue_neutral', 'light'), PALETTE_HUES.f);
	});

	test('binding chains resolve through an explicit override', () => {
		const theme: Theme = {
			name: 't',
			variables: [
				{ name: 'hue_accent', base: 'var(--hue_d)' },
				{ name: 'hue_d', base: '123' }
			]
		};
		assert.strictEqual(resolve_theme_knob(theme, 'hue_accent', 'light'), 123);
	});

	test('an intent follows an overridden default-bound letter', () => {
		const theme: Theme = { name: 't', variables: [{ name: 'hue_a', base: '99' }] };
		assert.strictEqual(resolve_theme_knob(theme, 'hue_accent', 'light'), 99);
	});

	test('chroma multipliers resolve to their defaults and honor pins', () => {
		const empty: Theme = { name: 't', variables: [] };
		assert.strictEqual(
			resolve_theme_knob(empty, 'palette_f_chroma_scale', 'light'),
			PALETTE_CHROMA_MULTIPLIERS.f
		);
		assert.strictEqual(resolve_theme_knob(empty, 'palette_a_chroma_scale', 'light'), 1);
		const pinned: Theme = {
			name: 't',
			variables: [{ name: 'palette_f_chroma_scale', base: '1' }]
		};
		assert.strictEqual(resolve_theme_knob(pinned, 'palette_f_chroma_scale', 'light'), 1);
	});

	test('self and mutual cycles resolve to null without hanging', () => {
		const self: Theme = { name: 't', variables: [{ name: 'hue_a', base: 'var(--hue_a)' }] };
		assert.strictEqual(resolve_theme_knob(self, 'hue_a', 'light'), null);
		const mutual: Theme = {
			name: 't',
			variables: [
				{ name: 'hue_a', base: 'var(--hue_b)' },
				{ name: 'hue_b', base: 'var(--hue_a)' }
			]
		};
		assert.strictEqual(resolve_theme_knob(mutual, 'hue_a', 'light'), null);
	});

	test('a cyclic theme still yields a report, unchecked and incomplete', () => {
		const mutual: Theme = {
			name: 't',
			variables: [
				{ name: 'hue_a', base: 'var(--hue_b)' },
				{ name: 'hue_b', base: 'var(--hue_a)' }
			]
		};
		const report = gate_theme(mutual);
		assert.isFalse(report.complete);
		assert.isAbove(report.unchecked.length, 0);
	});

	test('an unresolvable calc on a lightness knob leaves the affected gates unchecked', () => {
		const theme: Theme = {
			name: 't',
			variables: [{ name: 'text_lightness_curve', base: 'calc(1 + 2)' }]
		};
		assert.strictEqual(resolve_theme_knob(theme, '_text_lightness_50', 'light'), null);
		const report = gate_theme(theme);
		assert.isFalse(report.complete);
		assert.isTrue(report.unchecked.some((u) => u.variable === 'text_lightness_curve'));
	});
});

describe('create_theme_resolver', () => {
	test('resolves the derived border_color_chroma default per scheme', () => {
		const resolver = create_theme_resolver({ name: 't', variables: [] });
		assert.closeTo(
			resolver.resolve('border_color_chroma', 'light')!,
			NEUTRAL_CHROMA.light * BORDER_CHROMA_MULTIPLIER.light,
			1e-9
		);
		assert.closeTo(
			resolver.resolve('border_color_chroma', 'dark')!,
			NEUTRAL_CHROMA.dark * BORDER_CHROMA_MULTIPLIER.dark,
			1e-9
		);
	});

	test('the derivation tracks a theme-pinned neutral_chroma', () => {
		const resolver = create_theme_resolver({
			name: 't',
			variables: [{ name: 'neutral_chroma', base: '0.05' }]
		});
		assert.closeTo(
			resolver.resolve('border_color_chroma', 'light')!,
			0.05 * BORDER_CHROMA_MULTIPLIER.light,
			1e-9
		);
	});

	test('a pinned border_color_chroma wins over the derivation', () => {
		const resolver = create_theme_resolver({
			name: 't',
			variables: [{ name: 'border_color_chroma', base: '0.09' }]
		});
		assert.strictEqual(resolver.resolve('border_color_chroma', 'light'), 0.09);
	});

	test('pinned() reports authored variables only, excluding stance-mirror entries', () => {
		const resolver = create_theme_resolver({
			name: 't',
			variables: [{ name: 'chroma_scale', base: '0.5' }],
			scheme: 'dark'
		});
		assert.isTrue(resolver.pinned('chroma_scale'));
		assert.isFalse(resolver.pinned('shade_lightness_00'));
		// the mirror still resolves through: light reads the dark default
		assert.strictEqual(
			resolver.resolve('shade_lightness_00', 'light'),
			LIGHTNESS_KNOBS.shade.dark.lightness_00
		);
	});

	test('a dark stance derives border_color_chroma identically in both schemes', () => {
		const resolver = create_theme_resolver(marquee_theme);
		const light = resolver.resolve('border_color_chroma', 'light');
		const dark = resolver.resolve('border_color_chroma', 'dark');
		assert.isNotNull(light);
		assert.strictEqual(light, dark);
	});

	test('values outside the color system resolve to null', () => {
		const resolver = create_theme_resolver({ name: 't', variables: [] });
		assert.isNull(resolver.resolve('space_md', 'light'));
		assert.isNull(resolver.resolve('button_shadow', 'light'));
	});
});

describe('values with nothing finite to measure', () => {
	test('a stop a zero curve divides by zero resolves to null, and the rest still resolve', () => {
		const resolver = create_theme_resolver({
			name: 't',
			variables: [{ name: 'palette_lightness_curve', base: '0' }]
		});
		assert.isNull(resolver.resolve('_palette_lightness_70', 'light'));
		assert.isNotNull(resolver.resolve('_palette_lightness_30', 'light'));
		assert.strictEqual(resolver.resolve('palette_lightness_curve', 'light'), 0);
	});

	test('the search for a cause halves the variables, without a search in each step', () => {
		// each resolver built reads the name of every variable it's given, and the
		// cause is last, so every step of the search keeps it and fails to measure
		let reads = 0;
		const cause = {
			get name(): string {
				reads++;
				return 'palette_lightness_curve';
			},
			base: '0'
		};
		const variables = [
			...Array.from({ length: 31 }, (_, i) => ({ name: `brand_${i}`, base: '1' })),
			cause
		];
		const resolver = create_theme_resolver({ name: 't', variables });
		const reads_per_resolver = reads;
		assert.isAbove(reads_per_resolver, 0);
		reads = 0;
		assert.isNull(resolver.resolve('_palette_lightness_70', 'light'));
		assert.strictEqual(reads / reads_per_resolver, Math.log2(variables.length));
	});

	test('a number past what a number holds resolves to null', () => {
		const theme: Theme = { name: 't', variables: [{ name: 'chroma_scale', base: '1e400' }] };
		assert.isNull(create_theme_resolver(theme).resolve('chroma_scale', 'light'));
	});
});

describe('scheme stance', () => {
	test('a dark stance resolves light-scheme knobs to the dark defaults', () => {
		const theme: Theme = { name: 't', variables: [], scheme: 'dark' };
		assert.strictEqual(
			resolve_theme_knob(theme, 'shade_lightness_00', 'light'),
			LIGHTNESS_KNOBS.shade.dark.lightness_00
		);
		assert.strictEqual(
			resolve_theme_knob(theme, 'palette_chroma_max', 'light'),
			PALETTE_CHROMA_KNOBS.dark.chroma_max
		);
	});

	test('an authored value beats the stance mirror', () => {
		const theme: Theme = {
			name: 't',
			variables: [{ name: 'shade_lightness_00', base: '0.5' }],
			scheme: 'dark'
		};
		assert.strictEqual(resolve_theme_knob(theme, 'shade_lightness_00', 'light'), 0.5);
	});
});

describe('ramp intermediates', () => {
	// the schema refuses these names, so the themes here skip it the way
	// untrusted input could; the renderer drops them, so the resolver reads
	// the derived value the page renders
	test('an intermediate a theme sets is ignored', () => {
		const defaults = create_theme_resolver({ name: 't', variables: [] });
		for (const variable of [
			{ name: '_chroma_shape_50', base: '0.5' },
			{ name: '_palette_lightness_30', base: '0.5' },
			{ name: '_shade_lightness_30', dark: '0.5' },
			{ name: '_palette_chroma_40', base: '0.01' }
		]) {
			const resolver = create_theme_resolver({ name: 't', variables: [variable] });
			for (const scheme of ['light', 'dark'] as const) {
				assert.strictEqual(
					resolver.resolve(variable.name, scheme),
					defaults.resolve(variable.name, scheme),
					JSON.stringify(variable)
				);
			}
			assert.isFalse(resolver.pinned(variable.name));
		}
	});

	test('an entry with no name is ignored, not thrown on', () => {
		// untyped data, like a theme loaded from JSON
		const theme = {
			name: 't',
			variables: [{ base: '1' }, { name: 'hue_a', base: '20' }]
		} as unknown as Theme;
		const resolver = create_theme_resolver(theme);
		assert.strictEqual(resolver.resolve('hue_a', 'light'), 20);
		assert.isTrue(gate_theme(theme).entries.length > 0);
	});

	test('a value that is no string is unchecked, not thrown on or read as a number', () => {
		// untyped data, like a theme loaded from JSON
		for (const [name, value, text] of [
			['hue_a', 5, '5'],
			['hue_a', ['5'], '["5"]'],
			['text_color', 5, '5'],
			['palette_a_50', { a: 1 }, '{"a":1}'],
			['border_color', true, 'true'],
			['selection_color', 5, '5'],
			['ink_10', 5, '5']
		] as const) {
			const theme = { name: 't', variables: [{ name, base: value }] } as unknown as Theme;
			assert.deepEqual(
				gate_theme(theme).unchecked.map((u) => [u.variable, u.value]),
				[[name, text]],
				name
			);
			assert.isFalse(compile_theme(theme).gates.complete, name);
		}
	});

	test('a null entry or slot is ignored, as the renderer drops it', () => {
		const theme = {
			name: 't',
			variables: [null, { name: 'hue_a', base: null }, { name: 'text_color', dark: null }]
		} as unknown as Theme;
		assert.deepEqual(gate_theme(theme), gate_theme({ name: 't', variables: [] }));
	});

	test('a repeated name resolves slot by slot, as it renders', () => {
		const repeated: Array<StyleVariable> = [
			{ name: 'hue_a', dark: '20' },
			{ name: 'hue_a', base: '10' }
		];
		for (const variables of [repeated, repeated.toReversed()]) {
			const resolver = create_theme_resolver({ name: 't', variables });
			assert.strictEqual(resolver.resolve('hue_a', 'light'), 10);
			assert.strictEqual(resolver.resolve('hue_a', 'dark'), 20);
		}
	});

	test('a repeated name is gated as one entry with both slots', () => {
		const both = gate_theme({
			name: 't',
			variables: [{ name: 'text_color', base: '#eee', dark: '#fff' }]
		});
		assert.isFalse(both.passed);
		assert.deepEqual(
			gate_theme({
				name: 't',
				variables: [
					{ name: 'text_color', base: '#eee' },
					{ name: 'text_color', dark: '#fff' }
				]
			}),
			both
		);
	});

	test('a knob referencing a default of another kind is the one reported, at whatever the default is set to', () => {
		for (const other of [
			{ name: 'text_color', base: '#111' },
			{ name: 'space_md', base: '2rem' },
			{ name: 'text_color', base: 'var(--nope)' }
		]) {
			const { unchecked } = gate_theme({
				name: 't',
				variables: [{ name: 'hue_a', base: `var(--${other.name})` }, other]
			});
			assert.deepInclude(
				unchecked.map((u) => [u.variable, u.value]),
				['hue_a', `var(--${other.name})`]
			);
			assert.lengthOf(
				unchecked.filter((u) => u.variable !== 'hue_a'),
				other.base === 'var(--nope)' ? 1 : 0
			);
		}
		// a number of the wrong form is still at fault itself
		const { unchecked } = gate_theme({
			name: 't',
			variables: [
				{ name: 'hue_a', base: 'var(--hue_b)' },
				{ name: 'hue_b', base: '20deg' }
			]
		});
		assert.sameMembers([...new Set(unchecked.map((u) => u.variable))], ['hue_b']);
	});

	test('a knob referencing a variable with no number is unchecked under its own name', () => {
		for (const value of ['var(--space_md)', 'var(--nope)', 'calc(var(--nope) * 2)']) {
			const { unchecked } = gate_theme({ name: 't', variables: [{ name: 'hue_a', base: value }] });
			assert.deepEqual(
				unchecked.map((u) => [u.variable, u.value, u.reason]),
				[
					[
						'hue_a',
						value,
						'value references a variable with no number, so the gates reading it are skipped'
					]
				]
			);
		}
		// a value it reaches that can't be read is reported under the variable that holds it
		const chain = gate_theme({
			name: 't',
			variables: [
				{ name: 'hue_a', base: 'var(--brand)' },
				{ name: 'brand', base: 'var(--nope)' }
			]
		});
		assert.deepEqual(
			chain.unchecked.map((u) => [u.variable, u.value]),
			[['brand', 'var(--nope)']]
		);
	});

	test('a knob referencing a mirrored default with no number is unchecked under its own name', () => {
		for (const scheme of ['light', 'dark'] as const) {
			for (const value of ['var(--shadow_alpha_30)', 'var(--ink_00)']) {
				const theme: Theme = { name: 't', variables: [{ name: 'hue_a', base: value }] };
				assert.deepEqual(
					gate_theme({ ...theme, scheme }).unchecked,
					gate_theme(theme).unchecked,
					`${scheme} ${value}`
				);
			}
		}
	});

	test('an unset intermediate derives from the knobs', () => {
		const defaults = create_theme_resolver({ name: 't', variables: [] });
		assert.closeTo(
			defaults.resolve('_palette_lightness_30', 'light')!,
			ramp_lightness(LIGHTNESS_KNOBS.palette.light, '30'),
			1e-12
		);
		assert.closeTo(
			defaults.resolve('_palette_chroma_40', 'light')!,
			ramp_chroma(
				'40',
				PALETTE_CHROMA_KNOBS.light,
				ramp_lightness(LIGHTNESS_KNOBS.palette.light, '40')
			),
			1e-12
		);
	});

	test('the shape is 1 at the midpoint and 0 at the ends, following chroma_curve', () => {
		const defaults = create_theme_resolver({ name: 't', variables: [] });
		assert.strictEqual(defaults.resolve('_chroma_shape_50', 'light'), 1);
		assert.strictEqual(defaults.resolve('_chroma_shape_00', 'light'), 0);
		const curved = create_theme_resolver({
			name: 't',
			variables: [{ name: 'chroma_curve', base: '2' }]
		});
		assert.closeTo(curved.resolve('_chroma_shape_20', 'light')!, ramp_chroma_shape('20', 2), 1e-12);
	});

	test('the palette chroma clamp follows its stop lightness', () => {
		const darker = create_theme_resolver({
			name: 't',
			variables: [{ name: 'palette_lightness_curve', base: '0.9' }]
		});
		assert.closeTo(
			darker.resolve('_palette_chroma_60', 'light')!,
			gamut_chroma(darker.resolve('_palette_lightness_60', 'light')!),
			1e-12
		);
	});

	test('the public spelling resolves to nothing', () => {
		const defaults = create_theme_resolver({ name: 't', variables: [] });
		assert.isNull(defaults.resolve('palette_lightness_30', 'light'));
		assert.isNull(defaults.resolve('chroma_shape_50', 'light'));
		assert.isNull(defaults.resolve('palette_chroma_50', 'light'));
	});
});
