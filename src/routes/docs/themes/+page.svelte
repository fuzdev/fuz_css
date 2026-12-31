<script lang="ts" module>
	import { BROWSER } from 'esm-env';

	import {
		ThemeEditorState,
		create_rooted_theme_editor,
		type ThemeEditorSnapshotData
	} from '#routes/theme_editor_state.svelte.ts';
	import { site_themes } from '#routes/site_themes.ts';
	import { UNSAVED_THEME_NAME } from '#routes/theme_draft.ts';

	const create_editor = (): ThemeEditorState => new ThemeEditorState({ themes: site_themes });

	// one editor per browser session, so a draft survives navigating to another
	// page and back by link - the page component is recreated, and the
	// snapshot below only covers history navigation; rooted, since the page
	// instance that first creates it is destroyed by that navigation
	let session_editor: ThemeEditorState | null = null;
</script>

<script lang="ts">
	import TomeContent from '@fuzdev/fuz_ui/TomeContent.svelte';
	import { tome_get_by_slug } from '@fuzdev/fuz_ui/tome.ts';
	import ColorSchemeInput from '@fuzdev/fuz_ui/ColorSchemeInput.svelte';
	import ContrastInput from '@fuzdev/fuz_ui/ContrastInput.svelte';
	import TomeLink from '@fuzdev/fuz_ui/TomeLink.svelte';
	import TomeSectionHeader from '@fuzdev/fuz_ui/TomeSectionHeader.svelte';
	import TomeSection from '@fuzdev/fuz_ui/TomeSection.svelte';
	import ThemeInput from '@fuzdev/fuz_ui/ThemeInput.svelte';
	import MdnLink from '@fuzdev/fuz_ui/MdnLink.svelte';
	import ModuleLink from '@fuzdev/fuz_ui/ModuleLink.svelte';
	import Code from '@fuzdev/fuz_code/Code.svelte';
	import { theme_state_context } from '@fuzdev/fuz_ui/theme_state.svelte.ts';

	import type { Theme } from '#lib/variable.ts';
	import ThemeEditor from '#routes/ThemeEditor.svelte';
	import ThemePreview from '#routes/ThemePreview.svelte';
	import GroundSamples from '#routes/GroundSamples.svelte';
	import { snapshot } from '$app/navigation';

	const LIBRARY_ITEM_NAME = 'themes';

	const tome = tome_get_by_slug(LIBRARY_ITEM_NAME);

	const get_theme_state = theme_state_context.get();
	const theme_state = get_theme_state();

	// the server renders a fresh editor per request; the browser keeps one
	const editor = BROWSER
		? (session_editor ??= create_rooted_theme_editor({ themes: site_themes }))
		: create_editor();

	// adopt whatever the page already applies - a theme persisted from an
	// earlier visit - before the effect below starts writing; a dirty editor
	// keeps its draft
	editor.sync_applied_theme(theme_state.theme);

	// the applied theme renders through the layout's ThemeRoot onto `:root`,
	// so the whole page rethemes live, the editor included
	$effect(() => {
		theme_state.theme = editor.picked_theme;
	});

	// passed as ThemeInput's `select` (not `onselect`, which collides with the
	// DOM handler type in its menu-attribute props): loads the picked theme
	// into the editor behind the dirty-draft guard
	const select_theme = (theme: Theme): void => {
		// eslint-disable-next-line no-alert -- deliberate guard against silently discarding edits
		editor.load_theme_guarded(theme, (message) => confirm(message));
	};

	// persist the in-progress theme across history navigation and reloads; an
	// explicit id, since the default call-site id changes between deployments
	snapshot<ThemeEditorSnapshotData>({
		id: 'theme_editor',
		capture: () => editor.to_snapshot(),
		restore: (data) => editor.restore_snapshot(data)
	});
</script>

