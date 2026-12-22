/**
 * Renders the shadows that theme variables hold. It imports only types, so that a theme
 * module can author shadows without pulling the variable data into a runtime chunk.
 *
 * @module
 */

import type {
	NumericScaleVariant,
	ShadowSemanticValue,
	ShadowSizeVariant,
	shadow_variant_prefixes
} from './variable_data.ts';

/**
 * Where a shadow falls: `shadow` centered on the element, `shadow_top` and
 * `shadow_bottom` cast to one side, and the `inset` twins drawn inside it.
 */
export type ShadowShape = (typeof shadow_variant_prefixes)[number] extends infer TPrefix
	? TPrefix extends `${infer TShape}_`
		? TShape
		: never
	: never;

/**
 * Renders one `box-shadow` layer from the shadow tokens, as the value of a variable like
 * `--button_shadow` or `--panel_shadow`. Join several with `, ` to stack them.
 *
 * The color is named outright rather than read from `--shadow_color`, which the shadow color
 * classes set on an element. A `var()` in a theme's variable resolves where the theme
 * declares it, on the root or a `.dark` or `.light` section, not on that element.
 *
 * @param alpha - the stop of `--shadow_alpha_NN`, which `--shadow_alpha_scale` multiplies
 */
export const render_shadow_css = (
	shape: ShadowShape,
	size: ShadowSizeVariant,
	color: ShadowSemanticValue,
	alpha: NumericScaleVariant
): string =>
	`var(--${shape}_${size}) color-mix(in oklab, var(--shadow_color_${color}) var(--shadow_alpha_${alpha}), transparent)`;
