import { test, assert, describe, expectTypeOf } from 'vitest';

import { readFileSync } from 'node:fs';
import {
	color_scheme_preferences,
	color_schemes,
	compose_themes,
	parse_color_scheme_preference,
	FUZ_LAYER_ORDER_STATEMENT,
	render_style_variables,
	render_theme_style,
	to_theme_stance,
	type ColorSchemePreference,
	type RenderThemeStyleOptions
} from '#lib/theme.ts';
import type { ColorScheme } from '#lib/variable_data.ts';
import type { StyleVariable, Theme } from '#lib/variable.ts';
import { resolve_theme_stance, compute_scheme_mirror } from '#lib/theme_stance.ts';
import { scheme_adaptive_variables } from '#lib/scheme_adaptive_variables.ts';
import { default_variables } from '#lib/variables.ts';
import { contrast_modifiers } from '#lib/themes.ts';
import { compile_theme } from '#lib/theme_compile.ts';

// a scheme-adaptive default (dual slots) to observe the stance mirror through
const adaptive_default = default_variables.find((v) => v.name === 'shade_lightness_00')!;

/** Renders a theme the way it's meant to render: resolved, with its mirror beside it. */
const render_resolved = (theme: Theme): string => render_theme_style(resolve_theme_stance(theme));

/** Splits rendered CSS into the `:root` (light/base) and `:root.dark` sections. */
const split_schemes = (css: string): { light: string; dark: string } => {
	const dark_start = css.indexOf(':root.dark');
	return {
		light: dark_start === -1 ? css : css.slice(0, dark_start),
		dark: dark_start === -1 ? '' : css.slice(dark_start)
	};
};

describe('render_theme_style', () => {
	test('a theme named "base" with variables renders them', () => {
		// the special case keys on empty `variables`, not the name, so a theme
		// that carries variables always renders even when named 'base'
		const theme: Theme = { name: 'base', variables: [{ name: 'chroma_scale', base: '2' }] };
		const css = render_theme_style(theme);
		assert.include(css, '--chroma_scale: 2;');
	});

	test('an empty-variables theme renders nothing by default', () => {
		assert.strictEqual(render_theme_style({ name: 'my theme', variables: [] }), '');
		// the emptiness, not the name, drives the special case
		assert.strictEqual(render_theme_style({ name: 'base', variables: [] }), '');
	});

	test('the full defaults render as a variable set, internal names included', () => {
		// the renderer holds no variable data of its own, so the full default
		// set renders through `render_style_variables`, which keeps the ramp
		// intermediates a theme can't carry
		const css = render_style_variables(default_variables);
		assert.isAbove(css.length, 0);
		assert.include(css, '--_palette_chroma_50:');
		for (const v of default_variables) {
			if (v.base !== undefined) assert.include(css, `--${v.name}: ${v.base};`);
		}
	});

	test("a theme's internal names are dropped, the derived data's render", () => {
		const end: StyleVariable = { name: '_contrast_ground_end', base: '0.1' };
		const css = render_theme_style(
			{ name: 't', scheme: 'dark', variables: [end, { name: 'chroma_scale', base: '2' }] },
			{ scheme_mirror: [{ ...end, base: '0.2' }] }
		);
		assert.include(css, '--chroma_scale: 2;');
		assert.notInclude(css, '0.1;');
		assert.include(css, '--_contrast_ground_end: 0.2;');
		// the same entry renders as a variable set
		assert.include(render_style_variables([end]), '--_contrast_ground_end: 0.1;');
	});

	test('the mirror renders first, then the variables', () => {
		const css = render_theme_style(
			{ name: 't', scheme: 'dark', variables: [{ name: 'b', base: '2' }] },
			{
				scheme_mirror: [
					{ name: 'a', base: '1' },
					{ name: 'b', base: 'mirrored' }
				]
			}
		);
		assert.strictEqual(
			css,
			`@layer fuz.base, fuz.components, fuz.preferences, fuz.theme, fuz.utilities;
@layer fuz.theme {
:root, .dark:not(:root), .light:not(:root) {
	color-scheme: dark;
	--a: 1;
	--b: 2;
}
}`
		);
	});

	test('a theme renders on the page sections that name a scheme', () => {
		const theme: Theme = {
			name: 't',
			variables: [{ name: 'shade_lightness_00', base: '0.9', dark: '0.2' }]
		};
		const css = render_theme_style(theme);
		// base slots reach both kinds of section, dark slots the dark kind, and
		// the OS preference neither, since a section names its scheme
		assert.include(
			css,
			`:root, .dark:not(:root), .light:not(:root) {\n\t--shade_lightness_00: 0.9;`
		);
		assert.include(css, ':root.dark, .dark:not(:root) {\n\t--shade_lightness_00: 0.2;');
		assert.include(css, ':root:not(.light) {');

		const root_only = render_theme_style(theme, { sections: false });
		assert.notInclude(root_only, '.dark:not(:root)');
	});
});

