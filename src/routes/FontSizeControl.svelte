<script lang="ts">
	import type { Snippet } from 'svelte';
	import StyleVariableButton from '@fuzdev/fuz_ui/StyleVariableButton.svelte';

	import { font_size_variants } from '#lib/variable_data.ts';

	let {
		selected_size = $bindable(2),
		children
	}: {
		selected_size?: number; // TODO improve API, is index for `'md'`
		children?: Snippet;
	} = $props();

	// TODO the API is strange

	// TODO @many publish in src/lib when ready

	const min = 1;
	const max = font_size_variants.length;

	// `undefined` while the number input is empty or out of range
	const selected_name: string | undefined = $derived(font_size_variants[selected_size - 1]);
</script>

<label>
	<div class="title row_wrap width:100%">
		{#if children}
			{@render children()}
		{:else}
			font-size
		{/if} =
		<input
			class="display:inline"
			type="number"
			style:width="var(--space_xl7)"
			style:min-width="var(--space_xl7)"
			bind:value={selected_size}
			{min}
			step={1}
			{max}
		/>
		=
		{#if selected_name}
			var(<StyleVariableButton name="font_size_{selected_name}">
				--font_size_{selected_name}
			</StyleVariableButton>)
		{/if}
	</div>
	<input type="range" bind:value={selected_size} {min} step={1} {max} />
</label>
