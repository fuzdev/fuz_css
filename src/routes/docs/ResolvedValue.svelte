<script lang="ts">
	import { watch_resolved_style } from '#routes/docs/resolved_style.svelte.ts';

	// a variable's value on the root, as text with its references substituted

	const { name }: { name: string } = $props();

	let resolved = $state.raw('');

	watch_resolved_style(() => {
		resolved = getComputedStyle(document.documentElement).getPropertyValue('--' + name);
	});
</script>

{resolved}