describe('render_theme_style with a resolved theme', () => {
	const stanced: Theme = {
		name: 't',
		variables: [{ name: 'chroma_scale', base: '2' }],
		scheme: 'dark'
	};
	const mirrored = `--${adaptive_default.name}: ${adaptive_default.dark};`;

	test('renders the theme with its own mirror', () => {
		const css = render_theme_style(resolve_theme_stance(stanced));
		assert.include(css, '--chroma_scale: 2;');
		assert.include(split_schemes(css).light, mirrored);
	});

	test('renders a compiled theme as one argument', () => {
		const compiled = compile_theme(stanced);
		assert.strictEqual(
			render_theme_style(compiled),
			render_theme_style(stanced, { scheme_mirror: compiled.scheme_mirror })
		);
	});

	test("the resolved theme's mirror wins over the options', its absence included", () => {
		const resolved = resolve_theme_stance(stanced);
		const other: Array<StyleVariable> = [{ name: adaptive_default.name, base: '0.5' }];
		const css = render_theme_style(resolved, { scheme_mirror: other });
		assert.include(css, mirrored);
		assert.notInclude(css, '0.5;');
		// no mirror on the resolved theme means none, whatever the options carry
		assert.strictEqual(
			render_theme_style({ theme: stanced }, { scheme_mirror: other }),
			render_theme_style(stanced)
		);
	});

	test('the options still apply to a resolved theme', () => {
		const resolved = resolve_theme_stance(stanced);
		const css = render_theme_style(resolved, { layer: null, sections: false });
		assert.isTrue(css.startsWith(':root {'));
		assert.include(css, mirrored);
	});
});

describe('render_theme_style with the mirror in the options', () => {
	const stanced: Theme = {
		name: 't',
		variables: [{ name: 'chroma_scale', base: '2' }],
		scheme: 'dark'
	};
	const mirrored = `--${adaptive_default.name}: ${adaptive_default.dark};`;

	test('a theme with its resolved theme as the options renders the mirror, as one argument does', () => {
		const resolved = resolve_theme_stance(stanced);
		const css = render_theme_style(resolved.theme, resolved);
		assert.include(split_schemes(css).light, mirrored);
		assert.strictEqual(css, render_theme_style(resolved));
	});

	test("a theme composed after resolving renders the overlay's variables and the resolved mirror", () => {
		const resolved = resolve_theme_stance(stanced);
		const overlay: Theme = {
			name: 'o',
			variables: [
				{ name: 'hue_a', base: '30' },
				{ name: adaptive_default.name, base: '0.123' }
			]
		};
		const css = render_theme_style(compose_themes(resolved.theme, overlay), resolved);
		const { light } = split_schemes(css);
		// the overlay's own variable, which the base doesn't set
		assert.include(light, '--hue_a: 30;');
		assert.include(light, '--chroma_scale: 2;');
		// the overlay shadows the mirror's value for the name it sets
		assert.include(light, `--${adaptive_default.name}: 0.123;`);
		assert.notInclude(css, mirrored);
		// the rest of the mirror renders
		const other_adaptive = resolved.scheme_mirror!.find((v) => v.name !== adaptive_default.name)!;
		assert.include(light, `--${other_adaptive.name}: ${other_adaptive.base};`);
	});

	test('compose_themes takes the high contrast modifier as a Theme overlay', () => {
		expectTypeOf(contrast_modifiers.high).toEqualTypeOf<Theme>();
		const base: Theme = {
			name: 'b',
			variables: [
				{ name: 'contrast', base: '0.2' },
				{ name: 'hue_a', base: '30' }
			]
		};
		const composed = compose_themes(base, contrast_modifiers.high);
		// last-wins by name: the modifier's values replace the base's, the rest stay
		assert.deepEqual(composed.variables, [
			...contrast_modifiers.high.variables.filter((v) => v.name === 'contrast'),
			{ name: 'hue_a', base: '30' },
			...contrast_modifiers.high.variables.filter((v) => v.name !== 'contrast')
		]);
		assert.strictEqual(composed.name, `b (${contrast_modifiers.high.name})`);
	});
});

