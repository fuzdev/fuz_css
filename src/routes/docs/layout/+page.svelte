<script lang="ts">
	import TomeContent from '@fuzdev/fuz_ui/TomeContent.svelte';
	import { tome_get_by_slug } from '@fuzdev/fuz_ui/tome.ts';
	import TomeSectionHeader from '@fuzdev/fuz_ui/TomeSectionHeader.svelte';
	import TomeSection from '@fuzdev/fuz_ui/TomeSection.svelte';
	import StyleVariableButton from '@fuzdev/fuz_ui/StyleVariableButton.svelte';
	import TomeLink from '@fuzdev/fuz_ui/TomeLink.svelte';
	import { resolve } from '$app/paths';

	import { space_variants, distance_variants } from '#lib/variable_data.ts';
	import ResolvedLength from '#routes/docs/ResolvedLength.svelte';

	const LIBRARY_ITEM_NAME = 'layout';

	const tome = tome_get_by_slug(LIBRARY_ITEM_NAME);
</script>

<TomeContent {tome}>
	<section>
		<p>
			fuz_css provides space and distance <a href={resolve('/docs/variables')}>variables</a> for
			consistent sizing across your UI. Space variants work with utility classes like
			<code>.p_md</code> and <code>.gap_lg</code>.
		</p>
	</section>
	<TomeSection>
		<TomeSectionHeader text="Rows" />
		<p>
			The <a href={resolve('/docs/classes#Composite-classes')}>composite</a> <code>.row</code> lays
			out its children in a horizontal flex row with the items centered vertically, and
			<code>.row_wrap</code> does the same but wraps the children onto more lines as they run out of
			room. Both reset the flow margins of their direct children, so space the children with a
			<code>.gap_*</code> class instead:
		</p>
		<div class="row_wrap gap_md mb_flow">
			<button type="button">one</button>
			<button type="button">two</button>
			<button type="button">three</button>
		</div>
		<p>
			A <code>label</code> takes either one to set a checkbox or radio beside its text - see
			<TomeLink slug="forms" />.
		</p>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="Columns" />
		<p>
			<code>.column</code> is the vertical counterpart, a flex column that also resets the flow
			margins of its direct children, so a <code>.gap_*</code> class is its only spacing:
		</p>
		<div class="column gap_xs mb_flow">
			<div class="panel p_sm">one</div>
			<div class="panel p_sm">two</div>
			<div class="panel p_sm">three</div>
		</div>
		<p>
			Flow content - headings, paragraphs, lists - needs neither: its own margins space it in normal
			flow. <code>.box</code> is a flex column centered on both axes that keeps its children's flow
			margins.
		</p>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="Space variables" />
		<ul class="unstyled examples">
			{#each space_variants as space_size (space_size)}
				{@const name = 'space_' + space_size}
				<li class="layout_example">
					<div class="fill" style:width="var(--{name})"></div>
					<div class="variable_wrapper"><StyleVariableButton {name} /></div>
					<span class="pr_sm">=</span>
					<div class="computed_value"><ResolvedLength {name} /></div>
				</li>
			{/each}
		</ul>
		<p>
			Space variants are used in <a href={resolve('/docs/classes')}>classes</a> like
			<code>.p_md</code> for padding, margin, and gap. Positions and dimensions take them through
			<a href={resolve('/docs/classes#Literal-classes')}>literals</a> like
			<code>top:var(--space_md)</code> and <code>width:var(--space_xl5)</code>.
		</p>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="Distance variables" />
		<ul class="unstyled examples">
			{#each distance_variants as distance_variant (distance_variant)}
				{@const name = 'distance_' + distance_variant}
				<li class="layout_example">
					<div class="fill" style:width="var(--{name})"></div>
					<div class="variable_wrapper"><StyleVariableButton {name} /></div>
					<span class="pr_sm">=</span>
					<div class="computed_value"><ResolvedLength {name} /></div>
				</li>
			{/each}
		</ul>
		<p>
			Distance variants have <a href={resolve('/docs/classes')}>classes</a> like
			<code>.width_atmost_sm</code> and <code>.width_atleast_md</code>. Both set
			<code>width: 100%</code> too, so <code>.width_atmost_sm</code> fills its container up to the
			cap. The <code>.height_atmost_*</code> and <code>.height_atleast_*</code> classes set
			<code>height: 100%</code>, which fills only a container with a height of its own.
		</p>
	</TomeSection>
</TomeContent>

<style>
	/* a stacking context, so the bars paint over the page's ground */
	.examples {
		isolation: isolate;
	}

	.layout_example {
		position: relative;
		height: var(--input_height_compact);
		display: flex;
		align-items: center;
	}

	.fill {
		position: absolute;
		left: 0;
		top: 0;
		height: 100%;
		max-width: 100%; /* the wide distances would widen the page */
		z-index: -1;
		background-color: var(--shade_20);
	}

	.variable_wrapper {
		width: 120px;
	}

	.computed_value {
		margin-left: var(--space_md);
		font-family: var(--font_family_mono);
	}
</style>
