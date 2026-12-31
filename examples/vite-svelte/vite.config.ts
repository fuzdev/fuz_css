import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { vite_plugin_fuz_css } from '@fuzdev/fuz_css/vite_plugin_fuz_css.ts';

export default defineConfig({
	plugins: [
		// Either order works. Listed first, fuz_css reads each component as written;
		// listed after svelte, it reads what your preprocessors output
		vite_plugin_fuz_css(),
		svelte()
	]
});
