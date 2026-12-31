/**
 * Tests for the generator core the Vite plugin renders through - end to end
 * from extracted classes to dispatched diagnostics.
 *
 * @module
 */

import { test, describe, assert, vi, afterEach } from 'vitest';

import { create_css_generator } from '#lib/css_generator.ts';
import { extract_from_svelte } from '#lib/css_class_extractor.ts';
import type { CssGeneratorBaseOptions } from '#lib/css_plugin_options.ts';
import type { CssClassInterpreter } from '#lib/css_class_definitions.ts';
import type { StyleVariable, Theme } from '#lib/variable.ts';
import type { ColorScheme } from '#lib/variable_data.ts';
import { CssGenerationError } from '#lib/diagnostics.ts';
import { gate_theme } from '#lib/theme_gates.ts';
import { assert_css_contains, assert_css_not_contains } from './test_helpers.ts';

/** Renders one Svelte source through a generator, collecting logged diagnostics. */
const render_source = async (
	source: string,
	options: CssGeneratorBaseOptions
): Promise<{ css: string; errors: Array<string>; warnings: Array<string> }> => {
	const errors: Array<string> = [];
	const warnings: Array<string> = [];
	const generator = create_css_generator(
		{ on_error: 'log', ...options },
		{ error: (m) => errors.push(m), warn: (m) => warnings.push(m) }
	);
	await generator.ensure_ready();
	const css_classes = generator.create_css_classes();
	css_classes.add('App.svelte', extract_from_svelte(source, 'App.svelte'));
	const css = generator.render({ css_classes, detected_css_variables: [] });
	return { css, errors, warnings };
};

describe('create_css_generator', () => {
	describe('explicit classes that only base styles define', () => {
		const SOURCE = '<!-- @fuz-classes palette_a selected -->\n<div></div>';

		test('a hint for a default base-style class ships its rules without an error', async () => {
			const { css, errors } = await render_source(SOURCE, { on_error: 'throw' });

			assert.deepEqual(errors, []);
			// the base rules targeting the hinted classes ship, with no button in the markup
			assert_css_contains(css, 'button.palette_a', '--tone_70: var(--palette_a_70)');
			assert_css_contains(css, 'button:not(.unstyled).selected');
		});

		test('an additional_classes entry naming a base-style class does not error', async () => {
			const { css, errors } = await render_source('<div></div>', {
				additional_classes: ['palette_b'],
				on_error: 'throw'
			});

			assert.deepEqual(errors, []);
			assert_css_contains(css, 'button.palette_b');
		});

		test('a class from a custom base_css resolves', async () => {
			const { css, errors } = await render_source('<!-- @fuz-classes callout -->\n<div></div>', {
				base_css: () => '.callout { border-left: 4px solid; }',
				variables: null
			});

			assert.deepEqual(errors, []);
			assert_css_contains(css, '.callout { border-left: 4px solid; }');
		});

		test('a typo still errors in bundled mode', async () => {
			const { errors } = await render_source('<!-- @fuz-classes palete_a -->\n<div></div>', {});

			assert.lengthOf(errors, 1);
			assert.include(errors[0], 'palete_a');
			assert.include(errors[0], 'No matching class definition found');
		});
	});
});

test('a variable with a non-ASCII name ships with the ones it references', async () => {
	const { css, errors, warnings } = await render_source('<div></div>', {
		base_css: () => 'div { width: var(--Δx); }',
		variables: [
			{ name: 'Δx', base: 'var(--aé)' },
			{ name: 'aé', base: '3px' },
			{ name: 'a', base: '4px' }
		],
		on_error: 'throw'
	});

	assert_css_contains(css, '--Δx: var(--aé);', '--aé: 3px;');
	assert_css_not_contains(css, '--a: 4px;');
	assert.deepEqual([errors, warnings], [[], []]);
});

describe('hints follow one rule in every mode', () => {
	// every mode a layer can be in, the bundled default aside
	const MODES: Array<[label: string, options: CssGeneratorBaseOptions]> = [
		['base_css: null', { base_css: null }],
		['variables: null', { variables: null }],
		['both null', { base_css: null, variables: null }],
		["imported: 'base'", { imported: 'base' }],
		["imported: 'theme'", { imported: 'theme' }],
		["imported: 'all'", { imported: 'all' }]
	];
	const HINT_CODES = ['class_unresolved', 'variable_unknown'];
	const hint_errors = (errors: Array<string>): Array<string> =>
		errors.filter((e) => HINT_CODES.some((code) => e.includes(`[${code}]`)));

	test.each(MODES)('valid hints raise nothing under %s', async (label, options) => {
		const { css, errors } = await render_source(
			'<!-- @fuz-elements a -->\n<!-- @fuz-classes selected palette_a -->\n<!-- @fuz-variables shade_00 -->\n<div></div>',
			{ ...options, additional_classes: ['palette_b'] }
		);

		// variables: null over the bundled base leaves its rules' variables
		// undefined, which is the one error that mode raises
		const expected = label === 'variables: null' ? ['base_css_variables_undefined'] : [];
		assert.deepEqual(
			errors.map((e) => /\[(\w+)\]/.exec(e)?.[1]),
			expected
		);
		// the base-style classes resolve, and ship only with bundled base styles
		if (
			options.base_css === undefined &&
			options.imported !== 'base' &&
			options.imported !== 'all'
		) {
			assert_css_contains(css, 'button:not(.unstyled).selected');
		} else {
			assert_css_not_contains(css, '.selected', '.palette_a', '.palette_b');
		}
	});

	test.each([['the bundled default', {}], ...MODES] as Array<[string, CssGeneratorBaseOptions]>)(
		'an element hint with no rule, misspelled or real, raises nothing under %s',
		async (label, options) => {
			const { errors } = await render_source(
				'<!-- @fuz-elements buton em my-widget -->\n<div></div>',
				options
			);

			assert.deepEqual(
				errors.map((e) => /\[(\w+)\]/.exec(e)?.[1]),
				label === 'variables: null' ? ['base_css_variables_undefined'] : []
			);
		}
	);

	test.each(MODES)(
		'a misspelled class or variable hint errors under %s',
		async (_label, options) => {
			const { errors } = await render_source(
				'<!-- @fuz-classes selectd -->\n<!-- @fuz-variables shade_0O -->\n<div></div>',
				{ ...options, additional_classes: ['palete_b'] }
			);

			const reported = hint_errors(errors);
			assert.lengthOf(reported, 3);
			for (const name of ['selectd', 'palete_b', 'shade_0O']) {
				assert.isTrue(
					reported.some((e) => e.includes(` ${name}: `)),
					`expected an error for ${name}`
				);
			}
		}
	);
});

