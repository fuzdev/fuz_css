/**
 * Authored values on the variables the gates read: a color stop or role
 * authored directly either becomes the color the gates measure or lands in
 * `unchecked`, a ramp intermediate is never read as authored, and a variable
 * no gate reads leaves the report alone.
 */

import { test, assert, describe } from 'vitest';

import { oklch_to_srgb, type Oklch, type RgbUnit } from '@fuzdev/fuz_util/oklch.ts';

import {
	gate_theme,
	theme_gate_role_names,
	GATE_BODY_TEXT,
	GATE_BORDER,
	GATE_LINK,
	GATE_MUTED_TEXT,
	GATE_MUTED_TEXT_HIGH_CONTRAST,
	GATE_TEXT_SELECTION,
	GATE_TONE_TEXT,
	GATE_TONE_TEXT_HIGH_CONTRAST,
	GATE_UI,
	type ThemeGateReport,
	type ThemeGateId
} from '#lib/theme_gates.ts';
import { create_theme_resolver } from '#lib/theme_resolver.ts';
import type { StyleVariable } from '#lib/variable.ts';
import { base_theme } from '#lib/themes/base.ts';
import { high_contrast_theme } from '#lib/themes/high_contrast.ts';
import { zine_theme } from '#lib/themes/zine.ts';
import { default_variables } from '#lib/variables.ts';
import {
	HIGH_CONTRAST,
	INK_TINTS,
	NEUTRAL_CHROMA,
	PALETTE_HUES,
	ink_tint_oklch,
	palette_stop_oklch,
	shade_stop_oklch,
	text_stop_oklch,
	to_chroma_shape_name,
	to_lightness_stop_name,
	render_border_color_css
} from '#lib/ramps.ts';
import { wcag_contrast_ratio } from '#lib/wcag.ts';
import {
	intent_variants,
	palette_variants,
	type ColorScheme,
	type NumericScaleVariant
} from '#lib/variable_data.ts';

const base_report = gate_theme(base_theme);

const check = (...variables: Array<StyleVariable>): ThemeGateReport =>
	gate_theme({ name: 't', variables });

const find_entry = (
	report: ThemeGateReport,
	gate: ThemeGateId,
	scheme: ColorScheme,
	subject: string
): ThemeGateReport['entries'][number] | undefined =>
	report.entries.find((e) => e.gate === gate && e.scheme === scheme && e.subject === subject);

const get_entry = (
	report: ThemeGateReport,
	gate: ThemeGateId,
	scheme: ColorScheme,
	subject: string
): ThemeGateReport['entries'][number] => {
	const entry = find_entry(report, gate, scheme, subject);
	assert(entry, `${gate} ${scheme} ${subject} exists`);
	return entry;
};

const srgb = (color: Oklch): RgbUnit =>
	oklch_to_srgb(color).map((c) => Math.min(1, Math.max(0, c))) as RgbUnit;

const gamut_excess = (color: Oklch): number =>
	Math.max(0, ...oklch_to_srgb(color).flatMap((c) => [-c, c - 1]));

