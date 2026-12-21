import { test, assert } from 'vitest';
import * as s from '@fuzdev/fuz_schema/schema.ts';

import { default_variables } from '#lib/variables.ts';
import { INTERNAL_VARIABLE_NAME_MATCHER, StyleVariable } from '#lib/variable.ts';
import {
	PALETTE_CHROMA_MULTIPLIERS,
	SHADE_GROUND_CHROMA_NAME,
	CONTRAST_NAME,
	CONTRAST_PREFERENCE_NAME,
	CONTRAST_GROUND_END_NAME,
	to_chroma_shape_name,
	to_lightness_curve_name,
	to_lightness_stop_name,
	to_lightness_bound_name,
	to_surface_luminance_name,
	to_palette_chroma_name
} from '#lib/ramps.ts';
import { theme_knobs } from '#lib/knobs.ts';
import {
	palette_variants,
	intent_variants,
	palette_glosses,
	numeric_scale_variants,
	font_size_variants,
	line_height_variants,
	space_variants,
	distance_variants,
	border_radius_variants,
	border_width_variants,
	icon_size_variants,
	shadow_size_variants,
	shadow_variant_prefixes,
	BORDER_RADII,
	FONT_SIZES,
	TYPE_SCALE_RATIO
} from '#lib/variable_data.ts';

test('all variables pass schema validation', () => {
	for (const v of default_variables) {
		// a theme can't name an intermediate (see below), so its shape is
		// checked under the public spelling
		const internal = INTERNAL_VARIABLE_NAME_MATCHER.test(v.name);
		const result = s.parse(StyleVariable, internal ? { ...v, name: v.name.slice(1) } : v);
		assert.isTrue(
			result.ok,
			`variable "${v.name}" failed validation: ${result.ok ? '' : JSON.stringify(result.issues)}`
		);
	}
});

test('the internal variables are exactly the ramp intermediates', () => {
	const internal = default_variables
		.map((v) => v.name)
		.filter((name) => INTERNAL_VARIABLE_NAME_MATCHER.test(name));
	const expected = [
		...(['palette', 'shade', 'text'] as const).flatMap((family) =>
			numeric_scale_variants.slice(1, -1).map((stop) => `_${family}_lightness_${stop}`)
		),
		...numeric_scale_variants.flatMap((stop) => [
			`_chroma_shape_${stop}`,
			`_palette_chroma_${stop}`
		]),
		'_shade_ground_chroma',
		// the floors' surfaces and the lightness each text ramp has to reach
		'_surface_luminance_raised',
		'_surface_luminance_nested',
		'_text_lightness_bound',
		'_palette_lightness_bound',
		// the contrast derivation: its inputs' merge, the ground end, and the
		// neutral knobs it moves
		'_contrast',
		'_contrast_preference',
		'_contrast_ground_end',
		'_shade_lightness_00',
		'_shade_lightness_curve',
		'_text_lightness_curve'
	];
	assert.sameMembers(internal, expected);
	// the name helpers build the same spellings, keeping the endpoints public
	assert.sameMembers(
		[
			...(['palette', 'shade', 'text'] as const).flatMap((family) =>
				numeric_scale_variants.map((stop) => to_lightness_stop_name(family, stop))
			),
			...numeric_scale_variants.flatMap((stop) => [
				to_chroma_shape_name(stop),
				to_palette_chroma_name(stop)
			]),
			SHADE_GROUND_CHROMA_NAME,
			to_surface_luminance_name(false),
			to_surface_luminance_name(true),
			to_lightness_bound_name('text'),
			to_lightness_bound_name('palette'),
			CONTRAST_NAME,
			CONTRAST_PREFERENCE_NAME,
			CONTRAST_GROUND_END_NAME,
			to_lightness_curve_name('shade'),
			to_lightness_curve_name('text')
		],
		[
			...expected,
			// the shade ground renders through its contrast intermediate
			'palette_lightness_00',
			'text_lightness_00',
			...(['palette', 'shade', 'text'] as const).map((family) => `${family}_lightness_100`)
		]
	);
});

test('a theme can carry no intermediate', () => {
	// the defaults' own declarations included - the derived data carries them
	for (const v of default_variables) {
		if (!INTERNAL_VARIABLE_NAME_MATCHER.test(v.name)) continue;
		assert.isFalse(s.parse(StyleVariable, v).ok, v.name);
	}
});

test('no theme knob is an intermediate', () => {
	for (const knob of theme_knobs) {
		assert.notMatch(knob.name, INTERNAL_VARIABLE_NAME_MATCHER, knob.name);
	}
});

test('variables have no duplicates', () => {
	const names = new Set();
	for (const v of default_variables) {
		assert.isFalse(
			names.has(v.name),
			`variable "${v.name}" is duplicated in \`default_variables\``
		);
		names.add(v.name);
	}
});