describe('the imported option', () => {
	const SOURCE = '<button>b</button>';

	test("'base' ships no base styles, and the theme the default rules read", async () => {
		const bundled = await render_source(SOURCE, { on_error: 'throw' });
		const imported = await render_source(SOURCE, { imported: 'base', on_error: 'throw' });

		assert.include(bundled.css, '/* Base Styles */');
		assert.notInclude(imported.css, '/* Base Styles */');
		// the button rules' variables still ship
		assert_css_contains(imported.css, '--control_radius:', '--border_radius_sm:');
	});

	test("'base' still takes additional_elements and exclude_elements", async () => {
		const added = await render_source('<div></div>', {
			imported: 'base',
			additional_elements: ['button'],
			on_error: 'throw'
		});
		const excluded = await render_source(SOURCE, {
			imported: 'base',
			exclude_elements: ['button'],
			on_error: 'throw'
		});

		assert.include(added.css, '--control_radius:');
		assert.notInclude(excluded.css, '--control_radius:');
	});

	test('base_css: null ships no variables for the default rules', async () => {
		const { css, errors } = await render_source(SOURCE, { base_css: null, on_error: 'throw' });

		assert.deepEqual(errors, []);
		assert.notInclude(css, '/* Base Styles */');
		assert.notInclude(css, '--control_radius:');
	});

	test("'theme' ships no theme, and takes every default variable as defined", async () => {
		const { css, errors } = await render_source(SOURCE, { imported: 'theme', on_error: 'throw' });

		assert.deepEqual(errors, []);
		assert.include(css, '/* Base Styles */');
		assert.notInclude(css, '/* Theme Variables */');
	});

	test.each([
		['an unknown string', 'none', "'none'"],
		['a miscased string', 'Base', "'Base'"],
		['a boolean', true, 'boolean'],
		['null', null, 'null']
	])('a value that is %s fails creation', (_label, imported, printed) => {
		assert.throws(
			() =>
				create_css_generator({ imported: imported as never }, { error: () => {}, warn: () => {} }),
			`The imported option must be 'base', 'theme', or 'all', got ${printed}`
		);
	});

	test("'all' ships the utility classes alone", async () => {
		const { css, errors } = await render_source('<button class="p_md">b</button>', {
			imported: 'all',
			on_error: 'throw'
		});

		assert.deepEqual(errors, []);
		assert.include(css, '.p_md');
		assert.notInclude(css, '/* Base Styles */');
		assert.notInclude(css, '/* Theme Variables */');
	});
});

describe('the OS preference mappings', () => {
	// with a button and a link detected: the root-level mappings set theme
	// inputs, and the forced-colors ones restate element rules
	const SOURCE = '<button>b</button><a href="/">a</a>';
	const ROOT_MAPPINGS = [
		'@media (prefers-reduced-motion)',
		'--duration_xs: initial !important',
		'@media (prefers-contrast: more)',
		'--_contrast_preference: 0.5'
	];
	const FORCED_COLORS = ['@media (forced-colors: active)', 'outline-color: CanvasText'];

	test('bundled base styles ship them all', async () => {
		const { css } = await render_source(SOURCE, { on_error: 'throw' });

		assert_css_contains(css, '@layer fuz.preferences', ...ROOT_MAPPINGS, ...FORCED_COLORS);
	});

	test("imported: 'base' ships none, since the imported style.css carries them", async () => {
		const { css } = await render_source(SOURCE, { imported: 'base', on_error: 'throw' });

		assert_css_not_contains(css, '@layer fuz.preferences', ...ROOT_MAPPINGS, ...FORCED_COLORS);
	});

	test('base_css: null with a bundled theme ships the root-level ones alone', async () => {
		const { css, errors } = await render_source(SOURCE.replace('<a', '<a class="shade_50"'), {
			base_css: null,
			on_error: 'throw'
		});

		assert.deepEqual(errors, []);
		assert_css_contains(css, '@layer fuz.preferences', ...ROOT_MAPPINGS);
		assert_css_not_contains(css, ...FORCED_COLORS);
		// the theme a class pulls reads the contrast input the mapping sets
		assert.include(css, 'var(--_contrast_preference)');
	});

	test("base_css: null with imported: 'theme' ships the root-level ones beside the utilities alone", async () => {
		const { css, errors } = await render_source('<button class="display:flex">b</button>', {
			base_css: null,
			imported: 'theme',
			on_error: 'throw'
		});

		assert.deepEqual(errors, []);
		// the imported theme.css reads the contrast input and sets none of these
		assert.deepEqual(
			[...css.matchAll(/^\/\* (.+) \*\/$/gm)].map((m) => m[1]),
			['User-Preference Mappings', 'Utility Classes']
		);
		assert.deepEqual(
			[...css.matchAll(/@media \(([^)]+)\)/g)].map((m) => m[1]),
			['prefers-reduced-motion', 'prefers-contrast: more']
		);
		assert_css_contains(css, ...ROOT_MAPPINGS, '--link_decoration: underline', '.display\\:flex');
		assert_css_not_contains(css, ...FORCED_COLORS, '@property', ':root.dark', '--shade_');
	});

	test('base_css: null with variables: null ships none', async () => {
		const { css, errors } = await render_source('<button class="display:flex">b</button>', {
			base_css: null,
			variables: null,
			on_error: 'throw'
		});

		assert.deepEqual(errors, []);
		assert.deepEqual(
			[...css.matchAll(/^\/\* (.+) \*\/$/gm)].map((m) => m[1]),
			['Utility Classes']
		);
		assert_css_not_contains(css, '@layer fuz.preferences', ...ROOT_MAPPINGS);
	});

	test("imported: 'all' ships none", async () => {
		const { css } = await render_source(SOURCE, { imported: 'all', on_error: 'throw' });

		assert_css_not_contains(css, '@layer fuz.preferences', ...ROOT_MAPPINGS, ...FORCED_COLORS);
	});
});

