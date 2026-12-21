import { test, assert, describe } from 'vitest';
import { readFileSync } from 'node:fs';
import {
	oklab_to_srgb,
	oklch_to_srgb,
	srgb_to_oklab,
	type Oklab,
	type RgbUnit
} from '@fuzdev/fuz_util/oklch.ts';

import {
	gate_theme,
	type ThemeGateReport,
	type ThemeGateEntry,
	GATE_BODY_TEXT,
	GATE_DISABLED_TEXT,
	GATE_LINK,
	GATE_UI,
	GATE_FILL_TEXT,
	GATE_SELECTED_TEXT,
	GATE_TONE_TEXT,
	GATE_TONE_TEXT_HIGH_CONTRAST,
	GATE_MUTED_TEXT,
	GATE_MUTED_TEXT_HIGH_CONTRAST,
	GATE_BORDER,
	GATE_BORDER_HIGH_CONTRAST,
	GATE_BORDER_DIVIDER
} from '#lib/theme_gates.ts';
import { lint_theme } from '#lib/theme_lint.ts';
import { compose_themes } from '#lib/theme.ts';
import type { Theme } from '#lib/variable.ts';
import { contrast_modifiers } from '#lib/themes.ts';
import { theme_knob_by_name } from '#lib/knobs.ts';
import { base_theme } from '#lib/themes/base.ts';
import { high_contrast_theme } from '#lib/themes/high_contrast.ts';
import { zine_theme } from '#lib/themes/zine.ts';
import { phosphor_theme } from '#lib/themes/phosphor.ts';
import { marquee_theme } from '#lib/themes/marquee.ts';
import {
	create_monochrome_theme,
	shipped_base_themes,
	shipped_themes
} from './theme_test_helpers.ts';
import {
	HIGH_CONTRAST,
	palette_stop_oklch,
	shade_stop_oklch,
	overlay_alpha,
	BORDER_CONTRAST_REST_SHARE
} from '#lib/ramps.ts';
import { wcag_contrast_ratio } from '#lib/wcag.ts';
import {
	palette_variants,
	intent_variants,
	color_scheme_variants,
	type NumericScaleVariant
} from '#lib/variable_data.ts';

// the `.palette_X` button label on each of its fills: at rest, hovered, and
// pressed by mouse (hovered, so the hovered label) and by keyboard
const button_label_subjects = (slot: string): Array<string> => [
	`${slot}_70 on ${slot} button fill`,
	`${slot}_70 on ${slot} active fill`,
	`${slot}_70 hovered on ${slot} hover fill`,
	`${slot}_70 hovered on ${slot} active fill`
];

// the chip label on its stop-10 tint
const chip_subject = (slot: string): string => `${slot}_60 on ${slot}_10`;

/**
 * Asserts a report's failing contrast entries are exactly the declared
 * exceptions, in emission order - all in light, each within its `margin` of
 * its threshold. Exact, so a regression inside an excepted theme still shows.
 */
const assert_declared_contrast_failures = (
	report: ThemeGateReport,
	expected_subjects: Array<string>,
	margin: number,
	name: string
): void => {
	const contrast = report.entries.filter((e) => e.gate === 'contrast');
	assert.isAbove(contrast.length, 0, `${name}: contrast gates resolved`);
	const failing = contrast.filter((e) => !e.pass);
	assert.deepEqual(
		failing.map((e) => e.subject),
		expected_subjects,
		`${name}: ${JSON.stringify(failing)}`
	);
	for (const e of failing) {
		assert.strictEqual(e.scheme, 'light', `${name}: ${e.subject}`);
		assert.isAbove(e.value, e.threshold * margin, `${name}: ${e.subject} stays marginal`);
	}
};