describe('scheme stance', () => {
	test('a dark stance mirrors adaptive defaults into the base scheme', () => {
		const css = render_resolved({ name: 't', variables: [], scheme: 'dark' });
		const { light } = split_schemes(css);
		assert.include(light, 'color-scheme: dark;');
		// the dark slot's value renders in the :root block
		assert.include(light, `--${adaptive_default.name}: ${adaptive_default.dark};`);
	});

	test('a dark stance skips defaults the theme overrides', () => {
		const css = render_resolved({
			name: 't',
			variables: [{ name: adaptive_default.name, base: '0.5' }],
			scheme: 'dark'
		});
		const { light } = split_schemes(css);
		assert.include(light, `--${adaptive_default.name}: 0.5;`);
		assert.notInclude(light, `--${adaptive_default.name}: ${adaptive_default.dark};`);
	});

	test('a light stance mirrors light values into the base slot', () => {
		const css = render_resolved({ name: 't', variables: [], scheme: 'light' });
		const { light, dark } = split_schemes(css);
		assert.include(light, 'color-scheme: light;');
		// the light value renders in the :root block, which applies in both
		// schemes - fuz.theme beats the fuz.base :root.dark defaults by layer
		// order, and staying out of :root.dark keeps later same-block
		// declarations (overlays) winning by source order
		assert.include(light, `--${adaptive_default.name}: ${adaptive_default.base};`);
		assert.notInclude(dark, `--${adaptive_default.name}:`);
	});

	test('resolve_theme_stance wraps the theme, never editing it', () => {
		const theme: Theme = {
			name: 't',
			variables: [{ name: 'chroma_scale', base: '2' }],
			scheme: 'dark'
		};
		const resolved = resolve_theme_stance(theme);
		// the same reference, so persisting it persists only what was authored
		assert.strictEqual(resolved.theme, theme);
		assert.deepEqual(Object.keys(theme), ['name', 'variables', 'scheme']);
		assert.deepEqual(resolved.scheme_mirror, compute_scheme_mirror('dark'));
	});

	test('the mirror depends on the stance alone, deduped at render', () => {
		const overriding = resolve_theme_stance({
			name: 't',
			variables: [{ name: 'shade_lightness_00', base: '0.2' }],
			scheme: 'dark'
		});
		// the mirror still holds the name - the renderer skips it
		assert.ok(overriding.scheme_mirror!.some((v) => v.name === 'shade_lightness_00'));
		const css = render_theme_style(overriding);
		assert.strictEqual(css.match(/--shade_lightness_00:/g)?.length, 1);
		assert.include(css, '--shade_lightness_00: 0.2;');
	});

	test('resolve_theme_stance gives a dual-scheme theme no derived data', () => {
		const theme: Theme = { name: 't', variables: [] };
		assert.deepEqual(resolve_theme_stance(theme), { theme });
		assert.strictEqual(resolve_theme_stance(theme).theme, theme);
	});

	test('an unresolved stanced theme still pins color-scheme', () => {
		// the renderer pins the stance on its own; only the mirror needs resolving
		const css = render_theme_style({ name: 't', variables: [], scheme: 'dark' });
		assert.include(css, 'color-scheme: dark;');
	});

	test('a dual theme passed a scheme_mirror renders without it', () => {
		// the mirror belongs to the stance - without one it would repaint the
		// light scheme with the other scheme's defaults and no color-scheme pin
		const resolved = resolve_theme_stance({ name: 't', variables: [], scheme: 'dark' });
		assert.isAbove(resolved.scheme_mirror!.length, 0);
		const { scheme: _, ...dual } = resolved.theme;
		assert.strictEqual(render_theme_style(dual, { ...resolved }), '');
		assert.strictEqual(render_theme_style({ ...resolved, theme: dual }), '');
	});

	test('an absent scheme renders no stance', () => {
		assert.strictEqual(render_theme_style({ name: 't', variables: [] }), '');
		const css = render_theme_style({
			name: 't',
			variables: [{ name: 'chroma_scale', base: '2' }]
		});
		assert.notInclude(css, 'color-scheme:');
	});

	test('the generated mirror twin matches the dual-slot defaults', () => {
		// `gro gen --check` guards drift too; this states the invariant
		const adaptive = default_variables.filter((v) => v.dark !== undefined);
		assert.deepEqual(
			scheme_adaptive_variables.map((v) => v.name),
			adaptive.map((v) => v.name)
		);
		for (const v of scheme_adaptive_variables) {
			const source = adaptive.find((d) => d.name === v.name)!;
			assert.strictEqual(v.base, source.base);
			assert.strictEqual(v.dark, source.dark);
		}
	});

	test('compute_scheme_mirror re-slots the dual-slot defaults alone', () => {
		const mirrored = compute_scheme_mirror('dark');
		assert.strictEqual(mirrored.length, scheme_adaptive_variables.length);
		for (const v of mirrored) {
			const source = default_variables.find((d) => d.name === v.name)!;
			assert.isDefined(source.dark, `${v.name} mirrors a dual-slot default`);
			assert.strictEqual(v.base, source.dark);
			assert.isUndefined(v.dark);
		}
	});

	test('compute_scheme_mirror mirrors a given variable set, skipping single-slot entries', () => {
		const mirrored = compute_scheme_mirror('light', [
			{ name: 'a', base: '1', dark: '2' },
			{ name: 'b', base: '3' },
			{ name: 'c', dark: '4' }
		]);
		assert.deepEqual(mirrored, [{ name: 'a', base: '1' }]);
		assert.deepEqual(compute_scheme_mirror('dark', [{ name: 'a', base: '1', dark: '2' }]), [
			{ name: 'a', base: '2' }
		]);
	});
});