describe('contradictory options fail creation', () => {
	const create = (options: CssGeneratorBaseOptions) =>
		create_css_generator(options, { error: () => {}, warn: () => {} });
	const THEME = { name: 't', variables: [] };

	const cases: Array<[options: CssGeneratorBaseOptions, message: string]> = [
		[
			{ imported: 'base', base_css: null },
			"base_css has no effect with imported: 'base' - the app imports style.css itself"
		],
		[
			{ imported: 'all', base_css: '.x {}' },
			"base_css has no effect with imported: 'all' - the app imports style.css itself"
		],
		[
			{ imported: 'theme', variables: null },
			"variables has no effect with imported: 'theme' - the app imports theme.css itself"
		],
		[
			{ imported: 'all', variables: [] },
			"variables has no effect with imported: 'all' - the app imports theme.css itself"
		],
		[
			{ imported: 'theme', theme: THEME },
			"theme has no effect with imported: 'theme' - the app imports theme.css itself, so no theme ships"
		],
		[
			{ variables: null, theme: THEME },
			'theme has no effect with variables: null - theme output is off'
		],
		[
			{ variables: null, additional_variables: ['shade_00'] },
			'additional_variables has no effect with variables: null - theme output is off'
		],
		[
			{ imported: 'all', additional_variables: 'all' },
			"additional_variables has no effect with imported: 'all' - the app imports theme.css itself, so no theme ships"
		],
		[
			{ imported: 'theme', exclude_variables: ['shade_00'] },
			"exclude_variables has no effect with imported: 'theme' - the app imports theme.css itself, so no theme ships"
		],
		[
			{ base_css: null, variables: null, exclude_variables: ['shade_00'] },
			'exclude_variables has no effect with base_css: null and variables: null - no theme or bundled base styles ship'
		],
		[
			{ imported: 'base', variables: null, exclude_variables: ['shade_00'] },
			"exclude_variables has no effect with imported: 'base' and variables: null - no theme or bundled base styles ship"
		],
		[
			{ base_css: null, additional_elements: ['button'] },
			'additional_elements has no effect with base_css: null - no base styles are in effect'
		],
		[
			{ base_css: null, exclude_elements: ['button'] },
			'exclude_elements has no effect with base_css: null - no base styles are in effect'
		],
		[
			{ imported: 'all', additional_elements: 'all' },
			"additional_elements has no effect with imported: 'all' - the app imports both stylesheets, so nothing ships"
		],
		[
			{ imported: 'base', variables: null, exclude_elements: ['p'] },
			"exclude_elements has no effect with imported: 'base' and variables: null - neither base styles nor a theme ship"
		],
		[
			{ theme_waivers: ['accent_on_status_hue'] },
			'theme_waivers has no effect with no theme or variables - nothing is gated'
		],
		[
			{ theme: null, theme_waivers: [] },
			'theme_waivers has no effect with no theme or variables - nothing is gated'
		],
		[
			{ variables: null, theme_waivers: ['accent_on_status_hue'] },
			'theme_waivers has no effect with variables: null - theme output is off'
		],
		[
			{ imported: 'theme', theme_waivers: ['accent_on_status_hue'] },
			"theme_waivers has no effect with imported: 'theme' - the app imports theme.css itself, so no theme ships"
		]
	];

	test.each(cases)('%j', (options, message) => {
		assert.throws(() => create(options), message);
	});

	test('the combinations that keep their meaning create', () => {
		for (const options of [
			{ variables: null, exclude_variables: ['shade_00'] },
			{ imported: 'base', additional_elements: ['button'], exclude_elements: ['p'] },
			{ imported: 'base', theme: THEME, additional_variables: ['shade_00'] },
			{ imported: 'theme', additional_elements: 'all' },
			{ base_css: null, theme: THEME, exclude_variables: ['shade_00'] },
			{ theme: null, variables: null },
			{ theme: THEME, theme_waivers: [] },
			{ variables: [], theme_waivers: ['contrast light border_color vs shade_00'] }
		] satisfies Array<CssGeneratorBaseOptions>) {
			create(options);
		}
	});
});

describe('the base_css option', () => {
	test('the wrong type fails creation', () => {
		const cases: Array<[base_css: unknown, type: string]> = [
			[5, 'number'],
			[false, 'boolean'],
			[['.a {}'], 'object']
		];
		for (const [base_css, type] of cases) {
			assert.throws(
				() =>
					create_css_generator(
						{ base_css: base_css as never },
						{ error: () => {}, warn: () => {} }
					),
				`The base_css option must be a string, a callback, or null, got ${type}`
			);
		}
	});
});

describe('the tone classes', () => {
	test('a button ships every tone class, for one whose name is built at runtime', async () => {
		const { css, errors } = await render_source(
			'<script>let x = $state("c");</script><button class="palette_{x}">b</button><button class="intent_{x}">b</button>',
			{ on_error: 'throw' }
		);

		assert.deepEqual(errors, []);
		assert_css_contains(
			css,
			'--tone_60: var(--palette_c_60)',
			'--tone_70: var(--palette_j_70)',
			'--tone_60: var(--positive_60)',
			'--tone_70: var(--info_70)',
			'--fill: var(--tone_60)',
			'--palette_c_60:',
			'--negative_70:'
		);
		// a button reads no stop 10, so none ships for it
		assert_css_not_contains(css, '--tone_10', '--palette_c_10:');
	});

	test('an intent on any element ships its tones, its text rule, and its scale', async () => {
		const { css, errors } = await render_source('<p class="intent_negative">x</p>', {
			on_error: 'throw'
		});

		assert.deepEqual(errors, []);
		assert_css_contains(
			css,
			'.intent_negative, button.intent_negative',
			'--tone_60: var(--negative_60)',
			'color: var(--tone_60)',
			'--negative_60:'
		);
		assert_css_not_contains(css, 'background-color: var(--tone_10)');
	});

	test('a chip sets its own tones, without the base styles', async () => {
		for (const base_css of [undefined, 'p { margin: 0; }']) {
			const { css, errors } = await render_source(
				'<span class="chip intent_caution">c</span><span class="chip palette_a">c</span>',
				{ base_css, on_error: 'throw' }
			);

			assert.deepEqual(errors, []);
			assert_css_contains(
				css,
				'.chip.palette_a',
				'--tone_10: var(--caution_10)',
				'--tone_10: var(--palette_a_10)',
				'background-color: var(--tone_10)',
				'--palette_a_10:',
				'--caution_60:'
			);
		}
	});

	test('an intent hint resolves in every mode, shipping its rules in bundled mode', async () => {
		const SOURCE = '<!-- @fuz-classes intent_info -->\n<div></div>';
		const bundled = await render_source(SOURCE, { on_error: 'throw' });
		assert.deepEqual(bundled.errors, []);
		assert_css_contains(bundled.css, '--tone_60: var(--info_60)');

		const utility_only = await render_source(SOURCE, { imported: 'all', on_error: 'throw' });
		assert.deepEqual(utility_only.errors, []);
		assert_css_not_contains(utility_only.css, '--tone_60');
	});
});

