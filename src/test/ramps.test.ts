import { describe, test, assert } from 'vitest';

import {
	oklch_max_srgb_chroma,
	oklch_to_srgb,
	srgb_to_oklab,
	type RgbUnit
} from '@fuzdev/fuz_util/oklch.ts';

import {
	INK_TINTS,
	PALETTE_HUES,
	NEUTRAL_CHROMA,
	PALETTE_CHROMA_MULTIPLIERS,
	gamut_chroma,
	ink_tint_oklch,
	ink_tint_stops,
	overlay_alpha,
	shade_stop_oklch,
	type InkTintStop
} from '#lib/ramps.ts';
import {
	color_scheme_variants,
	numeric_scale_variants,
	palette_variants,
	type ColorScheme
} from '#lib/variable_data.ts';

// The gamut, monotonicity, and contrast gates for the default palette live in
// `theme_gates.test.ts`: `gate_theme(base_theme)` resolves exactly these
// defaults through the numeric twins, so asserting its report covers them
// without a hand-rolled copy here. This file keeps the constants-only checks
// that `gate_theme` can't express.

describe('chroma multipliers', () => {
	test('defaults are in (0, 1]', () => {
		for (const letter of palette_variants) {
			const multiplier = PALETTE_CHROMA_MULTIPLIERS[letter];
			assert.isAbove(multiplier, 0, `${letter} multiplier must be positive`);
			assert.isAtMost(multiplier, 1, `${letter} multiplier above 1 clips past sRGB`);
		}
		// the brown slot ships muted - brown is low-chroma orange
		assert.isBelow(PALETTE_CHROMA_MULTIPLIERS.f, 1);
	});
});

describe('the gamut bound', () => {
	const hues = Array.from({ length: 360 }, (_, hue) => hue);
	const worst_hue_chroma = (lightness: number): number =>
		Math.min(...hues.map((hue) => oklch_max_srgb_chroma(lightness, hue)));

	test('every hue holds it at every lightness', () => {
		for (let i = 1; i < 200; i++) {
			const lightness = i / 200;
			assert.isAtMost(
				gamut_chroma(lightness),
				worst_hue_chroma(lightness) + 1e-6,
				`L ${lightness}`
			);
		}
	});

	test('it stays close to the worst hue, so the default palette is not muted for nothing', () => {
		// exact toward black, where a hue's headroom is a fixed share of its
		// lightness, and a linear fit of a slightly bowed envelope toward white
		for (const lightness of [0.1, 0.3, 0.5, 0.7]) {
			assert.isAbove(gamut_chroma(lightness), worst_hue_chroma(lightness) * 0.99, `L ${lightness}`);
		}
		for (const lightness of [0.75, 0.85, 0.95, 0.99]) {
			assert.isAbove(gamut_chroma(lightness), worst_hue_chroma(lightness) * 0.9, `L ${lightness}`);
		}
	});

	test('it is 0 at black and white', () => {
		assert.strictEqual(gamut_chroma(0), 0);
		assert.strictEqual(gamut_chroma(1), 0);
	});
});

describe('neutral', () => {
	test('the shade scale keeps its chroma subtle', () => {
		for (const scheme of color_scheme_variants) {
			for (const stop of numeric_scale_variants) {
				const [, chroma] = shade_stop_oklch(stop, scheme);
				assert(chroma <= 0.03, `shade_${stop} ${scheme} chroma ${chroma} too strong`);
			}
		}
	});
});

describe('the tinted ink', () => {
	const washed = (stop: InkTintStop, scheme: ColorScheme): RgbUnit => {
		const page = oklch_to_srgb(shade_stop_oklch('00', scheme));
		const ink = oklch_to_srgb(ink_tint_oklch(NEUTRAL_CHROMA[scheme], PALETTE_HUES.f, scheme));
		const alpha = INK_TINTS[scheme].alphas[stop] / 100;
		return page.map((c, i) => (1 - alpha) * c + alpha * ink[i]!) as RgbUnit;
	};

	test('ink_10 over the page lands on shade_10', () => {
		for (const scheme of color_scheme_variants) {
			const shade_10 = oklch_to_srgb(shade_stop_oklch('10', scheme));
			// 8-bit steps, the most any channel is off by
			const off = washed('10', scheme).map((c, i) => Math.abs(c - shade_10[i]!) * 255);
			assert.isBelow(Math.max(...off), 3, `${scheme} ${off.join()}`);
		}
	});

	test('the stops deepen into the untinted ones past them', () => {
		for (const scheme of color_scheme_variants) {
			const page = oklch_to_srgb(shade_stop_oklch('00', scheme));
			const extreme = scheme === 'light' ? 0 : 1;
			const next = page.map((c) => c + (extreme - c) * overlay_alpha('30')) as RgbUnit;
			const steps = [page, ...ink_tint_stops.map((stop) => washed(stop, scheme)), next].map(
				(rgb) => srgb_to_oklab(rgb)[0]
			);
			for (let i = 1; i < steps.length; i++) {
				const step = (steps[i - 1]! - steps[i]!) * (scheme === 'light' ? 1 : -1);
				assert.isAbove(step, 0, `${scheme} ${i}`);
			}
		}
	});
});