describe('gate_theme', () => {
	test('the base theme passes every gate with nothing unchecked', () => {
		const report = gate_theme(base_theme);
		assert.isTrue(report.passed);
		assert.isTrue(report.complete);
		assert.strictEqual(report.unchecked.length, 0);
		assert.isAbove(report.entries.length, 0);
	});

	test('a gate entry matches direct numeric computation', () => {
		const report = gate_theme(base_theme);
		const link = report.entries.find(
			(e) => e.gate === 'contrast' && e.scheme === 'light' && e.subject === 'accent_60 on shade_00'
		);
		assert(link, 'link entry exists');
		const expected = wcag_contrast_ratio(
			oklch_to_srgb(palette_stop_oklch('a', '60', 'light')),
			oklch_to_srgb(shade_stop_oklch('00', 'light'))
		);
		assert.closeTo(link.value, expected, 1e-6);
		assert.strictEqual(link.threshold, GATE_LINK);
	});

	test('the tone text surface gates match direct numeric computation', () => {
		const report = gate_theme(base_theme);
		for (const scheme of color_scheme_variants) {
			const ground = oklch_to_srgb(shade_stop_oklch('00', scheme));
			const ink = scheme === 'light' ? 0 : 1;
			const text = oklch_to_srgb(palette_stop_oklch('c', '60', scheme));
			const surfaces: Array<[string, RgbUnit]> = [
				...(['05', '10'] as const).map((stop): [string, RgbUnit] => {
					const alpha = overlay_alpha(stop);
					const over = ground.map((c) => alpha * ink + (1 - alpha) * c) as RgbUnit;
					return [`ink_${stop} over shade_00`, over];
				}),
				['shade_10', oklch_to_srgb(shade_stop_oklch('10', scheme))]
			];
			for (const [surface, color] of surfaces) {
				const subject = `palette_c_60 on ${surface}`;
				const entry = report.entries.find(
					(e) => e.gate === 'contrast' && e.scheme === scheme && e.subject === subject
				);
				assert(entry, `${scheme} ${subject} exists`);
				assert.closeTo(entry.value, wcag_contrast_ratio(text, color), 1e-6, `${scheme} ${subject}`);
				assert.strictEqual(entry.threshold, GATE_TONE_TEXT);
			}
		}
	});

	test('text is gated on the same surfaces at every contrast, higher on single ones under high', () => {
		const thresholds = (report: ThemeGateReport, subject: string): Array<number> =>
			report.entries.filter((e) => e.subject === subject).map((e) => e.threshold);
		const rest = gate_theme(base_theme);
		const high = gate_theme(high_contrast_theme);
		for (const surface of ['ink_05 over shade_00', 'ink_10 over shade_00', 'shade_10']) {
			const tone = `palette_c_60 on ${surface}`;
			const muted = `text_50 on ${surface}`;
			assert.deepEqual(thresholds(rest, tone), [GATE_TONE_TEXT, GATE_TONE_TEXT]);
			assert.deepEqual(thresholds(high, tone), [
				GATE_TONE_TEXT_HIGH_CONTRAST,
				GATE_TONE_TEXT_HIGH_CONTRAST
			]);
			assert.deepEqual(thresholds(rest, muted), [GATE_MUTED_TEXT, GATE_MUTED_TEXT]);
			assert.deepEqual(thresholds(high, muted), [
				GATE_MUTED_TEXT_HIGH_CONTRAST,
				GATE_MUTED_TEXT_HIGH_CONTRAST
			]);
		}
		// a surface in a surface holds AA for colored text, and isn't promised for muted
		for (const surface of ['ink_10 over ink_10', 'ink_10 over shade_10']) {
			for (const report of [rest, high]) {
				const tone = thresholds(report, `palette_c_60 on ${surface}`);
				assert.deepEqual(tone, [GATE_TONE_TEXT, GATE_TONE_TEXT]);
				assert.deepEqual(thresholds(report, `text_50 on ${surface}`), []);
			}
		}
	});

	test('high contrast passes every gate', () => {
		const report = gate_theme(high_contrast_theme);
		assert.isTrue(report.passed, JSON.stringify(report.entries.filter((e) => !e.pass)));
		assert.isTrue(report.complete);
	});

	// every shipped base theme is gated on its own, discovered by glob: it
	// passes every gate unless it is named here, and each name here has its
	// own test below for exactly what it gives up
	const standalone_exceptions = new Set([marquee_theme.name]);

	test('every shipped base theme passes every gate, bar the declared exemplars', () => {
		for (const theme of shipped_base_themes) {
			if (standalone_exceptions.has(theme.name)) continue;
			const report = gate_theme(theme);
			assert.isTrue(report.passed, theme.name);
			assert.isTrue(report.complete, theme.name);
		}
	});

	// gamut regression floor for the one vivid exemplar: the deliberate
	// clipping is part of its design, but a knob edit that doubles it should
	// not land silently - update the recorded count when retuning on purpose
	test('marquee clips gamut by design and keeps its contrast', () => {
		const report = gate_theme(marquee_theme);
		const gamut_fails = report.entries.filter((e) => e.gate === 'gamut' && !e.pass);
		assert.strictEqual(
			gamut_fails.length,
			72,
			'chroma_scale > 1 clips a recorded set of weak-hue stops'
		);
		// lightness holds through chroma clipping
		assert_declared_contrast_failures(report, [], 0.95, marquee_theme.name);
	});

	test('the button label gates match the fills and labels a browser renders', () => {
		// read the recipe from the stylesheet so the gates can't drift from it:
		// each fill is the fill stop at the alpha `style.css` mixes it to,
		// composited over the page in gamma-encoded sRGB, and a hovered label
		// mixes toward `shade_max` in oklab
		const style = readFileSync('./src/lib/style.css', 'utf8');
		const fill_alpha = (variable: string): number => {
			const m = new RegExp(
				String.raw`--${variable}: color-mix\(in oklab, var\(--fill, var\(--shade_50\)\) (\d+)%, transparent\);`,
				'u'
			).exec(style);
			assert(m, `style.css declares --${variable}`);
			return Number(m[1]) / 100;
		};
		const rest = fill_alpha('button_fill');
		const hover = fill_alpha('button_fill_hover');
		const active = fill_alpha('button_fill_active');
		const hover_mix =
			/--button_text_color: color-mix\(in oklab, var\(--text_color\) (\d+)%, var\(--shade_max\)\);/u.exec(
				style
			);
		assert(hover_mix, 'style.css declares the hovered button label');
		const hover_weight = Number(hover_mix[1]) / 100;
		const report = gate_theme(base_theme);
		const clamp_unit = (c: number): number => Math.min(1, Math.max(0, c));
		for (const scheme of color_scheme_variants) {
			const ground = oklch_to_srgb(shade_stop_oklch('00', scheme));
			// `shade_max` is the far end from the ground: black in light
			const shade_max: RgbUnit = scheme === 'light' ? [0, 0, 0] : [1, 1, 1];
			for (const letter of palette_variants) {
				// the stops the `.palette_X` class sets as tones, read by the button
				// rule for its label and the tint of its fills
				const tones = new RegExp(
					String.raw`\(button\.palette_${letter}\) \{\s*--tone_60: var\(--palette_${letter}_60\);\s*--tone_70: var\(--palette_${letter}_70\);`,
					'u'
				).exec(style);
				assert(tones, `style.css declares the .palette_${letter} button tones`);
				const rule =
					/\.intent_info\s*\)\s*\) \{\s*--text_color: var\(--tone_(\d+)\);\s*--fill: var\(--tone_(\d+)\);/u.exec(
						style
					);
				assert(rule, 'style.css declares the button rule reading the tones');
				const label = oklch_to_srgb(
					palette_stop_oklch(letter, rule[1] as NumericScaleVariant, scheme)
				);
				const fill_color = oklch_to_srgb(
					palette_stop_oklch(letter, rule[2] as NumericScaleVariant, scheme)
				);
				const fill = (alpha: number): RgbUnit =>
					fill_color.map((c, i) => alpha * c + (1 - alpha) * ground[i]!) as RgbUnit;
				const label_lab = srgb_to_oklab(label);
				const max_lab = srgb_to_oklab(shade_max);
				const hovered = oklab_to_srgb(
					label_lab.map((c, i) => hover_weight * c + (1 - hover_weight) * max_lab[i]!) as Oklab
				).map(clamp_unit) as RgbUnit;
				const expected = [
					wcag_contrast_ratio(label, fill(rest)),
					wcag_contrast_ratio(label, fill(active)),
					wcag_contrast_ratio(hovered, fill(hover)),
					wcag_contrast_ratio(hovered, fill(active))
				];
				button_label_subjects(`palette_${letter}`).forEach((subject, i) => {
					assert(subject.startsWith(`palette_${letter}_${rule[1]} `), subject);
					const entry = report.entries.find(
						(e) => e.gate === 'contrast' && e.scheme === scheme && e.subject === subject
					);
					assert(entry, `${scheme} ${subject} exists`);
					assert.closeTo(entry.value, expected[i]!, 1e-9, `${scheme} ${subject}`);
					assert.strictEqual(entry.threshold, GATE_TONE_TEXT);
					assert.isTrue(entry.pass, `${scheme} ${subject}: ${entry.value}`);
				});
				// each step of tint costs contrast against the bare page
				const on_page = wcag_contrast_ratio(label, ground);
				assert.isBelow(expected[0]!, on_page, letter);
				assert.isBelow(expected[1]!, expected[0]!, letter);
			}
		}
	});

	test('a flat lightness curve fails monotonicity', () => {
		// pow(t, 0) is 1 past the ground, so every stop above 00 lands on 100
		const theme: Theme = { name: 't', variables: [{ name: 'shade_lightness_curve', base: '0' }] };
		const entry = gate_theme(theme).entries.find(
			(e) => e.gate === 'monotonicity' && e.scheme === 'light' && e.subject === 'shade_lightness'
		);
		assert(entry, 'monotonicity entry exists');
		assert.isFalse(entry.pass);
	});

	test('an intermediate a theme carries anyway is ignored, as the renderer drops it', () => {
		const theme: Theme = { name: 't', variables: [{ name: '_shade_lightness_50', base: '0.99' }] };
		assert.deepEqual(gate_theme(theme), gate_theme({ name: 't', variables: [] }));
	});

	test('stops overshooting the lightness range fail monotonicity as the browser clamps them', () => {
		// 00 through 10 all overshoot 1 and render at the same lightness
		const theme: Theme = { name: 't', variables: [{ name: 'shade_lightness_00', base: '1.1' }] };
		const entry = gate_theme(theme).entries.find(
			(e) => e.gate === 'monotonicity' && e.scheme === 'light' && e.subject === 'shade_lightness'
		);
		assert(entry, 'monotonicity entry exists');
		assert.isFalse(entry.pass);
	});

	test('a chroma multiplier above 1 clips gamut on a low-headroom slot', () => {
		// the cyan slot has almost no headroom past the clamp, so 1.4x pushes past sRGB
		const theme: Theme = {
			name: 't',
			variables: [{ name: 'palette_i_chroma_scale', base: '1.4' }]
		};
		const failing = gate_theme(theme).entries.filter(
			(e) => e.gate === 'gamut' && !e.pass && e.subject.startsWith('palette_i_')
		);
		assert.isAbove(failing.length, 0);
	});

	test("an intent folds into a letter only when the letter's chroma multiplier is 1", () => {
		const has_accent_gamut = (variables: Theme['variables']): boolean =>
			gate_theme({ name: 't', variables }).entries.some(
				(e) => e.gate === 'gamut' && e.subject === 'accent_50'
			);
		// bound to the muted brown slot: same hue, different chroma, so the accent
		// gets its own gamut entries
		assert.isTrue(has_accent_gamut([{ name: 'hue_accent', base: 'var(--hue_f)' }]));
		// at a multiplier of 1 the accent renders identically to the letter and folds
		assert.isFalse(
			has_accent_gamut([
				{ name: 'hue_accent', base: 'var(--hue_f)' },
				{ name: 'palette_f_chroma_scale', base: '1' }
			])
		);
	});

	test('an intent bound to a letter gates at its hue and not its chroma multiplier', () => {
		const contrast_of = (variables: Theme['variables'], subject: string): number => {
			const entry = gate_theme({ name: 't', variables }).entries.find(
				(e) => e.scheme === 'light' && e.subject === subject
			);
			assert(entry, subject);
			return entry.value;
		};
		const bound = { name: 'hue_accent', base: 'var(--hue_f)' };
		const muted = contrast_of([bound], 'accent_50 vs shade_00');
		assert.strictEqual(
			muted,
			contrast_of(
				[bound, { name: 'palette_f_chroma_scale', base: '1' }],
				'palette_f_50 vs shade_00'
			)
		);
		assert.notStrictEqual(muted, contrast_of([bound], 'palette_f_50 vs shade_00'));
	});

	test("a letter's unreadable chroma multiplier is unchecked in its scheme, and an intent bound to it still gates", () => {
		const report = gate_theme({
			name: 't',
			variables: [
				{ name: 'hue_accent', base: 'var(--hue_f)' },
				{ name: 'palette_f_chroma_scale', base: '1', dark: 'min(1, 2)' }
			]
		});
		assert.deepEqual(
			report.unchecked.map((u) => [u.variable, u.value]),
			[['palette_f_chroma_scale', 'min(1, 2)']]
		);
		const has = (scheme: 'light' | 'dark', subject: string): boolean =>
			report.entries.some((e) => e.scheme === scheme && e.subject === subject);
		assert.isTrue(has('light', 'palette_f_50 vs shade_00'));
		assert.isFalse(has('dark', 'palette_f_50'));
		assert.isFalse(has('dark', 'palette_f_50 vs shade_00'));
		assert.isTrue(has('dark', 'accent_50 vs shade_00'));
	});

	test('a ground tint reaches the gates measured against the page', () => {
		const body = (theme: Theme): number =>
			gate_theme(theme).entries.find(
				(e) => e.scheme === 'light' && e.subject === 'text_80 on shade_00'
			)!.value;
		const tinted: Theme = {
			name: 't',
			// near a light ground's gamut edge - 0.02 already clips at the default 0.97
			variables: [{ name: 'shade_chroma_00', base: '0.012' }]
		};
		const report = gate_theme(tinted);
		assert.isTrue(report.passed);
		assert.isTrue(report.complete);
		assert.notStrictEqual(body(tinted), body(base_theme));
	});

	test('a ground tint past sRGB is held in gamut at the ground', () => {
		const tinted: Theme = {
			name: 't',
			variables: [{ name: 'shade_chroma_00', base: '0.1' }]
		};
		const report = gate_theme(tinted);
		// the tint clamps at the ground's lightness, so the ground and the
		// near-ground stops that carry its share stay in sRGB in both schemes
		const shade_gamut = report.entries.filter(
			(e) => e.gate === 'gamut' && e.subject.startsWith('shade_')
		);
		for (const scheme of color_scheme_variants) {
			for (const stop of ['00', '05'] as const) {
				const entry = shade_gamut.find((e) => e.scheme === scheme && e.subject === `shade_${stop}`);
				assert(entry, `${scheme} shade_${stop} gamut entry exists`);
			}
		}
		assert.deepEqual(
			shade_gamut.filter((e) => !e.pass),
			[]
		);
		assert.isTrue(report.passed);
		assert.isTrue(report.complete);
		// the clamp holds the tint rather than dropping it - the ground still
		// moves off the untinted default
		const ground_body = (theme: Theme): number =>
			gate_theme(theme).entries.find(
				(e) => e.scheme === 'dark' && e.subject === 'text_80 on shade_00'
			)!.value;
		assert.notStrictEqual(ground_body(tinted), ground_body(base_theme));
	});

	test('a ground tint that resolves to no number leaves the near-ground stops unchecked', () => {
		const report = gate_theme({
			name: 't',
			variables: [{ name: 'shade_chroma_00', base: 'calc(0.01 * 2)' }]
		});
		assert.isFalse(report.complete);
		assert.isTrue(report.unchecked.some((u) => u.variable === 'shade_chroma_00'));
	});

	test('ramp intermediates a theme sets are ignored, as the renderer drops them', () => {
		// the schema refuses these and the renderer drops them, so the gates
		// measure the derived ramps the page renders
		const report = gate_theme({
			name: 't',
			variables: [
				{ name: '_palette_lightness_60', base: '0.99' },
				{ name: '_palette_chroma_60', base: '0.4' }
			]
		});
		assert.deepEqual(report, gate_theme({ name: 't', variables: [] }));
		assert.isTrue(report.passed);
		assert.isTrue(report.complete);
	});
});