describe('pinned color stops', () => {
	test('a pinned palette stop is the color the gates evaluate', () => {
		const pin: Oklch = [0.9, 0.35, 250];
		const report = check({ name: 'palette_a_50', base: 'oklch(0.9 0.35 250)' });
		assert.deepEqual(report.unchecked, []);
		// far outside sRGB, where the derived stop sits inside it
		const gamut = get_entry(report, 'gamut', 'light', 'palette_a_50');
		assert.closeTo(gamut.value, gamut_excess(pin), 1e-9);
		assert.isFalse(gamut.pass);
		assert.isTrue(get_entry(base_report, 'gamut', 'light', 'palette_a_50').pass);
		// and the contrast gates over it read the same pinned color
		const ui = get_entry(report, 'contrast', 'light', 'palette_a_50 vs shade_00');
		const expected = wcag_contrast_ratio(srgb(pin), srgb(shade_stop_oklch('00', 'light')));
		assert.closeTo(ui.value, expected, 1e-9);
		assert.isFalse(ui.pass);
		assert.isFalse(report.passed);
		assert.isTrue(report.complete);
		// the neighboring stop still derives
		assert.deepEqual(
			get_entry(report, 'gamut', 'light', 'palette_a_60'),
			get_entry(base_report, 'gamut', 'light', 'palette_a_60')
		);
	});

	test('a pinned shade stop moves every pairing on it', () => {
		const pin: Oklch = [0.5, 0.01, 60];
		const report = check({ name: 'shade_00', base: 'oklch(0.5 0.01 60)' });
		assert.deepEqual(report.unchecked, []);
		const body = get_entry(report, 'contrast', 'light', 'text_80 on shade_00');
		const expected = wcag_contrast_ratio(srgb(text_stop_oklch('80', 'light')), srgb(pin));
		assert.closeTo(body.value, expected, 1e-9);
		assert.isFalse(body.pass);
		// the button label's fill composites over the pinned ground too
		const button = get_entry(report, 'contrast', 'light', 'palette_a_70 on palette_a button fill');
		assert.isFalse(button.pass);
	});

	test('a pinned text stop the gates cannot evaluate lands in unchecked', () => {
		const report = check({ name: 'text_80', base: 'gray' });
		assert.isFalse(report.complete);
		assert.deepEqual(
			report.unchecked.map((u) => [u.variable, u.value]),
			[['text_80', 'gray']]
		);
		// its gates are skipped rather than evaluated at the derived color
		assert.isUndefined(find_entry(report, 'contrast', 'light', 'text_80 on shade_00'));
		assert.isUndefined(find_entry(report, 'gamut', 'light', 'text_80'));
		// while every entry that doesn't read it is untouched
		assert.deepEqual(
			report.entries,
			base_report.entries.filter((e) => !e.subject.includes('text_80'))
		);
	});

	test('a pin in one scheme leaves the other deriving', () => {
		const report = check({ name: 'text_80', dark: 'gray' });
		assert.deepEqual(
			report.unchecked.map((u) => u.variable),
			['text_80']
		);
		assert.deepEqual(
			get_entry(report, 'contrast', 'light', 'text_80 on shade_00'),
			get_entry(base_report, 'contrast', 'light', 'text_80 on shade_00')
		);
		assert.isUndefined(find_entry(report, 'contrast', 'dark', 'text_80 on shade_00'));
	});

	test('a pinned text_max is read by the fill-text gate', () => {
		const pin: Oklch = [0.7, 0, 0];
		const report = check({ name: 'text_max', base: 'oklch(0.7 0 0)' });
		assert.deepEqual(report.unchecked, []);
		const entry = get_entry(report, 'contrast', 'light', 'text_max on palette_a_50');
		const expected = wcag_contrast_ratio(srgb(pin), srgb(palette_stop_oklch('a', '50', 'light')));
		assert.closeTo(entry.value, expected, 1e-9);
		assert.isFalse(entry.pass);
		// a form the gates don't read is unchecked, not assumed black
		const hex = check({ name: 'text_max', base: 'rgb(153 153 153)' });
		assert.deepEqual(
			hex.unchecked.map((u) => u.variable),
			['text_max']
		);
		assert.isUndefined(find_entry(hex, 'contrast', 'light', 'text_max on palette_a_50'));
		assert.isFalse(hex.complete);
	});

	test('a pinned shade_max is what a hovered button label mixes toward', () => {
		const hover = 'palette_a_70 hovered on palette_a hover fill';
		const pressed = 'palette_a_70 hovered on palette_a active fill';
		// mixing toward white in light lightens the label onto its own tint
		const report = check({ name: 'shade_max', base: 'oklch(1 0 0)' });
		assert.deepEqual(report.unchecked, []);
		for (const subject of [hover, pressed]) {
			const entry = get_entry(report, 'contrast', 'light', subject);
			assert.isBelow(entry.value, get_entry(base_report, 'contrast', 'light', subject).value);
		}
		// the labels the hover mix doesn't reach are untouched
		for (const subject of [
			'palette_a_70 on palette_a button fill',
			'palette_a_70 on palette_a active fill'
		]) {
			assert.deepEqual(
				get_entry(report, 'contrast', 'light', subject),
				get_entry(base_report, 'contrast', 'light', subject)
			);
		}
		// a form the gates don't read is unchecked, and its hovered pairings skipped
		const hex = check({ name: 'shade_max', base: 'rgb(17 17 17)' });
		assert.deepEqual(
			hex.unchecked.map((u) => u.variable),
			['shade_max']
		);
		assert.isUndefined(find_entry(hex, 'contrast', 'light', hover));
		assert.isUndefined(find_entry(hex, 'contrast', 'light', pressed));
		assert.isFalse(hex.complete);
	});

	test('the neutral button gates read its authored label, fill tint, and hover mix', () => {
		const on_fill = ['text_70 on button fill', 'text_70 on active button fill'];
		const hovered = [
			'text_70 hovered on hover button fill',
			'text_70 hovered on active button fill'
		];
		const subjects = [...on_fill, ...hovered];
		const value = (report: ThemeGateReport, subject: string): number =>
			get_entry(report, 'contrast', 'light', subject).value;
		const pale = check({ name: 'text_70', base: '#bbb' });
		const tinted = check({ name: 'shade_50', base: '#000' });
		for (const subject of subjects) {
			assert.isFalse(get_entry(pale, 'contrast', 'light', subject).pass, subject);
			assert.isBelow(value(tinted, subject), value(base_report, subject), subject);
		}
		const mixed = check({ name: 'shade_max', base: '#fff' });
		for (const subject of hovered) {
			assert.isBelow(value(mixed, subject), value(base_report, subject), subject);
		}
		for (const subject of on_fill) {
			assert.strictEqual(value(mixed, subject), value(base_report, subject), subject);
		}
		// an unreadable mix target skips the hovered label alone
		const unread = check({ name: 'shade_max', base: 'gray' });
		for (const subject of hovered) {
			assert.isUndefined(find_entry(unread, 'contrast', 'light', subject), subject);
		}
		for (const subject of on_fill) assert(find_entry(unread, 'contrast', 'light', subject));
	});

	test('a pinned border_color_30 composites at its own alpha', () => {
		const report = check({ name: 'border_color_30', base: 'oklch(0.9 0 0 / 5%)' });
		assert.deepEqual(report.unchecked, []);
		const entry = get_entry(report, 'contrast', 'light', 'border_color_30 over shade_00');
		const ground = srgb(shade_stop_oklch('00', 'light'));
		const border = srgb([0.9, 0, 0]);
		const composited = border.map((c, i) => 0.05 * c + 0.95 * ground[i]!) as RgbUnit;
		assert.closeTo(entry.value, wcag_contrast_ratio(composited, ground), 1e-9);
		assert.isFalse(entry.pass);
		// the alpha reads as a number too, and the derived default clears the gate
		const numeric = check({ name: 'border_color_30', base: 'oklch(0.9 0 0 / 0.05)' });
		assert.closeTo(
			get_entry(numeric, 'contrast', 'light', 'border_color_30 over shade_00').value,
			entry.value,
			1e-9
		);
		assert.isTrue(
			get_entry(base_report, 'contrast', 'light', 'border_color_30 over shade_00').pass
		);
	});

	test('a translucent pin on an opaque stop lands in unchecked', () => {
		const report = check({ name: 'shade_00', base: 'oklch(0.9 0 0 / 50%)' });
		assert.isFalse(report.complete);
		assert.deepEqual(
			report.unchecked.map((u) => [u.variable, u.value]),
			[['shade_00', 'oklch(0.9 0 0 / 50%)']]
		);
		assert.isUndefined(find_entry(report, 'contrast', 'light', 'text_80 on shade_00'));
	});

	test('a stop authored as a var() reference is measured at the color it points at', () => {
		const report = check({ name: 'text_80', base: 'var(--text_50)' });
		assert.deepEqual(report.unchecked, []);
		const body = get_entry(report, 'contrast', 'light', 'text_80 on shade_00');
		const expected = wcag_contrast_ratio(
			srgb(text_stop_oklch('50', 'light')),
			srgb(shade_stop_oklch('00', 'light'))
		);
		assert.closeTo(body.value, expected, 1e-9);
		assert.isFalse(body.pass);
	});

	test('a var() reference the gates cannot evaluate is unchecked', () => {
		// a variable outside the gated colors, and a reference cycle
		const outside = check({ name: 'text_80', base: 'var(--ink_30)' });
		assert.deepEqual(
			outside.unchecked.map((u) => [u.variable, u.value]),
			[['text_80', 'var(--ink_30)']]
		);
		const cycle = check(
			{ name: 'text_80', base: 'var(--text_90)' },
			{ name: 'text_90', base: 'var(--text_80)' }
		);
		assert.sameMembers(
			cycle.unchecked.map((u) => u.variable),
			['text_80', 'text_90']
		);
		assert.isTrue(cycle.unchecked.every((u) => u.reason.includes('cyclic')));
		assert.isFalse(cycle.complete);
	});

	test('an out-of-range literal is evaluated the way the browser clamps it', () => {
		// lightness above 1 and negative chroma parse to plain white, which sits
		// in gamut and reads as white against the page
		const report = check({ name: 'text_80', base: 'oklch(1.5 -0.2 250)' });
		assert.deepEqual(report.unchecked, []);
		assert.strictEqual(get_entry(report, 'gamut', 'light', 'text_80').value, 0);
		const body = get_entry(report, 'contrast', 'light', 'text_80 on shade_00');
		const white = wcag_contrast_ratio(srgb([1, 0, 0]), srgb(shade_stop_oklch('00', 'light')));
		assert.closeTo(body.value, white, 1e-9);
		// negative lightness clamps to black the same way
		const dark = check({ name: 'text_80', base: 'oklch(-0.5 0 0)' });
		assert.strictEqual(get_entry(dark, 'gamut', 'light', 'text_80').value, 0);
		assert.closeTo(
			get_entry(dark, 'contrast', 'light', 'text_80 on shade_00').value,
			wcag_contrast_ratio([0, 0, 0], srgb(shade_stop_oklch('00', 'light'))),
			1e-9
		);
		// alpha above 1 clamps to opaque, below 0 to fully transparent
		const ground = srgb(shade_stop_oklch('00', 'light'));
		const opaque = check({ name: 'border_color_30', base: 'oklch(0.3 0 0 / 150%)' });
		assert.closeTo(
			get_entry(opaque, 'contrast', 'light', 'border_color_30 over shade_00').value,
			wcag_contrast_ratio(srgb([0.3, 0, 0]), ground),
			1e-9
		);
		const clear = check({ name: 'border_color_30', base: 'oklch(0.3 0 0 / -1)' });
		assert.closeTo(
			get_entry(clear, 'contrast', 'light', 'border_color_30 over shade_00').value,
			1,
			1e-9
		);
	});

	test('a derived lightness past an end is evaluated the way the browser clamps it', () => {
		// `oklch(var(--l) …)` clamps at computed-value time, so an overshooting
		// ground renders as the white a pin of 1 gives
		const overshoot = check({ name: 'shade_lightness_00', base: '1.03' });
		const at_end = check({ name: 'shade_lightness_00', base: '1' });
		assert.strictEqual(get_entry(overshoot, 'gamut', 'light', 'shade_00').value, 0);
		assert.strictEqual(get_entry(at_end, 'gamut', 'light', 'shade_00').value, 0);
		assert.closeTo(
			get_entry(overshoot, 'contrast', 'light', 'text_80 on shade_00').value,
			get_entry(at_end, 'contrast', 'light', 'text_80 on shade_00').value,
			1e-9
		);
	});

	test.each([
		['a color-mix()', 'color-mix(in oklab, var(--text_90) 50%, white)'],
		['a named color', 'gray'],
		['a percentage lightness', 'oklch(50% 0 0)'],
		['a var() component', 'oklch(0.5 0 var(--hue_a))'],
		['a var() with a fallback', 'var(--text_90, #000)'],
		['another color function', 'rgb(119 119 119)']
	])('%s pin is unchecked, never read as a number', (_label, value) => {
		const report = check({ name: 'text_80', base: value });
		assert.deepEqual(
			report.unchecked.map((u) => [u.variable, u.value]),
			[['text_80', value]]
		);
		assert.isFalse(report.complete);
	});

	test('a pinned intent stop gets its own gamut entry instead of folding into its letter', () => {
		// the accent binds letter a by default and folds into its entries
		assert.isUndefined(find_entry(base_report, 'gamut', 'light', 'accent_50'));
		const report = check({ name: 'accent_50', base: 'oklch(0.9 0.35 250)' });
		assert.isFalse(get_entry(report, 'gamut', 'light', 'accent_50').pass);
		// only the pinned stop unfolds, and the letter keeps its derived color
		assert.isUndefined(find_entry(report, 'gamut', 'light', 'accent_60'));
		assert.isTrue(get_entry(report, 'gamut', 'light', 'palette_a_50').pass);
		assert.isFalse(get_entry(report, 'contrast', 'light', 'accent_50 vs shade_00').pass);
	});

	test('pinning a letter stop unfolds the intent that still derives there', () => {
		// with the letter pinned in gamut, the bound accent keeps rendering the
		// derived stop - vivid past the gamut here - and must not hide behind it
		const report = check(
			{ name: 'chroma_scale', base: '1.6' },
			{ name: 'palette_a_30', base: 'oklch(0.7 0.05 250)' }
		);
		assert.isTrue(get_entry(report, 'gamut', 'light', 'palette_a_30').pass);
		assert.isFalse(get_entry(report, 'gamut', 'light', 'accent_30').pass);
	});
});

