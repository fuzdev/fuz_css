<script lang="ts">
	import Code from '@fuzdev/fuz_code/Code.svelte';
	import TomeContent from '@fuzdev/fuz_ui/TomeContent.svelte';
	import { tome_get_by_slug } from '@fuzdev/fuz_ui/tome.ts';
	import TomeSectionHeader from '@fuzdev/fuz_ui/TomeSectionHeader.svelte';
	import TomeSection from '@fuzdev/fuz_ui/TomeSection.svelte';
	import TomeLink from '@fuzdev/fuz_ui/TomeLink.svelte';
	import MdnLink from '@fuzdev/fuz_ui/MdnLink.svelte';
	import ColorSchemeInput from '@fuzdev/fuz_ui/ColorSchemeInput.svelte';
	import StyleVariableButton from '@fuzdev/fuz_ui/StyleVariableButton.svelte';

	import {
		border_width_variants,
		palette_variants,
		outline_width_variants,
		border_radius_variants,
		alpha_variants,
		intensity_variants,
		type IntensityVariant
	} from '#lib/variable_data.ts';
	import UnfinishedImplementationWarning from '#routes/docs/UnfinishedImplementationWarning.svelte';
	import ResolvedColorCode from './ResolvedColorCode.svelte';
	import ResolvedLength from '#routes/docs/ResolvedLength.svelte';

	const LIBRARY_ITEM_NAME = 'borders';

	const tome = tome_get_by_slug(LIBRARY_ITEM_NAME);

	const border_radius_classes = [
		'border-radius:0',
		'border-radius:14%',
		'border-radius:32%',
		'border-radius:100%'
	];

	const border_radius_corner_classes = [
		'border-top-left-radius:26%',
		'border-top-right-radius:100% border-bottom-left-radius:100%',
		'border-bottom-right-radius:77%'
	];

	const border_radius_corner_size_classes = [
		'border_top_left_radius_lg border_top_right_radius_sm',
		'border_bottom_left_radius_md border_bottom_right_radius_xl'
	];

	let selected_intensity: IntensityVariant = $state.raw('50');

	// TODO @many smoother gradient? esp on the low end? for both shadows and borders
</script>