describe('the gamut clamp', () => {
	const gamut_fails = (theme: Theme): Array<string> =>
		gate_theme(theme).entries
			.filter((e) => e.gate === 'gamut' && !e.pass)
			.map((e) => `${e.scheme} ${e.subject} ${e.value}`);

	test('a theme that moves hues or palette lightness stays in gamut', () => {
		const themes: Array<Theme> = [
			create_monochrome_theme(145),
			create_monochrome_theme(199), // the hue with the least headroom
			{ name: 'hue nudge', variables: [{ name: 'hue_i', base: '205' }] },
			{ name: 'moved curve', variables: [{ name: 'palette_lightness_curve', base: '0.7' }] },
			{
				name: 'stanced split curve',
				scheme: 'dark',
				variables: [{ name: 'palette_lightness_curve', base: '0.6', dark: '1.4' }]
			},
			{
				name: 'washed out',
				variables: [
					{ name: 'palette_lightness_00', base: '0.999', dark: '0.99' },
					{ name: 'palette_lightness_100', base: '0.9', dark: '0.92' }
				]
			},
			// an overshoot renders white, with no chroma
			{ name: 'overshoot', variables: [{ name: 'palette_lightness_00', base: '1.1' }] }
		];
		for (const theme of themes) assert.deepEqual(gamut_fails(theme), [], theme.name);
	});

	test('no hues, lightness ramp, or chroma request leaves gamut without a chroma scale', () => {
		let seed = 7;
		const random = (min: number, max: number): string => {
			seed = (seed * 16807) % 2147483647;
			return (min + (seed / 2147483647) * (max - min)).toFixed(3);
		};
		for (let i = 0; i < 50; i++) {
			const theme: Theme = {
				name: `random ${i}`,
				variables: [
					...palette_variants.map((letter) => ({ name: `hue_${letter}`, base: random(0, 360) })),
					{ name: 'palette_lightness_00', base: random(0.7, 1), dark: random(0, 0.4) },
					{ name: 'palette_lightness_100', base: random(0, 0.4), dark: random(0.7, 1) },
					{ name: 'palette_lightness_curve', base: random(0.4, 2) },
					{ name: 'palette_chroma_max', base: random(0.05, 0.4) }
				]
			};
			assert.deepEqual(gamut_fails(theme), [], JSON.stringify(theme));
		}
	});
});

