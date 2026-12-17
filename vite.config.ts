import { defineConfig } from 'vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import adapter from '@sveltejs/adapter-static';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { svelte_preprocess_mdz } from '@fuzdev/mdz/svelte_preprocess_mdz.ts';
import { svelte_preprocess_fuz_code } from '@fuzdev/fuz_code/svelte_preprocess_fuz_code.ts';
import { create_csp_directives } from '@fuzdev/fuz_ui/csp.ts';
import { csp_directives_of_fuzdev } from '@fuzdev/fuz_ui/csp_of_fuzdev.ts';
import svelte_docinfo from 'svelte-docinfo/vite.js';
import { vite_plugin_pkg_json } from '@fuzdev/fuz_ui/vite_plugin_pkg_json.ts';

import { vite_plugin_fuz_css } from './src/lib/vite_plugin_fuz_css.ts';
import {
	alpha_variants,
	intensity_variants,
	intent_variants,
	outline_width_variants,
	palette_variants,
	shadow_alpha_variants,
	shadow_semantic_values,
	shadow_size_variants,
	shadow_variant_prefixes
} from './src/lib/variable_data.ts';

// the docs pages construct these class families dynamically from pickers, so
// static extraction can't see them - declared here from the variant lists
// instead of per-page @fuz-classes hint walls
const docs_classes: Array<string> = [
	...alpha_variants.map((v) => `border_color_${v}`),
	...outline_width_variants.map((v) => `outline_width_${v}`),
	...shadow_variant_prefixes.flatMap((p) => shadow_size_variants.map((s) => `${p}${s}`)),
	...shadow_alpha_variants.map((v) => `shadow_alpha_${v}`),
	...shadow_semantic_values.map((v) => `shadow_color_${v}`),
	...palette_variants.flatMap((l) => intensity_variants.map((i) => `shadow_${l}_${i}`)),
	...palette_variants.map((l) => `color_${l}_50`),
	...intent_variants.map((i) => `intent_${i}`)
];

export default defineConfig(({ mode }) => ({
	server: {
		// Vite watches the whole root, an inotify watch per file, and gro's `.gro/` output
		// needn't come out of the user's `max_user_watches` budget
		watch: { ignored: ['**/.gro/**'] }
	},
	plugins: [
		sveltekit({
			preprocess: [svelte_preprocess_mdz(), svelte_preprocess_fuz_code(), vitePreprocess()],
			compilerOptions: { runes: true },
			inspector: true,
			adapter: adapter(),
			paths: { relative: false }, // use root-absolute paths for SSR path comparison: https://svelte.dev/docs/kit/configuration#paths
			csp: { directives: create_csp_directives({ extend: [csp_directives_of_fuzdev] }) },
			version: { name: execSync('git rev-parse HEAD').toString().trim() }
		}),
		svelte_docinfo({
			onDuplicates: 'throw',
			// a fixture for the plugin's dependency-extraction tests, not API
			exclude: (defaults) => [...defaults, '**/example_class_utilities.ts']
		}),
		vite_plugin_fuz_css({
			additional_elements: 'all',
			additional_variables: 'all',
			additional_classes: docs_classes
		}),
		vite_plugin_pkg_json()
	],
	resolve: {
		// fuz_ui imports `@fuzdev/fuz_css/theme.ts` and friends, and the installed peer would give
		// deps the published copy beside the site's `#lib` source - point it at the source so
		// they share one module instance
		alias: [
			{
				find: /^@fuzdev\/fuz_css\//,
				replacement: fileURLToPath(new URL('./src/lib/', import.meta.url))
			}
		],
		// in test mode, use browser conditions so svelte's mount() resolves to the client version
		...(mode === 'test' ? { conditions: ['browser'] } : null)
	}
}));