describe('class options over the defaults', () => {
	// utility-only, so the output is the utility classes alone
	const UTILITY_ONLY = { imported: 'all' } as const;
	const SOURCE = '<div class="my_gap p_md p_lg display:flex grid-cols-3"></div>';
	const MY_GAP = { declaration: 'gap: 3px;' };

	const grid_cols_interpreter: CssClassInterpreter = {
		pattern: /^grid-cols-(\d+)$/,
		interpret: (matched) => ({
			ok: true,
			definition: { declaration: `grid-template-columns: repeat(${matched[1]}, 1fr);` }
		})
	};

	const create = (options: CssGeneratorBaseOptions) =>
		create_css_generator({ ...UTILITY_ONLY, ...options }, { error: () => {}, warn: () => {} });

	describe('class_definitions', () => {
		test('a record merges over the defaults', async () => {
			const { css } = await render_source(SOURCE, {
				...UTILITY_ONLY,
				class_definitions: { my_gap: MY_GAP }
			});

			assert_css_contains(css, '.my_gap', 'gap: 3px;');
			assert.include(css, '.p_md');
			assert.include(css, '.p_lg');
		});

		test('a callback receives the defaults and returns the whole set', async () => {
			let received: Record<string, unknown> | null = null;
			const { css } = await render_source(SOURCE, {
				...UTILITY_ONLY,
				class_definitions: (defaults) => {
					received = defaults;
					return { my_gap: MY_GAP };
				}
			});

			assert.isNotNull(received);
			assert.property(received, 'p_md');
			assert_css_contains(css, '.my_gap', 'gap: 3px;');
			assert.notInclude(css, '.p_md');
			assert.notInclude(css, '.p_lg');
		});

		test('a callback can filter the defaults', async () => {
			const { css } = await render_source(SOURCE, {
				...UTILITY_ONLY,
				class_definitions: ({ p_md: _p_md, ...rest }) => rest
			});

			assert.notInclude(css, '.p_md');
			assert.include(css, '.p_lg');
		});

		test('a callback mutating its argument leaves the defaults intact', async () => {
			create({
				class_definitions: (defaults) => {
					delete defaults.p_md;
					return defaults;
				}
			});
			const { css } = await render_source(SOURCE, UTILITY_ONLY);

			assert.include(css, '.p_md');
		});

		test('a callback returning something other than an object fails creation', () => {
			for (const result of [null, [], 'p_md']) {
				assert.throws(
					() => create({ class_definitions: () => result as never }),
					/class_definitions callback must return an object/
				);
			}
		});

		test('null is no static classes', async () => {
			const { css } = await render_source(SOURCE, {
				...UTILITY_ONLY,
				class_definitions: null
			});

			assert.notInclude(css, '.p_md');
			assert.notInclude(css, '.my_gap');
			assert_css_contains(css, '.display\\:flex', 'display: flex;');
		});

		test('an entry with a pattern fails creation, from a record or a callback', () => {
			const entry = { grid_cols: grid_cols_interpreter } as never;
			for (const class_definitions of [entry, () => entry]) {
				assert.throws(
					() => create({ class_definitions }),
					'class_definitions entry "grid_cols" has a pattern: interpreters go in class_interpreters'
				);
			}
		});

		test('an option of the wrong type fails creation', () => {
			const cases: Array<[option: unknown, type: string]> = [
				[5, 'number'],
				[false, 'boolean'],
				['p_md', 'string'],
				[[MY_GAP], 'an array']
			];
			for (const [option, type] of cases) {
				assert.throws(
					() => create({ class_definitions: option as never }),
					`The class_definitions option must be an object, a callback, or null, got ${type}`
				);
			}
		});

		test('a malformed entry fails creation, from a record or a callback', () => {
			const cases: Array<[entry: unknown, problem: string]> = [
				['gap: 3px;', 'must be a definition object, got string'],
				[5, 'must be a definition object, got number'],
				[[MY_GAP], 'must be a definition object, got an array'],
				[{ declaration: 5 }, 'must have a string declaration, got number'],
				[{ ruleset: null }, 'must have a string ruleset, got null'],
				[{ composes: 'p_md' }, 'must have an array of strings for composes'],
				[{ composes: ['p_md', 5] }, 'must have an array of strings for composes']
			];
			for (const [entry, problem] of cases) {
				const option = { my_gap: entry } as never;
				for (const class_definitions of [option, () => option]) {
					assert.throws(
						() => create({ class_definitions }),
						`class_definitions entry "my_gap" ${problem}`
					);
				}
			}
		});

		test('an undefined or null entry removes a default', async () => {
			const { css, errors } = await render_source(SOURCE, {
				...UTILITY_ONLY,
				class_definitions: { p_md: undefined, p_lg: null as never }
			});

			assert.deepEqual(errors, []);
			assert.notInclude(css, '.p_md');
			assert.notInclude(css, '.p_lg');
		});
	});

	describe('class_interpreters', () => {
		test('the default is the CSS-literal interpreter', async () => {
			const { css } = await render_source(SOURCE, UTILITY_ONLY);

			assert_css_contains(css, '.display\\:flex', 'display: flex;');
			assert.notInclude(css, 'grid-template-columns');
		});

		test('an array runs ahead of the defaults', async () => {
			const { css } = await render_source(SOURCE, {
				...UTILITY_ONLY,
				class_interpreters: [grid_cols_interpreter]
			});

			assert.include(css, 'grid-template-columns: repeat(3, 1fr);');
			assert_css_contains(css, '.display\\:flex', 'display: flex;');
		});

		test('an array interpreter sees a colon-shaped class before the CSS-literal one', async () => {
			const span_interpreter: CssClassInterpreter = {
				pattern: /^span:(\d+)$/,
				interpret: (matched) => ({
					ok: true,
					definition: { declaration: `grid-column: span ${matched[1]};` }
				})
			};
			const { css, errors } = await render_source('<div class="span:2"></div>', {
				...UTILITY_ONLY,
				class_interpreters: [span_interpreter]
			});

			assert.deepEqual(errors, []);
			assert.include(css, 'grid-column: span 2;');
		});

		test('null is no interpreters, so no literal classes', async () => {
			const { css } = await render_source(SOURCE, {
				...UTILITY_ONLY,
				class_interpreters: null
			});

			assert.notInclude(css, 'display: flex');
			assert.include(css, '.p_md');
		});

		test('a callback receives the defaults and returns the interpreters to use', async () => {
			const { css } = await render_source(SOURCE, {
				...UTILITY_ONLY,
				class_interpreters: (defaults) => [grid_cols_interpreter, ...defaults]
			});

			assert.include(css, 'grid-template-columns: repeat(3, 1fr);');
			assert_css_contains(css, '.display\\:flex', 'display: flex;');
		});

		test('a callback mutating its argument leaves the defaults intact', async () => {
			create({
				class_interpreters: (defaults) => {
					defaults.length = 0;
					return defaults;
				}
			});
			const { css } = await render_source(SOURCE, UTILITY_ONLY);

			assert.include(css, 'display: flex');
		});

		test('a callback returning something other than an array fails creation', () => {
			for (const result of [null, {}, grid_cols_interpreter]) {
				assert.throws(
					() => create({ class_interpreters: () => result as never }),
					/class_interpreters callback must return an array/
				);
			}
		});

		test('the wrong type fails creation', () => {
			for (const [value, got] of [
				[false, 'boolean'],
				['', 'string'],
				[5, 'number'],
				[grid_cols_interpreter, 'object']
			] as const) {
				assert.throws(
					() => create({ class_interpreters: value as never }),
					`The class_interpreters option must be an array of interpreters, a callback, or null, got ${got}`
				);
			}
		});

		test('an entry that is not an interpreter fails creation', () => {
			const { pattern, interpret } = grid_cols_interpreter;
			for (const entry of [5, null, { pattern }, { interpret }, { pattern: 'a', interpret }]) {
				for (const class_interpreters of [[entry], () => [entry]]) {
					assert.throws(
						() => create({ class_interpreters: class_interpreters as never }),
						'class_interpreters entry 0 must have a RegExp pattern and an interpret function'
					);
				}
			}
		});
	});
});