describe('contrast floors', () => {
	test('no ground, hues, ramps, or contrast leave the text stops under their floors', () => {
		// every knob the floors read or have to survive, with no chroma multiplier
		// above 1, over the grounds a theme can plausibly take
		let seed = 11;
		const random = (min: number, max: number): string => {
			seed = (seed * 16807) % 2147483647;
			return (min + (seed / 2147483647) * (max - min)).toFixed(3);
		};
		// the surfaces the floors read, so not a chip's own tint
		const held = /^(?:palette_[a-j]_60|text_50) on (?:shade|ink)_|^(?:palette|text)_lightness$/u;
		for (let i = 0; i < 150; i++) {
			const theme: Theme = {
				name: `random ${i}`,
				variables: [
					...palette_variants.map((letter) => ({ name: `hue_${letter}`, base: random(0, 360) })),
					{ name: 'palette_f_chroma_scale', base: '1' },
					{ name: 'hue_neutral', base: random(0, 360) },
					{ name: 'neutral_chroma', base: random(0, 0.06) },
					{ name: 'shade_chroma_00', base: random(0, 0.04) },
					{ name: 'shade_lightness_00', base: random(0.84, 1), dark: random(0.05, 0.32) },
					{ name: 'shade_lightness_curve', base: random(0.9, 1.5) },
					{ name: 'text_lightness_curve', base: random(0.6, 1.6) },
					{ name: 'palette_lightness_curve', base: random(0.6, 1.6) },
					{ name: 'palette_chroma_max', base: random(0.05, 0.3) },
					{ name: 'contrast', base: i % 3 ? random(0, 0.75) : '0.5' }
				]
			};
			const failed = gate_theme(theme).entries.filter((e) => !e.pass && held.test(e.subject));
			assert.deepEqual(failed, [], JSON.stringify(theme));
		}
	});
});

