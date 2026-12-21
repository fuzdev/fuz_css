/**
 * Tests for the shared plugin options interface.
 *
 * Verifies that the shared options compose into the Vite plugin's options.
 *
 * @module
 */

import { test, assert, describe } from 'vitest';

import type {
	CssGeneratorBaseOptions,
	CssExtractionOptions,
	CssClassOptions,
	CssOutputOptions,
	CssDiagnosticsOptions,
	CssCacheOptions
} from '#lib/css_plugin_options.ts';
import type { VitePluginFuzCssOptions } from '#lib/vite_plugin_fuz_css.ts';

describe('shared options interface', () => {
	test('CssGeneratorBaseOptions includes all expected interfaces', () => {
		// Type-level test: if this compiles, the interface composition is correct
		const base_options: CssGeneratorBaseOptions = {
			// CssExtractionOptions
			filter_file: () => true,
			acorn_plugins: [],
			// CssClassOptions
			class_definitions: {},
			class_interpreters: [],
			exclude_classes: ['hidden'],
			// CssOutputOptions
			base_css: undefined,
			variables: undefined,
			theme_waivers: [],
			additional_classes: ['p_md'],
			additional_elements: ['dialog'],
			additional_variables: ['hue_a'],
			exclude_elements: ['custom-element'],
			exclude_variables: ['unused_var'],
			// CssDiagnosticsOptions
			on_error: 'log',
			on_warning: 'ignore',
			// CssCacheOptions
			cache_dir: '.cache'
		};

		assert.isDefined(base_options);
	});

	test('VitePluginFuzCssOptions extends CssGeneratorBaseOptions', () => {
		// Type-level test: VitePluginFuzCssOptions should accept all base options
		const vite_options: VitePluginFuzCssOptions = {
			// Base options
			filter_file: () => true,
			base_css: undefined,
			variables: undefined,
			on_error: 'throw',
			additional_elements: ['custom-element']
		};

		assert.isDefined(vite_options);
		assert.strictEqual(vite_options.on_error, 'throw');
	});

	test('options interfaces are assignable', () => {
		// Verify sub-interfaces can be used independently
		const extraction: CssExtractionOptions = {
			filter_file: (id) => id.endsWith('.svelte')
		};

		const class_opts: CssClassOptions = {
			class_definitions: (defaults) => defaults,
			class_interpreters: (defaults) => defaults
		};

		const no_class_opts: CssClassOptions = {
			class_definitions: null, // no static classes
			class_interpreters: null // no interpreters
		};

		const output: CssOutputOptions = {
			base_css: null, // disabled
			variables: null // disabled
		};

		const diagnostics: CssDiagnosticsOptions = {
			on_error: 'throw',
			on_warning: 'log'
		};

		const cache: CssCacheOptions = {
			cache_dir: '.custom-cache'
		};

		assert.isDefined(extraction);
		assert.isDefined(class_opts);
		assert.isDefined(no_class_opts);
		assert.isDefined(output);
		assert.isDefined(diagnostics);
		assert.isDefined(cache);
	});

	test('base_css accepts string | callback | null | undefined', () => {
		// Test undefined (default behavior)
		const default_opts: CssOutputOptions = {};
		assert.isUndefined(default_opts.base_css);

		// Test null (disabled)
		const disabled_opts: CssOutputOptions = {
			base_css: null
		};
		assert.isNull(disabled_opts.base_css);

		// Test string (appended to the defaults)
		const custom_opts: CssOutputOptions = {
			base_css: 'button { color: red; }'
		};
		assert.strictEqual(typeof custom_opts.base_css, 'string');

		// Test callback (the whole stylesheet)
		const callback_opts: CssOutputOptions = {
			base_css: () => 'button { color: red; }'
		};
		assert.strictEqual(typeof callback_opts.base_css, 'function');
	});

	test('variables accepts StyleVariable[] | null | undefined | callback', () => {
		// Test undefined (default behavior)
		const default_opts: CssOutputOptions = {};
		assert.isUndefined(default_opts.variables);

		// Test null (disabled)
		const disabled_opts: CssOutputOptions = {
			variables: null
		};
		assert.isNull(disabled_opts.variables);

		// Test array (the app's own variables, added to the defaults)
		const custom_opts: CssOutputOptions = {
			variables: [{ name: 'my_var', base: 'blue', dark: 'lightblue' }]
		};
		assert.isTrue(Array.isArray(custom_opts.variables));

		// Test callback (the whole set)
		const callback_opts: CssOutputOptions = {
			variables: (defaults) => defaults.filter((v) => v.name.startsWith('palette_'))
		};
		assert.strictEqual(typeof callback_opts.variables, 'function');
	});
});

describe('options default behavior', () => {
	test('all options have sensible defaults in type', () => {
		// Empty object should be valid - all options are optional
		const minimal: CssGeneratorBaseOptions = {};
		assert.isDefined(minimal);
	});
});
