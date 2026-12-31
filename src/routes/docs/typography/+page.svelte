<script lang="ts">
	import Code from '@fuzdev/fuz_code/Code.svelte';
	import TomeContent from '@fuzdev/fuz_ui/TomeContent.svelte';
	import MdnLink from '@fuzdev/fuz_ui/MdnLink.svelte';
	import TomeLink from '@fuzdev/fuz_ui/TomeLink.svelte';
	import { tome_get_by_slug } from '@fuzdev/fuz_ui/tome.ts';
	import Details from '@fuzdev/fuz_ui/Details.svelte';
	import TomeSectionHeader from '@fuzdev/fuz_ui/TomeSectionHeader.svelte';
	import TomeSection from '@fuzdev/fuz_ui/TomeSection.svelte';
	import StyleVariableButton from '@fuzdev/fuz_ui/StyleVariableButton.svelte';

	import FontWeightControl from '#routes/FontWeightControl.svelte';
	import FontSizeControl from '#routes/FontSizeControl.svelte';
	import { default_variables } from '#lib/variables.ts';
	import IconSizes from './IconSizes.svelte';
	import {
		line_height_names,
		font_size_names,
		text_scale_variants,
		font_family_variants
	} from '#lib/variable_data.ts';
	import UnfinishedImplementationWarning from '#routes/docs/UnfinishedImplementationWarning.svelte';
	import ResolvedLength from '#routes/docs/ResolvedLength.svelte';
	import ResolvedColorCode from '#routes/docs/borders/ResolvedColorCode.svelte';
	import RootFontSize from '#routes/docs/RootFontSize.svelte';

	const LIBRARY_ITEM_NAME = 'typography';

	const tome = tome_get_by_slug(LIBRARY_ITEM_NAME);

	const font_weights = [100, 200, 300, 400, 500, 600, 700, 800, 900, 950, 234, 555, 997];
	// @fuz-classes font-weight:100 font-weight:200 font-weight:300 font-weight:400 font-weight:500 font-weight:600 font-weight:700 font-weight:800 font-weight:900 font-weight:950 font-weight:234 font-weight:555 font-weight:997

	const font_size_variants = default_variables.filter((p) => font_size_names.includes(p.name));

	const computed_styles =
		typeof window === 'undefined' ? null : window.getComputedStyle(document.documentElement);

	let selected_font_weight = $state.raw(400);
	let selected_size = $state.raw(3);

	// @fuz-classes font_family_sans font_family_serif font_family_mono
	// @fuz-classes sized_xs sized_sm sized_md sized_lg sized_xl
</script>