describe('variables over the defaults', () => {
	const create = (options: CssGeneratorBaseOptions) =>
		create_css_generator(options, { error: () => {}, warn: () => {} });

	test("an array adds the app's own variables", async () => {
		const { css, errors } = await render_source('<button>b</button>', {
			variables: [{ name: 'my_brand', base: '#f60' }],
			additional_variables: ['my_brand'],
			on_error: 'throw'
		});
		assert.deepEqual(errors, []);
		assert.include(css, '--my_brand: #f60;');
		// the defaults stay, so the base styles find theirs
		assert.include(css, '--shade_00:');
	});

	test("an array entry with a default's name fails creation", () => {
		assert.throws(
			() => create({ variables: [{ name: 'shade_00', base: '#fff' }] }),
			'variables entry "shade_00" is a fuz_css variable: set it in theme, or pass a callback to redefine it'
		);
	});

	test('a callback returning something other than an array fails creation', () => {
		for (const result of [null, {}, 'nope']) {
			assert.throws(
				() => create({ variables: () => result as never }),
				/The variables callback must return an array of variables, got /
			);
		}
	});

	test('a callback mutating its argument leaves the defaults intact', async () => {
		create({
			variables: (defaults) => {
				defaults.length = 0;
				return defaults;
			}
		});
		const { css, errors } = await render_source('<button>b</button>', { on_error: 'throw' });

		assert.deepEqual(errors, []);
		assert.include(css, '--shade_00:');
	});
});

describe('include and exclude options', () => {
	const SOURCE = '<a href="/">link</a><p class="p_lg">text</p>';
	const OPTIONS = {
		additional_classes: ['p_md'],
		exclude_classes: ['p_lg'],
		additional_elements: ['button'],
		exclude_elements: ['p'],
		additional_variables: ['palette_d_50'],
		exclude_variables: ['link_color']
	} as const;

	test('an array and a set render the same', async () => {
		const { css: expected } = await render_source(SOURCE, OPTIONS);
		assert_css_contains(expected, 'button');
		assert.include(expected, '.p_md');
		assert.notInclude(expected, '.p_lg');
		assert.include(expected, '--palette_d_50:');
		// excluded, and nothing else in the base styles declares it
		assert.notInclude(expected, '--link_color:');

		const sets = Object.fromEntries(
			Object.entries(OPTIONS).map(([option, names]) => [option, new Set<string>(names)])
		);
		assert.strictEqual((await render_source(SOURCE, sets)).css, expected);
	});

	test('the wrong shape fails creation', () => {
		// a lone string would otherwise read as a list of its letters
		for (const [value, got] of [
			['table', "the string 'table'"],
			[null, 'null'],
			[{}, 'object'],
			[5, 'number'],
			[['a', 5], 'an entry of type number']
		] as const) {
			for (const option of Object.keys(OPTIONS)) {
				const all = option === 'additional_elements' || option === 'additional_variables';
				assert.throws(
					() =>
						create_css_generator({ [option]: value as never }, { error: () => {}, warn: () => {} }),
					`The ${option} option must be ${all ? "'all' or " : ''}a list of strings, got ${got}`
				);
			}
		}
		assert.throws(
			() =>
				create_css_generator(
					{ exclude_elements: 'all' as never },
					{ error: () => {}, warn: () => {} }
				),
			"The exclude_elements option must be a list of strings, got the string 'all'"
		);
	});

	test('with variables: null, an excluded variable is defined elsewhere, not dangling', async () => {
		// the button rules read these, which the app's own theme defines
		const { errors, warnings } = await render_source('<button>b</button>', {
			variables: null,
			exclude_variables: ['border_color', 'control_radius']
		});

		assert.notInclude(errors.join('\n'), '--border_color');
		assert.deepEqual(
			warnings.filter((w) => w.includes('[variable_excluded_referenced]')),
			[]
		);
	});
});

