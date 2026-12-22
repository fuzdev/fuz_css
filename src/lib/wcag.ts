/**
 * WCAG 2.x relative luminance and contrast ratio, for opaque sRGB colors.
 *
 * @module
 */

import { srgb_component_to_linear, type RgbUnit } from '@fuzdev/fuz_util/oklch.ts';

/**
 * Computes the WCAG 2.x relative luminance of a gamma-encoded sRGB color, from 0 for black to
 * 1 for white.
 */
export const srgb_relative_luminance = ([r, g, b]: RgbUnit): number =>
	0.2126 * srgb_component_to_linear(r) +
	0.7152 * srgb_component_to_linear(g) +
	0.0722 * srgb_component_to_linear(b);

/**
 * Computes the WCAG 2.x contrast ratio between two gamma-encoded sRGB colors, in [1, 21]
 * regardless of argument order. Clamp a color outside sRGB first, since it can take the ratio
 * out of that range.
 */
export const wcag_contrast_ratio = (a: RgbUnit, b: RgbUnit): number => {
	const la = srgb_relative_luminance(a);
	const lb = srgb_relative_luminance(b);
	const lighter = Math.max(la, lb);
	const darker = Math.min(la, lb);
	return (lighter + 0.05) / (darker + 0.05);
};