describe('compose_themes', () => {
	const base: Theme = {
		name: 'my base',
		variables: [
			{ name: 'chroma_scale', base: '1.2' },
			{ name: 'shade_lightness_00', base: '0.95', dark: '0.2' }
		]
	};
	const overlay: Theme = {
		name: 'my overlay',
		variables: [
			{ name: 'shade_lightness_00', base: '1', dark: '0' },
			{ name: 'text_lightness_curve', base: '0.5' }
		]
	};

	test('no overlays returns the base unchanged', () => {
		assert.strictEqual(compose_themes(base), base);
	});

	test('an overlay variable keeps its summary under a stanced base', () => {
		const composed = compose_themes(
			{ ...base, scheme: 'dark' },
			{
				name: 'o',
				variables: [{ name: 'chroma_scale', base: '0.5', dark: '0.6', summary: 'eased' }]
			}
		);
		const v = composed.variables.find((v) => v.name === 'chroma_scale');
		// the stance slot is picked, single-slot, with the summary carried
		assert.deepEqual(v, { name: 'chroma_scale', base: '0.6', summary: 'eased' });
	});

	test("the base's summary carries through, the overlay's doesn't", () => {
		const composed = compose_themes(
			{ ...base, summary: 'the base' },
			{ ...overlay, summary: 'the overlay' }
		);
		assert.strictEqual(composed.summary, 'the base');
		assert.notProperty(compose_themes(base, overlay), 'summary');
	});

	test('flatten + last-wins: overlay variables replace same-named ones wholesale', () => {
		const composed = compose_themes(base, overlay);
		const shade = composed.variables.find((v) => v.name === 'shade_lightness_00');
		assert.deepEqual(shade, { name: 'shade_lightness_00', base: '1', dark: '0' });
		// untouched base variables survive
		assert.isDefined(composed.variables.find((v) => v.name === 'chroma_scale'));
		// overlay-only variables append
		assert.isDefined(composed.variables.find((v) => v.name === 'text_lightness_curve'));
		assert.strictEqual(composed.variables.length, 3);
	});

	test('a dark-only overlay keeps the base slot beneath it', () => {
		// a dark slot only shadows under `.dark`, so replacing wholesale would
		// drop the base's light-scheme value
		const composed = compose_themes(base, {
			name: 'dark tweak',
			variables: [{ name: 'shade_lightness_00', dark: '0.1' }]
		});
		const shade = composed.variables.find((v) => v.name === 'shade_lightness_00');
		assert.deepEqual(shade, { name: 'shade_lightness_00', base: '0.95', dark: '0.1' });
	});

	test('a dark-only overlay of a name the base lacks stays dark-only', () => {
		const composed = compose_themes(base, {
			name: 'dark tweak',
			variables: [{ name: 'neutral_chroma', dark: '0.04' }]
		});
		const neutral = composed.variables.find((v) => v.name === 'neutral_chroma');
		assert.deepEqual(neutral, { name: 'neutral_chroma', dark: '0.04' });
	});

	test('the composed name appends the overlay names', () => {
		assert.strictEqual(compose_themes(base, overlay).name, 'my base (my overlay)');
	});

	test('a single-scheme base re-slots dual-slot overlay variables to the stance', () => {
		const stanced: Theme = { ...base, scheme: 'dark' };
		const composed = compose_themes(stanced, overlay);
		assert.strictEqual(composed.scheme, 'dark');
		// the overlay's dark value lands in the base slot, single-slot
		const shade = composed.variables.find((v) => v.name === 'shade_lightness_00');
		assert.deepEqual(shade, { name: 'shade_lightness_00', base: '0' });
	});

	test('a light-stanced base takes overlay light values, dropping dark-only ones', () => {
		const stanced: Theme = { ...base, scheme: 'light' };
		const composed = compose_themes(stanced, {
			name: 'o',
			variables: [
				{ name: 'shade_lightness_00', base: '1', dark: '0' },
				{ name: 'text_lightness_curve', dark: '0.5' } // dark-only never renders under a light stance
			]
		});
		assert.deepEqual(
			composed.variables.find((v) => v.name === 'shade_lightness_00'),
			{ name: 'shade_lightness_00', base: '1' }
		);
		assert.isUndefined(composed.variables.find((v) => v.name === 'text_lightness_curve'));
	});

	test('a composed stanced theme renders its overlay over the mirror once resolved', () => {
		const composed = compose_themes(
			{ name: 's', variables: [], scheme: 'light' },
			{ name: 'o', variables: [{ name: adaptive_default.name, base: '0.123' }] }
		);
		// pure Theme → Theme: no derived data rides along
		assert.deepEqual(Object.keys(composed).sort(), ['name', 'scheme', 'variables']);
		// the overlay authors the variable, so the mirror cedes it at render -
		// the overlay's :root declaration must be the only one for the name
		const { light, dark } = split_schemes(render_resolved(composed));
		assert.include(light, `--${adaptive_default.name}: 0.123;`);
		assert.strictEqual(light.split(`--${adaptive_default.name}:`).length, 2);
		assert.notInclude(dark, `--${adaptive_default.name}:`);
	});

	test('rendering a composition applies the overlay over the base', () => {
		const css = render_theme_style(compose_themes(base, overlay));
		assert.include(css, '--shade_lightness_00: 1;');
		assert.include(css, '--chroma_scale: 1.2;');
	});
});