describe('ramp intermediates', () => {
	test('an intermediate a theme carries anyway is ignored, as the renderer drops it', () => {
		// the schema refuses the name and the renderer drops it, so the page
		// renders the derived shape - which is what the gates measure
		assert.deepEqual(check({ name: '_chroma_shape_00', base: '5' }), check());
	});
});

describe('role variables', () => {
	const declared = new Map(default_variables.map((v) => [v.name, v]));

	test('the followed roles are the ones the default styles paint through', () => {
		assert.sameMembers(
			[...theme_gate_role_names],
			[
				'text_color',
				'text_muted',
				'text_color_disabled',
				'border_color',
				'link_color',
				'link_color_selected',
				'outline_color'
			]
		);
		// each is declared as a plain alias, the default the gates fall back to -
		// except the control border, whose default is derived: it mixes two shade
		// stops by the effective contrast so borders strengthen under contrast
		// while the surfaces stay calm, and the gates evaluate that mix
		for (const role of theme_gate_role_names) {
			const variable = declared.get(role);
			assert(variable, `${role} is declared`);
			if (role === 'border_color') {
				assert.strictEqual(variable.base, render_border_color_css(), role);
				continue;
			}
			assert.match(variable.base!, /^var\(--[a-z0-9_]+\)$/u, role);
		}
	});

	test('a role in a form the gates cannot evaluate is unchecked', () => {
		for (const role of theme_gate_role_names) {
			const report = check({ name: role, base: 'rgb(153 153 153)' });
			assert.deepEqual(
				report.unchecked.map((u) => [u.variable, u.value]),
				[[role, 'rgb(153 153 153)']],
				role
			);
			// an input the gates can't read leaves the report incomplete, not failed
			assert.isFalse(report.complete, role);
			assert.isTrue(report.passed, role);
		}
	});

	test('a role authored as its declared default measures what the default measures', () => {
		// where each role's pairing lives while the role is at its default
		const default_subjects: Record<string, string> = {
			text_color: 'text_80 on shade_00',
			text_muted: 'text_50 on shade_00',
			text_color_disabled: 'text_40 on shade_00',
			// the derived default has no stop to name, so its entry names the role
			border_color: 'border_color vs shade_00',
			link_color: 'accent_60 on shade_00',
			link_color_selected: 'text_80 on shade_00',
			outline_color: 'accent_50 vs shade_00'
		};
		for (const role of theme_gate_role_names) {
			const report = check({ name: role, base: declared.get(role)!.base! });
			assert.deepEqual(report.unchecked, [], role);
			const relation = default_subjects[role]!.split(' ')[1]!;
			for (const scheme of ['light', 'dark'] as const) {
				const authored = get_entry(report, 'contrast', scheme, `${role} ${relation} shade_00`);
				const base = get_entry(base_report, 'contrast', scheme, default_subjects[role]!);
				assert.strictEqual(authored.value, base.value, `${scheme} ${role}`);
			}
		}
	});

	test('a repointed muted role is measured on the page and surfaces beside its default stop', () => {
		const report = check({ name: 'text_muted', base: 'var(--text_30)' });
		assert.deepEqual(report.unchecked, []);
		for (const surface of [
			'shade_00',
			'ink_05 over shade_00',
			'ink_10 over shade_00',
			'shade_10'
		]) {
			for (const scheme of ['light', 'dark'] as const) {
				const role = get_entry(report, 'contrast', scheme, `text_muted on ${surface}`);
				assert.strictEqual(role.threshold, GATE_MUTED_TEXT);
				assert.isFalse(role.pass, `${scheme} ${surface}`);
				// classes still paint the stop itself
				assert.deepEqual(
					get_entry(report, 'contrast', scheme, `text_50 on ${surface}`),
					get_entry(base_report, 'contrast', scheme, `text_50 on ${surface}`)
				);
			}
		}
	});

	test('an authored surface holds a repointed muted role and its default stop alike', () => {
		const report = check(
			{ name: 'text_muted', base: 'var(--text_60)' },
			{ name: 'surface', base: '#fff' }
		);
		for (const name of ['text_muted', 'text_50']) {
			const entry = get_entry(report, 'contrast', 'light', `${name} on surface`);
			assert.strictEqual(entry.threshold, GATE_MUTED_TEXT, name);
		}
	});

	test('a translucent muted role is composited over each surface', () => {
		const at = (base: string): ThemeGateReport => check({ name: 'text_muted', base });
		const subject = 'text_muted on ink_10 over shade_00';
		const solid = get_entry(at('oklch(0 0 0)'), 'contrast', 'light', subject);
		const faint = get_entry(at('oklch(0 0 0 / 0.4)'), 'contrast', 'light', subject);
		assert.isTrue(solid.pass);
		assert.isFalse(faint.pass);
	});

	test('a repointed body text role is measured on every ground it sits on', () => {
		const report = check({ name: 'text_color', base: 'var(--text_50)' });
		assert.deepEqual(report.unchecked, []);
		for (const stop of ['00', '05', '10'] as const) {
			const entry = get_entry(report, 'contrast', 'light', `text_color on shade_${stop}`);
			const expected = wcag_contrast_ratio(
				srgb(text_stop_oklch('50', 'light')),
				srgb(shade_stop_oklch(stop, 'light'))
			);
			assert.closeTo(entry.value, expected, 1e-9);
			assert.isFalse(entry.pass);
			// the stop the role left is no longer what the page paints
			assert.isUndefined(find_entry(report, 'contrast', 'light', `text_80 on shade_${stop}`));
		}
		assert.isFalse(report.passed);
		assert.isTrue(report.complete);
	});

	test('a repointed disabled text role fails where its target washes out', () => {
		const report = check({ name: 'text_color_disabled', base: 'var(--text_20)' });
		assert.isFalse(get_entry(report, 'contrast', 'light', 'text_color_disabled on shade_00').pass);
		assert.isUndefined(find_entry(report, 'contrast', 'light', 'text_40 on shade_00'));
	});

	test('a repointed link role is gated, and the stop label.selected paints stays gated', () => {
		const report = check({ name: 'link_color', base: 'var(--accent_30)' });
		assert.deepEqual(report.unchecked, []);
		const link = get_entry(report, 'contrast', 'light', 'link_color on shade_00');
		const expected = wcag_contrast_ratio(
			srgb(palette_stop_oklch('a', '30', 'light')),
			srgb(shade_stop_oklch('00', 'light'))
		);
		assert.closeTo(link.value, expected, 1e-9);
		assert.strictEqual(link.threshold, GATE_LINK);
		assert.isFalse(link.pass);
		assert.deepEqual(
			get_entry(report, 'contrast', 'light', 'accent_60 on shade_00'),
			get_entry(base_report, 'contrast', 'light', 'accent_60 on shade_00')
		);
	});

	test('a repointed border role replaces the stop it left', () => {
		const report = check({ name: 'border_color', base: 'var(--shade_05)' });
		const border = get_entry(report, 'contrast', 'light', 'border_color vs shade_00');
		assert.strictEqual(border.threshold, GATE_BORDER);
		assert.isFalse(border.pass);
		assert.isUndefined(find_entry(report, 'contrast', 'light', 'shade_30 vs shade_00'));
	});

	test("zine's border gate measures the text stop its borders render", () => {
		const report = gate_theme(zine_theme);
		const resolver = create_theme_resolver(zine_theme);
		for (const scheme of ['light', 'dark'] as const) {
			const n = (name: string): number => resolver.resolve(name, scheme)!;
			const neutral = (family: 'shade' | 'text', stop: NumericScaleVariant): Oklch => [
				n(to_lightness_stop_name(family, stop)),
				n('neutral_chroma') * n(to_chroma_shape_name(stop)),
				n('hue_neutral')
			];
			const entry = get_entry(report, 'contrast', scheme, 'border_color vs shade_00');
			const expected = wcag_contrast_ratio(
				srgb(neutral('text', '60')),
				srgb(neutral('shade', '00'))
			);
			assert.closeTo(entry.value, expected, 1e-9, scheme);
			assert.isTrue(entry.pass);
			assert.isUndefined(find_entry(report, 'contrast', scheme, 'shade_30 vs shade_00'));
		}
		assert.isTrue(report.passed);
		assert.isTrue(report.complete);
	});

	test('the focus ring and selected link get their own entries once authored', () => {
		// at their defaults both pairings are other gates' entries
		assert.isUndefined(find_entry(base_report, 'contrast', 'light', 'outline_color vs shade_00'));
		assert.isUndefined(
			find_entry(base_report, 'contrast', 'light', 'link_color_selected on shade_00')
		);
		const outline = check({ name: 'outline_color', base: 'var(--shade_10)' });
		const ring = get_entry(outline, 'contrast', 'light', 'outline_color vs shade_00');
		assert.strictEqual(ring.threshold, GATE_UI);
		assert.isFalse(ring.pass);
		const selected = check({ name: 'link_color_selected', base: 'var(--accent_30)' });
		const link = get_entry(selected, 'contrast', 'light', 'link_color_selected on shade_00');
		assert.strictEqual(link.threshold, GATE_LINK);
		assert.isFalse(link.pass);
	});

	test('a translucent role composites over the ground it is measured against', () => {
		const report = check({ name: 'text_color', base: 'oklch(0.2 0 0 / 60%)' });
		assert.deepEqual(report.unchecked, []);
		const ground = srgb(shade_stop_oklch('00', 'light'));
		const ink = srgb([0.2, 0, 0]);
		const composited = ink.map((c, i) => 0.6 * c + 0.4 * ground[i]!) as RgbUnit;
		assert.closeTo(
			get_entry(report, 'contrast', 'light', 'text_color on shade_00').value,
			wcag_contrast_ratio(composited, ground),
			1e-9
		);
	});

	test('a role follows a chain of roles, and a cycle is unchecked', () => {
		const chain = check({ name: 'text_color', base: 'var(--text_color_disabled)' });
		assert.deepEqual(chain.unchecked, []);
		assert.strictEqual(
			get_entry(chain, 'contrast', 'light', 'text_color on shade_00').value,
			get_entry(base_report, 'contrast', 'light', 'text_40 on shade_00').value
		);
		// link_color_selected defaults to var(--text_color)
		const cycle = check({ name: 'text_color', base: 'var(--link_color_selected)' });
		assert.isTrue(cycle.unchecked.some((u) => u.reason.includes('cyclic')));
		assert.isFalse(cycle.complete);
	});

	test('a reference reads the extremes and the border alpha ramp as they render', () => {
		// text_min is the near-ground extreme - white in light, where it vanishes
		const min = check({ name: 'text_color', base: 'var(--text_min)' });
		assert.isFalse(get_entry(min, 'contrast', 'light', 'text_color on shade_00').pass);
		const max = check({ name: 'text_color', base: 'var(--text_max)' });
		assert.isTrue(get_entry(max, 'contrast', 'light', 'text_color on shade_00').pass);
		// each border stop carries its own alpha
		const faint = check({ name: 'border_color', base: 'var(--border_color_10)' });
		const strong = check({ name: 'border_color', base: 'var(--border_color_90)' });
		assert.isBelow(
			get_entry(faint, 'contrast', 'light', 'border_color vs shade_00').value,
			get_entry(strong, 'contrast', 'light', 'border_color vs shade_00').value
		);
		// a translucent target can't stand in for an opaque stop
		const translucent = check({ name: 'text_80', base: 'var(--border_color_50)' });
		assert.deepEqual(
			translucent.unchecked.map((u) => u.variable),
			['text_80']
		);
	});

	test('a role gated only when authored follows the scheme it is authored in', () => {
		const report = check({ name: 'outline_color', dark: 'var(--shade_10)' });
		assert.isUndefined(find_entry(report, 'contrast', 'light', 'outline_color vs shade_00'));
		assert.isFalse(get_entry(report, 'contrast', 'dark', 'outline_color vs shade_00').pass);
	});

	test('a role authored in one scheme keeps the default pairing in the other', () => {
		// the border's derived default names the role in both schemes, so the
		// default pairing shows as the base theme's value, not its label
		const report = check({ name: 'border_color', dark: 'var(--shade_05)' });
		assert.deepEqual(
			get_entry(report, 'contrast', 'light', 'border_color vs shade_00'),
			get_entry(base_report, 'contrast', 'light', 'border_color vs shade_00')
		);
		assert.isFalse(get_entry(report, 'contrast', 'dark', 'border_color vs shade_00').pass);
		assert.isTrue(get_entry(base_report, 'contrast', 'dark', 'border_color vs shade_00').pass);
	});
});

