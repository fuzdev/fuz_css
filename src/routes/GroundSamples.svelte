<script lang="ts">
	import { resolve } from '$app/paths';
	import Code from '@fuzdev/fuz_code/Code.svelte';
	import ColorSchemeInput from '@fuzdev/fuz_ui/ColorSchemeInput.svelte';

	// the same markup on three grounds: two name a color scheme, and the third
	// also sets the knobs its ground derives from
	const samples: Array<{
		scheme: 'light' | 'dark';
		title: string;
		knobs?: Record<string, number>;
	}> = [
		{ scheme: 'light', title: 'light' },
		{ scheme: 'dark', title: 'dark' },
		{
			scheme: 'dark',
			title: 'moss',
			knobs: { '--hue_neutral': 144, '--shade_lightness_00': 0.3, '--shade_chroma_00': 0.05 }
		}
	];

	const to_declarations = (knobs: Record<string, number>): Array<string> =>
		Object.entries(knobs).map(([name, value]) => `${name}: ${value};`);

	// the opening tag that makes the sample, so what's shown is what's rendered
	const to_markup = (scheme: string, knobs?: Record<string, number>): string =>
		knobs
			? `<div class="${scheme}" style="\n  ${to_declarations(knobs).join('\n  ')}\n">`
			: `<div class="${scheme}">`;
</script>

<!-- the page's own scheme, to switch while the samples keep theirs -->
<div class="row_wrap gap_sm mb_flow">
	<span class="title">This page is</span>
	<ColorSchemeInput />
</div>
<div class="samples">
	{#each samples as { scheme, title, knobs } (title)}
		<div
			class="sample {scheme} p_md border_radius_md"
			style={knobs && to_declarations(knobs).join(' ')}
		>
			<h3 class="mt_0">{title}</h3>
			<p>Body text with <a href={resolve('/docs/colors')}>a link</a>.</p>
			<p class="color:var(--text_muted) font_size_sm">a muted caption</p>
			<p class="intent_negative">an error message</p>
			<div class="row_wrap gap_sm mb_flow">
				<button type="button">button</button>
				<button type="button" class="intent_positive">confirm</button>
			</div>
			<div class="font_size_sm"><Code content={to_markup(scheme, knobs)} /></div>
		</div>
	{/each}
</div>

<style>
	.samples {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(24rem, 1fr));
		gap: var(--space_md);
		margin-bottom: var(--space_lg);
	}
	/* an edge, since one of these has the page's own ground */
	.sample {
		min-width: 0;
		border: var(--border_width) var(--border_style) var(--border_color_30);
	}
</style>