/**
 * Asserts rendered theme CSS is only what the renderer writes: nothing closes
 * the `<style>` element, every block is one of the renderer's own and closes,
 * and every declaration is a custom property or the stance's `color-scheme`.
 * Reads the structure with its own scan rather than the containment helpers,
 * so it can't inherit a mistake of theirs.
 */
const assert_theme_css_is_contained = (css: string): void => {
	assert.notMatch(css, /<\/style/i);
	const preludes: Array<string> = [];
	const declarations: Array<string> = [];
	let depth = 0;
	let paren_depth = 0;
	let text = '';
	for (let i = 0; i < css.length; i++) {
		const char = css[i]!;
		const url = /^url\([ \t\n\r\f]*(?!["'])/iu.exec(css.slice(i));
		if (url && !/[-\w\u{80}-\u{10FFFF}\\]/u.test(css[i - 1] ?? '')) {
			// an unquoted url reads raw to its `)` - a quote there is no string,
			// and anything that makes the token malformed is an escape
			const end = css.indexOf(')', i);
			assert.isAbove(end, -1, 'every url closes');
			assert.match(
				css.slice(i + url[0].length, end),
				/^[^"'(\\\s]*[ \t\n\r\f]*$/u,
				'every unquoted url is well-formed'
			);
			i = end;
		} else if (char === '\\') {
			assert.fail('no escape outside a string');
		} else if (char === '"' || char === "'") {
			// strings are inert - skip to the matching quote
			let end = i + 1;
			while (end < css.length && css[end] !== char) {
				assert.notMatch(css[end]!, /[\n\r\f]/, 'no string spans a line');
				end += css[end] === '\\' ? 2 : 1;
			}
			assert.isBelow(end, css.length, 'every string closes');
			i = end;
		} else if (char === '/' && css[i + 1] === '*') {
			const end = css.indexOf('*/', i + 2);
			assert.isAbove(end, -1, 'every comment closes');
			i = end + 1;
		} else if (char === '(' || char === '[') {
			paren_depth++;
		} else if (char === ')' || char === ']') {
			assert.isAbove(paren_depth--, 0, 'no stray closing bracket');
		} else if (paren_depth > 0) {
			// a block's brackets own everything inside them
		} else if (char === '{') {
			preludes.push(text.trim());
			text = '';
			depth++;
		} else if (char === '}') {
			assert.strictEqual(text.trim(), '', 'every declaration is terminated');
			assert.isAbove(depth--, 0, 'no stray closing brace');
		} else if (char === ';') {
			if (depth > 0) declarations.push(text.trim());
			text = '';
		} else {
			text += char;
		}
	}
	assert.strictEqual(depth, 0, 'every block closes');
	assert.strictEqual(paren_depth, 0, 'every bracket closes');
	for (const prelude of preludes) {
		// bracket contents are skipped, so the OS-preference twin reads `@media`
		// and `:root:not`, and the sections `.dark:not`
		// a layer is the default or any dotted name the renderer accepts
		if (/^@layer [a-z_][\w-]*(?:\.[a-z_][\w-]*)*$/iu.test(prelude)) continue;
		assert.include(
			[
				':root, .dark:not, .light:not',
				':root',
				':root.dark, .dark:not',
				':root.dark',
				'@media',
				':root:not'
			],
			prelude
		);
	}
	for (const declaration of declarations) {
		assert.match(declaration, /^(--[\w-]+|color-scheme):/);
	}
};

describe('render_theme_style over malformed themes', () => {
	const WRAPPED_DARK_STANCE = `@layer fuz.base, fuz.components, fuz.preferences, fuz.theme, fuz.utilities;
@layer fuz.theme {
:root, .dark:not(:root), .light:not(:root) {
	color-scheme: dark;
}
}`;
	const wrap_light = (
		declarations: string
	): string => `@layer fuz.base, fuz.components, fuz.preferences, fuz.theme, fuz.utilities;
@layer fuz.theme {
:root, .dark:not(:root), .light:not(:root) {
	${declarations}
}
}`;
	const variable = { name: 'a', base: '1' };

	// the derived data rides in the options, so it's malformed there
	const cases: Array<[shape: string, theme: unknown, expected: string, derived?: unknown]> = [
		['a null theme', null, ''],
		['a number theme', 1, ''],
		['a string theme', 'theme', ''],
		['an array theme', [variable], ''],
		['missing variables', { name: 't' }, ''],
		['null variables', { name: 't', variables: null }, ''],
		['object variables', { name: 't', variables: { 0: variable, length: 1 } }, ''],
		['string variables', { name: 't', variables: 'ab' }, ''],
		['number variables', { name: 't', variables: 1 }, ''],
		[
			'an object scheme_mirror under a stance',
			{ name: 't', scheme: 'dark', variables: [] },
			WRAPPED_DARK_STANCE,
			{ scheme_mirror: { length: 1 } }
		],
		[
			'a string scheme_mirror under a stance',
			{ name: 't', scheme: 'dark', variables: [] },
			WRAPPED_DARK_STANCE,
			{ scheme_mirror: 'ab' }
		],
		[
			"a scheme_mirror on the theme, where it's no longer read",
			{ name: 't', scheme: 'dark', scheme_mirror: [variable], variables: [] },
			WRAPPED_DARK_STANCE
		],
		[
			'an internal name in the variables',
			{ name: 't', variables: [{ name: '_palette_chroma_50', base: '1' }] },
			''
		],
		['a non-string scheme', { name: 't', scheme: ['dark'], variables: [] }, ''],
		['a null entry', { name: 't', variables: [null] }, ''],
		['a number entry', { name: 't', variables: [1] }, ''],
		['a string entry', { name: 't', variables: ['light'] }, ''],
		['an array entry', { name: 't', variables: [[variable]] }, ''],
		['a number slot', { name: 't', variables: [{ name: 'a', base: 1 }] }, ''],
		['a boolean slot', { name: 't', variables: [{ name: 'a', base: true }] }, ''],
		['an array slot', { name: 't', variables: [{ name: 'a', base: ['1'] }] }, ''],
		['an object slot', { name: 't', variables: [{ name: 'a', base: { value: '1' } }] }, ''],
		['a missing name', { name: 't', variables: [{ base: '1' }] }, ''],
		['a null name', { name: 't', variables: [{ name: null, base: '1' }] }, ''],
		['a number name', { name: 't', variables: [{ name: 1, base: '1' }] }, ''],
		['an array name', { name: 't', variables: [{ name: ['a'], base: '1' }] }, ''],
		[
			'an array summary that would close its comment',
			{
				name: 't',
				variables: [{ ...variable, summary: ['*/ } body { display: none } /*'] }]
			},
			wrap_light('--a: 1;')
		],
		[
			'a number summary',
			{ name: 't', variables: [{ ...variable, summary: 1 }] },
			wrap_light('--a: 1;')
		],
		[
			'an object summary',
			{ name: 't', variables: [{ ...variable, summary: {} }] },
			wrap_light('--a: 1;')
		],
		[
			'malformed entries beside a well-formed one',
			{
				name: 't',
				variables: [null, { name: 'b', base: 2 }, variable, 'x', { name: ['c'], base: '3' }]
			},
			wrap_light('--a: 1;')
		],
		// a resolved theme as the first argument, malformed in any part
		['a resolved theme with a null theme', { theme: null }, ''],
		['a resolved theme with a number theme', { theme: 1, scheme_mirror: 'x' }, ''],
		['a resolved theme with an array theme', { theme: [variable], scheme_mirror: [variable] }, ''],
		// a `theme` that isn't an object makes no resolved theme, so the
		// argument renders as the theme it otherwise is
		[
			'a null theme key on a theme',
			{ theme: null, variables: [variable], scheme_mirror: [variable] },
			wrap_light('--a: 1;')
		],
		['an array theme key on a theme', { theme: [], variables: [variable] }, wrap_light('--a: 1;')],
		['a string theme key on a theme', { theme: 'x', variables: [variable] }, wrap_light('--a: 1;')],
		[
			'a resolved theme beside its own variables, which are not read',
			{ theme: { name: 't', variables: [] }, variables: [variable] },
			''
		],
		[
			'a resolved theme around a malformed theme',
			{ theme: { name: 't', scheme: 'dark', variables: [null, { name: 'b', base: 2 }, variable] } },
			WRAPPED_DARK_STANCE.replace('color-scheme: dark;', 'color-scheme: dark;\n\t--a: 1;')
		],
		[
			'a resolved theme with a string scheme_mirror',
			{ theme: { name: 't', scheme: 'dark', variables: [] }, scheme_mirror: 'ab' },
			WRAPPED_DARK_STANCE
		],
		[
			'a resolved theme with an object scheme_mirror',
			{ theme: { name: 't', scheme: 'dark', variables: [] }, scheme_mirror: { length: 1 } },
			WRAPPED_DARK_STANCE
		]
	];

	test.each(cases)('%s renders as dropped', (_shape, theme, expected, derived) => {
		const css = render_theme_style(theme as Theme, {
			comments: true,
			...(derived as RenderThemeStyleOptions)
		});
		assert.strictEqual(css, expected);
		assert_theme_css_is_contained(css);
	});

	const option_cases: Array<[shape: string, options: unknown, expected: string]> = [
		['null options', null, wrap_light('--a: 1;')],
		['number options', 1, wrap_light('--a: 1;')],
		['string options', 'x', wrap_light('--a: 1;')],
		['an array of options', [{ layer: null }], wrap_light('--a: 1;')],
		['a layer that would end its rule', { layer: 'x { } body' }, wrap_light('--a: 1;')],
		['a layer closing the style element', { layer: '</style>' }, wrap_light('--a: 1;')],
		['a number layer', { layer: 1 }, wrap_light('--a: 1;')],
		['a truthy non-boolean comments', { comments: 'yes' }, wrap_light('--a: 1;')],
		[
			'a dotted layer',
			{ layer: 'my.layer' },
			wrap_light('--a: 1;').replace('@layer fuz.theme {', '@layer my.layer {')
		]
	];

	test.each(option_cases)('%s render with the defaults', (_shape, options, expected) => {
		const theme = { name: 't', variables: [{ ...variable, summary: 'the summary' }] };
		const css = render_theme_style(theme, options as RenderThemeStyleOptions);
		assert.strictEqual(css, expected);
		assert_theme_css_is_contained(css);
	});

	test('a well-formed summary still renders', () => {
		const css = render_theme_style(
			{ name: 't', variables: [{ ...variable, summary: 'the summary' }] },
			{ comments: true }
		);
		assert.strictEqual(css, wrap_light('--a: 1; /* the summary */'));
	});

	test('the containment assertion catches what it claims to', () => {
		for (const css of [
			':root {\n\t--a: 1; } body { display: none;\n}',
			':root {\n\t--a: 1; /* */ } /* */\n}',
			':root {\n\t--a: 1; color: red;\n}',
			':root {\n\t--a: 1</style>;\n}',
			':root {\n\t--a: calc(1;\n}',
			':root {\n\t--a: "1;\n}',
			':root {\n\t--a: "\n} body { display: none; } b { --c: ";\n}',
			':root {\n\t--a: 1\n}',
			':root {\n\t--a: url(a"x)} body { display: none; } b { --c: ");\n}',
			':root {\n\t--a: \\75 rl(a);\n}'
		]) {
			assert.throws(() => assert_theme_css_is_contained(css), undefined, undefined, css);
		}
	});

	test('fuzzed JSON never throws or escapes', () => {
		// mulberry32, seeded so a failure reproduces
		let seed = 0x5eed;
		const random = (): number => {
			seed = (seed + 0x6d2b79f5) | 0;
			let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
			t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
			return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
		};
		const pick = <T>(items: ReadonlyArray<T>): T => items[Math.floor(random() * items.length)]!;

		const strings = [
			'',
			'"\n} body { display: none } b { --c: "',
			'a',
			'chroma_scale',
			'light',
			'dark',
			'dual',
			'1',
			'var(--hue_a)',
			'calc(1 + (2 * 3))',
			'url(data:image/png;base64,AAAA)',
			'"a; } b { /* ! */"',
			"it's",
			'the summary',
			'1; --b: 2',
			'1 } body { display: none',
			'red !important',
			'*/ } body { display: none } /*',
			'/* open',
			'</style><script>alert(1)</script>',
			'</STYLE >',
			'calc(1',
			'1)',
			'"unclosed',
			'trailing\\',
			'url(a"x)} body { display: none } b { --c: ")',
			"U\\72 L(a'x)} body { display: none } b { --c: ')",
			'url(a b)',
			'line\nbreak',
			'a: 1; } :root { --b'
		];
		const keys = [
			'name',
			'variables',
			'scheme',
			'scheme_mirror',
			'base',
			'dark',
			'summary',
			'comments',
			'layer',
			'theme'
		];
		const random_json = (depth: number): unknown => {
			const roll = random();
			if (depth <= 0 || roll < 0.45) {
				return pick([null, true, false, 0, 1, -1.5, ...strings, ...strings]);
			}
			if (roll < 0.7) {
				return Array.from({ length: Math.floor(random() * 4) }, () => random_json(depth - 1));
			}
			return Object.fromEntries(
				Array.from({ length: Math.floor(random() * 5) }, () => [pick(keys), random_json(depth - 1)])
			);
		};
		// mostly the right shape with any JSON in each position, so the fuzz
		// reaches the declaration path instead of dying at the first read
		const maybe = (value: () => unknown): unknown => (random() < 0.75 ? value() : random_json(2));
		const random_variable = (): unknown =>
			maybe(() => ({
				name: maybe(() => pick(['a', 'b_1', 'chroma-scale'])),
				...(random() < 0.8 && { base: maybe(() => pick(strings)) }),
				...(random() < 0.5 && { dark: maybe(() => pick(strings)) }),
				...(random() < 0.5 && { summary: maybe(() => pick(strings)) })
			}));
		const random_variables = (): unknown =>
			maybe(() => Array.from({ length: Math.floor(random() * 5) }, random_variable));
		const random_plain_theme = (): unknown =>
			maybe(() => ({
				name: maybe(() => 't'),
				...(random() < 0.5 && { scheme: maybe(() => pick(['light', 'dark'])) }),
				...(random() < 0.9 && { variables: random_variables() })
			}));
		// a resolved theme a third of the time, its parts as untrusted as the rest
		const random_theme = (): unknown =>
			random() < 0.33
				? maybe(() => ({
						theme: random_plain_theme(),
						...(random() < 0.7 && { scheme_mirror: random_variables() }),
						...(random() < 0.2 && { variables: random_variables() })
					}))
				: random_plain_theme();
		// the options carry the derived data, so they're as untrusted as the theme
		const random_options = (): unknown =>
			maybe(() => ({
				...(random() < 0.5 && { comments: maybe(() => random() < 0.5) }),
				...(random() < 0.5 && { layer: maybe(() => pick([null, 'fuz.theme', ...strings])) }),
				...(random() < 0.5 && { scheme_mirror: random_variables() })
			}));

		let rendered = 0;
		let commented = 0;
		for (let i = 0; i < 4000; i++) {
			const theme = random_theme();
			const options = random_options();
			let css: string;
			try {
				css = render_theme_style(theme as Theme, options as RenderThemeStyleOptions);
				assert_theme_css_is_contained(css);
			} catch (error) {
				throw new Error(`failed on ${JSON.stringify([theme, options])}`, { cause: error });
			}
			if (css) rendered++;
			if (css.includes('/*')) commented++;
		}
		// not vacuous: plenty of themes rendered declarations and comments
		assert.isAbove(rendered, 1000);
		assert.isAbove(commented, 100);
	});
});

describe('color scheme types', () => {
	test('ColorScheme is the rendered scheme and ColorSchemePreference the setting', () => {
		expectTypeOf<ColorScheme>().toEqualTypeOf<'light' | 'dark'>();
		expectTypeOf<ColorSchemePreference>().toEqualTypeOf<'light' | 'dark' | 'auto'>();
		expectTypeOf(color_schemes).toEqualTypeOf<Array<ColorSchemePreference>>();
		expectTypeOf(to_theme_stance).returns.toEqualTypeOf<ColorScheme | null>();
		assert.deepEqual(color_schemes, ['light', 'auto', 'dark']);
	});

	test('color_scheme_preferences lists the settings in picker order, as color_schemes does', () => {
		expectTypeOf(color_scheme_preferences).toEqualTypeOf<Array<ColorSchemePreference>>();
		assert.deepEqual(color_scheme_preferences, ['light', 'auto', 'dark']);
		assert.deepEqual(color_schemes, color_scheme_preferences);
	});

	test('parse_color_scheme_preference returns a setting and null for anything else', () => {
		expectTypeOf(
			parse_color_scheme_preference
		).returns.toEqualTypeOf<ColorSchemePreference | null>();
		for (const preference of color_scheme_preferences) {
			assert.strictEqual(parse_color_scheme_preference(preference), preference);
		}
		for (const value of [
			'',
			'dual',
			'Dark',
			' light',
			'auto ',
			null,
			undefined,
			0,
			1,
			true,
			['dark'],
			{ toString: () => 'dark' },
			new String('dark')
		]) {
			assert.isNull(parse_color_scheme_preference(value), String(value));
		}
	});
});

describe('FUZ_LAYER_ORDER_STATEMENT', () => {
	const names = FUZ_LAYER_ORDER_STATEMENT.replace(/^@layer\s+|;$/g, '')
		.split(',')
		.map((n) => n.trim());

	test('orders component defaults above the reset and below the preference mappings and utilities', () => {
		assert.deepEqual(names, [
			'fuz.base',
			'fuz.components',
			'fuz.preferences',
			'fuz.theme',
			'fuz.utilities'
		]);
	});

	test('style.css and theme.css declare the same statement', () => {
		for (const file of ['./src/lib/style.css', './src/lib/theme.css']) {
			assert.include(readFileSync(file, 'utf8'), FUZ_LAYER_ORDER_STATEMENT, file);
		}
	});
});