describe('authored ink overlays', () => {
	const subject = 'accent_60 on ink_10 over shade_00';

	test('an oklch literal is the overlay the tone text gates measure', () => {
		const report = check({ name: 'ink_10', base: 'oklch(0 0 0 / 0.5)' });
		assert.isTrue(report.complete);
		const entry = get_entry(report, 'contrast', 'light', subject);
		assert.isBelow(entry.value, get_entry(base_report, 'contrast', 'light', subject).value);
		assert.isFalse(entry.pass);
	});

	test('the tinted ink follows the neutral knobs and not the darken stops', () => {
		const value = (report: ThemeGateReport): number =>
			get_entry(report, 'contrast', 'light', subject).value;
		assert.deepEqual(check({ name: 'darken_10', base: 'oklch(0 0 0 / 0.5)' }), base_report);
		// the accent's hue is fixed, so only the surface under it moves
		const retinted = check({ name: 'neutral_chroma', base: '0.05' });
		assert.notStrictEqual(value(retinted), value(base_report));
	});

	test('a role pointed at a tinted stop is measured at its tint', () => {
		const border = 'border_color vs shade_00';
		const report = check({ name: 'border_color', base: 'var(--ink_20)' });
		for (const scheme of ['light', 'dark'] as const) {
			const page = srgb(shade_stop_oklch('00', scheme));
			const ink = srgb(ink_tint_oklch(NEUTRAL_CHROMA[scheme], PALETTE_HUES.f, scheme));
			const alpha = INK_TINTS[scheme].alphas['20'] / 100;
			const over = page.map((c, i) => (1 - alpha) * c + alpha * ink[i]!) as RgbUnit;
			assert.closeTo(
				get_entry(report, 'contrast', scheme, border).value,
				wcag_contrast_ratio(over, page),
				1e-9,
				scheme
			);
		}
	});

	test('past the tinted stops, ink reads the darken stop beneath it', () => {
		const border = 'border_color vs shade_00';
		const role = { name: 'border_color', base: 'var(--ink_30)' };
		const plain = check(role);
		const darkened = check(role, { name: 'darken_30', base: 'oklch(0 0 0 / 0.9)' });
		assert.isAbove(
			get_entry(darkened, 'contrast', 'light', border).value,
			get_entry(plain, 'contrast', 'light', border).value
		);
		// dark washes toward white through `lighten_30`, untouched
		assert.deepEqual(
			get_entry(darkened, 'contrast', 'dark', border),
			get_entry(plain, 'contrast', 'dark', border)
		);
	});

	test('an overlay authored as its own default color measures what the default measures', () => {
		const literal = (scheme: ColorScheme): string => {
			const [l, c, h] = ink_tint_oklch(NEUTRAL_CHROMA[scheme], PALETTE_HUES.f, scheme);
			return `oklch(${l} ${c} ${h} / ${INK_TINTS[scheme].alphas['10']}%)`;
		};
		const report = check({ name: 'ink_10', base: literal('light'), dark: literal('dark') });
		assert.deepEqual(report.unchecked, []);
		for (const scheme of ['light', 'dark'] as const) {
			assert.closeTo(
				get_entry(report, 'contrast', scheme, subject).value,
				get_entry(base_report, 'contrast', scheme, subject).value,
				1e-9
			);
		}
	});

	test('an overlay referencing another color is measured at it', () => {
		const report = check(
			{ name: 'ink_10', base: 'var(--brand_wash)' },
			{ name: 'brand_wash', base: 'oklch(0 0 0 / 0.5)' }
		);
		assert.deepEqual(report.unchecked, []);
		assert.deepEqual(
			get_entry(report, 'contrast', 'light', subject),
			get_entry(check({ name: 'ink_10', base: 'oklch(0 0 0 / 0.5)' }), 'contrast', 'light', subject)
		);
		// a reference the gates can't follow keeps the overlay's own reason
		const unread = check({ name: 'ink_10', base: 'var(--brand_wash)' });
		assert.deepEqual(
			unread.unchecked.map((u) => [u.variable, u.reason]),
			[
				[
					'ink_10',
					'authored overlay color is not one the gates evaluate, so the text gates on it are skipped'
				]
			]
		);
	});

	test('a role pointing at a paper overlay is measured at its wash toward the ground', () => {
		const subject = 'border_color vs shade_00';
		const paper = check({ name: 'border_color', base: 'var(--paper_50)' });
		assert.deepEqual(paper.unchecked, []);
		// `paper_NN` is `lighten_NN` in light and `darken_NN` in dark, the reverse of ink
		for (const [scheme, toward] of [
			['light', 'lighten_50'],
			['dark', 'darken_50']
		] as const) {
			const direct = check({ name: 'border_color', base: `var(--${toward})` });
			assert.deepEqual(
				get_entry(paper, 'contrast', scheme, subject).value,
				get_entry(direct, 'contrast', scheme, subject).value,
				scheme
			);
		}
		// a light stance renders its light wash in both schemes, seen in dark
		// through a dark slot that splits the report
		const stanced_at = (base: string): ThemeGateReport =>
			gate_theme({
				name: 't',
				scheme: 'light',
				variables: [
					{ name: 'border_color', base },
					{ name: 'text_80', dark: '#eee' }
				]
			});
		assert.strictEqual(
			get_entry(stanced_at('var(--paper_50)'), 'contrast', 'dark', subject).value,
			get_entry(stanced_at('var(--lighten_50)'), 'contrast', 'dark', subject).value
		);
	});

	test('an unreadable paper overlay takes the reason any other color does', () => {
		const report = check(
			{ name: 'border_color', base: 'var(--paper_50)' },
			{ name: 'paper_50', base: 'color-mix(in srgb, white 45%, transparent)' }
		);
		assert.deepEqual(
			report.unchecked.map((u) => [u.variable, u.reason]),
			[
				[
					'paper_50',
					'authored color is not an oklch(L C H) numeric literal, a hex color, transparent, or an exact var() reference, so the gates reading it are skipped'
				]
			]
		);
		assert.isUndefined(find_entry(report, 'contrast', 'light', 'border_color vs shade_00'));
	});

	test('any other form lands in unchecked and drops the pairing', () => {
		const report = check({ name: 'ink_10', base: 'color-mix(in srgb, black 7%, transparent)' });
		assert.isFalse(report.complete);
		assert.isTrue(report.unchecked.some((u) => u.variable === 'ink_10'));
		assert.isUndefined(find_entry(report, 'contrast', 'light', subject));
		assert(find_entry(report, 'contrast', 'light', 'accent_60 on ink_05 over shade_00'));
	});
});

