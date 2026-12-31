<script lang="ts">
	import Code from '@fuzdev/fuz_code/Code.svelte';
	import TomeContent from '@fuzdev/fuz_ui/TomeContent.svelte';
	import TomeSection from '@fuzdev/fuz_ui/TomeSection.svelte';
	import TomeSectionHeader from '@fuzdev/fuz_ui/TomeSectionHeader.svelte';
	import TomeLink from '@fuzdev/fuz_ui/TomeLink.svelte';
	import ModuleLink from '@fuzdev/fuz_ui/ModuleLink.svelte';
	import DeclarationLink from '@fuzdev/fuz_ui/DeclarationLink.svelte';
	import { tome_get_by_slug } from '@fuzdev/fuz_ui/tome.ts';
	import pkg_json from 'virtual:pkg.json';

	import RootFontSize from '#routes/docs/RootFontSize.svelte';

	const LIBRARY_ITEM_NAME = 'setup';

	const tome = tome_get_by_slug(LIBRARY_ITEM_NAME);

	const cdn_url = `https://cdn.jsdelivr.net/npm/@fuzdev/fuz_css@${pkg_json.version}/dist`;
</script>

<TomeContent {tome}>
	<section>
		<p>
			The <ModuleLink module_path="vite_plugin_fuz_css.ts">Vite plugin</ModuleLink> is the
			recommended setup. It generates one stylesheet holding the theme variables, the base styles
			for the elements you use, and the <TomeLink slug="classes">utility classes</TomeLink> you use,
			and it updates with HMR as you edit. It works with SvelteKit, Svelte, React, Preact, Solid,
			and plain HTML/TS/JS. Without a build step, link the package's two plain stylesheets instead.
		</p>
		<Code lang={null} content="npm i -D @fuzdev/fuz_css" />
		<p>
			Working setups for each framework live in the repo's
			<a href="https://github.com/fuzdev/fuz_css/tree/main/examples">examples</a>.
		</p>
	</section>

	<TomeSection>
		<TomeSectionHeader text="SvelteKit" />
		<Code
			lang="ts"
			content={`// vite.config.ts
import {defineConfig} from 'vite';
import {sveltekit} from '@sveltejs/kit/vite';
import {vite_plugin_fuz_css} from '@fuzdev/fuz_css/vite_plugin_fuz_css.ts';

export default defineConfig({
	plugins: [sveltekit(), vite_plugin_fuz_css()],
});`}
		/>
		<p>Import the virtual module once, from the root layout:</p>
		<Code
			lang="ts"
			content={`// src/routes/+layout.svelte
import 'virtual:fuz.css';`}
		/>
		<p>
			A build doesn't extract <code>src/app.html</code>, only dev does, so list the classes used
			only there in <code>additional_classes</code>.
		</p>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="Vite with React, Preact, or Solid" />
		<p>
			JSX needs a parser plugin, which you install yourself:
			<a href="https://github.com/acornjs/acorn-jsx"><code>acorn-jsx</code></a>, passed through the
			<DeclarationLink name="CssExtractionOptions">acorn_plugins</DeclarationLink> option.
		</p>
		<Code lang={null} content="npm i -D @fuzdev/fuz_css acorn-jsx" />
		<Code
			lang="ts"
			content={`// vite.config.ts
import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import jsx from 'acorn-jsx';
import {vite_plugin_fuz_css} from '@fuzdev/fuz_css/vite_plugin_fuz_css.ts';

export default defineConfig({
	plugins: [react(), vite_plugin_fuz_css({acorn_plugins: [jsx()]})],
});`}
		/>
		<p>
			Preact is the same with <code>@preact/preset-vite</code>. List the fuz_css plugin before one
			that compiles the JSX away, or it has none to read: Preact's preset does when you set its
			<code>babel</code> option, and so does <code>solid()</code>:
		</p>
		<Code
			lang="ts"
			content={`plugins: [vite_plugin_fuz_css({acorn_plugins: [jsx()]}), solid()],`}
		/>
		<p>Then import the virtual module in your entry file:</p>
		<Code
			lang="ts"
			content={`// src/main.tsx
import 'virtual:fuz.css';`}
		/>
		<p>
			The extractor reads <code>className</code>, <code>class</code>, and Solid's
			<code>classList</code>, and follows variables used in them - see
			<TomeLink slug="classes" hash="Class-detection">class detection</TomeLink>.
		</p>
		<p>
			The <code>acorn_plugins</code> option accepts any Acorn-compatible plugin, so other syntax
			extensions can be supported the same way.
		</p>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="Vite with Svelte or plain HTML" />
		<p>
			Svelte and plain HTML/TS/JS need no parser plugin. With the Svelte plugin either order works:
			listed first, as here, fuz_css reads each component as written, and listed after it, as with
			<code>sveltekit()</code> above, it reads what your preprocessors output:
		</p>
		<Code
			lang="ts"
			content={`// vite.config.ts
import {defineConfig} from 'vite';
import {svelte} from '@sveltejs/vite-plugin-svelte';
import {vite_plugin_fuz_css} from '@fuzdev/fuz_css/vite_plugin_fuz_css.ts';

export default defineConfig({
	plugins: [vite_plugin_fuz_css(), svelte()],
});`}
		/>
		<Code
			lang="ts"
			content={`// src/main.ts
import 'virtual:fuz.css';`}
		/>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="Without a build step" />
		<p>
			The package ships two plain stylesheets, the base <ModuleLink module_path="style.css" /> and
			<ModuleLink module_path="theme.css" /> with every variable, which work in any page, and
			<a href="https://www.jsdelivr.com/">jsDelivr</a> serves them from npm:
		</p>
		<Code
			lang="html"
			content={`<link rel="stylesheet" href="${cdn_url}/theme.css" />
<link rel="stylesheet" href="${cdn_url}/style.css" />`}
		/>
		<p>
			That's the full semantic styling and every style variable, including the
			<TomeLink slug="classes" hash="Builtin-classes">builtin classes</TomeLink> like
			<code>selected</code> and <code>palette_a</code>. Utility classes need the plugin, since
			they're generated from your source, and so does baking a
			<TomeLink slug="themes">theme</TomeLink> in; without it, write the variables into your own
			CSS. Pin a version in the URL so a release can't change your page.
		</p>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="TypeScript" />
		<p>
			Declare the virtual module once, in a dedicated declaration file like
			<code>src/fuz_css.d.ts</code> (not the <code>app.d.ts</code> SvelteKit creates, which its
			<code>export {'{}'}</code> makes a module):
		</p>
		<Code
			lang="ts"
			content={`// src/fuz_css.d.ts
declare module 'virtual:fuz.css';`}
		/>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="Utility-only mode" />
		<p>
			The <code>virtual:fuz.css</code> import alone is all most projects need. Projects that import
			fuz_css's full stylesheets themselves say so with <code>imported</code>, so neither layer
			ships twice and hints are still checked against them:
		</p>
		<Code
			lang="ts"
			content={`// vite.config.ts
vite_plugin_fuz_css({
	imported: 'all',
}),

// entry file - full package CSS, only used utilities
import '@fuzdev/fuz_css/style.css'; // all base styles
import '@fuzdev/fuz_css/theme.css'; // all variables
import 'virtual:fuz.css';`}
		/>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="Root font size" />
		<RootFontSize />
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="Plugin options" />
		<p>
			The plugin needs Vite 8 or later. It extracts classes from files as Vite processes them,
			including from <code>node_modules</code> dependencies, and in dev it pre-scans your sources
			and the root <code>index.html</code> at startup so the first CSS served covers them. It sets
			<code>enforce: 'pre'</code>, so its place in the list matters only among plugins that do too:
			list it after one whose output it should read, such as a plugin that adds <code>var()</code>
			references to your CSS, and before one that compiles classes away, as Solid's does.
		</p>
		<ul>
			<li>
				<code>acorn_plugins</code> - required for JSX frameworks, e.g. <code>acorn-jsx</code>
			</li>
			<li>
				<code>additional_classes</code> - classes to always include (for dynamic patterns that can't
				be statically extracted)
			</li>
			<li>
				<code>exclude_classes</code> - classes to exclude from output
			</li>
			<li>
				<code>class_definitions</code> - custom class definitions to merge with defaults; can define
				new classes or override existing ones (see
				<TomeLink slug="classes" hash="Composite-classes">composite classes</TomeLink>). A callback
				receives the defaults and returns the whole set, so <code>() =&gt; my_definitions</code>
				uses only your own, and <code>null</code> is none
			</li>
			<li>
				<code>class_interpreters</code> -
				<TomeLink slug="classes" hash="Custom-interpreters">custom interpreters</TomeLink> for
				dynamic class generation; an array runs ahead of the default interpreters, a callback
				receives them and returns the ones to use, and <code>null</code> is none, so no literal
				classes (most users don't need this)
			</li>
			<li>
				<code>filter_file</code> - custom filter for which files to process. Receives
				<code>(id: string, root: string)</code> and returns <code>boolean</code>, e.g.
				<Code inline lang="ts" content="(id) => !id.includes('/fixtures/')" />
			</li>
			<li>
				<code>on_error</code> - <code>'log'</code> or <code>'throw'</code>; defaults to
				<code>'throw'</code> in CI (<code>CI</code> set to anything but empty, <code>false</code>,
				or <code>0</code>), <code>'log'</code> otherwise
			</li>
			<li>
				<code>on_warning</code> - <code>'log'</code>, <code>'throw'</code>, or
				<code>'ignore'</code>; defaults to <code>'log'</code>
			</li>
			<li>
				<code>cache_dir</code> - cache location; defaults to <code>.fuz/cache/css</code>; unused on
				CI, and read but not written in Vite's <code>test</code> mode (Vitest's default)
			</li>
			<li>
				<code>cache_salt</code> - a string folded into the cache key; change it when only an acorn
				plugin's options change, since the key already covers file content, the plugins, and the
				installed versions of fuz_css and its parsers
			</li>
			<li>
				<code>prescan</code> - dev-only scan of sources at server startup; <code>true</code>
				(default) scans <code>src</code> under the Vite root, <code>false</code> disables, or pass
				an array of directories
			</li>
			<li>
				<code>base_css</code> - customize or omit base styles; set to <code>null</code> for none, or
				provide a string to append to the defaults or a callback that receives them and returns the
				whole stylesheet (see
				<TomeLink slug="classes" hash="What-gets-included">what gets included</TomeLink>)
			</li>
			<li>
				<code>variables</code> - customize or omit theme variables; set to <code>null</code> for
				none, or provide an array of your own variables to add to the defaults or a callback that
				receives them and returns the whole set (retune a default in a <code>theme</code>)
			</li>
			<li>
				<code>imported</code> - <code>'base'</code>, <code>'theme'</code>, or <code>'all'</code>
				when the app imports fuz_css's own <code>style.css</code>, <code>theme.css</code>, or both
				itself, so that layer doesn't ship; <code>'all'</code> is utility-only mode. Its layer's own
				options fail creation alongside it
			</li>
			<li>
				<code>theme</code> - a <TomeLink slug="themes" hash="Applying-a-theme">theme</TomeLink> to
				bake into the generated CSS, overlaid onto <code>variables</code> last-wins by name
			</li>
			<li>
				<code>theme_waivers</code> - the gate failures and lint warnings, of the theme or of
				<code>variables</code> gated without one, that the build
				<TomeLink slug="themes" hash="Checking-a-theme">accepts</TomeLink>
			</li>
			<li>
				<code>additional_elements</code> - elements to always include styles for (for
				runtime-created elements), or <code>'all'</code> to include all base styles
			</li>
			<li>
				<code>additional_variables</code> - variables to always include in theme output, or
				<code>'all'</code> to include all theme variables
			</li>
			<li>
				<code>exclude_elements</code> - elements to leave out of the base styles even when detected
			</li>
			<li>
				<code>exclude_variables</code> - variables to leave out of theme output even when
				referenced, which also declares them defined elsewhere for the base styles
			</li>
		</ul>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="Framework support" />
		<p>
			The stylesheets work with any framework and plain HTML. The utility class generator's
			<TomeLink slug="classes" hash="Class-detection">detection</TomeLink> support varies by
			framework:
		</p>
		<table>
			<thead>
				<tr>
					<th>framework</th>
					<th>detection</th>
					<th>notes</th>
				</tr>
			</thead>
			<tbody>
				<tr>
					<td>plain HTML</td>
					<td>full</td>
					<td>
						<code>class="..."</code> attributes, and JS in inline scripts as in a <code>.js</code>
						file; a page is parsed as Svelte markup, so an unescaped <code>{'{'}</code> in its text
						or attributes can fail the page with a warning
					</td>
				</tr>
				<tr>
					<td>Svelte</td>
					<td>full</td>
					<td>all patterns including <code>class:</code> directives and array/object syntax</td>
				</tr>
				<tr>
					<td>React / JSX</td>
					<td>full</td>
					<td>with <code>acorn-jsx</code> plugin - <code>className</code></td>
				</tr>
				<tr>
					<td>Preact</td>
					<td>full</td>
					<td>with <code>acorn-jsx</code> plugin - <code>class</code></td>
				</tr>
				<tr>
					<td>Solid</td>
					<td>full</td>
					<td>with <code>acorn-jsx</code> plugin - <code>class</code>, <code>classList</code></td>
				</tr>
				<tr>
					<td>Vue JSX</td>
					<td>full</td>
					<td>with <code>acorn-jsx</code> plugin - <code>class</code></td>
				</tr>
				<tr>
					<td>Vue SFC, Angular, etc.</td>
					<td>none</td>
					<td>
						template syntax not parsed; use <code>clsx</code>/<code>cx</code>/<code>cn</code> in
						JS/TS
					</td>
				</tr>
			</tbody>
		</table>
		<p>
			The <DeclarationLink name="CssOutputOptions">additional_classes</DeclarationLink> option is an
			escape hatch for classes that can't be statically detected, see
			<TomeLink slug="classes" hash="Forcing-and-excluding">forcing and excluding</TomeLink>.
			Angular and Vue's single-file components aren't supported; we could revisit this if there's
			demand.
		</p>
	</TomeSection>
</TomeContent>