<TomeContent {tome}>
	<section>
		<h1 title="--font_size_xl3">h1</h1>
		<p>paragraph</p>
		<h2 title="--font_size_xl2">h2</h2>
		<p>paragraph</p>
		<h3 title="--font_size_xl">h3</h3>
		<p>paragraph</p>
		<h4 title="--font_size_lg">h4</h4>
		<p>paragraph</p>
		<h5 title="--font_size_md">h5</h5>
		<p>paragraph</p>
		<h6 title="--font_size_sm">h6</h6>
		<p>paragraphs</p>
		<p>paragraphs</p>
		<p>paragraphs</p>
		<p>p with some <small>small</small> text</p>
		<p>p <sub>sub</sub> p <sup>sup</sup> p</p>
		<Details>
			{#snippet summary()}show code{/snippet}
			<Code
				content={`<section>
	<h1 title="--font_size_xl3">h1</h1>
	<p>paragraph</p>
	<h2 title="--font_size_xl2">h2</h2>
	<p>paragraph</p>
	<h3 title="--font_size_xl">h3</h3>
	<p>paragraph</p>
	<h4 title="--font_size_lg">h4</h4>
	<p>paragraph</p>
	<h5 title="--font_size_md">h5</h5>
	<p>paragraph</p>
	<h6 title="--font_size_sm">h6</h6>
	<p>paragraphs</p>
	<p>paragraphs</p>
	<p>paragraphs</p>
	<p>p with some <small>small</small> text</p>
	<p>p <sub>sub</sub> p <sup>sup</sup> p</p>
	<Details>
		{#snippet summary()}show code{/snippet}
		<Code ... />
	</Details>
</section>`}
			/>
		</Details>
	</section>
	<TomeSection>
		<TomeSectionHeader text="Font families" />
		<p>
			These three are the <em>stacks</em>, and each keeps meaning what it says. Body text renders in
			<code>--font_family</code> (default <code>var(--font_family_sans)</code>), so a theme that
			wants serif or mono body text retargets it rather than redefining a stack. Headings take
			<code>--heading_font_family</code> (default <code>var(--font_family_serif)</code>), and
			<code>--heading_letter_spacing</code> (default <code>normal</code>) sets their tracking, where
			an <code>em</code> value follows each heading's size. Headings <code>h1</code> to
			<code>h3</code> are regular weight and <code>h4</code> to <code>h6</code> bold, the two
			weights the default heading family ships; <code>--heading_font_weight</code> gives every
			heading, <code>.heading</code> included, one weight.
		</p>
		<div>
			{#each font_family_variants as font_family (font_family)}
				<div
					class="row my_md"
					style:font-weight={selected_font_weight}
					style:font-size="var(--{font_size_names[selected_size - 1]})"
				>
					<StyleVariableButton name="font_family_{font_family}">
						<span class="font_family_{font_family}">font_family_{font_family}</span>
					</StyleVariableButton>
					<div class="row">
						<span class="pr_sm">=</span>
						<code>{computed_styles?.getPropertyValue('--' + font_family)}</code>
					</div>
				</div>
			{/each}
		</div>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="Font sizes" />
		<p>
			Two knobs set the sizes. <code>--font_size_scale</code> multiplies every size, body text
			(<code>md</code>) and the smaller sizes included, so a
			<TomeLink slug="themes">theme</TomeLink> can enlarge reading text while small text keeps its
			proportion to it. The sizes above <code>md</code> also step by one ratio,
			<code>--type_scale_ratio</code>, which flattens or opens up the whole heading hierarchy
			without moving body text.
		</p>
		<RootFontSize />
		<form class="width_atmost_sm">
			<FontWeightControl bind:selected_font_weight></FontWeightControl>
		</form>
		{#each font_size_variants as size (size.name)}
			<div class="row_wrap">
				<StyleVariableButton title={size.base} name={size.name}>
					<span
						style:font-size="var(--{size.name})"
						style:font-weight={selected_font_weight}
						class="font_family_sans"
					>
						{size.name}
					</span>
				</StyleVariableButton>
				<div class="row">
					<span class="pr_sm">=</span>
					<code><ResolvedLength name={size.name} /></code>
				</div>
			</div>
		{/each}
	</TomeSection>
	<TomeSection>
		<!-- TODO add a slider for the font size here -->
		<TomeSectionHeader text="Font weights" />
		<p>Font weight values can be any integer from 1 to 1000.</p>
		<p>
			A theme sets <MdnLink path="Web/CSS/font-weight" /> with <code>--font_weight</code> for body
			text, <code>--link_font_weight</code> for links (default <code>700</code>; the current page's
			link and a link in a heading take the weight around them), and
			<code>--heading_font_weight</code> for headings. There's no scale of weight tokens, but there
			are <TomeLink slug="classes" hash="Utility-class-types">utility classes</TomeLink>.
		</p>
		<form>
			<FontSizeControl bind:selected_size />
		</form>
		<div>
			{#each font_weights as font_weight (font_weight)}
				<div
					class="white-space:nowrap font-weight:{font_weight}"
					style:font-size="var(--{font_size_names[selected_size - 1]})"
				>
					.font-weight:{font_weight}
				</div>
			{/each}
		</div>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="Text colors">Text colors</TomeSectionHeader>
		<p>
			The text scale (<code>text_00</code> through <code>text_100</code>) provides tinted neutral
			colors optimized for text legibility. The scale uses "prominence" semantics for light and dark
			modes: low numbers are subtle, high numbers are strong. This matches the
			<TomeLink slug="shading">shade scale</TomeLink> pattern.
		</p>
		<ul>
			<li><code>text_00</code> - surface-side endpoint: essentially invisible on surface</li>
			<li>
				<code>text_10</code>-<code>text_30</code> - faint marks that don't need to be read:
				watermarks
			</li>
			<li><code>text_40</code> - disabled text: <code>--text_color_disabled</code></li>
			<li>
				<code>text_50</code> - muted text, like captions and hints: <code>--text_muted</code>, the
				first stop that holds AA contrast (4.5:1)
			</li>
			<li><code>text_80</code> - default body text: <code>--text_color</code></li>
			<li><code>text_90</code>-<code>text_100</code> - high emphasis/headings</li>
			<li>
				<code>text_min</code>/<code>text_max</code> - knockout text (pure white/black without tint)
			</li>
		</ul>
		<p>
			From <code>text_50</code> up, the scale reads on the page and on any one surface above it:
			inline <code>code</code>, a <code>.panel</code>, or <code>shade_10</code>. That's part of the
			CSS rather than a rule to follow. The stop is at least as strong as the theme's own ground
			calls for, and at high contrast it rises to 7:1. On a surface inside a surface, like a panel
			in a panel, use <code>text_60</code>.
		</p>
		<p>
			Three role variables name a use instead of a step: <code>--text_color</code>,
			<code>--text_muted</code>, and <code>--text_color_disabled</code>. Prefer them in your own
			CSS, or in a literal class like <code>color:var(--text_muted)</code>, so a theme that repoints
			one reaches your text too.
		</p>
		<p>
			The text scale is separate from the shade scale because text and backgrounds have different
			contrast requirements. Use <code>text_*</code> for text colors and <code>shade_*</code> for
			backgrounds. For colored text, use <code>color_a_60</code> etc.
		</p>
		<div class="panel">
			{#each text_scale_variants as variant (variant)}
				{@const name = 'text_' + variant}
				<div class="row">
					<StyleVariableButton {name}>
						<span class="font_family_mono" style:color="var(--{name})">
							{name}
						</span>
					</StyleVariableButton> = <ResolvedColorCode {name} />
				</div>
			{/each}
		</div>
	</TomeSection>
	<!-- <section> 'text_color_disabled'</section> -->
	<TomeSection>
		<TomeSectionHeader text="Line heights" />
		<aside>Learn more about <MdnLink path="Web/CSS/line-height" />.</aside>
		<div>
			{#each line_height_names as name (name)}
				<div>
					<StyleVariableButton {name}>
						<div style:line-height="var(--{name})" class="button_contents font_family_mono">
							<div>
								{name} =
								<code>{computed_styles?.getPropertyValue('--' + name)}</code>
							</div>
							<div>{name}</div>
							<div>{name}</div>
						</div>
					</StyleVariableButton>
				</div>
			{/each}
		</div>
	</TomeSection>
	<IconSizes />
	<TomeSection>
		<TomeSectionHeader text="Size composites" />
		<p>
			The <TomeLink slug="classes" hash="#Composite-classes">size composite classes</TomeLink>
			<code>.sized_xs</code>, <code>.sized_sm</code>, <code>.sized_md</code>,
			<code>.sized_lg</code>, and <code>.sized_xl</code> set <code>--flow_margin</code>, scaling the
			vertical spacing between flow elements and headings. Apply on a container to cascade to
			children.
		</p>
		<Code
			content={`<div class="sized_lg">\n\t<h3>heading</h3>\n\t<p>paragraph</p>\n\t<p>paragraph</p>\n</div>`}
		/>
		<div class="display:flex align-items:start flex-wrap:wrap gap_lg mb_flow">
			{#each ['sized_xs', 'sized_sm', 'sized_md', 'sized_lg', 'sized_xl'] as size (size)}
				<div class="panel p_md {size} width_atmost_sm">
					<h4>.{size}</h4>
					<p>Paragraph with size-composite flow margins between elements.</p>
					<p>Another paragraph with the matching spacing.</p>
				</div>
			{/each}
		</div>
		<UnfinishedImplementationWarning>
			Here, size composites adjust the vertical rhythm by setting <code>--flow_margin</code>, not
			the text size. Paragraph text keeps its fixed size, and headings keep their own sizes to
			preserve hierarchy; only controls like buttons, fields, and chips read the composite's
			<code>--font_size</code>. A bare <code>.heading</code> is the exception: it reads the current
			<code>--font_size</code>, so <code>.heading.sized_lg</code> or a <code>--font_size</code>
			literal tiers it. Scaling headers and prose with size composites is under consideration,
			design feedback is welcome.
		</UnfinishedImplementationWarning>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="Reset with .sized_md">
			Reset with <code>.sized_md</code>
		</TomeSectionHeader>
		<p>
			The <code>.sized_md</code>
			<TomeLink slug="classes" hash="#Composite-classes">composite class</TomeLink> resets sizing to
			the defaults. Use it inside a sized container to restore normal sizing for a subtree.
		</p>
		<Code
			content={`<div class="sized_sm">\n\t<button>small</button>\n\t<div class="sized_md">\n\t\t<button>back to normal</button>\n\t</div>\n</div>`}
		/>
		<div class="display:flex align-items:start gap_lg">
			<div class="panel p_md sized_sm">
				<h4>small region</h4>
				<p>Spacing and controls here are small, like this <span class="chip">chip</span>.</p>
				<div class="panel p_md sized_md">
					<h4>normal nested inside</h4>
					<p>
						This region is back to <span class="chip">default sizing</span> despite the parent
						having <code>.sized_sm</code>.
					</p>
				</div>
			</div>
		</div>
	</TomeSection>
</TomeContent>

<style>
	.button_contents {
		font-weight: normal;
		text-align: left;
		padding: var(--space_sm) 0;
	}
</style>
