<script lang="ts">
	import Code from '@fuzdev/fuz_code/Code.svelte';
	import TomeContent from '@fuzdev/fuz_ui/TomeContent.svelte';
	import TomeSection from '@fuzdev/fuz_ui/TomeSection.svelte';
	import TomeSectionHeader from '@fuzdev/fuz_ui/TomeSectionHeader.svelte';
	import MdnLink from '@fuzdev/fuz_ui/MdnLink.svelte';
	import { tome_get_by_slug } from '@fuzdev/fuz_ui/tome.ts';
	import TomeLink from '@fuzdev/fuz_ui/TomeLink.svelte';

	import Introduction from '#routes/Introduction.svelte';

	const LIBRARY_ITEM_NAME = 'introduction';

	const tome = tome_get_by_slug(LIBRARY_ITEM_NAME);
</script>

<TomeContent {tome}>
	<section>
		<Introduction />
		<TomeSection>
			<TomeSectionHeader text="Design details" />
			<ul>
				<li>plain CSS</li>
				<li>
					exports a base stylesheet with <TomeLink slug="semantic" /> defaults that styles HTML
					elements, and also exports the underlying data, helpers, and types for open-ended usage
				</li>
				<li>
					supports <TomeLink slug="themes" /> as sets of style variables, baked in at build time or
					swapped at runtime; dark mode isn't a theme but a
					<MdnLink path="Web/CSS/color-scheme">color scheme</MdnLink> any theme can support, and
					<TomeLink slug="themes" hash="Dark-and-light-sections">any part of a page</TomeLink> can
					take its own
				</li>
				<li>
					supports optional <TomeLink slug="classes">utility classes</TomeLink> with four types
					(token, keyword, composite, CSS-literal) and modifiers for responsive, state,
					color-scheme, and pseudo-elements
				</li>
				<li>
					uses its own concept of style <TomeLink slug="variables" />, a specialization of CSS
					custom properties and design tokens that integrate with the other systems (e.g. the base
					stylesheet and token classes use variables, and themes are groups of variables)
				</li>
				<li>
					the stylesheets work with any framework and plain HTML; utility class generation supports
					HTML/JS/TS, Svelte, and JSX - see the utility class
					<TomeLink slug="setup" hash="Framework-support">framework support</TomeLink>, and for the
					companion Svelte integration see
					<a href="https://ui.fuz.dev/docs/ThemeRoot"><code>ThemeRoot</code></a> in
					<a href="https://ui.fuz.dev/">fuz_ui</a>
				</li>
				<li>
					see the
					<TomeLink slug="classes" hash="Compared-to-alternatives">
						comparison to alternatives
					</TomeLink>
					to understand fuz_css relative to TailwindCSS and UnoCSS
				</li>
			</ul>
		</TomeSection>
		<TomeSection>
			<TomeSectionHeader text="Usage" />
			<Code lang={null} content="npm i -D @fuzdev/fuz_css" />
			<p>
				Add the Vite plugin, then import its virtual module once, from your root layout or entry
				file. It generates the theme variables, base styles, and utility classes your code uses:
			</p>
			<Code
				lang="ts"
				content={`// vite.config.ts
import {defineConfig} from 'vite';
import {sveltekit} from '@sveltejs/kit/vite';
import {vite_plugin_fuz_css} from '@fuzdev/fuz_css/vite_plugin_fuz_css.ts';

export default defineConfig({plugins: [sveltekit(), vite_plugin_fuz_css()]});

// src/routes/+layout.svelte, or your entry file
import 'virtual:fuz.css';`}
			/>
			<p>
				See <TomeLink slug="setup" /> for SvelteKit, React, Preact, Solid, and plain HTML, and for
				linking the stylesheets without a build step.
			</p>
			<p>
				fuz_css sets the root font size to <code>62.5%</code>, so <code>1rem</code> is 10px - see
				<TomeLink slug="setup" hash="Root-font-size">root font size</TomeLink>.
			</p>
		</TomeSection>
		<TomeSection>
			<TomeSectionHeader text="Browser support" />
			<p>
				The shipped CSS needs Chrome or Edge 120, Firefox 121, or Safari 16.2 - Safari 16.4 if you
				use responsive modifier classes like <code>md:</code>, which emit media range syntax.
			</p>
			<p>There are no fallbacks, so in an older browser:</p>
			<ul>
				<li>
					Without cascade layers (<MdnLink path="Web/CSS/@layer" />), every rule is dropped, leaving
					unstyled HTML.
				</li>
				<li>
					Without <MdnLink path="Web/CSS/pow"><code>pow()</code></MdnLink>, which sets the Chrome
					floor, the page keeps its background and color scheme but loses most of the color scales,
					including the text, border, and accent colors. The scales are computed with it,
					<MdnLink path="Web/CSS/color_value/oklch"><code>oklch()</code></MdnLink>, and
					<code>calc()</code>.
				</li>
				<li>
					Without <MdnLink path="Web/CSS/:has"><code>:has()</code></MdnLink>, which sets the Firefox
					floor, a <code>label</code> doesn't dim when the control it wraps is disabled, unless it
					has the <code>.disabled</code> class.
				</li>
			</ul>
			<p>
				The CSS also needs
				<MdnLink path="Web/CSS/color_value/color-mix"><code>color-mix()</code></MdnLink>, for the
				default border color, button colors, shadows, and the placeholder color.
			</p>
		</TomeSection>
	</section>
</TomeContent>