describe('authored fills', () => {
	const fill_subjects = (report: ThemeGateReport): Array<string> =>
		report.entries
			.filter((e) => / on (?:surface(?:_hover|_active)?|input_fill)$/u.test(e.subject))
			.map((e) => e.subject);
	const tones = [
		...palette_variants.map((letter) => `palette_${letter}_60`),
		...intent_variants.map((intent) => `${intent}_60`)
	];
	const white: RgbUnit = [1, 1, 1];

	test('an authored surface is a ground for body, muted, and colored text', () => {
		for (const fill of ['surface', 'surface_hover']) {
			const report = check({ name: fill, base: '#fff' });
			assert.isTrue(report.complete);
			const expected = ['text_80', 'text_50', ...tones].map((name) => `${name} on ${fill}`);
			assert.sameMembers(fill_subjects(report), [...expected, ...expected]);
			for (const [subject, color, threshold] of [
				[`text_80 on ${fill}`, text_stop_oklch('80', 'light'), GATE_BODY_TEXT],
				[`text_50 on ${fill}`, text_stop_oklch('50', 'light'), GATE_MUTED_TEXT],
				[`palette_c_60 on ${fill}`, palette_stop_oklch('c', '60', 'light'), GATE_TONE_TEXT],
				[`accent_60 on ${fill}`, palette_stop_oklch('a', '60', 'light'), GATE_TONE_TEXT]
			] as const) {
				const entry = get_entry(report, 'contrast', 'light', subject);
				assert.closeTo(entry.value, wcag_contrast_ratio(srgb(color), white), 1e-9, subject);
				assert.strictEqual(entry.threshold, threshold, subject);
				assert.isTrue(entry.pass, subject);
				// a card that stays white in dark washes its light text out
				assert.isFalse(get_entry(report, 'contrast', 'dark', subject).pass, subject);
			}
			// every other pairing is what it was
			assert.deepEqual(
				report.entries.filter((e) => !e.subject.endsWith(` on ${fill}`)),
				base_report.entries
			);
		}
	});

	test('an authored surface_active is held as a surface inside a surface', () => {
		const report = check({ name: 'surface_active', base: '#fff' });
		// muted text isn't promised there, as on a nested surface
		const expected = ['text_80', ...tones].map((name) => `${name} on surface_active`);
		assert.sameMembers(fill_subjects(report), [...expected, ...expected]);
		// its own default passes, at high contrast too, where a single surface asks for more
		for (const theme of [base_theme, high_contrast_theme]) {
			const { passed, entries } = gate_theme({
				...theme,
				variables: [...theme.variables, { name: 'surface_active', base: 'var(--ink_20)' }]
			});
			assert.isTrue(passed, theme.name);
			const tone = entries.find((e) => e.subject === 'accent_60 on surface_active');
			assert.strictEqual(tone?.threshold, GATE_TONE_TEXT, theme.name);
			const body = entries.find((e) => e.subject === 'text_80 on surface_active');
			assert.strictEqual(body?.threshold, GATE_BODY_TEXT, theme.name);
		}
	});

	test('an authored input_fill is a ground for body text alone', () => {
		const report = check({ name: 'input_fill', dark: '#fff' });
		assert.isTrue(report.complete);
		assert.deepEqual(fill_subjects(report), ['text_80 on input_fill']);
		const entry = get_entry(report, 'contrast', 'dark', 'text_80 on input_fill');
		assert.strictEqual(entry.threshold, GATE_BODY_TEXT);
		assert.isFalse(entry.pass);
	});

	test('a fill at its default adds no entry, and one authored as it measures as the surface', () => {
		assert.deepEqual(fill_subjects(base_report), []);
		const report = check({ name: 'surface', base: 'var(--ink_10)' });
		for (const scheme of ['light', 'dark'] as const) {
			for (const name of ['text_50', 'palette_c_60']) {
				assert.closeTo(
					get_entry(report, 'contrast', scheme, `${name} on surface`).value,
					get_entry(base_report, 'contrast', scheme, `${name} on ink_10 over shade_00`).value,
					1e-9,
					`${scheme} ${name}`
				);
			}
		}
	});

	test('a repointed body role is measured on the fills under its own name', () => {
		const report = check(
			{ name: 'text_color', base: '#333' },
			{ name: 'surface', base: '#ddd' },
			{ name: 'input_fill', base: '#ddd' }
		);
		for (const fill of ['surface', 'input_fill']) {
			const entry = get_entry(report, 'contrast', 'light', `text_color on ${fill}`);
			assert.closeTo(
				entry.value,
				wcag_contrast_ratio([0.2, 0.2, 0.2], [0xdd / 255, 0xdd / 255, 0xdd / 255]),
				1e-9
			);
			assert.isUndefined(find_entry(report, 'contrast', 'light', `text_80 on ${fill}`));
		}
	});

	test('text on a panel is held higher at high contrast, as on the default surfaces', () => {
		const report = check(
			{ name: 'contrast', base: String(HIGH_CONTRAST) },
			{ name: 'surface', base: 'var(--ink_10)' }
		);
		const threshold = (subject: string): number =>
			get_entry(report, 'contrast', 'light', subject).threshold;
		assert.strictEqual(threshold('text_50 on surface'), GATE_MUTED_TEXT_HIGH_CONTRAST);
		for (const name of ['palette_c_60', 'accent_60']) {
			assert.strictEqual(threshold(`${name} on surface`), GATE_TONE_TEXT_HIGH_CONTRAST, name);
		}
	});

	test('a fill in a form the gates cannot read is unchecked, its pairings skipped', () => {
		const report = check({ name: 'surface', base: 'gray' });
		assert.deepEqual(
			report.unchecked.map((u) => [u.variable, u.value]),
			[['surface', 'gray']]
		);
		assert.deepEqual(report.entries, base_report.entries);
	});
});

