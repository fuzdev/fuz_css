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
					exports a reset stylesheet with <TomeLink slug="semantic" /> defaults that styles HTML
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
					custom properties and design tokens that integrate with the other systems (e.g. the reset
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
			<p>
				There are no fallbacks. Every rule sits in a cascade layer
				(<MdnLink path="Web/CSS/@layer" />), the color scales are computed in CSS with
				<MdnLink path="Web/CSS/color_value/oklch"><code>oklch()</code></MdnLink>,
				<code>calc()</code>, and <MdnLink path="Web/CSS/pow"><code>pow()</code></MdnLink>, and
				<MdnLink path="Web/CSS/color_value/color-mix"><code>color-mix()</code></MdnLink> drives the
				default border color, button colors, shadows, and the placeholder color. <code>pow()</code>
				sets the Chrome floor: a browser without it keeps the page background and color scheme (the
				ends of each scale don't use it) but loses every stop between, which carry the text, border,
				and accent colors. <MdnLink path="Web/CSS/:has"><code>:has()</code></MdnLink> sets the
				Firefox floor: a <code>label</code> follows the control it wraps with it, dimming when the
				control is disabled, and a browser without it keeps the <code>.disabled</code> class alone.
				A browser without cascade layers drops every rule, leaving unstyled HTML.
			</p>
		</TomeSection>
	</section>
</TomeContent>
