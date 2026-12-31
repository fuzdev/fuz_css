import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import jsx from 'acorn-jsx';
import { vite_plugin_fuz_css } from '@fuzdev/fuz_css/vite_plugin_fuz_css.ts';

export default defineConfig({
	plugins: [
		// Either order works, unless you set preact's `babel` option, which compiles the JSX:
		// then list fuz_css first
		preact(),
		vite_plugin_fuz_css({
			acorn_plugins: [jsx()]
		})
	]
});
