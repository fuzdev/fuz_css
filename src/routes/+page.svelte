<script lang="ts">
	import { resolve } from '$app/paths';
	import DocsFooter from '@fuzdev/fuz_ui/DocsFooter.svelte';
	import { site_context } from '@fuzdev/fuz_ui/site.svelte.ts';
	import { FUZ_DEV_URL } from '@fuzdev/fuz_ui/constants.ts';
	import Card from '@fuzdev/fuz_ui/Card.svelte';
	import Svg from '@fuzdev/fuz_ui/Svg.svelte';
	import { logo_fuz_css } from '@fuzdev/fuz_ui/logos.ts';

	import Introduction from './Introduction.svelte';
	import KitchenSink from './KitchenSink.svelte';
	import GroundSamples from './GroundSamples.svelte';
	import { MAIN_HEADER_MARGIN_TOP } from './constants.ts';

	const site = site_context.get();
</script>

<main class="box mb_xl7">
	<section class="box">
		<h1 class="mb_sm" style:margin-top={MAIN_HEADER_MARGIN_TOP}>fuz_css</h1>
		<Svg data={logo_fuz_css} size="var(--icon_size_xl2)" />
		<div class="px_xl py_md mt_lg border_radius_lg shadow_inset_bottom_xs">
			<div class="panel p_md shadow_inset_top_xs">CSS with more utility 🪴</div>
		</div>
	</section>
	<section class="width_atmost_md p_sm border_radius_md shadow_xs">
		<div class="panel p_lg shade_00 shadow_sm">
			<Introduction />
		</div>
	</section>
	<section>
		<Card href={resolve('/docs')} icon="🪴">docs</Card>
	</section>
	<section class="width_atmost_md width:100% px_md">
		<h2>Semantic defaults</h2>
		<p>
			This is plain semantic HTML with almost no classes: every element below takes its look from
			the defaults, with only the built-in conventions and two rows to lay out the controls.
		</p>
		<div class="panel p_lg">
			<KitchenSink />
		</div>
	</section>
	<section class="width_atmost_md width:100% px_md">
		<h2>Readable on any ground</h2>
		<p>
			These boxes hold the same content. The first two only
			<a href="{resolve('/docs/themes')}#Dark-and-light-sections">name a color scheme</a>, so they
			keep it when the page around them switches. The third adds three knobs for its ground, and the
			rest is derived from them in CSS, down to how strong the text has to be to read.
		</p>
		<GroundSamples />
		<p>
			A whole theme works the same way. Pick one in the <a href={resolve('/docs/themes')}>themes</a>
			docs, or drag a knob in the <a href="{resolve('/docs/themes')}#Theme-editor">theme editor</a>,
			and this page follows.
		</p>
	</section>
	<section class="width_atmost_sm p_sm border_radius_md shadow_xs text-align:center">
		fuz_css is part of the <a href="https://www.fuz.dev/stack">Fuz stack</a>, <br /> see the
		<a href="https://www.fuz.dev/blog/1-fuz-is-a-free-software-stack-for-human-agency">
			intro post
		</a>
		and <a href="https://github.com/fuzdev" rel="noopener">github.com/fuzdev</a>
	</section>
	<section class="p_xl border_radius_lg shadow_inset_bottom_xs">
		<DocsFooter repo_url={site.repo_url} root_url={FUZ_DEV_URL}>
			{#snippet logo_header()}
				<a href={resolve('/about')} class="mb_xs">about</a>
			{/snippet}
		</DocsFooter>
	</section>
</main>
