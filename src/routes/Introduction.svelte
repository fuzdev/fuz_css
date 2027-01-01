<script lang="ts">
	import { resolve } from '$app/paths';

	import UnfinishedImplementationWarning from './docs/UnfinishedImplementationWarning.svelte';
</script>

<p>
	fuz_css is a semantic-first CSS framework and design system. Semantic HTML looks finished with
	zero classes: headings, links, buttons, forms, tables, and callouts come styled, and block
	elements space themselves.
</p>
<p>
	A <a href={resolve('/docs/themes')}>theme</a> sets a few inputs, called knobs, like hues,
	lightness curves, and scales. Most colors and sizes are computed from them in plain CSS, which
	also adjusts text to stay readable on the page background a theme picks. Try the
	<a href="{resolve('/docs/themes')}#Theme-editor">theme editor</a>, and
	<a href="{resolve('/docs/themes')}#Checking-a-theme">check your own themes</a> for contrast and
	color gamut with the same functions the shipped ones are tested with.
</p>
<p>
	The <a href={resolve('/docs/setup')}>Vite plugin</a> generates one stylesheet with the theme
	variables, base styles, and <a href={resolve('/docs/classes')}>utility classes</a> your code uses,
	for Svelte, React, Preact, Solid, and plain HTML. Without a build step, link the package's two
	plain stylesheets. For companion Svelte components see <a href="https://ui.fuz.dev/">fuz_ui</a>.
</p>
<p>
	More at the <a href={resolve('/docs')}>docs</a> and
	<a href="https://github.com/fuzdev/fuz_css">repo</a>.
</p>

<UnfinishedImplementationWarning>
	fuz_css is in early alpha with breaking changes ahead. Your input and feedback is appreciated in
	the <a href="https://github.com/fuzdev/fuz_css/issues">issues</a> for bugs and
	<a href="https://github.com/fuzdev/fuz_css/discussions">discussions</a> for everything else.
</UnfinishedImplementationWarning>