describe('the diagnostics options', () => {
	test('any other value fails creation', () => {
		// it would otherwise drop the level's diagnostics
		for (const [option, value, expected] of [
			['on_error', 'warn', "'log' or 'throw', got the string 'warn'"],
			['on_error', 'ignore', "'log' or 'throw', got the string 'ignore'"],
			['on_error', null, "'log' or 'throw', got null"],
			['on_warning', 'warn', "'log', 'throw', or 'ignore', got the string 'warn'"],
			['on_warning', null, "'log', 'throw', or 'ignore', got null"],
			['on_warning', false, "'log', 'throw', or 'ignore', got boolean"]
		] as const) {
			assert.throws(
				() =>
					create_css_generator({ [option]: value as never }, { error: () => {}, warn: () => {} }),
				`The ${option} option must be ${expected}`
			);
		}
	});

	test('every documented value is accepted, and undefined is the default', () => {
		const sink = { error: () => {}, warn: () => {} };
		for (const on_error of ['log', 'throw', undefined] as const) {
			create_css_generator({ on_error }, sink);
		}
		for (const on_warning of ['log', 'throw', 'ignore', undefined] as const) {
			create_css_generator({ on_warning }, sink);
		}
	});
});

describe('a baked theme', () => {
	test('the wrong type fails creation', () => {
		for (const [theme, got] of [
			[5, 'number'],
			[false, 'boolean'],
			['phosphor', 'string'],
			[[], 'an array']
		] as const) {
			assert.throws(
				() => create_css_generator({ theme: theme as never }, { error: () => {}, warn: () => {} }),
				`The theme option must be a theme object or null, got ${got}`
			);
		}
	});

	// the baked sublayer's block, which only the utility classes follow
	const to_overlay = (css: string): string => {
		const start = css.indexOf('@layer fuz.theme.baked');
		assert.isAbove(start, -1);
		const end = css.indexOf('/* Utility Classes */', start);
		return end === -1 ? css.slice(start) : css.slice(start, end);
	};

	test('a theme that moves hues and lightness bakes without a gamut warning', async () => {
		const { css, warnings } = await render_source('<div></div>', {
			theme: {
				name: 'moved',
				variables: [
					{ name: 'hue_i', base: '199' },
					{ name: 'palette_lightness_curve', base: '1', dark: '0.76' }
				]
			},
			additional_variables: 'all'
		});
		// the clamp is in the defaults' own CSS, so the baked sublayer carries
		// only what the theme authored
		const baked = to_overlay(css);
		assert_css_contains(baked, '--hue_i: 199;');
		assert.notInclude(baked, '--_palette_chroma_');
		assert.deepEqual(warnings, []);
	});

	const DUAL_THEME: Theme = {
		name: 'dual',
		variables: [{ name: 'border_color', base: '#767676', dark: '#888888' }]
	};
	const DARK_THEME: Theme = {
		name: 'stanced',
		scheme: 'dark',
		variables: [{ name: 'border_color', base: '#888888' }]
	};
	const PLAIN = '<div></div>';

	test.each<
		[label: string, source: string, options: CssGeneratorBaseOptions, schemes: Array<ColorScheme>]
	>([
		['neither class', PLAIN, {}, []],
		['dark detected', '<div class="dark"></div>', {}, ['dark']],
		['light detected', '<div class="light"></div>', {}, ['light']],
		['both detected', '<div class="dark"><i class="light"></i></div>', {}, ['dark', 'light']],
		['a hint', '<!-- @fuz-classes dark -->\n<div></div>', {}, ['dark']],
		['additional_classes', PLAIN, { additional_classes: ['light'] }, ['light']],
		['exclude_classes', '<div class="dark"></div>', { exclude_classes: ['dark'] }, []],
		['every element', PLAIN, { additional_elements: 'all' }, ['dark', 'light']]
	])(
		'the overlay renders on the sections the defaults do: %s',
		async (_label, source, options, schemes) => {
			const to_sections = (css: string): Array<string> =>
				[...new Set([...css.matchAll(/\.(dark|light):not\(:root\)/g)].map((m) => m[1]!))].sort();
			// the sections the defaults declare in a build that bakes no theme,
			// read from the variables alone, since `style.css`'s own section rule
			// names both classes
			const with_borders = { ...options, additional_variables: ['border_color', 'shade_00'] };
			const unbaked = await render_source(source, with_borders);
			const defaults = unbaked.css.slice(0, unbaked.css.indexOf('/* Base Styles */'));
			assert.deepEqual(to_sections(defaults), schemes);
			for (const theme of [DUAL_THEME, DARK_THEME]) {
				const { css } = await render_source(source, { ...with_borders, theme });
				const overlay = to_overlay(css);
				assert.deepEqual(to_sections(overlay), schemes, theme.name);
				assert_css_contains(overlay, '--border_color: #888888;');
				const scope = [':root', ...schemes.map((scheme) => `.${scheme}:not(:root)`)].join(', ');
				const first = theme.scheme ? 'color-scheme: dark;' : '--border_color: #767676;';
				assert.include(overlay, `{\n${scope} {\n\t${first}`, theme.name);
				if (!theme.scheme) {
					const dark = `:root.dark${schemes.includes('dark') ? ', .dark:not(:root)' : ''} {`;
					assert.include(overlay, dark);
				}
			}
		}
	);

	test("a theme's failed gates warn once, however many renders", async () => {
		const warnings: Array<string> = [];
		const generator = create_css_generator(
			{ theme: { name: 'vivid', variables: [{ name: 'chroma_scale', base: '2' }] } },
			{ error: () => {}, warn: (m) => warnings.push(m) }
		);
		await generator.ensure_ready();
		for (let i = 0; i < 3; i++) {
			generator.render({ css_classes: generator.create_css_classes(), detected_css_variables: [] });
		}
		assert.strictEqual(warnings.filter((w) => w.includes('fails accessibility gates')).length, 1);
	});
});

