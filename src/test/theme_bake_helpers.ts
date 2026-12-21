/**
 * Helpers the pinned compile and bake share: the fixture's generator
 * (`fixtures/theme_bake_fixture.gen.json.ts`) and its test
 * (`theme_compile.bake.test.ts`), plus the configured variable sets the
 * compile and bake suites build.
 *
 * @module
 */

import { hash_blake3 } from '@fuzdev/fuz_util/hash_blake3.ts';

import type { StyleVariable, Theme } from '#lib/variable.ts';
import { default_variables } from '#lib/variables.ts';
import { bake_theme } from '#lib/variable_graph.ts';
import type { GenerationDiagnostic } from '#lib/diagnostics.ts';

/**
 * A retuned configured variable set: two knobs the gates read through the
 * bake's fold beneath a theme (`chroma_scale`, `palette_chroma_max`) and a
 * scheme-adaptive variable no gate reads, which only the stance mirror
 * changes (`shadow_alpha_30`).
 */
const retuned_overrides: Array<StyleVariable> = [
	{ name: 'chroma_scale', base: '1.3' },
	{ name: 'palette_chroma_max', base: '0.13', dark: '0.14' },
	{
		name: 'shadow_alpha_30',
		base: 'calc(30% * var(--shadow_alpha_scale))',
		dark: 'calc(45% * var(--shadow_alpha_scale))'
	}
];

export const retuned_variables: Array<StyleVariable> = default_variables.map(
	(v) => retuned_overrides.find((o) => o.name === v.name) ?? v
);

/**
 * A configured variable set: the defaults with `overrides` replacing their
 * namesakes, and any override the defaults lack added after them.
 */
export const configure = (...overrides: Array<StyleVariable>): Array<StyleVariable> => [
	...default_variables.map((v) => overrides.find((o) => o.name === v.name) ?? v),
	...overrides.filter((o) => !default_variables.some((v) => v.name === o.name))
];

/**
 * A BLAKE3 of `value` serialized with its `undefined` properties kept, so a
 * result's shape is pinned along with its values, and each number at 9
 * significant digits, since engines' `Math` functions differ in the last bit.
 */
export const to_theme_bake_digest = (value: unknown): string =>
	hash_blake3(
		JSON.stringify(value, (_k, v: unknown) =>
			v === undefined ? '<undefined>' : typeof v === 'number' ? Number(v.toPrecision(9)) : v
		)
	);

/**
 * Bakes `theme` over `variables`, keeping the diagnostics whole and the
 * resolved theme as a digest (the mirrors run to megabytes).
 */
export const to_theme_bake_entry = (
	theme: Theme,
	variables: Array<StyleVariable>
): { resolved: string; diagnostics: Array<GenerationDiagnostic> } => {
	const diagnostics: Array<GenerationDiagnostic> = [];
	const resolved = bake_theme(theme, variables, diagnostics);
	return { resolved: to_theme_bake_digest(resolved), diagnostics };
};
