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
			Most of fuz_css's color <TomeLink slug="variables" /> are computed in CSS from a few inputs,
			called <TomeLink slug="colors" hash="Color-knobs">knobs</TomeLink>. The colors use the
			<MdnLink path="Web/CSS/color_value/oklch" /> colorspace and adapt to the
			<MdnLink path="Web/CSS/color-scheme" />. In OKLCH, equal lightness looks equally light in
			every hue, so changing a hue keeps the contrast and visual weight.
		</p>
		<p>
			Hues are named with letters so that a theme can change a color without making its name wrong
			("a" is blue by default but could be any color). The intent knobs give them meaning:
			<code>--hue_accent</code> (links, focus, selection, selected states - what other systems call
			"primary") defaults to <code>--hue_a</code>, <code>--hue_negative</code> to
			<code>--hue_c</code>, and so on. Change an intent to recolor only that meaning, or a letter to
			recolor everything that uses it.
		</p>
	</section>
	<TomeSection>
		<TomeSectionHeader text="Hue variables" />
		<p>
			Hue variables contain a single OKLCH <MdnLink path="Web/CSS/hue" /> angle. Every hue has the
			same lightness and chroma at each stop, so setting the angle is enough to change a color. The
			exception is brown (<code>f</code>), which has less chroma, because no hue angle looks brown
			at full palette chroma.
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
			with 50 at the middle of the ramp. Stop 60 is the first that's safe for text: links, the
			labels of colored <TomeLink slug="chips" />, and the fill of a selected
			<code>.palette_X</code> button use it. The labels of <code>.palette_X</code>
			<TomeLink slug="buttons" /> use 70, because the tint behind them gets stronger on hover and
			press. <code>gate_theme</code> checks all of these for AA contrast.
		</p>
		<p>
			Stops 60 and up are readable as text on the page, on inline <code>code</code>, a
			<code>.panel</code>, an <code>aside</code>, a hovered row, or <code>shade_10</code>, and on a
			panel inside any of those. For every hue, the CSS strengthens stop 60 if needed to reach 4.5:1
			on all of these, and shifts the stops past it to keep their order. High contrast raises it to
			6:1 on a single surface, about 7.5:1 on the page in light. Some themes can still fall short,
			so <code>gate_theme</code> measures the result - see
			<TomeLink slug="themes" hash="Contrast">theme contrast</TomeLink>.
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
			Use an intent when the color has a meaning, like an error or a success, and a letter when it
			doesn't. A theme can then recolor the meaning without recoloring every use of the letter. The
			classes follow the palette's: <code>.positive_50</code> sets the text color and
			<code>.bg_positive_50</code> the background, and the border, outline, and shadow families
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
			<code>.intent_caution</code>, and <code>.intent_info</code> color an element by its meaning.
			On most elements, the class sets the text color to stop 60, which is readable on the page and
			the surfaces above it:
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
			<TomeLink slug="chips" hash="#Intent-chips">chip</TomeLink>, an intent class works like a
			<code>.palette_X</code> class, with the intent's colors. Form fields (<code>input</code>,
			<code>textarea</code>, <code>select</code>) ignore it, so typed text keeps its color. To mark
			a field as invalid, use <code>aria-invalid="true"</code>, which makes its border and focus
			ring negative.
		</p>
		<p>
			Color alone says nothing to assistive technology, so pair an intent with words or ARIA - a
			<code>role="alert"</code> on an error that appears, or a label that names the state. The class
			sets <code>color</code>, so the text inside follows it while a nested <code>code</code>,
			<code>label</code>, link, or control keeps its own color.
		</p>
		<p>
			The <code>.palette_X</code> and <code>.intent_X</code> classes set <code>--tone_10</code>,
			<code>--tone_60</code>, and <code>--tone_70</code> to stops of their scale, and each component
			reads the stops it needs. A <code>.palette_X</code> class colors only buttons and chips, while
			an <code>.intent_X</code> class also colors the text of other elements, except form fields and
			disabled labels.
		</p>
		<p>
			A class name built at runtime, like <code>{'intent_{kind}'}</code>, colors a button or chip
			without a hint, because buttons and chips include the rules for all of these classes. For
			text, add a <code>@fuz-classes</code> hint naming each intent it can produce.
		</p>
		<p>
			You can't add intents of your own, because a theme would have no knob for their hue. For a
			meaning fuz_css doesn't name, use a palette letter (<code>.palette_d</code>).
		</p>
	</TomeSection>
	<section class="box">
		<ColorSchemeInput />
	</section>
	<TomeSection>
		<TomeSectionHeader text="Color knobs" />
		<p>
			A <TomeLink slug="themes">theme</TomeLink> sets these knobs, and the first few are enough for
			most themes:
		</p>
		<ul>
			<li>
				intent hues - <code>--hue_accent</code>, <code>--hue_positive</code>,
				<code>--hue_negative</code>, <code>--hue_caution</code>, <code>--hue_info</code> - each
				pointing a meaning at a palette letter (<code>var(--hue_c)</code>) or a literal angle, and
				deriving its full stop scale (<code>--accent_00</code> … <code>--accent_100</code>)
			</li>
			<li>
				<code>--hue_neutral</code> + <code>--neutral_chroma</code> - the hue and strength of the
				tint in surfaces, text, and borders. Shadows use only the hue. This chroma isn't clamped as
				the palette's is, so a strong tint can clip: at the default ramps some hues, cyans first,
				clip from about 0.08, and sooner with more contrast or a moved lightness ramp.
				<code>gate_theme</code> reports it for the shade and text stops, but not for the
				<code>border_color_NN</code> stops. Those are tinted more strongly, so in light a cyan
				neutral clips them even at the default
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
				<code>--hue_a</code> … <code>--hue_j</code> - the palette letters' angles. Changing one
				recolors every use of that letter, so most themes change intents instead
			</li>
		</ul>
		<p>
			The intermediate values between the knobs and the color stops are internal, spelled with a
			leading underscore (<code>--_palette_lightness_30</code>, <code>--_palette_chroma_50</code>,
			…). A theme can't set them, but it can set an individual color stop like
			<code>--palette_a_50</code>.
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
