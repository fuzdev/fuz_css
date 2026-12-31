<script lang="ts">
	import Code from '@fuzdev/fuz_code/Code.svelte';
	import TomeContent from '@fuzdev/fuz_ui/TomeContent.svelte';
	import ColorSchemeInput from '@fuzdev/fuz_ui/ColorSchemeInput.svelte';
	import TomeLink from '@fuzdev/fuz_ui/TomeLink.svelte';
	import { tome_get_by_slug } from '@fuzdev/fuz_ui/tome.ts';
	import { theme_state_context } from '@fuzdev/fuz_ui/theme_state.svelte.ts';
	import TomeSectionHeader from '@fuzdev/fuz_ui/TomeSectionHeader.svelte';
	import MdnLink from '@fuzdev/fuz_ui/MdnLink.svelte';
	import TomeSection from '@fuzdev/fuz_ui/TomeSection.svelte';
	import StyleVariableButton from '@fuzdev/fuz_ui/StyleVariableButton.svelte';

	import { shade_scale_variants, alpha_variants } from '#lib/variable_data.ts';
	import { root_color_scheme } from '#routes/root_color_scheme.svelte.ts';

	// @fuz-classes shade_50
	const LIBRARY_ITEM_NAME = 'shading';

	const tome = tome_get_by_slug(LIBRARY_ITEM_NAME);

	const get_theme_state = theme_state_context.get();
	const theme_state = $derived(get_theme_state());
	const toggle_color_scheme = () => {
		theme_state.color_scheme = root_color_scheme() === 'light' ? 'dark' : 'light';
	};
</script>

