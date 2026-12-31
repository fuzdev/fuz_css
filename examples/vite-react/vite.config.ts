import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import jsx from 'acorn-jsx';
import { vite_plugin_fuz_css } from '@fuzdev/fuz_css/vite_plugin_fuz_css.ts';

export default defineConfig({
	plugins: [
		// Either order works: the React plugin leaves the JSX in place for fuz_css to read
		react(),
		vite_plugin_fuz_css({
			acorn_plugins: [jsx()]
		})
	]
});