describe('selected text', () => {
	const subject = 'text_80 on selection_color';
	const over = (color: RgbUnit, alpha: number, ground: RgbUnit): RgbUnit =>
		color.map((c, i) => alpha * c + (1 - alpha) * ground[i]!) as RgbUnit;
	const ratio = (report: ThemeGateReport, scheme: ColorScheme, name = subject): number =>
		get_entry(report, 'contrast', scheme, name).value;

	test('the default is measured as declared, over the page', () => {
		const selection = default_variables.find((v) => v.name === 'selection_color')!;
		for (const [scheme, css] of [
			['light', selection.base!],
			['dark', selection.dark!]
		] as const) {
			const declared = /_palette_lightness_(\d+)\).*var\(--hue_accent\) \/ (\d+)%\)$/u.exec(css);
			assert(declared, css);
			const tint = srgb(palette_stop_oklch('a', declared[1] as NumericScaleVariant, scheme));
			const ground = srgb(shade_stop_oklch('00', scheme));
			const entry = get_entry(base_report, 'contrast', scheme, subject);
			const expected = wcag_contrast_ratio(
				srgb(text_stop_oklch('80', scheme)),
				over(tint, Number(declared[2]) / 100, ground)
			);
			assert.closeTo(entry.value, expected, 1e-9, scheme);
			assert.isTrue(entry.pass, scheme);
		}
	});

	test('the default follows the accent and ramp knobs, not an authored accent stop', () => {
		for (const scheme of ['light', 'dark'] as const) {
			for (const knob of [
				{ name: 'hue_accent', base: 'var(--hue_e)' },
				{ name: 'chroma_scale', base: '0' },
				{ name: 'palette_lightness_curve', base: '1.2' },
				{ name: 'text_lightness_100', base: '0.5' }
			]) {
				assert.notStrictEqual(ratio(check(knob), scheme), ratio(base_report, scheme), knob.name);
			}
			for (const stop of ['20', '40']) {
				const report = check({ name: `accent_${stop}`, base: '#777' });
				assert.strictEqual(ratio(report, scheme), ratio(base_report, scheme), stop);
			}
		}
		// a palette light enough at its low stops washes light text out
		const washed = check({ name: 'palette_lightness_00', dark: '0.95' });
		assert.isFalse(get_entry(washed, 'contrast', 'dark', subject).pass);
	});

	test('an authored color is measured as written, translucent ones over the page', () => {
		for (const scheme of ['light', 'dark'] as const) {
			const text = srgb(text_stop_oklch('80', scheme));
			const ground = srgb(shade_stop_oklch('00', scheme));
			const gray: RgbUnit = [0x77 / 255, 0x77 / 255, 0x77 / 255];
			for (const [value, expected] of [
				['#777', gray],
				['#7773', over(gray, 0.2, ground)],
				['transparent', ground]
			] as const) {
				const report = check({ name: 'selection_color', base: value });
				assert.isTrue(report.complete, value);
				assert.closeTo(ratio(report, scheme), wcag_contrast_ratio(text, expected), 1e-9, value);
			}
			assert.isFalse(
				get_entry(check({ name: 'selection_color', base: '#777' }), 'contrast', scheme, subject)
					.pass
			);
		}
	});

	test('a scheme without its own value keeps its default, and so does a restated default', () => {
		const dark_only = check({ name: 'selection_color', dark: '#fff' });
		assert.isFalse(get_entry(dark_only, 'contrast', 'dark', subject).pass);
		assert.strictEqual(ratio(dark_only, 'light'), ratio(base_report, 'light'));
		const { base, dark } = default_variables.find((v) => v.name === 'selection_color')!;
		assert.deepEqual(check({ name: 'selection_color', base, dark }), base_report);
	});

	test('a form the gates cannot read is unchecked, its pairing skipped', () => {
		const report = check({ name: 'selection_color', base: 'gray' });
		assert.deepEqual(
			report.unchecked.map((u) => [u.variable, u.value]),
			[['selection_color', 'gray']]
		);
		assert.deepEqual(
			report.entries,
			base_report.entries.filter((e) => e.subject !== subject)
		);
	});

	test('a repointed body role is measured on it under its own name', () => {
		const report = check({ name: 'text_color', base: '#777' });
		const entry = get_entry(report, 'contrast', 'light', 'text_color on selection_color');
		assert.strictEqual(entry.threshold, GATE_TEXT_SELECTION);
		assert.isFalse(entry.pass);
		assert.isUndefined(find_entry(report, 'contrast', 'light', subject));
	});

	test('high contrast keeps the threshold and gains contrast', () => {
		const report = check({ name: 'contrast', base: String(HIGH_CONTRAST) });
		for (const scheme of ['light', 'dark'] as const) {
			const entry = get_entry(report, 'contrast', scheme, subject);
			assert.strictEqual(entry.threshold, GATE_TEXT_SELECTION);
			assert.isAbove(entry.value, ratio(base_report, scheme));
		}
	});

	test('a stance measures its own default in both schemes', () => {
		for (const stance of ['light', 'dark'] as const) {
			// a split `text_max` makes the report cover both schemes
			const report = gate_theme({
				name: 't',
				scheme: stance,
				variables: [{ name: 'text_max', base: '#000', dark: '#fff' }]
			});
			for (const scheme of ['light', 'dark'] as const) {
				assert.closeTo(ratio(report, scheme), ratio(base_report, stance), 1e-9, scheme);
			}
		}
	});
});

