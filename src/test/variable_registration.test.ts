import { describe, test, assert } from 'vitest';

import { render_variable_registrations } from '#lib/variable_registration.ts';
import { create_css_generator } from '#lib/css_generator.ts';
import type { CssGeneratorBaseOptions } from '#lib/css_plugin_options.ts';
import { default_variables } from '#lib/variables.ts';
import { parse_css_number } from '#lib/theme_resolver.ts';

const REGISTRATION_MATCHER =
	/^@property --(\S+) \{ syntax: '<number>'; inherits: true; initial-value: (\S+); \}$/;

const private_names = default_variables.map((v) => v.name).filter((n) => n.startsWith('_'));

describe('render_variable_registrations', () => {
	test('registers every private default variable as an inheriting number', () => {
		const lines = render_variable_registrations(default_variables.map((v) => v.name)).split('\n');
		const names: Array<string> = [];
		for (const line of lines) {
			const match = REGISTRATION_MATCHER.exec(line);
			assert(match, `unexpected rule: ${line}`);
			names.push(match[1]!);
			assert.notStrictEqual(parse_css_number(match[2]!), null, line);
		}
		assert.deepEqual(names, private_names);
	});

	test('takes the light default as the initial value', () => {
		assert.strictEqual(
			render_variable_registrations(['_chroma_shape_50', '_contrast']),
			`@property --_chroma_shape_50 { syntax: '<number>'; inherits: true; initial-value: 1; }\n` +
				`@property --_contrast { syntax: '<number>'; inherits: true; initial-value: 0; }`
		);
	});

	test.each([
		['public names', ['hue_a', 'palette_a_50', 'space_md']],
		['private names the ramps do not define', ['_mine', '_palette_lightness_55']],
		['nothing', []]
	])('skips %s', (_label, names) => {
		assert.strictEqual(render_variable_registrations(names), '');
	});
});

describe('registrations in bundled CSS', () => {
	const render = async (
		options: CssGeneratorBaseOptions,
		detected_css_variables: Array<string> = []
	): Promise<string> => {
		const generator = create_css_generator(options, { error: () => {}, warn: () => {} });
		await generator.ensure_ready();
		return generator.render({
			css_classes: generator.create_css_classes(),
			detected_css_variables
		});
	};

	test('register exactly the private variables that ship, outside every layer', async () => {
		const css = await render({}, ['palette_d_60']);
		const registered = [...css.matchAll(/^@property --(\S+)/gm)].map((m) => m[1]!);
		const declared = private_names.filter((n) => css.includes(`\t--${n}: `));
		assert.include(registered, '_palette_lightness_60');
		assert.deepEqual(registered, declared.sort());
		assert.isBelow(css.lastIndexOf('@property'), css.indexOf('@layer fuz.base {'));
	});

	test('are left out with the theme', async () => {
		assert.notInclude(await render({ base_css: null, variables: null }), '@property');
	});
});