<TomeContent {tome}>
	<!-- TODO  -->
	<!-- <div>border_color</div> -->
	<!-- <div>border_width</div> -->
	<!-- <div>outline_width</div> -->
	<!-- <div>outline_color</div> -->

	<section>
		<p>
			Border variables integrate with the <TomeLink slug="themes">theme</TomeLink> system and adapt
			to color scheme. Alpha borders are tuned for visual balance: dark mode uses higher alpha
			because light-on-dark has lower perceived contrast.
		</p>
	</section>
	<TomeSection>
		<TomeSectionHeader text="Border style" />
		<p>
			<code>--border_style</code> is global - asides, blockquotes, table rows, form fields, and
			<code>.selectable</code> all read it. Buttons take <code>--button_border_style</code> instead
			(defaulting to <code>var(--border_style)</code>), and swap to
			<code>--button_border_style_active</code> while pressed. Only buttons change border style
			while pressed, so only they get the pair.
		</p>
		<p>
			That pair makes beveled chrome expressible, since <MdnLink path="Web/CSS/border-style" />'s
			<code>inset</code> and <code>outset</code> derive their light and dark edges from the border
			color. Raised buttons that press in, over sunken fields:
		</p>
		<Code
			lang="ts"
			content={`variables: [
	{name: 'border_style', base: 'inset'}, // sunken fields
	{name: 'button_border_style', base: 'outset'}, // raised buttons
	{name: 'button_border_style_active', base: 'inset'} // that press in
]`}
		/>
		<p>The <TomeLink slug="themes">guestbook</TomeLink> theme is built on exactly this.</p>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="Tinted alpha borders" />
		<p>
			The <code>border_color_NN</code> variables provide tinted alpha borders that integrate with
			the theme. They use <code>hue_neutral</code> for cohesion.
		</p>
		<div class="border_examples border_colors">
			{#each alpha_variants as v (v)}
				{@const name = 'border_color_' + v}
				<div class="border_color_outer">
					<div class="border_color_inner">
						<div class="border_example border_color {name}">
							<StyleVariableButton {name} />
						</div>
						{#each border_width_variants.slice(1, 6) as border_width (border_width)}
							<div
								class="border_color_width {name}"
								style:border-width="var(--border_width_{border_width})"
							></div>
						{/each}
					</div>
					<div style:width="250px">
						<span class="pl_sm pr_sm">=</span><ResolvedColorCode {name} />
					</div>
				</div>
			{/each}
		</div>
		<TomeSection>
			<TomeSectionHeader text="Opaque borders with shades" />
			<UnfinishedImplementationWarning>
				There's no opaque shade border family yet (<code>border_shade_NN</code>), though outlines
				have <code>outline_shade_NN</code> and the palette and intent border classes are opaque.
			</UnfinishedImplementationWarning>
			<p>
				For opaque borders, use <TomeLink slug="shading">shade</TomeLink> variables directly. This
				avoids alpha transparency. Use a
				<TomeLink slug="classes" hash="Literal-classes">literal class</TomeLink> like
				<code>border-color:var(--shade_30)</code>, or CSS:
			</p>
			<Code
				lang="css"
				content={`border-color: var(--shade_30);

/* or set the contextual variable */
--border_color: var(--shade_30);`}
			/>
		</TomeSection>
	</TomeSection>
	<section>
		<ColorSchemeInput />
	</section>
	<TomeSection>
		<TomeSectionHeader text="Border colors" />
		<p>
			Classes like <code>.border_a_{selected_intensity}</code> apply the palette variables
			(<code>--palette_a_{selected_intensity}</code>) to borders. The intensity controls the color's
			prominence.
		</p>
		<form class="intensity_selector">
			<fieldset class="row mb_0">
				{#each intensity_variants as intensity (intensity)}
					<label class="box gap_xs px_xs4" class:selected={selected_intensity === intensity}>
						<input
							type="radio"
							name="intensity"
							value={intensity}
							bind:group={selected_intensity}
						/>
						{intensity}
					</label>
				{/each}
			</fieldset>
			<ColorSchemeInput />
		</form>
		<div class="border_examples border_colors">
			{#each palette_variants as letter (letter)}
				{@const name = 'palette_' + letter + '_' + selected_intensity}
				{@const text_class = 'color_' + letter + '_50'}
				<div class="border_color_outer">
					<div class="border_color_inner">
						<div
							class="border_example border_color {text_class}"
							style:border-color="var(--{name})"
						>
							<StyleVariableButton {name} class={text_class} />
						</div>
						{#each border_width_variants.slice(1, 6) as border_width (border_width)}
							<div
								class="border_color_width"
								style:border-color="var(--{name})"
								style:border-width="var(--border_width_{border_width})"
							></div>
						{/each}
					</div>
					<div style:width="250px">
						<span class="pl_sm pr_sm">=</span><ResolvedColorCode {name} />
					</div>
				</div>
			{/each}
		</div>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="Border widths" />
		<div class="border_examples border_widths">
			{#each border_width_variants as border_width_variant (border_width_variant)}
				{@const name = 'border_width_' + border_width_variant}
				<div class="row">
					<div class="border_example border_width" style:border-width="var(--{name})">
						<StyleVariableButton {name} />
					</div>
					<span class="pl_sm pr_sm">=</span><code><ResolvedLength {name} /></code>
				</div>
			{/each}
		</div>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="Outlines" />
		<p>
			Each border width and color class has a corresponding outline variant (like
			<code>outline_b_50</code> and <code>outline_width_4</code>). The letterless classes differ,
			though: <code>border_color_50</code> is the translucent border ramp, while
			<code>outline_shade_50</code> is the opaque shade ramp. On most elements an outline's style is
			<code>none</code> by default, where a border's is <code>solid</code>, so pair an outline width
			or color with <code>outline-style:solid</code>. Links, buttons, and form fields have a style
			already. There are also two special outline variables:
		</p>
		<div class="border_examples outline_widths">
			{#each outline_width_variants as outline_width_variant (outline_width_variant)}
				{@const name = 'outline_width_' + outline_width_variant}
				<div class="row">
					<div class="border_example {name} outline-style:solid outline_shade_30">
						<StyleVariableButton {name} />
					</div>
					<span class="pl_sm pr_sm">=</span><code><ResolvedLength {name} /></code>
				</div>
			{/each}
		</div>
		<p>
			Focus rings draw with <code>--outline_style</code> (default <code>solid</code>), so a theme
			can dot or dash every ring at once.
		</p>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="Border radius" />
		<p>
			Radius variables have <TomeLink slug="classes" hash="Token-classes">token classes</TomeLink>.
			Each tier is the base radius times <code>--border_radius_scale</code>, floored at
			<code>--border_radius_min</code>. Buttons and form fields other than checkboxes and radios
			read <code>--control_radius</code> (the <code>sm</code> tier by default), so a theme can round
			its controls apart from its panels:
		</p>
		<div class="border_examples border_radii">
			{#each border_radius_variants as radius (radius)}
				{@const name = 'border_radius_' + radius}
				<div class="row">
					<div class="border_example border_radius" style:border-radius="var(--{name})">
						<StyleVariableButton {name} />
					</div>
					<span class="pl_sm pr_sm">=</span><code><ResolvedLength {name} /></code>
				</div>
			{/each}
		</div>
		<div class="border_examples border_radii">
			{#each border_radius_corner_size_classes as classes (classes)}
				<div class="row">
					<div
						class="border_example border_radius {classes} font_family_mono"
						style:width="325px"
						style:height="100px"
					>
						{#each classes.split(' ') as class_name (class_name)}
							<div>.{class_name}</div>
						{/each}
					</div>
				</div>
			{/each}
		</div>
		<TomeSection>
			<TomeSectionHeader text="Custom values" />
			<p>
				Border <TomeLink slug="classes" hash="Literal-classes">literal classes</TomeLink> for
				open-ended values:
			</p>
			<div class="border_examples border_radii">
				{#each border_radius_classes as border_radius_class (border_radius_class)}
					<div class="row">
						<div
							class="border_example border_radius {border_radius_class} font_family_mono"
							style:width="220px"
							style:height="100px"
						>
							.{border_radius_class}
						</div>
					</div>
				{/each}
			</div>
			<div class="border_examples border_radii">
				{#each border_radius_corner_classes as classes (classes)}
					<div class="row">
						<div
							class="border_example border_radius {classes} font_family_mono"
							style:width="325px"
							style:height="100px"
						>
							{#each classes.split(' ') as class_name (class_name)}
								<div>.{class_name}</div>
							{/each}
						</div>
					</div>
				{/each}
			</div>
		</TomeSection>
	</TomeSection>
</TomeContent>

<style>
	.border_examples {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
	}
	.border_example {
		width: 200px;
		display: flex;
		flex-direction: column;
		justify-content: center;
		margin-bottom: var(--space_md);
		padding: var(--space_md);
	}

	.border_colors .border_example {
		margin-bottom: var(--space_xs2);
	}
	.border_color_outer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		margin-bottom: var(--space_md);
	}
	.border_color_inner {
		display: flex;
	}
	.border_color {
		border-width: 1px;
		border-style: solid;
	}
	.border_color_width {
		border-style: solid;
		padding: 2px;
		margin-left: var(--space_xs2);
		margin-bottom: var(--space_xs2);
	}

	.border_width {
		border-color: var(--shade_50);
		border-style: solid;
	}

	.border_radii .border_example {
		padding: var(--space_xl5) var(--space_md);
	}
	.border_radius {
		background-color: var(--shade_20);
	}
	.intensity_selector {
		display: flex;
		flex-wrap: wrap;
		align-items: start;
		gap: var(--space_xl);
		padding: var(--space_sm) 0;
	}
</style>
