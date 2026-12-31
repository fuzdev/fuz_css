import { defineConfig } from 'vite';
import solid from 'vite-plugin-solid';
import { vite_plugin_fuz_css } from '@fuzdev/fuz_css/vite_plugin_fuz_css.ts';

export default defineConfig({
	plugins: [
		// fuz_css must be listed before solid, which also sets enforce: 'pre' and compiles the JSX away
		vite_plugin_fuz_css(),
		solid()
	]
});
