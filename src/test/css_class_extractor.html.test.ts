import { test, describe, assert } from 'vitest';

import {
	extract_css_classes_with_locations,
	extract_from_html,
	extract_from_svelte
} from '#lib/css_class_extractor.ts';

import {
	assert_class_at_line,
	assert_diagnostic,
	assert_diagnostic_count,
	assert_elements,
	assert_explicit_classes,
	assert_explicit_variables,
	assert_no_classes,
	assert_no_diagnostics,
	class_names_equal
} from './css_class_extractor_test_helpers.ts';
import { loc } from './test_helpers.ts';

const html_document = (head: string, body = ''): string =>
	`<!doctype html>\n<html>\n<head>\n${head}\n</head>\n<body>\n${body}\n</body>\n</html>\n`;

describe('inline scripts in HTML documents', () => {
	test('reads classic and module scripts, in the head and the body', () => {
		const source = html_document(
			`<script>const head_class = 'p_xs';</script>`,
			`<p class="p_md"></p>
<div><script type="module">
	import { x } from './x.js';
	const module_class = 'p_lg';
	el.className = clsx('row', { box: x });
</script></div>`
		);
		const result = extract_css_classes_with_locations(source, { filename: 'page.html' });
		class_names_equal(result, ['p_md', 'p_xs', 'p_lg', 'row', 'box']);
		assert_no_diagnostics(result);
	});

	test('reads a variable a class attribute uses, whichever script declares it', () => {
		const source = html_document(
			`<script>const first = 'p_md';</script>`,
			`<p class={first}></p><p class={second}></p><script>const second = 'p_lg';</script>`
		);
		class_names_equal(extract_from_html(source), ['p_md', 'p_lg']);
	});

	test('reads hints in script comments', () => {
		const result = extract_from_html(
			html_document(`<script>
	// @fuz-classes p_md p_lg
	/* @fuz-elements dialog */
	// @fuz-variables shade_40
</script>`)
		);
		assert_explicit_classes(result, ['p_md', 'p_lg']);
		assert_explicit_variables(result, ['shade_40']);
		assert_elements(result, ['dialog', 'script']);
	});

	test("locations are the file's, on and after a script's first line", () => {
		const source = html_document(`	<script>const a_class = 'p_md'; // @fuz-classes: p_lg
		const b_class = 'p_xl';
	</script>`);
		for (const s of [source, '\ufeff' + source]) {
			const result = extract_from_html(s, 'page.html');
			assert.deepEqual(result.classes?.get('p_md'), [loc('page.html', 4, 26)]);
			assert.deepEqual(result.classes?.get('p_lg'), [loc('page.html', 4, 34)]);
			assert.deepEqual(result.classes?.get('p_xl'), [loc('page.html', 5, 19)]);
			assert.deepEqual(result.diagnostics?.[0]?.location, loc('page.html', 4, 34));
		}
	});

	test('a script that fails to parse is reported and costs only itself', () => {
		const source = html_document(
			`<script>const a_class = 'p_xs';</script>
	<script>
		const broken_class = 'p_sm' 'p_sm';
	</script>`,
			`<p class="p_md"></p><script>const b_class = 'p_lg';</script>`
		);
		const result = extract_from_html(source, 'page.html');
		class_names_equal(result, ['p_md', 'p_xs', 'p_lg']);
		assert_diagnostic_count(result, 1);
		// the parser's own position in the message is the file's too
		assert_diagnostic(result, 'warning', 'Failed to parse inline script: Unexpected token (6:30)');
		const diagnostic = result.diagnostics![0]!;
		assert.strictEqual(diagnostic.code, 'file_parse_failed');
		assert.deepEqual(diagnostic.location, loc('page.html', 5, 2));
	});

	test('a page that fails to parse is reported as an HTML file', () => {
		// Svelte's parser takes one top-level script
		const result = extract_from_html(`<script>1;</script><script>2;</script>`, 'page.html');
		assert_no_classes(result);
		assert_diagnostic(result, 'warning', 'Failed to parse HTML file: ', 'page.html');
	});

	test('a classic script is parsed as one, not as a module', () => {
		const source = (type: string): string =>
			html_document(`<script${type}>var await_class = 'p_md'; var await = 1;</script>`);
		class_names_equal(extract_from_html(source('')), ['p_md']);
		assert_diagnostic(extract_from_html(source(' type="module"')), 'warning', 'inline script');
	});

	describe('script types', () => {
		const js_attributes = [
			'',
			'type',
			'type=""',
			'type=module',
			'type="MODULE"',
			'type="text/javascript"',
			'type=" Text/JavaScript "',
			'type="application/javascript"',
			'type="text/ecmascript"',
			'language="JavaScript"',
			'defer nonce="abc"'
		];
		test.each(js_attributes)('reads <script %s>', (attributes) => {
			const source = html_document(`<script ${attributes}>const a_class = 'p_md';</script>`);
			class_names_equal(extract_from_html(source), ['p_md']);
		});

		const skipped_attributes = [
			'type="application/json"',
			'type="application/ld+json"',
			'type="importmap"',
			// the spec strips whitespace for the JavaScript MIME types alone
			'type=" module "',
			'type="speculationrules"',
			'type="text/template"',
			'type="text/x-handlebars-template"',
			'type="text/typescript"',
			'type="text/javascript; charset=utf-8"',
			'type={kind}',
			'language="vbscript"',
			'src="/main.js"'
		];
		test.each(skipped_attributes)('skips <script %s>', (attributes) => {
			// parses as JavaScript, so only the type keeps it out
			const source = html_document(`<script ${attributes}>[{"class": "p_md"}]</script>`);
			const result = extract_from_html(source);
			assert_no_classes(result);
			assert_no_diagnostics(result);
		});

		test('a skipped script that is not JavaScript is not reported', () => {
			const source = html_document(
				`<script type="application/json">{"class": "p_md"}</script>
<script type="text/template"><p class="p_lg">{{x}}</p></script>
<script src="/main.js"></script>`
			);
			const result = extract_from_html(source);
			assert_no_classes(result);
			assert_no_diagnostics(result);
		});
	});

	describe('fragments', () => {
		test('reads a top-level script beside a nested one', () => {
			const source = `<script>const a_class = 'p_md';</script>
<div><script>const b_class = 'p_lg';</script></div>`;
			const result = extract_from_html(source);
			class_names_equal(result, ['p_md', 'p_lg']);
			assert_class_at_line(result, 'p_lg', 2);
		});

		test('skips a top-level script of another type', () => {
			assert_no_classes(
				extract_from_html(`<script type="application/json">[{"class": "p_md"}]</script><p></p>`)
			);
		});
	});

	test('tag and attribute names are read in any case', () => {
		const source = '<BUTTON CLASS="p_md">a</BUTTON><Section><iNPUT Class="p_lg"></Section>';
		const result = extract_from_html(source);
		class_names_equal(result, ['p_md', 'p_lg']);
		assert_elements(result, ['button', 'section', 'input'], ['BUTTON', 'Section']);
		// a capitalized tag in Svelte is a component, and `CLASS` is a prop of its own
		const component = extract_from_svelte('<BUTTON CLASS="p_md">a</BUTTON>');
		assert.isNull(component.elements);
		assert_no_classes(component);
	});

	test("a component's nested scripts are left alone", () => {
		const source = `<script>const a_class = 'p_md';</script>
<svelte:head><script>const b_class = 'p_lg'; // @fuz-classes p_xl</script></svelte:head>
<div><script>const broken = ;</script></div>`;
		for (const result of [
			extract_from_svelte(source),
			extract_css_classes_with_locations(source, { filename: 'Foo.svelte' })
		]) {
			class_names_equal(result, ['p_md']);
			assert_no_diagnostics(result);
		}
	});
});
