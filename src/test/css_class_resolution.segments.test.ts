import { test, describe, assert } from 'vitest';

import { generate_classes_css } from '#lib/css_class_generation.ts';
import { css_class_definitions } from '#lib/css_class_definitions.ts';
import { css_class_interpreters } from '#lib/css_class_interpreters.ts';

const generate = (class_name: string, explicit: boolean) =>
	generate_classes_css({
		class_names: [class_name],
		class_definitions: css_class_definitions,
		interpreters: css_class_interpreters,
		css_properties: null,
		explicit_classes: explicit ? new Set([class_name]) : null
	});

describe('a class name with an empty segment', () => {
	test.each(['hover::color:red', 'hover::p_md', 'color::red', 'md::hover:p_md'])(
		'%s generates nothing and says so',
		(class_name) => {
			for (const explicit of [true, false]) {
				const { css, diagnostics } = generate(class_name, explicit);
				assert.strictEqual(css, '');
				assert.deepEqual(
					diagnostics.map((d) => [d.code, d.level]),
					[['class_literal_syntax', explicit ? 'error' : 'warning']]
				);
			}
		}
	);

	test('an interpreter can claim one, and is offered the name without its modifiers', () => {
		const offered: Array<string> = [];
		const { css, diagnostics } = generate_classes_css({
			class_names: ['hover:icon::x', 'hover:'],
			class_definitions: css_class_definitions,
			interpreters: [
				{
					pattern: /^(?:icon::(\w+))?$/,
					interpret: (matched) => {
						offered.push(matched[0]);
						return { ok: true, definition: { declaration: `--icon: ${matched[1]};` } };
					}
				},
				...css_class_interpreters
			],
			css_properties: null
		});
		assert.deepEqual(offered, ['icon::x']);
		assert.include(css, ':hover { --icon: x; }');
		assert.deepEqual(diagnostics, []);
	});

	test('colons inside a string or parentheses are not segments', () => {
		assert.include(generate('before:content:"::"', true).css, 'content: "::"');
		assert.deepEqual(generate('before:content:"::"', true).diagnostics, []);
	});

	test('one at either end resolves to nothing, as no class starts or ends with a colon', () => {
		for (const class_name of [':p_md', 'p_md:', 'hover:']) {
			assert.strictEqual(generate(class_name, true).css, '', class_name);
			assert.deepEqual(
				generate(class_name, true).diagnostics.map((d) => d.code),
				['class_unresolved'],
				class_name
			);
		}
	});
});