describe('transparent', () => {
	test('a transparent fill measures as the page beneath it', () => {
		for (const value of ['transparent', 'Transparent']) {
			const report = check({ name: 'input_fill', base: value });
			assert.deepEqual(report.unchecked, [], value);
			for (const scheme of ['light', 'dark'] as const) {
				assert.closeTo(
					get_entry(report, 'contrast', scheme, 'text_80 on input_fill').value,
					get_entry(base_report, 'contrast', scheme, 'text_80 on shade_00').value,
					1e-9,
					scheme
				);
			}
		}
	});

	test('a transparent border is measured as invisible', () => {
		const report = check({ name: 'border_color', base: 'transparent' });
		assert.deepEqual(report.unchecked, []);
		const entry = get_entry(report, 'contrast', 'light', 'border_color vs shade_00');
		assert.closeTo(entry.value, 1, 1e-9);
		assert.isFalse(entry.pass);
	});

	test('a transparent stop is unchecked for its alpha', () => {
		const report = check({ name: 'shade_00', base: 'transparent' });
		assert.deepEqual(
			report.unchecked.map((u) => [u.variable, u.reason]),
			[
				[
					'shade_00',
					'authored color is translucent where the gates read an opaque color, so they are skipped'
				]
			]
		);
	});
});

describe('hex colors', () => {
	const ground = srgb(shade_stop_oklch('00', 'light'));
	const gray: RgbUnit = [0x77 / 255, 0x77 / 255, 0x77 / 255];
	const slate: RgbUnit = [0xaa / 255, 0xbb / 255, 0xcc / 255];

	test.each([
		['#rgb', '#777', gray],
		['#rgba', '#777f', gray],
		['#rrggbb', '#777777', gray],
		['#rrggbbaa', '#777777ff', gray],
		['#RGB', '#ABC', slate],
		['#RRGGBB', '#AABBCC', slate],
		['mixed case #rrggbbaa', '#aAbBcCfF', slate]
	])('a %s pin is the color the gates measure', (_label, value, rgb) => {
		const report = check({ name: 'text_80', base: value });
		assert.deepEqual(report.unchecked, []);
		const body = get_entry(report, 'contrast', 'light', 'text_80 on shade_00');
		assert.closeTo(body.value, wcag_contrast_ratio(rgb, ground), 1e-9);
		// a hex can't leave sRGB
		assert.strictEqual(get_entry(report, 'gamut', 'light', 'text_80').value, 0);
	});

	test('a translucent hex where the gates read an opaque color is unchecked for its alpha', () => {
		for (const value of ['#7778', '#77777780']) {
			const report = check({ name: 'text_80', base: value });
			assert.deepEqual(
				report.unchecked.map((u) => [u.variable, u.value, u.reason]),
				[
					[
						'text_80',
						value,
						'authored color is translucent where the gates read an opaque color, so they are skipped'
					]
				],
				value
			);
			assert.isUndefined(find_entry(report, 'contrast', 'light', 'text_80 on shade_00'));
		}
	});

	test('a translucent hex where the gates composite reads at its alpha', () => {
		const border: RgbUnit = [0xe6 / 255, 0xe6 / 255, 0xe6 / 255];
		for (const [value, alpha] of [
			['#e6e6e60d', 0x0d / 255],
			['#eee1', 0x11 / 255]
		] as const) {
			const report = check({ name: 'border_color_30', base: value });
			assert.deepEqual(report.unchecked, [], value);
			const rgb = value.length === 5 ? ([0xee / 255, 0xee / 255, 0xee / 255] as RgbUnit) : border;
			const composited = rgb.map((c, i) => alpha * c + (1 - alpha) * ground[i]!) as RgbUnit;
			assert.closeTo(
				get_entry(report, 'contrast', 'light', 'border_color_30 over shade_00').value,
				wcag_contrast_ratio(composited, ground),
				1e-9,
				value
			);
		}
	});

	test('a translucent hex overlay washes the surfaces at its alpha', () => {
		const subject = 'accent_60 on ink_10 over shade_00';
		const hex = check({ name: 'ink_10', base: '#00000080' });
		const literal = check({ name: 'ink_10', base: `oklch(0 0 0 / ${0x80 / 255})` });
		assert.deepEqual(hex.unchecked, []);
		assert.closeTo(
			get_entry(hex, 'contrast', 'light', subject).value,
			get_entry(literal, 'contrast', 'light', subject).value,
			1e-9
		);
		assert.isFalse(get_entry(hex, 'contrast', 'light', subject).pass);
	});
});