test('every var() reference names a declared variable', () => {
	const names = new Set(default_variables.map((v) => v.name));
	for (const v of default_variables) {
		for (const match of `${v.base ?? ''} ${v.dark ?? ''}`.matchAll(/var\(\s*--([\w-]+)/g)) {
			assert.isTrue(names.has(match[1]!), `${v.name} references --${match[1]}`);
		}
	}
});

test('the loop-built families cover every variant list', () => {
	// the families are spread in from loops over `variable_data.ts`, so a
	// variant added there without a matching family (or vice versa) shows up
	// here rather than as a silently missing token
	const names = new Set(default_variables.map((v) => v.name));
	const expected = [
		...palette_variants.flatMap((letter) => [
			`hue_${letter}`,
			`palette_${letter}_chroma_scale`,
			...numeric_scale_variants.map((stop) => `palette_${letter}_${stop}`)
		]),
		...intent_variants.flatMap((intent) => [
			`hue_${intent}`,
			`${intent}_chroma_scale`,
			...numeric_scale_variants.map((stop) => `${intent}_${stop}`)
		]),
		...numeric_scale_variants.flatMap((stop) => [
			`_chroma_shape_${stop}`,
			`_palette_chroma_${stop}`,
			`shade_${stop}`,
			`text_${stop}`,
			`darken_${stop}`,
			`lighten_${stop}`,
			`ink_${stop}`,
			`paper_${stop}`,
			`border_color_${stop}`,
			`shadow_alpha_${stop}`
		]),
		...(['palette', 'shade', 'text'] as const).flatMap((family) => [
			...['00', '100', 'curve'].map((stop) => `${family}_lightness_${stop}`),
			...numeric_scale_variants.slice(1, -1).map((stop) => `_${family}_lightness_${stop}`)
		]),
		...font_size_variants.map((size) => `font_size_${size}`),
		...line_height_variants.map((size) => `line_height_${size}`),
		...space_variants.map((size) => `space_${size}`),
		...distance_variants.map((size) => `distance_${size}`),
		...border_radius_variants.map((size) => `border_radius_${size}`),
		...border_width_variants.map((width) => `border_width_${width}`),
		...icon_size_variants.map((size) => `icon_size_${size}`),
		...shadow_size_variants.flatMap((size) =>
			shadow_variant_prefixes.map((prefix) => `${prefix}${size}`)
		)
	];
	const missing = expected.filter((name) => !names.has(name));
	assert.deepEqual(missing, []);
});

test('per-slot chroma multiplier defaults pin the numeric twin', () => {
	// the emitted CSS falls back to 1 when the variable is absent, so the
	// declared defaults are what keep the CSS and the numeric-twin gates
	// agreeing - brown's 0.55 mute in particular
	const by_name = new Map(default_variables.map((v) => [v.name, v]));
	for (const letter of palette_variants) {
		const v = by_name.get(`palette_${letter}_chroma_scale`);
		assert(v, `palette_${letter}_chroma_scale is declared`);
		assert.strictEqual(v.base, String(PALETTE_CHROMA_MULTIPLIERS[letter]), v.name);
		assert.isUndefined(v.dark, `${v.name} is scheme-agnostic`);
	}
	for (const intent of intent_variants) {
		const v = by_name.get(`${intent}_chroma_scale`);
		assert(v, `${intent}_chroma_scale is declared`);
		assert.strictEqual(v.base, '1', v.name);
	}
});

test('intent hue defaults agree with palette_glosses bindings', () => {
	// theme_gates derives its numeric-twin bindings from palette_glosses, so a
	// hand-edit to a hue_<intent> default here without the gloss (or vice
	// versa) would make the gates evaluate the wrong hue
	const by_name = new Map(default_variables.map((v) => [v.name, v]));
	for (const [letter, gloss] of Object.entries(palette_glosses)) {
		if (!gloss.binding) continue;
		const v = by_name.get(`hue_${gloss.binding}`);
		assert(v, `hue_${gloss.binding} is declared`);
		assert.strictEqual(v.base, `var(--hue_${letter})`, v.name);
	}
});

test('font sizes through md are the fitted table, and above md climb by the type scale ratio', () => {
	const by_name = new Map(default_variables.map((v) => [v.name, v]));
	assert.strictEqual(by_name.get('type_scale_ratio')?.base, String(TYPE_SCALE_RATIO));
	assert.strictEqual(by_name.get('font_size_scale')?.base, '1');
	const base = font_size_variants.indexOf('md');
	assert.deepEqual(Object.keys(FONT_SIZES), font_size_variants.slice(0, base + 1));
	for (const [i, size] of font_size_variants.entries()) {
		const light = by_name.get(`font_size_${size}`)?.base;
		const step = i - base;
		if (step > 0) {
			assert.strictEqual(
				light,
				`calc(${FONT_SIZES.md}rem * var(--font_size_scale) * pow(var(--type_scale_ratio), ${step}))`
			);
		} else {
			// body and smaller text take the size scale only, out of the ratio's reach
			const fitted = FONT_SIZES[size as keyof typeof FONT_SIZES];
			assert.strictEqual(light, `calc(${fitted}rem * var(--font_size_scale))`);
		}
	}
});

test('the overlay summaries show each alpha rounded to a whole percent', () => {
	const by_name = new Map(default_variables.map((v) => [v.name, v]));
	for (const [stop, summary] of [
		['00', '0%'],
		['05', '3%'],
		['10', '6%'],
		['60', '65%'],
		['100', '100%']
	]) {
		assert.strictEqual(by_name.get(`darken_${stop}`)?.summary, summary, stop);
	}
});

test('border radii scale per tier over a floor, and controls read their own radius', () => {
	const by_name = new Map(default_variables.map((v) => [v.name, v]));
	// a length, since `max()` can't compare a unitless 0 against the rem tiers
	assert.strictEqual(by_name.get('border_radius_min')?.base, '0rem');
	for (const size of border_radius_variants) {
		assert.strictEqual(
			by_name.get(`border_radius_${size}`)?.base,
			`max(var(--border_radius_min), calc(${BORDER_RADII[size]}rem * var(--radius_scale)))`
		);
	}
	assert.strictEqual(by_name.get('control_radius')?.base, 'var(--border_radius_sm)');
});
