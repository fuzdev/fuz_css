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

		test('utility-only mode still errors, naming the base styles', async () => {
			const { errors } = await render_source(SOURCE, { base_css: null, variables: null });

			assert.lengthOf(errors, 2);
			for (const error of errors) {
				assert.include(error, 'No matching class definition found');
				assert.include(error, 'base_css');
			}
		});

		test('theme-only output still errors, since no base styles ship', async () => {
			const { errors } = await render_source(SOURCE, { base_css: null });

			assert.lengthOf(errors, 2);
		});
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

	test('an intent hint resolves in bundled mode and errors in utility-only mode', async () => {
		const SOURCE = '<!-- @fuz-classes intent_info -->\n<div></div>';
		const bundled = await render_source(SOURCE, { on_error: 'throw' });
		assert.deepEqual(bundled.errors, []);
		assert_css_contains(bundled.css, '--tone_60: var(--info_60)');

		const utility_only = await render_source(SOURCE, { base_css: null, variables: null });
		assert.lengthOf(utility_only.errors, 1);
		assert.include(utility_only.errors[0], 'base_css');
	});
});

describe('class options over the defaults', () => {
	// utility-only, so the output is the utility classes alone
	const UTILITY_ONLY = { base_css: null, variables: null } as const;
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

	/** Wraps a list in a one-shot iterable, which a second iteration finds empty. */
	const one_shot = (items: ReadonlyArray<string>): Iterable<string> =>
		(function* () {
			yield* items;
		})();

	test('a one-shot iterable serves every render', async () => {
		const render_twice = async (options: CssGeneratorBaseOptions): Promise<Array<string>> => {
			const generator = create_css_generator(options, { error: () => {}, warn: () => {} });
			await generator.ensure_ready();
			const css_classes = generator.create_css_classes();
			css_classes.add('App.svelte', extract_from_svelte(SOURCE, 'App.svelte'));
			return [0, 1].map(() => generator.render({ css_classes, detected_css_variables: [] }));
		};
		const [expected] = await render_twice(OPTIONS);
		assert_css_contains(expected!, 'button');
		assert.include(expected!, '.p_md');
		assert.notInclude(expected!, '.p_lg');
		assert.include(expected!, '--palette_d_50:');
		// excluded, and nothing else in the base styles declares it
		assert.notInclude(expected!, '--link_color:');

		const rendered = await render_twice({
			additional_classes: one_shot(OPTIONS.additional_classes),
			exclude_classes: one_shot(OPTIONS.exclude_classes),
			additional_elements: one_shot(OPTIONS.additional_elements),
			exclude_elements: one_shot(OPTIONS.exclude_elements),
			additional_variables: one_shot(OPTIONS.additional_variables),
			exclude_variables: one_shot(OPTIONS.exclude_variables)
		});
		assert.deepEqual(rendered, [expected, expected]);
	});
});

describe('a baked theme', () => {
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
		const baked = css.slice(css.indexOf('@layer fuz.theme.baked'));
		assert_css_contains(baked, '--hue_i: 199;');
		assert.notInclude(baked, '--_palette_chroma_');
		assert.deepEqual(warnings, []);
	});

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
		const generator = create(
			{ base_css: null, variables: null },
			{ error: (m) => errors.push(m), warn: () => {} }
		);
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
