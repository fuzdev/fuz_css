<script lang="ts">
	import TomeContent from '@fuzdev/fuz_ui/TomeContent.svelte';
	import { tome_get_by_slug } from '@fuzdev/fuz_ui/tome.ts';
	import TomeLink from '@fuzdev/fuz_ui/TomeLink.svelte';
	import MdnLink from '@fuzdev/fuz_ui/MdnLink.svelte';
	import ColorSchemeInput from '@fuzdev/fuz_ui/ColorSchemeInput.svelte';
	import TomeSectionHeader from '@fuzdev/fuz_ui/TomeSectionHeader.svelte';
	import TomeSection from '@fuzdev/fuz_ui/TomeSection.svelte';
	import Code from '@fuzdev/fuz_code/Code.svelte';

	import HueSwatch from './HueSwatch.svelte';
	import ColorSwatch from './ColorSwatch.svelte';
	import {
		palette_variants,
		intent_variants,
		intent_hue_defaults,
		format_palette_gloss
	} from '#lib/variable_data.ts';

	const LIBRARY_ITEM_NAME = 'colors';

	const tome = tome_get_by_slug(LIBRARY_ITEM_NAME);

	// TODO button to add an inline hue input for runtime modification of the theme
</script>

<TomeContent {tome}>
	<section>
		<p>
			fuz_css's colors are <em>derived</em>: a handful of high-leverage
			<TomeLink slug="colors" hash="Color-knobs">knobs</TomeLink> produce every color
			<TomeLink slug="variables" /> in pure CSS, in the <MdnLink path="Web/CSS/color_value/oklch" />
			colorspace, adapting to the <MdnLink path="Web/CSS/color-scheme" /> automatically. OKLCH
			lightness is perceptually uniform (equal lightness reads equally light in every hue), so
			rotating a hue knob is safe: contrast and visual weight hold.
		</p>
		<p>
			Hues use letters so themes can reassign colors without breaking semantics ("a" is blue by
			default but could be any color). Meaning attaches through the intent knobs layered on top:
			<code>--hue_accent</code> (links, focus, selection, selected states - what other systems call
			"primary") defaults to <code>--hue_a</code>, <code>--hue_negative</code> to
			<code>--hue_c</code>, and so on. Retarget an intent to move just that meaning; rotate a letter
			to move the palette.
		</p>
	</section>
	<TomeSection>
		<TomeSectionHeader text="Hue variables" />
		<p>
			Hue variables contain a single OKLCH <MdnLink path="Web/CSS/hue" /> angle. Because lightness
			and chroma are shared across all hues at each stop, the scales are interchangeable: setting a
			hue alone is enough, no per-hue tuning required. The one deliberate exception is the per-slot
			chroma multiplier - the brown slot ships muted because no hue angle renders brown at full
			palette chroma.
		</p>
		<p>
			Hue variables are also useful to construct custom colors not covered by the palette. For
			example, fuz_css's selection color derives from <code>--hue_accent</code> (try selecting some
			text - <span class="accent_60">same hue!</span>).
		</p>
		<p>Hue variables are the same in both light and dark modes (non-adaptive).</p>
		<ul class="palette unstyled">
			{#each palette_variants as letter (letter)}
				<HueSwatch {letter} description={format_palette_gloss(letter)} />
			{/each}
		</ul>
	</TomeSection>
	<section class="box">
		<ColorSchemeInput />
	</section>
	<TomeSection>
		<TomeSectionHeader text="Palette variables" />
		<p>
			Each hue has intensity variants from subtle to bold (00, 05, 10, 20, ..., 80, 90, 95, 100),
			with 50 at the middle of the ramp. The 60 variant is the text-safe stop: links, the labels of
			colored <TomeLink slug="chips" />, and a selected <code>.palette_X</code> button's fill use
			it. <code>.palette_X</code> <TomeLink slug="buttons" /> label at 70, one step further, since
			their own tint deepens behind the label as it's hovered and pressed. <code>gate_theme</code>
			holds all of these pairings to AA.
		</p>
		<p>
			From 60 up, a color reads as text on the page, on inline <code>code</code>, a
			<code>.panel</code>, an <code>aside</code>, a hovered row, or <code>shade_10</code>, and on a
			panel inside any of those. The CSS solves this from the theme's own ground, for every hue:
			stop 60 is the stronger of the theme's ramp and the lightness that reaches 4.5:1 on the
			hardest of those surfaces, and the stops past it shift to keep their order. High contrast
			raises it to 6:1 on a single surface, about 7.5:1 on the page in light. A theme can still fall
			short with a ground near mid lightness, a text color, color stop, or <code>panel_fill</code>
			it sets directly, a chroma scale above 1, or a very strong <code>--neutral_chroma</code>, so
			<code>gate_theme</code> measures the result.
		</p>
		<p>
			Palette variables work for both text and backgrounds through utility classes:
			<code>.color_a_50</code> sets the text color and <code>.bg_a_50</code> the background, and the
			<a href="#Intent-variables">intent scales</a> below do the same. The
			<TomeLink slug="shading">shade</TomeLink> and
			<TomeLink slug="typography" hash="Text-colors">text</TomeLink> scales are split by role
			instead, one for surfaces and one for text.
		</p>
		<p>
			Palette stops are adaptive: they switch between light and dark ramps based on the color scheme
			of the page, or of the
			<TomeLink slug="themes" hash="Dark-and-light-sections">section</TomeLink> they're in. There
			are no absolute variants; for a color that doesn't adapt, write the literal color or define
			one custom property.
		</p>
		<ul class="palette unstyled pt_xl2">
			{#each palette_variants as letter (letter)}
				<ColorSwatch prefix="palette_{letter}" />
			{/each}
		</ul>
	</TomeSection>
	<section class="box">
		<ColorSchemeInput />
	</section>
	<TomeSection>
		<TomeSectionHeader text="Intent variables" />
		<p>
			Intent scales name colors by meaning: <code>--accent_NN</code>, <code>--positive_NN</code>,
			<code>--negative_NN</code>, <code>--caution_NN</code>, and <code>--info_NN</code>, with the
			palette's stops, derived through the same ramps from each intent's hue knob
			(<code>--hue_accent</code> and the rest). Each hue binds to a palette letter by default, so an
			intent scale matches its letter's until a theme rebinds it:
			{#each intent_variants as intent, i (intent)}
				{i ? ', ' : ''}<code>{intent}</code> → <code>{intent_hue_defaults[intent]}</code>
			{/each}.
		</p>
		<p>
			Reach for an intent when the color carries meaning, like an error or a success, and for a
			letter when it's only a color, so a theme can move the meaning without recoloring every use of
			the letter. The classes follow the palette's: <code>.positive_50</code> sets the text color
			and <code>.bg_positive_50</code> the background, and the border, outline, and shadow families
			follow too: <code>.border_negative_50</code>, <code>.outline_accent_60</code>,
			<code>.shadow_negative_40</code>. For text that carries the meaning, the
			<a href="#Intent-classes">intent classes</a> below pick the stop for you.
		</p>
		<ul class="palette unstyled pt_xl2">
			{#each intent_variants as intent (intent)}
				<ColorSwatch prefix={intent} />
			{/each}
		</ul>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="Intent classes" />
		<p>
			<code>.intent_accent</code>, <code>.intent_positive</code>, <code>.intent_negative</code>,
			<code>.intent_caution</code>, and <code>.intent_info</code> say what an element means, and the
			element decides how to show it. On most elements the class colors the text at stop 60, the
			stop that reads as text on the page and the surfaces above it, so an error message needs no
			stop picked:
		</p>
		<Code content={`<p class="intent_negative">Couldn't save that.</p>`} />
		{#each intent_variants as intent (intent)}
			<p class="intent_{intent}">
				<code>.intent_{intent}</code> colors this text, while <a href="#Intent-classes">a link</a>,
				a <button type="button">button</button>, and an
				<input class="inline" value="input" aria-label="an input" /> inside it keep their own colors
			</p>
		{/each}
		<p>
			On a <TomeLink slug="buttons" hash="#Intent-buttons">button</TomeLink> or a
			<TomeLink slug="chips" hash="#Intent-chips">chip</TomeLink> an intent looks the way a
			<code>.palette_X</code> class does, in the intent's own scale, so a theme that moves the
			meaning to another hue moves them too. Form fields (<code>input</code>, <code>textarea</code>,
			<code>select</code>) ignore the class and keep the text people type, and
			<code>aria-invalid="true"</code> already marks an invalid field negative.
		</p>
		<p>
			Color alone says nothing to assistive technology, so pair an intent with words or ARIA - a
			<code>role="alert"</code> on an error that appears, or a label that names the state. The class
			sets <code>color</code>, so the text inside follows it while a nested <code>code</code>,
			<code>label</code>, link, or control keeps its own color.
		</p>
		<p>
			<code>.palette_X</code> and <code>.intent_X</code> are the tone classes: each puts its own
			scale in effect as a tone, the <code>--tone_10</code>, <code>--tone_60</code>, and
			<code>--tone_70</code> stops, and each component reads the stops it needs, so the element
			picks the stop rather than the author. A <code>.palette_X</code> colors buttons and chips
			only, while an <code>.intent_X</code> colors any element. Buttons and chips ship the rules for
			every tone class, so a class name built at runtime colors them, but text needs a
			<code>@fuz-classes</code> hint naming the intents a computed name
			(<code>{'intent_{kind}'}</code>) can produce.
		</p>
		<p>
			The intents are a closed set. For a meaning fuz_css doesn't name, use a palette letter
			(<code>.palette_d</code>): an intent of your own would have no hue knob for a theme to move,
			so the letter says everything it could.
		</p>
	</TomeSection>
	<section class="box">
		<ColorSchemeInput />
	</section>
	<TomeSection>
		<TomeSectionHeader text="Color knobs" />
		<p>
			The knobs are the <TomeLink slug="themes">theme</TomeLink> API, and the first few carry most
			themes:
		</p>
		<ul>
			<li>
				intent hues - <code>--hue_accent</code>, <code>--hue_positive</code>,
				<code>--hue_negative</code>, <code>--hue_caution</code>, <code>--hue_info</code> - each
				pointing a meaning at a palette letter (<code>var(--hue_c)</code>) or a literal angle, and
				deriving its full stop scale (<code>--accent_00</code> … <code>--accent_100</code>)
			</li>
			<li>
				<code>--hue_neutral</code> + <code>--neutral_chroma</code> - the temperature and strength of
				the surface, text, and border tints (the neutral intent, whose scales are the shade and text
				ramps). Shadow tints take the hue alone. The chroma isn't clamped as the palette's is: at
				the default ramps some hues, cyans first, clip from about 0.08, and sooner with more
				contrast or a moved lightness ramp. <code>gate_theme</code> reports it for the shade and
				text stops, not for the <code>border_color_NN</code> stops, which carry more of the tint, so
				in light a cyan neutral clips them even at the default
			</li>
			<li>
				<code>--chroma_scale</code> - one multiplier from grayscale (0) through calm (1) to vivid
				(above 1, deliberately clipping the weakest hues)
			</li>
			<li>
				lightness ramps - <code>--palette_lightness_00</code>/<code>_100</code>/<code>_curve</code>
				(and the same trio for <code>shade_</code> and <code>text_</code>): the endpoint stops plus
				a curve exponent bending the ramp between them, per color scheme
			</li>
			<li>
				<code>--contrast</code> - 0 to 1, how far the page ground moves toward white (light) or
				near-black (dark), bending the shade and text curves with it and raising the contrast
				colored text holds; the high contrast modifier sets 0.5, and the knob's range stops at 0.75
			</li>
			<li>
				<code>--shade_chroma_00</code> - the page ground's own tint, fading over the surfaces raised
				off it, held to what the ground's lightness can carry in sRGB
			</li>
			<li>
				chroma curve - <code>--palette_chroma_min</code>/<code>_max</code> and
				<code>--chroma_curve</code>: a mid-peaked curve, held at each stop to the chroma every hue
				has in sRGB at that lightness - the clamp is part of the CSS, so it follows any hue or ramp
				a theme sets, and <code>--chroma_scale</code> above 1 pushes past it
			</li>
			<li>
				per-slot chroma multipliers - <code>--palette_a_chroma_scale</code> …
				<code>--palette_j_chroma_scale</code>, each multiplying one letter's chroma under
				<code>--chroma_scale</code>. An intent bound to a letter shares only its hue angle, so one
				bound to the muted brown slot renders at full palette chroma. To carry the mute over, set
				every stop of the intent to the letter's (<code>--accent_60</code> to
				<code>var(--palette_f_60)</code>, and so on)
			</li>
			<li>
				<code>--hue_a</code> … <code>--hue_j</code> - the palette letters' angles. Rotating one
				recolors every use of that letter, so registered themes leave them alone and move intents
				instead
			</li>
		</ul>
		<p>
			The intermediate values between the knobs and the color stops are internal, spelled with a
			leading underscore (<code>--_palette_lightness_30</code>, <code>--_palette_chroma_50</code>,
			…). A theme can't set them - it steers the ramps through these knobs, and can still pin an
			individual color stop like <code>--palette_a_50</code>.
		</p>
		<Code
			lang="ts"
			content={`// a warm, slightly vivid theme in three moves
const warm_theme: Theme = {
	name: 'warm',
	variables: [
		{name: 'hue_neutral', base: '55'},
		{name: 'neutral_chroma', base: '0.03'},
		{name: 'chroma_scale', base: '1.15'},
	],
};`}
		/>
	</TomeSection>
</TomeContent>

<style>
	.palette {
		width: 100%;
	}
</style>
