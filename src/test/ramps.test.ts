import { describe, test, assert } from 'vitest';

import { oklch_max_srgb_chroma } from '@fuzdev/fuz_util/oklch.ts';

import {
	PALETTE_CHROMA_MULTIPLIERS,
	SURFACE_WASH,
	gamut_chroma,
	shade_stop_oklch
} from '#lib/ramps.ts';
import {
	OVERLAY_ALPHAS,
	color_scheme_variants,
	numeric_scale_variants,
	palette_variants
} from '#lib/variable_data.ts';

// The gamut, monotonicity, and contrast gates for the default palette live in
// `theme_check.test.ts`: `check_theme(base_theme)` resolves exactly these
// defaults through the numeric twins, so asserting its report covers them
// without a hand-rolled copy here. This file keeps the constants-only checks
// that `check_theme` can't express.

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

describe('the surface wash', () => {
	test('is the ink_10 overlay composited at its own alpha', () => {
		const alpha = Number.parseInt(OVERLAY_ALPHAS['10'].hex, 16) / 255;
		for (const scheme of color_scheme_variants) {
			// the wash moves toward black in light and white in dark
			const ink = scheme === 'light' ? 0 : 1;
			const { scale, offset } = SURFACE_WASH[scheme];
			for (const v of [0, 0.04, 0.2, 0.5, 0.9, 1]) {
				const washed = (1 - alpha) * v + alpha * ink;
				const u = (v + 0.055) / 1.055;
				assert.closeTo(scale * u + offset, (washed + 0.055) / 1.055, 1e-12, `${scheme} ${v}`);
			}
		}
	});
});