describe('failures', () => {
	const gate_rank = { contrast: 0, monotonicity: 1, gamut: 2 } as const;
	const shortfall = (e: ThemeGateEntry): number =>
		e.gate === 'contrast'
			? (e.threshold - e.value) / e.threshold
			: e.gate === 'monotonicity'
				? e.threshold - e.value
				: e.value - e.threshold;

	// fails all three gates: a flat text ramp, and a palette past sRGB
	const failing_theme: Theme = {
		name: 'failing',
		variables: [
			{ name: 'chroma_scale', base: '2' },
			{ name: 'text_lightness_00', base: '0.5' },
			{ name: 'text_lightness_100', base: '0.5' }
		]
	};

	test('a dual theme lists every failing entry, contrast then monotonicity then gamut, worst first', () => {
		const report = gate_theme(failing_theme);
		const failing = report.entries.filter((e) => !e.pass);
		assert.sameMembers(report.failures, failing);
		assert.lengthOf(report.failures, failing.length);
		assert.sameMembers(
			[...new Set(report.failures.map((e) => e.gate))],
			['contrast', 'monotonicity', 'gamut']
		);
		assert.sameMembers([...new Set(report.failures.map((e) => e.scheme))], ['light', 'dark']);
		let ties = 0;
		for (let i = 1; i < report.failures.length; i++) {
			const prev = report.failures[i - 1]!;
			const next = report.failures[i]!;
			const label = `${prev.subject} before ${next.subject}`;
			assert.isAtMost(gate_rank[prev.gate], gate_rank[next.gate], label);
			if (prev.gate !== next.gate) continue;
			assert.isAtLeast(shortfall(prev), shortfall(next), label);
			// ties keep the order the gates ran in
			if (shortfall(prev) === shortfall(next)) {
				ties++;
				assert.isBelow(report.entries.indexOf(prev), report.entries.indexOf(next), label);
			}
		}
		assert.isAbove(ties, 0, 'the theme exercises a tie');
	});

	test('contrast failures rank by how far they miss relative to their threshold', () => {
		const report = gate_theme(failing_theme);
		const contrast = report.failures.filter((e) => e.gate === 'contrast');
		const by_absolute = contrast.toSorted(
			(a, b) => b.threshold - b.value - (a.threshold - a.value)
		);
		// the relative order differs from the absolute one somewhere, so this
		// pins which of the two the list follows
		assert.notDeepEqual(contrast, by_absolute);
		for (let i = 1; i < contrast.length; i++) {
			assert.isAtLeast(shortfall(contrast[i - 1]!), shortfall(contrast[i]!));
		}
	});

	test("a stanced theme lists its stanced scheme's failures only, while entries keep both", () => {
		const report = gate_theme(marquee_theme);
		const dark = report.entries.filter((e) => !e.pass && e.scheme === 'dark');
		assert.isAbove(dark.length, 0);
		assert.sameMembers(report.failures, dark);
		assert.isTrue(report.entries.some((e) => !e.pass && e.scheme === 'light'));
		const light: Theme = { ...failing_theme, scheme: 'light' };
		const light_report = gate_theme(light);
		assert.isAbove(light_report.failures.length, 0);
		assert.isTrue(light_report.failures.every((e) => e.scheme === 'light'));
	});

	test('monotonicity failures rank by how far the ramp reverses', () => {
		const report = gate_theme({
			name: 'reversed',
			variables: [
				{ name: 'text_lightness_00', base: '0.6' },
				{ name: 'text_lightness_100', base: '0.55' },
				{ name: 'shade_lightness_00', base: '0.5' },
				{ name: 'shade_lightness_100', base: '0.5' }
			]
		});
		const values = report.failures.filter((e) => e.gate === 'monotonicity').map((e) => e.value);
		// distinct values, so the order pins the direction of the shortfall
		assert.isAbove(new Set(values).size, 1);
		assert.deepEqual(
			values,
			values.toSorted((a, b) => a - b)
		);
	});

	test('an entry measured as NaN ranks first in its gate, the rest worst first', () => {
		// a zero curve leaves some stops undefined, which the gates measure as NaN
		const report = gate_theme({
			name: 'degenerate',
			variables: [{ name: 'palette_lightness_curve', base: '0' }]
		});
		assert.isTrue(report.failures.some((e) => Number.isNaN(e.value)));
		for (const gate of ['contrast', 'monotonicity', 'gamut'] as const) {
			const listed = report.failures.filter((e) => e.gate === gate);
			const finite = listed.filter((e) => !Number.isNaN(e.value));
			assert.deepEqual(listed.slice(listed.length - finite.length), finite, gate);
			for (let i = 1; i < finite.length; i++) {
				assert.isAtLeast(shortfall(finite[i - 1]!), shortfall(finite[i]!), gate);
			}
		}
	});

	test('a passing theme has none', () => {
		assert.deepEqual(gate_theme(base_theme).failures, []);
	});
});