<TomeContent {tome}>
	<TomeSection>
		<TomeSectionHeader text="Themes" />
		<p>
			A theme is a set of <em>knob</em> values, not a stylesheet: plain data naming
			<TomeLink slug="variables" />, where a handful of high-leverage knobs (hue angles,
			<code>chroma_scale</code>, the lightness curves - see <TomeLink slug="colors" />) reshape
			everything derived from them. Selecting a theme applies it to this whole website and loads its
			knobs into the <a href="#Theme-editor">editor</a> below.
		</p>
		<!-- the controls get their own right-justified row above the picker and
			preview, so they can reach left over the picker without forcing a wrap -->
		<div class="row_wrap justify-content:flex-end align-items:flex-start gap_lg mb_flow">
			<div>
				<div class="title text-align:center pb_xs3">Contrast</div>
				<ContrastInput />
			</div>
			<div>
				<div class="title text-align:center pb_xs3">Color scheme</div>
				<ColorSchemeInput />
			</div>
		</div>
		<!-- the picker shares a row with the preview, which wraps below it on
			narrow screens -->
		<div class="display:flex flex-wrap:wrap align-items:flex-start gap_lg mb_flow">
			<div class="width_atmost_xs flex:1">
				<div class="title text-align:center pb_xs3">Theme</div>
				<ThemeInput
					themes={editor.picker_themes}
					selected_theme={{ theme: editor.picked_theme }}
					select={select_theme}
				/>
			</div>
			<div class="theme-preview-column">
				<ThemePreview
					theme={editor.picked_theme}
					edited_from={editor.dirty ? editor.base_theme : null}
				>
					{#snippet link()}<TomeLink slug="colors" class="">a link</TomeLink>{/snippet}
				</ThemePreview>
			</div>
		</div>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="Contrast" />
		<p>
			Text holds its contrast without a setting. Muted text (<code>text_50</code>) and up reads at
			4.5:1 or better on the page and on any one surface above it.
			<TomeLink slug="colors" hash="#Palette-variables">Colored text</TomeLink> at stop 60 and up
			also reads on a surface inside a surface. The CSS solves both from the ground a theme picks. A
			theme can still fall short with a ground near mid lightness, a text color, color stop, or
			<code>surface</code> it sets directly, a chroma scale above 1, or a very strong
			<code>--neutral_chroma</code>, so <code>gate_theme</code> measures the result.
		</p>
		<p>
			<code>--contrast</code> strengthens whatever theme it sits on, from 0 to 1. The page ground
			moves toward white in light or near-black in dark, text and control borders move away from it,
			and the surfaces above the page stay close to it. It's a knob, so a theme may set its own.
		</p>
		<p>
			The contrast picker above composes the high contrast modifier over the picked theme, as
			<code>compose_themes(theme, high_contrast_theme)</code> does in code with the modifier from
			<ModuleLink module_path="themes/high_contrast.ts" />, so every theme gets a high contrast
			variant for free. It sets <code>--contrast</code> to 0.5, replacing the theme's own value,
			which raises neutral text to 7:1 and colored text to 6:1, and it underlines links, all but the
			current page's.
		</p>
		<p>
			A reader whose OS asks for more contrast (<MdnLink path="Web/CSS/@media/prefers-contrast" />)
			gets the same result with nothing to pick. The larger of that and the theme's own contrast
			applies, so a theme can go further but can't turn the preference down.
		</p>
		<p>
			A role a theme pins to a literal color, like <code>border_color</code> at
			<code>#b5b5b5</code>, doesn't follow <code>--contrast</code>, so it can fall under the high
			contrast floors. A build gates the theme as authored and won't say so. To check it, gate the
			composition too: <code>compile_theme(compose_themes(theme, high_contrast_theme))</code>. If
			the theme references variables of your own, pass them as <code>{'{variables}'}</code>, or the
			roles that use them go unchecked.
		</p>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="Color scheme" />
		<p>
			Light and dark are color schemes within a theme (<MdnLink path="Web/CSS/color-scheme" />), not
			separate themes: each variable carries a <code>base</code> value that applies in both and an
			optional <code>dark</code> value that replaces it in dark mode, so any theme can implement
			dark mode. The scheme follows <MdnLink path="Web/CSS/@media/prefers-color-scheme" /> by
			default. To set it manually, add the <code>dark</code> or <code>light</code> class to the root
			<code>html</code> element, or use a component like
			<a href="https://github.com/fuzdev/fuz_ui/blob/main/src/lib/ColorSchemeInput.svelte">
				<code>ColorSchemeInput</code>
			</a>
			(the picker at the top of this page) from the companion Svelte library
			<a href="https://ui.fuz.dev/">fuz_ui</a>.
		</p>
		<p>
			A theme can instead take a single-scheme stance with <code>scheme: 'light' | 'dark'</code>:
			its one appearance renders in both color schemes, and <code>color-scheme</code> is pinned to
			match. The phosphor and marquee themes are dark-only this way, since a CRT and a lit sign have
			no daytime appearance. Every other theme is dual-scheme, parchment included, whose dark
			appearance is the same page by candlelight.
		</p>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="Dark and light sections" />
		<p>
			The same <code>dark</code> and <code>light</code> classes work on any other element, which
			then renders as a page in that scheme would, whatever the page around it is. The section
			paints its own ground and text color, and the theme, its links, controls, and shadows all
			follow. Switch this page's scheme and the samples keep theirs:
		</p>
		<GroundSamples />
		<p>
			Color knobs set on the section re-derive everything inside it, as the third sample does, so a
			brand color becomes a ground with three of them. Text on it still reads unless the color is
			near mid lightness, since its contrast is solved from the section's own ground. Use
			<code>light</code> for a light brand color and <code>dark</code> for a dark one. Sections
			nest, and the innermost class wins.
		</p>
		<ul>
			<li>
				Hues, chroma scales, and <code>--contrast</code> inherit from the page. Variables that
				depend on the scheme, like <code>--shade_lightness_00</code> or <code>--link_color</code>,
				start over from the theme, as does anything else the theme sets. So one your own CSS sets on
				<code>:root</code> may not reach a section. Set it in a
				<a href="#Applying-a-theme">theme</a>, or on the section too.
			</li>
			<li>
				An intent's hue inherits as a number unless the theme sets it, and so does the neutral's, so
				on a section set <code>--hue_accent</code> or <code>--hue_neutral</code> rather than the
				letter it's bound to.
			</li>
			<li>
				Put the class on a wrapper rather than on a <code>.panel</code> or another element with a
				fill of its own, which would cover the section's ground.
			</li>
			<li>
				The <code>dark:</code> and <code>light:</code> class modifiers follow the page's scheme, not
				a section's.
			</li>
			<li>
				Under a theme with a single-scheme stance, a section keeps the theme's one appearance.
			</li>
		</ul>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="Applying a theme" />
		<p>
			A theme applies at build time or at runtime, and most projects want build time. Every theme on
			this page ships as its own module under <code>themes/</code>.
			<ModuleLink module_path="themes.ts" /> holds <code>default_themes</code>, the plain ones a
			picker can offer in any app, and <ModuleLink module_path="exemplar_themes.ts" /> holds the
			rest.
		</p>
		<p>
			Pass a theme to the <TomeLink slug="setup">Vite plugin</TomeLink> and its values bake into the
			generated CSS - no runtime rendering, no JS shipped, and the output stays tree-shaken:
		</p>
		<Code
			lang="ts"
			content={`// vite.config.ts
import {defineConfig} from 'vite';
import {vite_plugin_fuz_css} from '@fuzdev/fuz_css/vite_plugin_fuz_css.ts';
import {phosphor_theme} from '@fuzdev/fuz_css/themes/phosphor.ts';

export default defineConfig({plugins: [vite_plugin_fuz_css({theme: phosphor_theme})]});`}
		/>
		<p>
			The theme's variables replace the defaults by name, so it composes with the
			<code>variables</code> option, and a stance mirrors the configured variables. They also render
			into the <code>fuz.theme.baked</code> cascade layer, above the OS preference mappings and with
			<code>color-scheme</code> pinned for a stance, so a baked theme behaves the same as one
			applied at runtime.
		</p>
		<p>
			For runtime switching - a picker, or a theme loaded per user - use <code>ThemeRoot</code> from
			<a href="https://ui.fuz.dev/">fuz_ui</a>, which renders the theme to a
			<code>&lt;style&gt;</code> element in the <code>fuz.theme</code> layer. The two paths compose:
			a runtime theme overrides a baked one, since a layer's direct styles outrank its sublayers.
			Pass it your registry as <code>themes</code> so a picked theme persists by name, and
			<code>resolve_theme=&lbrace;resolve_theme_stance&rbrace;</code> from
			<ModuleLink module_path="theme_stance.ts" /> so a single-scheme theme like phosphor renders
			its one appearance in both schemes.
		</p>
		<p>
			Outside Svelte, <code>render_theme_style(theme)</code> in
			<ModuleLink module_path="theme.ts" /> returns the same CSS for any framework. Resolve a
			single-scheme theme first: <code>resolve_theme_stance(theme)</code> returns it with a
			<code>scheme_mirror</code> beside it, ready for <code>render_theme_style(resolved)</code>. The
			mirror is computed where the theme renders, so a saved theme stays plain data and never
			carries a stale copy.
		</p>
		<p>
			Knobs take effect at the root: the derived color stops compute on <code>:root</code> and
			descendants inherit the result, so setting a knob like <code>--chroma_scale</code> on an
			ordinary element changes nothing below it. Set knobs through a theme, or color knobs on a
			<a href="#Dark-and-light-sections">dark or light section</a>. When some other subtree needs
			its own color,
			<TomeLink slug="variables" hash="Where-a-variable-works">
				set the variable its styles read
			</TomeLink> there instead.
		</p>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="A brand theme" />
		<p>
			A brand is a <code>theme</code> plus your own <code>variables</code>. The theme turns
			fuz_css's knobs, and <code>variables</code> declares the brand's own colors for the theme and
			your CSS to reference:
		</p>
		<Code
			lang="ts"
			content={`// vite.config.ts
import {defineConfig} from 'vite';
import {vite_plugin_fuz_css} from '@fuzdev/fuz_css/vite_plugin_fuz_css.ts';
import type {Theme} from '@fuzdev/fuz_css/variable.ts';

const harbor_theme: Theme = {
	name: 'harbor',
	variables: [
		{name: 'hue_accent', base: 'var(--hue_j)'},
		{name: 'hue_neutral', base: 'var(--hue_a)'},
		{name: 'shade_lightness_00', base: '0.955', dark: '0.19'},
		{name: 'shade_chroma_00', base: '0.008'},
		{name: 'border_color', base: 'var(--harbor_line)'},
		{name: 'font_family_serif', base: "'Harbor Serif', Georgia, serif"},
		{name: 'heading_font_weight', base: '600'}
	]
};

export default defineConfig({
	plugins: [
		vite_plugin_fuz_css({
			theme: harbor_theme,
			variables: [
				{name: 'harbor_line', base: '#adbccb', dark: '#46586a'},
				{name: 'harbor_brass', base: '#b08d3c'}
			]
		})
	]
});`}
		/>
		<ul>
			<li>
				<strong>Accent</strong>: set <code>hue_accent</code> to the palette letter nearest the brand
				color, or to a hue angle. Links, focus, and selection follow it.
			</li>
			<li>
				<strong>Status hues</strong>: <code>b</code> is positive, <code>c</code> negative,
				<code>h</code> caution, and <code>i</code> info. An accent on one of them makes links read
				as that status, and the lint warns. Move the status to another letter, as
				<code>hue_positive</code> at <code>var(--hue_j)</code> does under a green accent. Parchment
				moves negative and caution off its red one.
			</li>
			<li>
				<strong>Ground</strong>: tint the page through the neutral knobs rather than a hex, so the
				surfaces, text, and borders derived from it follow. <code>hue_neutral</code> is their hue,
				<code>neutral_chroma</code> how much of it the surfaces and text carry, and
				<code>shade_lightness_00</code> and <code>shade_chroma_00</code> are the page itself.
			</li>
			<li>
				<strong>Dark</strong>: a <code>base</code> value applies in both schemes, so give the
				ground's lightness both slots. The lint warns when it has only one, and names the default's
				dark value to copy. A role given only a base color keeps it in dark too. The gates catch
				that where they measure the role, like <code>text_color</code> or <code>surface</code>, and
				nothing does for one like <code>caret_color</code>.
			</li>
			<li>
				<strong>Fonts</strong>: <code>@font-face</code> stays in your CSS, and the theme points
				<code>font_family_serif</code> (headings by default) and <code>font_family_sans</code> (body
				text) at the faces. <code>heading_font_weight</code> gives every heading one weight.
			</li>
			<li>
				<strong>Brand colors</strong>: a role that points at one, like <code>border_color</code>
				above, is measured by the <a href="#Checking-a-theme">gates</a>, and no longer follows
				<a href="#Contrast"><code>--contrast</code></a>. A brand hairline often sits below the
				border floor, which the build reports as a warning. Retune it, or accept it with
				<code>theme_waivers</code>.
			</li>
		</ul>
		<p>
			A runtime theme from <code>ThemeRoot</code> sets its own variables over the baked ones and
			leaves the rest. So the base theme, which sets none, renders as your brand, and any other
			theme renders as a blend of the two.
		</p>
		<p>
			Set fuz_css's variables in the theme rather than in your own <code>:root</code> CSS. An
			unlayered rule there outranks the theme, and neither the lint nor the gates see it.
		</p>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="Theme editor" />
		<p>
			Drag a knob and the whole page rethemes live. Extreme values can make the page hard to read,
			which is an honest signal, not a bug. Every edit updates a temporary "{UNSAVED_THEME_NAME}"
			theme in the picker above; it survives navigating away and back, but copy the
			<code>Theme</code> object from the output below to keep it.
		</p>
		<ThemeEditor {editor} />
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="Checking a theme" />
		<p>
			A build checks the theme it bakes and reports what it finds as warnings, and as errors for a
			broken theme. The editor above runs the same checks on every edit, and two functions run them
			in code.
		</p>
		<p>
			<code>lint_theme(theme)</code> in <ModuleLink module_path="theme_lint.ts" /> reads the values
			as written. An unknown variable name or a malformed theme is an error. The rest are warnings:
			a knob value of the wrong type or outside its range, a reference to a variable that doesn't
			exist, an end of a lightness ramp with no dark value, a dark value in a single-scheme theme,
			an accent too close to a status hue, and a contextual
			<TomeLink slug="variables" hash="Hooks">hook</TomeLink>, which belongs on an element.
		</p>
		<p>
			<code>gate_theme(theme)</code> in <ModuleLink module_path="theme_gates.ts" /> measures the
			colors those values render:
		</p>
		<ul>
			<li>
				<strong>Contrast</strong>: text, links, borders, fills, and colored labels against the page
				and the surfaces above it, body text while it's selected, and text on a
				<code>surface</code>, <code>surface_hover</code>, <code>surface_active</code>, or
				<code>input_fill</code> the theme sets. On <code>surface_active</code> that leaves out muted
				text, and on <code>input_fill</code> it's body text alone. The CSS already holds muted and
				colored text to these, so a failure usually points at a color the theme sets directly. A
				role is measured at whatever the theme points it to, and a failure names it, as in
				<code>border_color vs shade_00</code>.
			</li>
			<li>
				<strong>Gamut</strong>: colors past sRGB, which clip. At the default chroma, moving hues or
				palette lightness never takes a palette or intent color past it. Raising
				<code>chroma_scale</code> or a letter's multiplier above 1 can, and so can
				<TomeLink slug="colors" hash="Color-knobs">tinting the neutral strongly</TomeLink>. A theme
				built on one hue often has room, so raise <code>chroma_scale</code> until this gate objects.
			</li>
			<li>
				<strong>Monotonicity</strong>: a lightness ramp that doesn't move steadily from one end to
				the other.
			</li>
		</ul>
		<p>
			A value the gates need but can't evaluate, or one that leaves them no finite number to measure
			like a lightness curve of 0, lands in <code>unchecked</code> instead of passing unread. Write
			a hue, lightness, chroma, curve, or contrast knob as a plain number, and a color as hex,
			<code>transparent</code>, or an <code>oklch(L C H)</code> literal. An exact <code>var()</code>
			reference to a value of the same kind works for either. To hold a theme to the gates in a
			test:
		</p>
		<Code
			lang="ts"
			content={`import {test, assert} from 'vitest';
import {gate_theme} from '@fuzdev/fuz_css/theme_gates.ts';
import {my_theme} from './my_theme.ts';

test('my theme clears the accessibility gates', () => {
	const report = gate_theme(my_theme);
	assert.isTrue(report.passed);
	assert.isTrue(report.complete); // nothing unchecked
});`}
		/>
		<p>
			For a theme that references variables of your own,
			<code>compile_theme(theme, {'{variables}'})</code> in
			<ModuleLink module_path="theme_compile.ts" /> runs the lint and the gates over the set your
			build configures, as the build does. A build with <code>variables</code> and no theme is gated
			too.
		</p>
		<p>
			To accept a gate failure or a lint warning knowingly, list it in the plugin's
			<code>theme_waivers</code>: a failure as its warning prints it, without the numbers in
			parentheses, or a lint code, which accepts every warning with that code. The rest still
			report, and so does a waiver that matches nothing.
		</p>
		<Code
			lang="ts"
			content={`theme: brand_theme,
theme_waivers: ['contrast light border_color vs shade_00', 'accent_on_status_hue']`}
		/>
	</TomeSection>
</TomeContent>

<style>
	.theme-preview-column {
		/* the picker's partner: shares its row on wide screens, wraps below it on narrow */
		flex: 1 1 var(--distance_sm);
		min-width: 0;
	}
</style>