<TomeContent {tome}>
	<section>
		<p>
			fuz_css offers a shading model built on <em>adaptive</em> style variables that respond to the
			<MdnLink path="Web/CSS/color-scheme" />. Adaptive means the underlying values change between
			light and dark modes to maintain consistent prominence: low numbers stay subtle, high numbers
			stay strong. Each <TomeLink slug="themes">theme</TomeLink> can implement light mode, dark
			mode, or both.
		</p>
		<p>
			Light mode's starting point is plain white documents (like paper) where we subtract light to
			create contrast and shape. Black shadows on white make natural sense; white glows are near
			invisible.
		</p>
		<p>
			Dark mode's starting point is a lightless void where we add light. Elements emit light to fill
			the darkness. White glows make natural sense; black shadows are near invisible.
		</p>
	</section>
	<TomeSection>
		<TomeSectionHeader text="The shade scale" />
		<p>
			The shade scale is the primary system for backgrounds and surfaces. The numbered shades
			between the ends are tinted by the theme's <code>hue_neutral</code> and
			<code>neutral_chroma</code> for visual cohesion; the ends are untinted by default, and
			<code>--shade_chroma_00</code> tints the ground and the surfaces raised off it. The scale also
			includes two untinted extremes (<code>shade_min</code> and <code>shade_max</code>) for maximum
			contrast needs.
		</p>
		<div class="swatch">
			{#each shade_scale_variants as shade (shade)}
				{@const name = 'shade_' + shade}
				<div>
					<div class="color" style:background-color="var(--{name})"></div>
					<small><StyleVariableButton {name} /></small>
				</div>
			{/each}
		</div>
		<TomeSection>
			<TomeSectionHeader text="Key values" />
			<ul>
				<li>
					<code>shade_min</code>: untinted surface-side extreme: white in light mode, black in dark
					mode; rarely needed directly
				</li>
				<li><code>shade_00</code>: the base background</li>
				<li>
					<code>shade_05</code>, <code>shade_10</code>, <code>shade_20</code>: opaque steps off the
					page, for a surface that shouldn't stack; the base styles use the matching
					<code>--ink_NN</code> overlays
				</li>
				<li>
					<code>shade_30</code>: the control border's base, mixed a little toward
					<code>shade_50</code> by default and all the way as <code>--contrast</code> rises
				</li>
				<li><code>shade_100</code>: the contrast-side end of the scale</li>
				<li>
					<code>shade_max</code>: untinted contrast-side extreme: black in light mode, white in dark
					mode; rarely needed
				</li>
			</ul>
		</TomeSection>
	</TomeSection>
	<section>
		<ColorSchemeInput />
		<aside class="mt_xl2 width_atmost_sm mx_auto">
			<p>
				tip: Try <button type="button" onclick={toggle_color_scheme}>toggling</button> between light
				and dark to see how the shade scale adapts. Lower numbers stay near the surface, higher
				numbers move toward maximum contrast.
			</p>
		</aside>
	</section>
	<TomeSection>
		<TomeSectionHeader text="Surfaces" />
		<p>
			Three role variables fill the surfaces above the page. Use them in your own components, and a
			theme that restyles its surfaces restyles yours too:
		</p>
		<ul>
			<li>
				<code>--surface</code>: a box embedded in the page, the fill of <code>.panel</code> and
				<code>aside</code>
			</li>
			<li>
				<code>--surface_hover</code>: a hovered row or item, the fill of a hovered table row,
				<code>summary</code>, and <code>.menuitem</code>, and of a selected <code>.menuitem</code>
			</li>
			<li>
				<code>--surface_active</code>: a pressed item, the fill of a pressed <code>summary</code> or
				<code>.menuitem</code>, and of a selected <code>.menuitem</code> while hovered
			</li>
		</ul>
		<Code
			lang="css"
			content={`.card {
	background-color: var(--surface);
}
.card > li:hover {
	background-color: var(--surface_hover);
}
.card > li:active {
	background-color: var(--surface_active);
}`}
		/>
		<p>
			The first two are <code>var(--ink_10)</code> by default and the third
			<code>var(--ink_20)</code>, translucent washes, so a surface inside a surface stays visible. A
			theme can set an opaque <code>--surface</code> instead, to make every panel a card. There a
			nested one shows no edge. The surface and the hover match by default, so a hover shows on
			what's inside a surface, not on the surface itself: for a clickable card, hover with
			<code>--surface_active</code>, where muted text falls to about 4:1, short of AA. A theme that
			colors the hover should color the press too, or it goes back to the neutral.
		</p>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="Adaptive alpha overlays (ink/paper)" />
		<p>
			The <code>ink</code> and <code>paper</code> variables provide alpha-based overlays that adapt
			to the color scheme. Unlike the opaque shade scale, these stack when nested and are used by
			composites like <code>.panel</code> and <code>.chip</code>.
		</p>
		<ul>
			<li>
				<code>--ink_NN</code> (a wash toward the text color) - darkens in light mode, lightens in
				dark mode; steps 05 to 20 fill surfaces, and 30 and up draw lines and marks
			</li>
			<li>
				<code>--paper_NN</code> (a wash toward the ground) - lightens in light mode, darkens in dark
				mode; use for surfaces that blend toward the background
			</li>
		</ul>
		<p>
			Steps 05 to 20 of <code>ink</code> take the neutral hue, so a panel matches the theme's
			<code>shade</code> scale: at the default contrast, <code>--ink_10</code> over the page lands
			close to <code>shade_10</code>. They're made for the page and the surfaces above it. The light
			scheme's tint isn't black, so over a dark or strongly colored fill it can vanish or even
			lighten: use <code>--darken_NN</code> or <code>--lighten_NN</code> there. From 30 up,
			<code>ink</code> is the same as <code>darken</code> in light mode and <code>lighten</code> in
			dark mode. <code>paper</code> is the reverse, at every step.
		</p>
		<p>
			The overlays are variables, not token classes, so reach them with a literal class
			(<code>background-color:var(--ink_10)</code>) or a <code>&lt;style&gt;</code> block. The
			<code>bg_</code> classes (<code>.bg_a_50</code>, <code>.bg_positive_50</code>) are opaque.
		</p>
		<TomeSection>
			<TomeSectionHeader text="ink (toward the text color)" />
			<p>Adaptive alpha overlays that add contrast with the surface.</p>
			<div class="overlay_swatch shade_20">
				{#each alpha_variants as v (v)}
					{@const name = 'ink_' + v}
					<div>
						<div class="overlay_color" style:background-color="var(--{name})"></div>
						<small><StyleVariableButton {name} /></small>
					</div>
				{/each}
			</div>
		</TomeSection>
		<TomeSection>
			<TomeSectionHeader text="paper (toward the ground)" />
			<p>Adaptive alpha overlays that reduce contrast with the surface.</p>
			<div class="overlay_swatch shade_20">
				{#each alpha_variants as v (v)}
					{@const name = 'paper_' + v}
					<div>
						<div class="overlay_color" style:background-color="var(--{name})"></div>
						<small><StyleVariableButton {name} /></small>
					</div>
				{/each}
			</div>
		</TomeSection>
		<TomeSection>
			<TomeSectionHeader text="Stacking behavior" />
			<p>
				Unlike the opaque shade scale, alpha overlays <strong>stack</strong> when nested. Each layer
				adds more contrast:
			</p>
			<Code
				content={`<div class="background-color:var(--ink_10) p_sm">
	<div class="background-color:var(--ink_10) p_sm">
		<div class="background-color:var(--ink_10) p_sm">
			<div class="background-color:var(--ink_10) p_sm">
				...
			</div>
		</div>
	</div>
</div>`}
			/>
			<div class="stacking_demo">
				<div class="stacking_layer">
					<span>var(--ink_10)</span>
					<div class="stacking_layer">
						<span>nested var(--ink_10)</span>
						<div class="stacking_layer">
							<span>triple nested</span>
							<div class="stacking_layer">
								<span>quadruple nested</span>
							</div>
						</div>
					</div>
				</div>
			</div>
			<p class="mt_md">
				This is useful for nested UI elements like cards within cards, or hover states inside
				elevated containers. For those, use the <a href="#Surfaces">surface</a> roles, which are ink
				overlays by default.
			</p>
		</TomeSection>
	</TomeSection>
	<section class="box">
		<ColorSchemeInput />
	</section>
	<TomeSection>
		<TomeSectionHeader text="Darken/lighten alpha overlays" />
		<p>
			The non-adaptive <code>darken_NN</code> and <code>lighten_NN</code> variables provide
			consistent darkening or lightening regardless of color scheme. These are the underlying
			primitives that <code>paper</code> and the stronger <code>ink</code> steps reference.
		</p>
		<TomeSection>
			<TomeSectionHeader text="Darken" />
			<p>Alpha overlays that always add black.</p>
			<div class="overlay_swatch shade_20">
				{#each alpha_variants as v (v)}
					{@const name = 'darken_' + v}
					<div>
						<div class="overlay_color" style:background-color="var(--{name})"></div>
						<small><StyleVariableButton {name} /></small>
					</div>
				{/each}
			</div>
		</TomeSection>
		<TomeSection>
			<TomeSectionHeader text="Lighten" />
			<p>Alpha overlays that always add white.</p>
			<div class="overlay_swatch shade_20">
				{#each alpha_variants as v (v)}
					{@const name = 'lighten_' + v}
					<div>
						<div class="overlay_color" style:background-color="var(--{name})"></div>
						<small><StyleVariableButton {name} /></small>
					</div>
				{/each}
			</div>
		</TomeSection>
		<TomeSection>
			<TomeSectionHeader text="Visual balance" />
			<p>
				Both scales are tuned for visual balance, not mathematical spacing: 0%, 3%, 6%, 12%, 21%,
				32%, 45%, 65%, 80%, 89%, 96%, 98%, 100%. This provides visually even steps across the range.
			</p>
		</TomeSection>
	</TomeSection>
	<section class="box">
		<ColorSchemeInput />
	</section>
	<TomeSection>
		<TomeSectionHeader text="When to use which" />
		<p>
			<strong>Use <code>--ink_NN</code></strong> when you need stacking behavior or are building
			nested UI:
		</p>
		<Code
			lang="css"
			content={`/* a fainter fill than a surface, stacking on the page or a surface */
background-color: var(--ink_05);`}
		/>
		<p>
			<strong>Use <code>shade_NN</code></strong> when you need explicit, predictable opaque
			surfaces:
		</p>
		<Code
			lang="css"
			content={`/* base page background */
background-color: var(--shade_00);

/* opaque border */
border-color: var(--shade_30);`}
		/>
		<p>
			The page background uses <code>shade_00</code> as the opaque base. For a panel or a hovered
			row, reach for a <a href="#Surfaces">surface</a> role before either scale.
		</p>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="Text colors" />
		<p>
			For text colors, see the <TomeLink slug="typography" hash="Text-colors">text scale</TomeLink>
			(<code>text_00</code> through <code>text_100</code>). Both scales use the same "prominence"
			semantics for light and dark modes: low numbers are subtle, high numbers are strong. They're
			separate scales because text and backgrounds have different contrast requirements.
		</p>
	</TomeSection>
</TomeContent>

<style>
	.swatch {
		font-family: var(--font_family_mono);
		margin-bottom: var(--space_md);
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
		grid-auto-flow: row;
	}
	.color {
		height: var(--input_height_compact);
	}
	small {
		height: var(--input_height_compact);
		display: flex;
		justify-content: center;
		align-items: center;
	}
	.overlay_swatch {
		font-family: var(--font_family_mono);
		margin-bottom: var(--space_md);
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
		grid-auto-flow: row;
		border-radius: var(--border_radius_xs2);
	}
	.overlay_color {
		height: var(--input_height_compact);
	}
	.stacking_demo {
		padding: var(--space_md);
		border-radius: var(--border_radius_xs);
	}
	.stacking_layer {
		padding: var(--space_md);
		border-radius: var(--border_radius_xs);
		margin-top: var(--space_sm);
		background-color: var(--ink_10);
	}
	.stacking_layer span {
		font-family: var(--font_family_mono);
		font-size: var(--font_size_sm);
	}
</style>
