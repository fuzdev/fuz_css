<script lang="ts">
	import Code from '@fuzdev/fuz_code/Code.svelte';
	import { slide } from 'svelte/transition';
	import TomeContent from '@fuzdev/fuz_ui/TomeContent.svelte';
	import { tome_get_by_slug } from '@fuzdev/fuz_ui/tome.ts';
	import ColorSchemeInput from '@fuzdev/fuz_ui/ColorSchemeInput.svelte';
	import TomeSectionHeader from '@fuzdev/fuz_ui/TomeSectionHeader.svelte';
	import TomeSection from '@fuzdev/fuz_ui/TomeSection.svelte';
	import TomeLink from '@fuzdev/fuz_ui/TomeLink.svelte';

	import { palette_variants, intent_variants } from '#lib/variable_data.ts';

	const LIBRARY_ITEM_NAME = 'buttons';

	const tome = tome_get_by_slug(LIBRARY_ITEM_NAME);

	let clicked_button = $state.raw(false);

	let selected_button = $state.raw(1);
	let selected_deselectable_button = $state.raw(true);

	// TODO probably want to put the buttons in a more consistent format so we can include `disabled` versions of each in a condensed format
</script>

<!-- eslint-disable svelte/no-useless-mustaches -->

<TomeContent {tome}>
	<section>
		<p>
			The <code>&lt;button&gt;</code> element is styled by default without adding classes. Classes
			like <code>.selected</code>, <code>.plain</code>, <code>.palette_a</code>, and
			<code>.intent_negative</code> modify the base style.
		</p>
		<p>
			Buttons have a <code>.selected</code> state that can be used for various UI purposes, like
			showing a selected item in a menu. Instead of having two distinct styles of buttons with
			outlined and filled variants, fuz_css makes outlined buttons the default, and selected buttons
			are filled. There's also the <code>.deselectable</code> modifier class for buttons that remain
			clickable when selected.
		</p>
		<p>
			A toggle button's <code>aria-pressed="true"</code> takes the same fill and stays clickable,
			like <code>.deselectable</code>. <code>aria-disabled="true"</code> takes the disabled look but
			keeps the button focusable. Focus shows as the outline ring, with a visible border in the same
			color unless a class sets its own, and no added fill, for keyboard focus
			(<code>:focus-visible</code>), so a clicked button doesn't stay highlighted - a popover or
			menu trigger wanting a held look while open can style its own
			<code>[aria-expanded='true']</code>.
		</p>
		<div class="mb_xs">
			<Code content={`<button>a button</button>`} />
			<button type="button" onclick={() => (clicked_button = !clicked_button)}>a button</button>
			{#if clicked_button}
				<div transition:slide>clicked a button</div>
			{/if}
		</div>
		<div class="column align-items:flex-start gap_xs">
			<button type="button" disabled>button:disabled</button>
			<button type="button" class="plain">button.plain</button>
			<button type="button" class="plain" disabled>button.plain:disabled</button>
			<button type="button" class="selected">button.selected</button>
			<button type="button" class="selected" disabled>button.selected:disabled</button>
			<button type="button" class="selected deselectable">button.selected.deselectable</button>
			<button type="button" class="selected deselectable" disabled>
				button.selected.deselectable:disabled
			</button>
			<button type="button" aria-pressed="true">button[aria-pressed="true"]</button>
			<button type="button" aria-disabled="true">button[aria-disabled="true"]</button>
			<button type="button" class="unstyled">with .unstyled</button>
		</div>
	</section>

	<section>
		<div class="box width:100%">
			<ColorSchemeInput />
		</div>
	</section>

	<TomeSection>
		<TomeSectionHeader text="Palette buttons" />
		<p>
			<code>.palette_a</code> through <code>.palette_j</code> color a button with a palette hue: its
			border, focus ring, and fill tint take stop 60, and its label stop 70, which holds AA contrast
			on the tint at rest, hovered, and pressed.
		</p>
		{#each palette_variants as c (c)}
			{@const palette_name = `palette_${c}`}
			<section>
				<Code content={`<button class="${palette_name}">`} />
				<div class="column align-items:flex-start gap_xs">
					<button type="button" class={palette_name}>.{palette_name}</button>
					<button type="button" class={palette_name} disabled>
						.{palette_name}:disabled
					</button>
					<button type="button" class="{palette_name} plain">
						.{palette_name}.plain
					</button>
					<button type="button" class="{palette_name} plain" disabled>
						.{palette_name}.plain:disabled
					</button>
					<button type="button" class="{palette_name} selected">
						.{palette_name}.selected
					</button>
					<button type="button" class="{palette_name} selected" disabled>
						.{palette_name}.selected:disabled
					</button>
					<button type="button" class="{palette_name} selected deselectable">
						.{palette_name}.selected.deselectable
					</button>
					<button type="button" class="{palette_name} selected deselectable" disabled>
						.{palette_name}.selected.deselectable:disabled
					</button>
				</div>
			</section>
		{/each}
		<div class="box width:100%">
			<ColorSchemeInput />
		</div>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="Intent buttons" />
		<p>
			An <TomeLink slug="colors" hash="#Intent-classes">intent class</TomeLink> colors a button the
			way a <code>.palette_X</code> class does, from the intent's own scale:
			<code>.intent_accent</code>, <code>.intent_positive</code>, <code>.intent_negative</code>,
			<code>.intent_caution</code>, and <code>.intent_info</code>. Reach for one when the color
			means something, like a destructive action, so a theme that moves the meaning to another hue
			moves the button too, and for a letter when the color is only a color.
		</p>
		<Code content={`<button class="intent_negative">delete</button>`} />
		<div class="column align-items:flex-start gap_xs">
			{#each intent_variants as intent (intent)}
				{@const intent_name = `intent_${intent}`}
				<div class="row_wrap gap_xs">
					<button type="button" class={intent_name}>.{intent_name}</button>
					<button type="button" class="{intent_name} selected">.selected</button>
					<button type="button" class="{intent_name} plain">.plain</button>
					<button type="button" class={intent_name} disabled>:disabled</button>
				</div>
			{/each}
		</div>
		<div class="box width:100%">
			<ColorSchemeInput />
		</div>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="With disabled attribute" />
		<Code content={`<button disabled>\n\t:|\n</button>`} />
		<div class="column align-items:flex-start gap_xs">
			<button type="button" disabled>:|</button>
			<button type="button" disabled>a bigger disabled button</button>
		</div>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="With .selected">
			With <code>.selected</code>
		</TomeSectionHeader>
		<nav class="column align-items:flex-start gap_xs">
			<button
				type="button"
				class:selected={selected_button === 0}
				onclick={() => (selected_button = 0)}
			>
				button 0
			</button>
			<button
				type="button"
				class:selected={selected_button === 1}
				onclick={() => (selected_button = 1)}
			>
				button 1
			</button>
			<button
				type="button"
				class:selected={selected_button === 2}
				onclick={() => (selected_button = 2)}
			>
				button 2
			</button>
		</nav>
		<section>
			<Code content={`<button class="selected">...</button>`} />
			<button type="button" class="width:100% selected">a button with .selected</button>
		</section>
		<section>
			<p>
				<code>.selected</code> buttons with <code>.deselectable</code> continue to be clickable when
				selected:
			</p>
			<Code content={`<button class="selected deselectable">\n\t...\n</button>`} />
		</section>
		<section>
			<button
				type="button"
				class="width:100% deselectable"
				class:selected={selected_deselectable_button}
				onclick={() => (selected_deselectable_button = !selected_deselectable_button)}
			>
				a .deselectable{#if selected_deselectable_button}
					.selected
				{:else}
					&nbsp;unselected
				{/if} button
			</button>
			<button type="button" class="width:100% selected deselectable" disabled>
				disabled .deselectable.selected
			</button>
		</section>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="With .plain and .icon_button">
			With <code>.plain</code> and <code>.icon_button</code>
		</TomeSectionHeader>
		<Code
			content={`<button class="plain">
	+
</button>`}
		/>
		<div class="column align-items:flex-start gap_xs mb_flow">
			<button type="button" class="plain">+</button>
			<button type="button" class="plain" disabled>+</button>
		</div>
		<Code
			content={`<button class="icon_button">
	+
</button>`}
		/>
		<div class="column align-items:flex-start gap_xs mb_flow">
			<button type="button" class="icon_button">+</button>
			<button type="button" class="icon_button" disabled>+</button>
		</div>
		<Code
			content={`<button class="plain icon_button">
	+
</button>`}
		/>
		<div class="column align-items:flex-start gap_xs">
			<button type="button" class="plain icon_button">+</button>
			<button type="button" class="plain icon_button" disabled>+</button>
		</div>
		<h4><code>.selected</code> variants</h4>
		<p>
			<code>.plain</code> strips the fill, border, and shadow at rest. The fill and shadow return on
			hover, and a selected or <code>aria-pressed</code> plain button looks like any other selected
			one.
		</p>
		<Code
			content={`<button class="plain selected">
	+
</button>`}
		/>
		<button type="button" class="plain selected mb_flow">+</button>
		<Code
			content={`<button class="icon_button selected">
	+
</button>`}
		/>
		<button type="button" class="icon_button selected mb_flow">+</button>
		<Code
			content={`<button class="plain icon_button selected">
	+
</button>`}
		/>
		<button type="button" class="plain icon_button selected">+</button>
		<h4><code>.selected</code> and <code>.deselectable</code> variants</h4>
		<Code
			content={`<button class="plain selected deselectable">
	+
</button>`}
		/>
		<button type="button" class="plain selected deselectable mb_flow">+</button>
		<Code
			content={`<button class="icon_button selected deselectable">
	+
</button>`}
		/>
		<button type="button" class="icon_button selected deselectable mb_flow">+</button>
		<Code
			content={`<button class="plain icon_button selected deselectable">
	+
</button>`}
		/>
		<button type="button" class="plain icon_button selected deselectable">+</button>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="Inline buttons" />
		<p>
			Buttons are <code>inline-flex</code>: siblings in a block sit on one line, so wrap them in a
			<code>.column</code> to stack. A button inside a <code>p</code>, or one with
			<code>.inline</code> anywhere else, is <code>inline-block</code> at a compact height, so it
			sits in running text like <button type="button">this one</button>.
		</p>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="Size composites" />
		<p>
			The <TomeLink slug="classes" hash="#Composite-classes">size composite classes</TomeLink>
			<code>.sized_xs</code>, <code>.sized_sm</code>, <code>.sized_md</code>,
			<code>.sized_lg</code>, and <code>.sized_xl</code> scale buttons up and down by overriding
			custom properties for font, height, and padding.
		</p>
		<Code
			content={`<button class="sized_xs">sized_xs</button>\n<button class="sized_sm">sized_sm</button>\n<button class="sized_md">sized_md</button>\n<button class="sized_lg">sized_lg</button>\n<button class="sized_xl">sized_xl</button>`}
		/>
		<div class="row_wrap align-items:center gap_sm mb_flow">
			<button type="button" class="sized_xs">sized_xs</button>
			<button type="button" class="sized_sm">sized_sm</button>
			<button type="button" class="sized_md">sized_md</button>
			<button type="button" class="sized_lg">sized_lg</button>
			<button type="button" class="sized_xl">sized_xl</button>
		</div>
		<p>They compose with other classes like <code>.plain</code> and <code>.icon_button</code>:</p>
		<div class="row align-items:center gap_sm mb_flow">
			<button type="button" class="sized_xs icon_button plain">+</button>
			<button type="button" class="sized_sm icon_button plain">+</button>
			<button type="button" class="icon_button plain">+</button>
			<button type="button" class="sized_lg icon_button plain">+</button>
			<button type="button" class="sized_xl icon_button plain">+</button>
		</div>
		<p>Set on a container and children inherit the sizing:</p>
		<Code content={`<div class="sized_xs">...</div>`} />
		<div class="sized_xs row gap_sm">
			<button type="button">one</button>
			<button type="button" class="plain">to</button>
			<button type="button" class="palette_j">3</button>
		</div>
	</TomeSection>
</TomeContent>