describe('scheme stance', () => {
	test('a dark stance evaluates the same reality in both schemes', () => {
		const report = gate_theme({ name: 't', variables: [], scheme: 'dark' });
		assert.isTrue(report.passed, JSON.stringify(report.entries.filter((e) => !e.pass)));
		assert.isTrue(report.complete);
		const dark_by_subject = new Map(
			report.entries.filter((e) => e.scheme === 'dark').map((e) => [`${e.gate}|${e.subject}`, e])
		);
		for (const entry of report.entries) {
			if (entry.scheme !== 'light') continue;
			const twin = dark_by_subject.get(`${entry.gate}|${entry.subject}`);
			assert(twin, `dark twin exists for ${entry.subject}`);
			assert.closeTo(entry.value, twin.value, 1e-9, `${entry.gate} ${entry.subject}`);
		}
	});

	test('every contrast gate emits its pinned subjects at its exported threshold', () => {
		// pins gate *emission*: deleting a gate's block from gate_theme fails
		// here even though every all-pass assertion elsewhere stays green
		const report = gate_theme({ name: 't', variables: [] });
		const by_subject = new Map<string, Array<(typeof report.entries)[number]>>();
		for (const e of report.entries) {
			if (e.gate !== 'contrast') continue;
			const list = by_subject.get(e.subject) ?? [];
			list.push(e);
			by_subject.set(e.subject, list);
		}
		const expect_subject = (subject: string, threshold: number): void => {
			const entries = by_subject.get(subject);
			assert(entries, `emits ${subject}`);
			assert.strictEqual(entries.length, 2, `${subject} in both schemes`);
			for (const e of entries) assert.strictEqual(e.threshold, threshold, subject);
		};
		expect_subject('text_80 on shade_00', GATE_BODY_TEXT);
		expect_subject('text_80 on shade_05', GATE_BODY_TEXT);
		expect_subject('text_80 on shade_10', GATE_BODY_TEXT);
		expect_subject('text_00 on shade_70', GATE_SELECTED_TEXT);
		expect_subject('text_40 on shade_00', GATE_DISABLED_TEXT);
		expect_subject('text_50 on shade_00', GATE_MUTED_TEXT);
		expect_subject('border_color vs shade_00', GATE_BORDER);
		expect_subject('border_color_30 over shade_00', GATE_BORDER_DIVIDER);
		expect_subject('accent_60 on shade_00', GATE_LINK);
		for (const letter of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j']) {
			expect_subject(`palette_${letter}_50 vs shade_00`, GATE_UI);
			expect_subject(`text_max on palette_${letter}_50`, GATE_FILL_TEXT);
			expect_subject(`text_00 on palette_${letter}_60`, GATE_SELECTED_TEXT);
			expect_subject(`palette_${letter}_60 on shade_00`, GATE_TONE_TEXT);
			for (const subject of button_label_subjects(`palette_${letter}`)) {
				expect_subject(subject, GATE_TONE_TEXT);
			}
			expect_subject(chip_subject(`palette_${letter}`), GATE_TONE_TEXT);
		}
		// the intents paint the same stops; accent's text on the page is the
		// link gate's subject above, measured once
		for (const intent of intent_variants) {
			expect_subject(`${intent}_50 vs shade_00`, GATE_UI);
			expect_subject(`text_00 on ${intent}_60`, GATE_SELECTED_TEXT);
			if (intent !== 'accent') expect_subject(`${intent}_60 on shade_00`, GATE_TONE_TEXT);
			for (const subject of button_label_subjects(intent)) {
				expect_subject(subject, GATE_TONE_TEXT);
			}
			expect_subject(chip_subject(intent), GATE_TONE_TEXT);
		}
	});

	test('the stanced exemplars pass their contrast gates in both schemes', () => {
		for (const theme of [marquee_theme, phosphor_theme]) {
			const contrast = gate_theme(theme).entries.filter((e) => e.gate === 'contrast');
			assert.isAbove(contrast.length, 0, `${theme.name}: contrast gates resolved`);
			assert.isTrue(
				contrast.every((e) => e.pass),
				`${theme.name}: ${JSON.stringify(contrast.filter((e) => !e.pass))}`
			);
		}
	});
});

