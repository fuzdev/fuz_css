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
			Working setups for Svelte, React, Preact, and Solid are in the repo's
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
			A build doesn't scan <code>src/app.html</code>, though dev does, so list the classes used only
			there in <code>additional_classes</code>.
		</p>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="Vite with React, Preact, or Solid" />
		<p>
			JSX is read in <code>.tsx</code> and <code>.jsx</code> files, with no setup beyond the plugin:
		</p>
		<Code lang={null} content="npm i -D @fuzdev/fuz_css" />
		<Code
			lang="ts"
			content={`// vite.config.ts
import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {vite_plugin_fuz_css} from '@fuzdev/fuz_css/vite_plugin_fuz_css.ts';

export default defineConfig({
	plugins: [react(), vite_plugin_fuz_css()],
});`}
		/>
		<p>
			For Preact, use <code>@preact/preset-vite</code>. If a plugin compiles the JSX away, list the
			fuz_css plugin before it. That includes <code>solid()</code>, and Preact's preset when you set
			its <code>babel</code> option:
		</p>
		<Code lang="ts" content={`plugins: [vite_plugin_fuz_css(), solid()],`} />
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
			In a JSX file, a generic arrow function with one type parameter needs a trailing comma,
			<code>{'<T,>(a: T) => a'}</code>. Without it, even with <code>extends</code>, the file fails
			to parse and its classes are skipped, with a warning.
		</p>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="Vite with Svelte or plain HTML" />
		<p>
			Plain HTML/TS/JS needs only <code>vite_plugin_fuz_css()</code>. With the Svelte plugin, either
			order works. Listed first, as here, fuz_css reads each component as written. Listed after it,
			as with <code>sveltekit()</code> above, fuz_css reads what your preprocessors output:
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
			they're generated from your source. To use a <TomeLink slug="themes">theme</TomeLink> without
			the plugin, write its variables into your own CSS. Pin a version in the URL so a release can't
			change your page.
		</p>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="TypeScript" />
		<p>
			Declare the virtual module once, in its own declaration file like
			<code>src/fuz_css.d.ts</code>. SvelteKit's <code>app.d.ts</code> doesn't work, because its
			<code>export {'{}'}</code> makes it a module:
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
			Most projects need only the <code>virtual:fuz.css</code> import. If you import fuz_css's full
			stylesheets yourself, set <code>imported</code> so they don't ship twice but hints are still
			checked against them:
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
			<code>enforce: 'pre'</code>, so its place in the list matters only among plugins that do too.
			List it after a plugin whose output it should read, such as one that adds <code>var()</code>
			references to your CSS, and before one that compiles classes away, as Solid's does.
		</p>
		<ul>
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
				<code>cache_dir</code> - cache location, which can't be the project root or contain it;
				defaults to <code>.fuz/cache/css</code>; unused on CI, and read but not written in Vite's
				<code>test</code> mode (Vitest's default)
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
				itself, which leaves them out of the output; <code>'all'</code> is utility-only mode.
				Options for a layer left out this way, like <code>base_css</code> or <code>theme</code>, are
				an error
			</li>
			<li>
				<code>theme</code> - a <TomeLink slug="themes" hash="Applying-a-theme">theme</TomeLink> to
				bake into the generated CSS, where its values replace those in <code>variables</code> with
				the same name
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
				referenced, for when something else defines them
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
					<td>in <code>.tsx</code> and <code>.jsx</code> files - <code>className</code></td>
				</tr>
				<tr>
					<td>Preact</td>
					<td>full</td>
					<td>in <code>.tsx</code> and <code>.jsx</code> files - <code>class</code></td>
				</tr>
				<tr>
					<td>Solid</td>
					<td>full</td>
					<td>
						in <code>.tsx</code> and <code>.jsx</code> files - <code>class</code>,
						<code>classList</code>
					</td>
				</tr>
				<tr>
					<td>Vue JSX</td>
					<td>full</td>
					<td>in <code>.tsx</code> and <code>.jsx</code> files - <code>class</code></td>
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
			Angular and Vue's single-file components aren't supported, though that could change if there's
			demand.
		</p>
	</TomeSection>
</TomeContent>