describe('the bake against the configured variables', () => {
	// a ground dark enough to fail text contrast, in the light scheme
	const retune_ground = (defaults: Array<StyleVariable>): Array<StyleVariable> =>
		defaults.map((v) => (v.name === 'shade_lightness_00' ? { ...v, base: '0.3', dark: '0.2' } : v));

	const diagnostics_of = async (options: CssGeneratorBaseOptions) => {
		const { errors, warnings } = await render_source('<div></div>', options);
		return { errors, warnings };
	};

	test('a theme may set a variable the build configures', async () => {
		const { errors } = await diagnostics_of({
			variables: [{ name: 'my_brand', base: '#f60' }],
			theme: { name: 'brand', variables: [{ name: 'my_brand', base: '#f80' }] },
			on_error: 'throw'
		});
		assert.deepEqual(errors, []);
	});

	test("a theme's misspelled variable names the near one", async () => {
		const { errors } = await diagnostics_of({
			theme: { name: 't', variables: [{ name: 'shade_lightnes_00', base: '0.9' }] }
		});
		assert.lengthOf(errors, 1);
		assert.include(
			errors[0],
			'Baked theme "t": unknown variable "shade_lightnes_00" - did you mean "shade_lightness_00"?'
		);
	});

	test('a variables callback with no theme is gated', async () => {
		let thrown: unknown = null;
		const generator = create_css_generator(
			{ variables: retune_ground, on_warning: 'throw' },
			{ error: () => {}, warn: () => {} }
		);
		await generator.ensure_ready();
		try {
			generator.render({ css_classes: generator.create_css_classes(), detected_css_variables: [] });
		} catch (error) {
			thrown = error;
		}
		assert(thrown instanceof CssGenerationError, 'expected the gate warnings to throw');
		const diagnostics = thrown.diagnostics;
		const failed = diagnostics.find((d) => d.code === 'theme_gate_failed');
		assert(failed?.phase === 'generation', 'expected a theme_gate_failed warning');
		assert.strictEqual(failed.identifier, 'variables');
		assert.strictEqual(failed.level, 'warning');
		assert.match(failed.message, /^Configured variables fail accessibility gates: contrast light /);
		assert.strictEqual(
			failed.suggestion,
			`Run compile_theme with these variables and read the gates it returns, then retune them, or accept a failure by listing it in theme_waivers without the numbers in parentheses, as '${
				/: (contrast light .+?) \(/.exec(failed.message)![1]
			}'.`
		);
		// a retune through variables isn't linted
		assert.isUndefined(diagnostics.find((d) => d.code === 'theme_lint'));
	});

	test("a variables callback's unreadable gate input is reported as unchecked", async () => {
		const { warnings } = await diagnostics_of({
			variables: (defaults) =>
				defaults.map((v) =>
					v.name === 'text_color' ? { ...v, base: 'color-mix(in oklch, black, white)' } : v
				)
		});
		const unchecked = warnings.filter((w) => w.includes('[theme_gate_unchecked]'));
		assert.lengthOf(unchecked, 1);
		assert.include(
			unchecked[0],
			"[theme_gate_unchecked] variables: Configured variables have gate inputs the checker can't evaluate: text_color: "
		);
	});

	test("an array of the app's own variables no role points at reports nothing", async () => {
		const { errors, warnings } = await diagnostics_of({
			variables: [{ name: 'my_brand', base: '#000' }]
		});
		assert.deepEqual(errors, []);
		assert.deepEqual(warnings, []);
	});

	test('a build with a theme reports the theme gates alone', async () => {
		const { warnings } = await diagnostics_of({
			variables: retune_ground,
			theme: { name: 'plain', variables: [] }
		});
		const gate_warnings = warnings.filter((w) => w.includes('[theme_gate_failed]'));
		assert.lengthOf(gate_warnings, 1);
		assert.include(
			gate_warnings[0],
			'[theme_gate_failed] plain: Baked theme "plain" fails accessibility gates: '
		);
		assert.include(
			gate_warnings[0],
			"Run compile_theme on the theme and read the gates it returns, then retune its knobs, or accept a failure by listing it in theme_waivers without the numbers in parentheses, as 'contrast light "
		);
	});
});