describe('contrast modifier compositions', () => {
	// the shipped themes come from a glob (see theme_test_helpers.ts), so a new
	// exemplar module can't be silently left out of the composition matrix
	const bases = shipped_base_themes;
	// ruling floor for body text under high contrast, above the AAA body gate
	const HIGH_CONTRAST_BODY_TEXT_FLOOR = 12;

	test('every base × modifier validates with no errors', () => {
		for (const base of bases) {
			for (const modifier of Object.values(contrast_modifiers)) {
				const composed = compose_themes(base, modifier);
				const errors = lint_theme(composed).filter((issue) => issue.level === 'error');
				assert.deepEqual(errors, [], `${composed.name}: ${JSON.stringify(errors)}`);
			}
		}
	});

	test('every base × modifier resolves fully and keeps its lightness ramps monotonic', () => {
		for (const base of bases) {
			for (const modifier of Object.values(contrast_modifiers)) {
				const composed = compose_themes(base, modifier);
				const report = gate_theme(composed);
				// nothing unresolvable: an unresolved knob silently removes gate
				// entries, so this is what keeps the contrast assertions honest
				assert.deepEqual(report.unchecked, [], composed.name);
				const monotonicity = report.entries.filter((e) => e.gate === 'monotonicity');
				assert.isAbove(monotonicity.length, 0, `${composed.name}: monotonicity resolved`);
				const failing_monotonicity = monotonicity.filter((e) => !e.pass);
				assert.deepEqual(failing_monotonicity, [], composed.name);
			}
		}
	});

	test('every base × modifier keeps its contrast gates', () => {
		for (const base of bases) {
			for (const modifier of Object.values(contrast_modifiers)) {
				const composed = compose_themes(base, modifier);
				assert_declared_contrast_failures(gate_theme(composed), [], 1, composed.name);
			}
		}
	});

	test('every theme, composed or not, keeps its neutral scales in sRGB', () => {
		// the ground tint clamps at the ground's lightness, so a modifier that
		// moves the ground can't push a tinted ground past the gamut - the bare
		// themes (the modifiers among them) and each base under each modifier.
		// The OS preference needs no stand-in: it raises the same effective
		// contrast the modifier sets, so the modifier case is the OS case
		const themes: Array<Theme> = [
			...shipped_themes,
			...bases.flatMap((base) =>
				Object.values(contrast_modifiers).map((modifier) => compose_themes(base, modifier))
			)
		];
		for (const theme of themes) {
			const neutral_gamut = gate_theme(theme).entries.filter(
				(e) =>
					e.gate === 'gamut' && (e.subject.startsWith('shade_') || e.subject.startsWith('text_'))
			);
			for (const scheme of color_scheme_variants) {
				assert.isTrue(
					neutral_gamut.some((e) => e.scheme === scheme && e.subject === 'shade_00'),
					`${theme.name} ${scheme}: the ground's gamut resolved`
				);
			}
			assert.deepEqual(
				neutral_gamut.filter((e) => !e.pass),
				[],
				theme.name
			);
		}
	});

	test('a base with stronger rules keeps them under high contrast', () => {
		// high contrast sets only the contrast knob, so a base's own border
		// (zine's strong rule) survives it, strengthened against the stretched ground
		const composed = gate_theme(compose_themes(zine_theme, high_contrast_theme));
		const own = gate_theme(zine_theme);
		const border = (report: ThemeGateReport, scheme: string): number =>
			report.entries.find((e) => e.subject === 'border_color vs shade_00' && e.scheme === scheme)!
				.value;
		for (const scheme of color_scheme_variants) {
			assert.isAtLeast(border(composed, scheme), border(own, scheme), scheme);
		}
	});

	test("the contrast knob's safe range holds every base's gates at its top", () => {
		// the catalog's range is the editor's envelope: at its top every shipped
		// base keeps the gates it passes at the default - only its own declared
		// failures remain (marquee's palette clips) - so retuning the curves
		// without moving the range fails here
		const [, top] = theme_knob_by_name.get('contrast')!.range!;
		const key = (e: { scheme: string; gate: string; subject: string }): string =>
			`${e.scheme} ${e.gate} ${e.subject}`;
		for (const base of bases) {
			const own = new Set(
				gate_theme(base).entries
					.filter((e) => !e.pass)
					.map(key)
			);
			const at_top = compose_themes(base, {
				name: 'top',
				variables: [{ name: 'contrast', base: String(top) }]
			});
			// a palette that clips by design (a chroma multiplier above 1) clips
			// other stops as its floor moves them
			const clips = [...own].some((k) => k.includes(' gamut palette_'));
			const added = gate_theme(at_top).entries.filter(
				(e) =>
					!e.pass &&
					!own.has(key(e)) &&
					!(clips && e.gate === 'gamut' && e.subject.includes('palette_'))
			);
			assert.deepEqual(added, [], `${base.name} at contrast ${top}`);
		}
	});

	test('high contrast holds body text and control borders at their floors over every base', () => {
		// the floors the modifier's contrast value is tuned against: body text at
		// 12:1, past AAA, and the control border at WCAG 1.4.11's 3:1, since at
		// the stretched ground an input's sunken fill barely separates from the page
		for (const base of bases) {
			const report = gate_theme(compose_themes(base, high_contrast_theme));
			const body = report.entries.filter((e) => e.subject === 'text_80 on shade_00');
			// the control border, however a theme sets it - `gate_theme` raises
			// its floor at high contrast, so the entry carries the 3:1 threshold
			const borders = report.entries.filter((e) => e.subject === 'border_color vs shade_00');
			for (const scheme of color_scheme_variants) {
				assert.isTrue(
					body.some((e) => e.scheme === scheme),
					`${base.name} ${scheme}: the body text pairing resolved`
				);
				assert.isTrue(
					borders.some((e) => e.scheme === scheme),
					`${base.name} ${scheme}: the border pairing resolved`
				);
			}
			for (const e of body) {
				assert.isAtLeast(
					e.value,
					HIGH_CONTRAST_BODY_TEXT_FLOOR,
					`${base.name} ${e.scheme} ${e.subject}`
				);
			}
			for (const e of borders) {
				assert.strictEqual(e.threshold, GATE_BORDER_HIGH_CONTRAST, `${base.name} ${e.scheme}`);
				assert.isAtLeast(e.value, GATE_UI, `${base.name} ${e.scheme}`);
			}
		}
	});
});