describe('references to variables the gates have no formula for', () => {
	const ground = srgb(shade_stop_oklch('00', 'light'));
	const piedra: RgbUnit = [0xc0 / 255, 0xb0 / 255, 0x90 / 255];

	test('a role pointing at an authored variable is measured at its value', () => {
		const report = check(
			{ name: 'border_color', base: 'var(--brand_piedra)' },
			{ name: 'brand_piedra', base: '#c0b090' }
		);
		assert.deepEqual(report.unchecked, []);
		assert.isTrue(report.complete);
		assert.closeTo(
			get_entry(report, 'contrast', 'light', 'border_color vs shade_00').value,
			wcag_contrast_ratio(piedra, ground),
			1e-9
		);
	});

	test('a chain through a role and an authored variable reaches the literal', () => {
		const report = check(
			{ name: 'link_color', base: 'var(--brand_link)' },
			{ name: 'brand_link', base: 'var(--brand_piedra)' },
			{ name: 'brand_piedra', base: '#c0b090' },
			{ name: 'text_color', base: 'var(--link_color)' }
		);
		assert.deepEqual(report.unchecked, []);
		for (const subject of ['text_color on shade_00', 'link_color on shade_00']) {
			assert.closeTo(
				get_entry(report, 'contrast', 'light', subject).value,
				wcag_contrast_ratio(piedra, ground),
				1e-9,
				subject
			);
		}
	});

	test('an unreadable value is reported once, under the variable that holds it', () => {
		const report = check(
			{ name: 'border_color', base: 'var(--brand_piedra)' },
			{ name: 'brand_piedra', base: 'color-mix(in oklab, var(--shade_30), tan)' }
		);
		assert.deepEqual(
			report.unchecked.map((u) => [u.variable, u.value]),
			[['brand_piedra', 'color-mix(in oklab, var(--shade_30), tan)']]
		);
		assert.isUndefined(find_entry(report, 'contrast', 'light', 'border_color vs shade_00'));
	});

	test('a reference to a variable nothing authors is unchecked under the role', () => {
		const report = check({ name: 'border_color', base: 'var(--brand_piedra)' });
		assert.deepEqual(
			report.unchecked.map((u) => [u.variable, u.value]),
			[['border_color', 'var(--brand_piedra)']]
		);
	});

	test('a reference to a variable that holds no color is unchecked under the role', () => {
		const reason =
			'authored color references a variable the gates cannot evaluate, so the gates reading it are skipped';
		for (const target of [
			{ name: 'hue_a', base: '30' },
			{ name: 'hue_a', base: 'var(--hue_b)' },
			{ name: 'hue_accent', base: '30' },
			{ name: 'space_md', base: '2rem' },
			{ name: 'brand_size', base: '30' }
		]) {
			const role = { name: 'text_color', base: `var(--${target.name})` };
			const expected = [{ variable: 'text_color', value: role.base, reason }];
			const label = `${target.name}: ${target.base}`;
			assert.deepEqual(check(role, target).unchecked, expected, label);
			// as when nothing authors the target
			assert.deepEqual(check(role).unchecked, expected, label);
		}
	});

	test('a reference cycle is unchecked, not followed forever', () => {
		const report = check(
			{ name: 'border_color', base: 'var(--brand_a)' },
			{ name: 'brand_a', base: 'var(--brand_b)' },
			{ name: 'brand_b', base: 'var(--brand_a)' }
		);
		assert.deepEqual(
			report.unchecked.map((u) => [u.variable, u.reason]),
			[['brand_a', 'cyclic var() reference']]
		);
		assert.isUndefined(find_entry(report, 'contrast', 'light', 'border_color vs shade_00'));
	});

	test('an authored variable no gate reaches stays out of the report', () => {
		const report = check({ name: 'brand_piedra', base: 'color-mix(in oklab, red, blue)' });
		assert.deepEqual(report, base_report);
	});
});

describe('variables no gate reads', () => {
	test('leave the report identical to the base theme', () => {
		const report = check(
			{ name: 'link_decoration', base: 'underline' },
			{ name: 'font_family', base: 'var(--font_family_serif)' },
			// colors outside the gated pairings: stops no gate measures, and
			// micro-surfaces whose pairing no gate models
			{ name: 'border_color_20', base: '#0002' },
			{ name: 'ink_20', base: '#0001' },
			{ name: 'caret_color', base: '#f00' },
			{ name: 'scrollbar_thumb_color', base: '#888' },
			{ name: 'backdrop_color', base: '#0008' }
		);
		assert.deepEqual(report, base_report);
		assert.isTrue(report.passed);
		assert.isTrue(report.complete);
	});
});

describe('authored stops whose scale has an unreadable input', () => {
	test("an authored stop is measured when its scale's hue or chroma multiplier can't be read", () => {
		for (const [stop, input] of [
			['palette_a_50', { name: 'hue_a', base: '30deg' }],
			['palette_a_50', { name: 'palette_a_chroma_scale', base: 'min(1, 2)' }],
			['accent_50', { name: 'hue_accent', base: '30deg' }]
		] as const) {
			const report = check(input, { name: stop, base: '#fff' });
			// white on the light ground fails, and on the dark one passes
			assert.include(
				report.failures.map((e) => `${e.scheme} ${e.subject}`),
				`light ${stop} vs shade_00`,
				input.name
			);
			assert.isDefined(find_entry(report, 'gamut', 'light', stop));
			// the stops derived from the input stay unmeasured, and it's listed once
			assert.isUndefined(find_entry(report, 'gamut', 'light', stop.replace('50', '40')));
			assert.deepEqual(
				report.unchecked.map((u) => [u.variable, u.value]),
				[[input.name, input.base]]
			);
		}
	});

	test("a role pointing at an authored stop is measured when the stop's hue or chroma multiplier can't be read", () => {
		for (const input of [
			{ name: 'hue_a', base: '30deg' },
			{ name: 'palette_a_chroma_scale', base: 'min(1, 2)' }
		]) {
			const report = check(
				input,
				{ name: 'palette_a_50', base: '#fff' },
				{ name: 'text_color', base: 'var(--palette_a_50)' }
			);
			assert.strictEqual(
				find_entry(report, 'contrast', 'light', 'text_color on shade_00')?.pass,
				false,
				input.name
			);
		}
	});
});