describe('theme_waivers', () => {
	// a border under its gate in light, and an accent on the positive hue
	const BORDER_WAIVER = 'contrast light border_color vs shade_00';
	const PINS: Array<StyleVariable> = [
		{ name: 'hue_accent', base: 'var(--hue_b)' },
		{ name: 'border_color', base: '#e4dfce', dark: 'var(--shade_30)' }
	];
	const BRAND: Theme = { name: 'brand', variables: PINS };
	const WAIVERS = [BORDER_WAIVER, 'accent_on_status_hue'];

	const warnings_of = async (options: CssGeneratorBaseOptions): Promise<Array<string>> => {
		const { errors, warnings } = await render_source('<div></div>', options);
		assert.deepEqual(errors, []);
		return warnings;
	};

	test('waiving what a theme gives up leaves nothing to report', async () => {
		const unwaived = await warnings_of({ theme: BRAND });
		assert.lengthOf(unwaived, 2);
		assert.include(
			unwaived[0],
			"(To accept every warning of this kind, list 'accent_on_status_hue' in theme_waivers.)"
		);
		assert.include(unwaived[1], `without the numbers in parentheses, as '${BORDER_WAIVER}'.)`);
		assert.deepEqual(
			await warnings_of({ theme: BRAND, theme_waivers: WAIVERS, on_warning: 'throw' }),
			[]
		);
	});

	test('a new failure reports alone', async () => {
		const warnings = await warnings_of({
			theme: {
				...BRAND,
				variables: [...PINS, { name: 'text_color_disabled', base: 'var(--shade_10)' }]
			},
			theme_waivers: WAIVERS
		});
		assert.lengthOf(warnings, 1);
		assert.include(warnings[0], '[theme_gate_failed]');
		assert.include(warnings[0], 'text_color_disabled');
		assert.notInclude(warnings[0], 'border_color');
	});

	test('a waiver matches the whole name, and an unmatched one is reported once', async () => {
		const warnings: Array<string> = [];
		const generator = create_css_generator(
			{
				theme: { name: 'quiet', variables: [] },
				theme_waivers: ['contrast light border_color', 'accent_on_status_hue']
			},
			{ error: () => {}, warn: (m) => warnings.push(m) }
		);
		await generator.ensure_ready();
		for (let i = 0; i < 3; i++) {
			generator.render({ css_classes: generator.create_css_classes(), detected_css_variables: [] });
		}
		assert.deepEqual(warnings, [
			"  - [theme_waiver_unused] quiet: Baked theme \"quiet\" has theme_waivers that match nothing: 'contrast light border_color'; 'accent_on_status_hue' (Remove a waiver whose failure is fixed. To correct one, copy a gate failure exactly as theme_gate_failed prints it, without the numbers in parentheses, or use the code a theme_lint warning's suggestion names.)"
		]);
		const partial = await warnings_of({
			theme: BRAND,
			theme_waivers: ['contrast light border_color', 'accent_on_status_hue']
		});
		assert.lengthOf(partial, 2);
		assert.include(partial[0], `${BORDER_WAIVER} (`);
		assert.include(partial[1], "match nothing: 'contrast light border_color' (");
	});

	test("a lint error and an unchecked input can't be waived", async () => {
		const { errors, warnings } = await render_source('<div></div>', {
			theme: {
				name: 't',
				variables: [
					{ name: 'nope', base: '1' },
					{ name: 'hue_j', base: 'var(--x)' }
				]
			},
			theme_waivers: ['variable_unknown', 'hue_j: var(--x)']
		});
		assert.lengthOf(errors, 1);
		assert.include(errors[0], '[theme_lint]');
		assert.notInclude(errors[0], 'theme_waivers');
		assert.lengthOf(warnings, 3);
		assert.include(warnings[0], "'value_reference_unknown' in theme_waivers");
		assert.include(warnings[1], '[theme_gate_unchecked]');
		assert.include(warnings[2], "match nothing: 'variable_unknown'; 'hue_j: var(--x)' (");
	});

	test('a variable that a generated class declares is not a misspelling', async () => {
		const class_definitions = {
			x: { declaration: '--space_mdd: 1px; padding: var(--space_mdd);' },
			y: { declaration: 'margin: var(--space_mdd);' },
			z: { ruleset: '.z { --space_smm: 1px; } .z > * { padding: var(--space_smm); }' },
			w: { declaration: '/* ; --space_mdd: 1px; */ padding: var(--space_mdd);' }
		};
		const codes = async (classes: string): Promise<Array<string>> => {
			const { errors, warnings } = await render_source(`<div class="${classes}"></div>`, {
				class_definitions
			});
			assert.deepEqual(errors, []);
			return warnings.map((w) => /\[(\w+)\]/.exec(w)![1]!);
		};
		assert.deepEqual(await codes('x y z'), []);
		assert.deepEqual(await codes('--space_mdd:2px y'), []);
		assert.deepEqual(await codes('y'), ['variable_misspelled']);
		assert.deepEqual(await codes('w'), ['variable_misspelled']); // only in a comment
	});

	describe('a theme that references a variable fuz_css lacks', () => {
		const reported = async (
			base: string,
			options: CssGeneratorBaseOptions = {}
		): Promise<Array<string>> => {
			const { errors, warnings } = await render_source('<div class="p_md"></div>', {
				theme: { name: 't', variables: [{ name: 'space_md', base }] },
				...options
			});
			assert.deepEqual(errors, []);
			return warnings.map((w) => /\[(\w+)\]/.exec(w)![1]!);
		};

		test('one that base_css declares draws no warning, whether or not its rule ships', async () => {
			for (const selector of [':root', '.unused']) {
				const base_css = `${selector} { --app_gap: 2rem; }`;
				assert.deepEqual(await reported('var(--app_gap)', { base_css }), []);
			}
			assert.deepEqual(await reported('var(--app_gap)'), ['theme_lint']);
		});

		test('waiving the lint leaves the report of a misspelled one', async () => {
			assert.deepEqual(await reported('var(--space_mdd)'), ['theme_lint', 'variable_misspelled']);
			assert.deepEqual(
				await reported('var(--space_mdd)', { theme_waivers: ['value_reference_unknown'] }),
				['variable_misspelled']
			);
		});
	});

	test("a theme that isn't checked whole reports no unused waivers", async () => {
		for (const theme of [
			{ name: 't', variables: 'nope' as never },
			{ name: 't', variables: [{ name: 'hue_accent', base: 'var(--hue_b)', extra: 1 } as never] },
			{ name: 't', variables: [{ name: 'border_color', base: '#eee;} x{' }] }
		] satisfies Array<Theme>) {
			const { errors, warnings } = await render_source('<div></div>', {
				theme,
				theme_waivers: WAIVERS
			});
			assert.isAbove(errors.length, 0);
			assert.deepEqual(warnings, []);
		}
	});

	test('configured variables with no theme take gate waivers alone', async () => {
		const variables = (defaults: Array<StyleVariable>): Array<StyleVariable> =>
			defaults.map((v) => PINS.find((p) => p.name === v.name) ?? v);
		assert.deepEqual(await warnings_of({ variables, theme_waivers: [BORDER_WAIVER] }), []);
		const warnings = await warnings_of({ variables, theme_waivers: WAIVERS });
		assert.lengthOf(warnings, 1);
		assert.include(
			warnings[0],
			"[theme_waiver_unused] variables: Configured variables have theme_waivers that match nothing: 'accent_on_status_hue' ("
		);
	});

	test('a waived failure past the printed ones leaves the list', async () => {
		const theme: Theme = { name: 'vivid', variables: [{ name: 'chroma_scale', base: '2' }] };
		const { failures } = gate_theme(theme);
		const all = failures.map((e) => `${e.gate} ${e.scheme} ${e.subject}`);
		assert.isAbove(all.length, 8);
		assert.deepEqual(await warnings_of({ theme, theme_waivers: all }), []);
	});

	test('the wrong shape fails creation', () => {
		for (const [value, got] of [
			['accent_on_status_hue', 'string'],
			[null, 'null'],
			[{}, 'object'],
			[[1], 'an entry of type number']
		] as const) {
			assert.throws(
				() =>
					create_css_generator(
						{ theme: BRAND, theme_waivers: value as never },
						{ error: () => {}, warn: () => {} }
					),
				`The theme_waivers option must be an array of strings, got ${got}`
			);
		}
	});
});

describe('the on_error default', () => {
	afterEach(() => {
		vi.unstubAllEnvs();
		vi.resetModules();
	});

	/** Renders a typo'd hint through a generator imported with `CI` set to `value`. */
	const render_typo_with_ci = async (value: string): Promise<Array<string>> => {
		vi.stubEnv('CI', value);
		vi.resetModules();
		const { create_css_generator: create } = await import('#lib/css_generator.ts');
		const errors: Array<string> = [];
		const generator = create({ imported: 'all' }, { error: (m) => errors.push(m), warn: () => {} });
		await generator.ensure_ready();
		const css_classes = generator.create_css_classes();
		css_classes.add(
			'App.svelte',
			extract_from_svelte('<!-- @fuz-classes palete_a -->', 'App.svelte')
		);
		generator.render({ css_classes, detected_css_variables: [] });
		return errors;
	};

	test('logs when CI=false', async () => {
		const errors = await render_typo_with_ci('false');

		assert.lengthOf(errors, 1);
	});

	test('throws in CI', async () => {
		let thrown: unknown = null;
		try {
			await render_typo_with_ci('1');
		} catch (error) {
			thrown = error;
		}
		assert.isNotNull(thrown);
		assert.include(String(thrown), 'palete_a');
	});
});