describe('control border under contrast', () => {
	const srgb = (color: Parameters<typeof oklch_to_srgb>[0]): RgbUnit =>
		oklch_to_srgb(color).map((c) => Math.min(1, Math.max(0, c))) as RgbUnit;
	const border = (theme: Theme, scheme: 'light' | 'dark') =>
		gate_theme(theme).entries.find(
			(e) => e.subject === 'border_color vs shade_00' && e.scheme === scheme
		)!;
	const at = (contrast: number): Theme => ({
		name: `c ${contrast}`,
		variables: [{ name: 'contrast', base: String(contrast) }]
	});

	test('at no contrast the default border is shade_30 mixed by the rest share, gated at the soft floor', () => {
		const report = gate_theme(base_theme);
		for (const scheme of color_scheme_variants) {
			const [rl, ra, rb] = srgb_to_oklab(srgb(shade_stop_oklch('30', scheme)));
			const [hl, ha, hb] = srgb_to_oklab(srgb(shade_stop_oklch('50', scheme)));
			const w = 1 - BORDER_CONTRAST_REST_SHARE;
			const mixed = oklab_to_srgb([
				w * rl + (1 - w) * hl,
				w * ra + (1 - w) * ha,
				w * rb + (1 - w) * hb
			]).map((c) => Math.min(1, Math.max(0, c))) as RgbUnit;
			const ground = srgb(shade_stop_oklch('00', scheme));
			const entry = border(base_theme, scheme);
			// within the float noise of the oklab round trip the mix makes
			assert.closeTo(entry.value, wcag_contrast_ratio(mixed, ground), 1e-6, scheme);
			assert.strictEqual(entry.threshold, GATE_BORDER, scheme);
			assert.isTrue(report.passed);
		}
	});

	test('the border floor rises to 3:1 from HIGH_CONTRAST up, and not below it', () => {
		for (const scheme of color_scheme_variants) {
			assert.strictEqual(border(at(HIGH_CONTRAST - 0.01), scheme).threshold, GATE_BORDER);
			assert.strictEqual(border(at(HIGH_CONTRAST), scheme).threshold, GATE_BORDER_HIGH_CONTRAST);
		}
		// an authored border is held to the same floors
		const soft: Theme = {
			name: 'soft',
			variables: [
				{ name: 'contrast', base: String(HIGH_CONTRAST) },
				{ name: 'border_color', base: 'var(--shade_20)' }
			]
		};
		const entry = border(soft, 'light');
		assert.strictEqual(entry.threshold, GATE_BORDER_HIGH_CONTRAST);
		assert.isFalse(entry.pass);
	});

	test('the default border strengthens monotonically with contrast', () => {
		for (const scheme of color_scheme_variants) {
			let previous = 0;
			for (const c of [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.75]) {
				const value = border(at(c), scheme).value;
				assert.isAtLeast(value, previous, `${scheme} c ${c}`);
				previous = value;
			}
		}
	});
});
