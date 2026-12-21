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
			Text holds its contrast in every theme without a setting. Muted text (<code>text_50</code>)
			and up reads at 4.5:1 or better on the page and the surfaces above it, whatever ground a theme
			picks, and so does <TomeLink slug="colors" hash="#Palette-variables">colored text</TomeLink>
			at stop 60 and up. The CSS solves both from the ground, so only a theme that sets a text color
			directly or raises a chroma scale above 1 can miss.
		</p>
		<p>
			<code>--contrast</code> strengthens whatever theme it sits on, from 0 to 1. The page ground
			moves toward white in light or near-black in dark, text and control borders move away from it,
			and the surfaces above the page stay close to it. It's a knob, so a theme may set its own.
		</p>
		<p>
			The contrast picker above composes the high contrast modifier over the picked theme, as
			<code>compose_themes(theme, contrast_modifiers.high)</code> does in code, so every theme gets
			a high contrast variant for free. It sets <code>--contrast</code> to 0.5, replacing the
			theme's own value, which raises neutral text to 7:1 and colored text to 6:1, and it underlines
			links, all but the current page's.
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
			composition too: <code>compile_theme(compose_themes(theme, contrast_modifiers.high))</code>.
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
			brand color becomes a ground with three of them. Text on it still reads, since its contrast is
			solved from the section's own ground. Sections nest, and the innermost class wins.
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
				An intent's hue inherits as a number, so on a section set <code>--hue_accent</code> rather
				than the letter it's bound to.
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
			this page ships as its own module under <code>themes/</code>, and
			<ModuleLink module_path="themes.ts" /> holds the registry and the contrast modifier.
		</p>
		<p>
			Pass a theme to the <TomeLink slug="setup">Vite plugin</TomeLink> and its values bake into the
			generated CSS - no runtime rendering, no JavaScript shipped, and the output stays tree-shaken:
		</p>
		<Code
			lang="ts"
			content={`// vite.config.ts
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
		<TomeSectionHeader text="Validating and compiling themes" />
		<p>
			<code>lint_theme(theme)</code> in <ModuleLink module_path="theme_lint.ts" /> is the structural
			lint. Unknown variable names are errors, naming the nearest known name when one is close, and
			everything else it flags is an advisory warning: type and range mismatches on the knob-tier
			variables, a dark slot under a single-scheme stance, and an accent hue too close to a status
			hue. It returns an array of issues, each carrying a <code>code</code> that names the check
			behind it - empty means the theme is structurally sound.
		</p>
		<p>
			<code>gate_theme(theme)</code> in <ModuleLink module_path="theme_gates.ts" /> runs the gamut,
			ramp-monotonicity, and contrast gates against the theme's resolved values. It reports rather
			than throws, returning <code>{'{passed, complete, entries, failures, unchecked}'}</code>,
			where <code>failures</code> lists the failing entries worst first, for the schemes the theme
			renders. The contrast gates measure the pairings the default styles make on the page
			background and the surfaces above it - body, muted, and disabled text, links, borders, fills,
			and colored labels, including a <code>.palette_a</code> or <code>.intent_negative</code>
			button's label on its own tinted fill at rest, hovered, and pressed. The CSS already holds
			muted and colored text to these, so a failure there usually points at a color the theme sets
			directly. The gates follow the role variables those styles paint through, so a theme that sets
			<code>border_color</code> to <code>var(--text_60)</code> has its borders measured at
			<code>text_60</code>, in an entry named <code>border_color vs shade_00</code>. The control
			border's floor rises with the theme's contrast: deliberately soft at the default, and 3:1
			against the ground once <code>--contrast</code> reaches the high contrast value.
		</p>
		<p>
			A value a gate depends on but can't evaluate lands in <code>unchecked</code> instead of
			passing unread: a knob that doesn't resolve to a number, or a color stop or role set to
			anything other than an <code>oklch(L C H)</code> numeric literal, a hex color, or an exact
			<code>var()</code> reference to another gated color or to a variable the theme sets that holds
			one. <code>passed</code> says every evaluated entry passes and <code>complete</code> that
			nothing is unchecked - a theme can pass everything the gates could read and still leave inputs
			unread. To hold a theme to the gates in a test:
		</p>
		<Code
			lang="ts"
			content={`import {test, assert} from 'vitest';
import {gate_theme} from '@fuzdev/fuz_css/theme_gates.ts';
import {my_theme} from './my_theme.ts';

test('my theme clears the accessibility gates', () => {
	const report = gate_theme(my_theme);
	assert.isTrue(report.passed);
	assert.isTrue(report.complete);
});`}
		/>
		<p>
			Moving hues or palette lightness - monochrome, rotated, or dark-only themes - keeps the
			palette in gamut on its own, because each stop's chroma is clamped in CSS at the stop's own
			lightness to what every hue holds there. Chroma pushed past that on purpose
			(<code>chroma_scale</code> above 1) clips, as do shade and text stops with a strong neutral
			tint (<code>neutral_chroma</code> from about 0.08 at the default ramps, and sooner with more
			contrast), and the report says so. A theme built on one hue often has room above it, so it can
			raise <code>chroma_scale</code> until the gamut gate objects.
		</p>
		<p>
			<code>compile_theme(theme)</code> in <ModuleLink module_path="theme_compile.ts" /> runs the
			lint and the gates together and computes a single-scheme theme's stance mirror, returning
			<code>{'{theme, scheme_mirror, lint, gates}'}</code>, which renders as
			<code>render_theme_style(compiled)</code>. Pass a build's configured set,
			<code>compile_theme(theme, {'{variables}'})</code>, to measure what a build with those
			<code>variables</code> bakes and lint the theme knowing their names, so a theme may set a
			variable of the build's own; <code>lint_theme(theme, {'{variables}'})</code> takes them too. A
			build that bakes a theme reports its gate failures as warnings and its <code>lint_theme</code>
			issues as errors and warnings. A build that configures <code>variables</code> with no theme is
			gated all the same, reporting warnings with the subject <code>variables</code>, since a retune
			through a <code>variables</code> callback renders like the same retune in a theme.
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
		<p>
			fuz_css gates its own themes with these functions in its test suite, every theme alone and
			composed with high contrast, and declares what an exemplar knowingly gives up, like marquee's
			clipped gamut, as exact exceptions. The editor above runs the same lint and gates live on
			every edit.
		</p>
	</TomeSection>
</TomeContent>

<style>
	.theme-preview-column {
		/* the picker's partner: shares its row on wide screens, wraps below it on narrow */
		flex: 1 1 var(--distance_sm);
		min-width: 0;
	}
</style>
