<script lang="ts">
	import Code from '@fuzdev/fuz_code/Code.svelte';
	import TomeContent from '@fuzdev/fuz_ui/TomeContent.svelte';
	import TomeLink from '@fuzdev/fuz_ui/TomeLink.svelte';
	import MdnLink from '@fuzdev/fuz_ui/MdnLink.svelte';
	import { tome_get_by_slug } from '@fuzdev/fuz_ui/tome.ts';
	import TomeSectionHeader from '@fuzdev/fuz_ui/TomeSectionHeader.svelte';
	import TomeSection from '@fuzdev/fuz_ui/TomeSection.svelte';
	import ModuleLink from '@fuzdev/fuz_ui/ModuleLink.svelte';
	import StyleVariableButton from '@fuzdev/fuz_ui/StyleVariableButton.svelte';

	import { default_variables } from '#lib/variables.ts';
	import { INTERNAL_VARIABLE_NAME_MATCHER } from '#lib/variable.ts';
	import { style_hooks } from '#lib/style_hooks.ts';
	import UnfinishedImplementationWarning from '#routes/docs/UnfinishedImplementationWarning.svelte';

	const LIBRARY_ITEM_NAME = 'variables';

	const tome = tome_get_by_slug(LIBRARY_ITEM_NAME);

	// the ramp intermediates are internal, so they stay out of the reference
	const variables = default_variables
		.filter((v) => !INTERNAL_VARIABLE_NAME_MATCHER.test(v.name))
		.sort((a, b) => a.name.localeCompare(b.name));

	// TODO maybe FAQ? need a standardized pattern - first add the "on this page" menu functionality
</script>

<TomeContent {tome}>
	<section>
		<p>
			Style variables, or just "variables" in fuz_css, are
			<MdnLink path="https://developer.mozilla.org/en-US/docs/Web/CSS/--*">
				CSS custom properties
			</MdnLink>
			that can be grouped into a <TomeLink slug="themes">theme</TomeLink>. Each variable has a
			<code>base</code> value that applies in both
			<MdnLink path="Web/CSS/color-scheme">color-schemes</MdnLink>, a <code>dark</code> value that
			replaces it in dark mode, or both. They're design tokens with an API.
		</p>
		<p>
			The goal of the variables system is to provide runtime theming that's efficient and ergonomic
			for both developers and end-users. Variables can be composed in multiple ways:
		</p>
		<ul>
			<li>by CSS classes, both utility and component</li>
			<li>
				by other variables, both in calculations and to add useful semantics (e.g.
				<code>link_color</code> uses <code>accent_60</code> but can be themed independently)
			</li>
			<li>
				in JS like the <a href="https://svelte.dev/">Svelte</a> components in
				<a href="https://ui.fuz.dev/">fuz_ui</a>
			</li>
		</ul>
		<p>
			Themes can come from your users, if you're into that kind of thing. <code>parse_theme</code>
			refuses a theme with a value that could break out of its CSS declaration or the
			<code>&lt;style&gt;</code> element, and <code>render_theme_style</code> leaves such a value
			out. A theme can still make the page unreadable, or load an image from any URL through a
			variable like <code>background_image</code>, so check for those yourself.
		</p>
		<p>
			Most color variables are computed in CSS from a few others, called
			<TomeLink slug="colors" hash="Color-knobs">knobs</TomeLink>. Scale knobs like
			<code>border_radius_scale</code> do the same for other families. A
			<TomeLink slug="themes">theme</TomeLink> can set the knobs, and it can also set a computed
			variable directly. The values in between, like <code>--_palette_lightness_30</code>, are
			internal, so a theme can't set them.
		</p>
		<p>
			In <TomeLink slug="classes" hash="What-gets-included">bundled mode</TomeLink>, only the
			variables your code uses are emitted, along with any they depend on. The full
			<ModuleLink module_path="theme.css" /> stylesheet ships every variable, for utility-only mode
			and direct imports.
		</p>
	</section>
	<section>
		<div class="mb_md">
			<ModuleLink module_path="variable.ts" />
		</div>
		<Code
			lang="ts"
			content={`export type Theme = {
	name: string;
	/** Who or what the theme is for, then what it looks like, for theme pickers. */
	summary?: string;
	variables: StyleVariable[];
	/** A single-scheme theme renders one appearance in both color schemes; one with both has none. */
	scheme?: 'light' | 'dark';
};

export type StyleVariable = {
	name: string;
	base?: string;
	dark?: string;
	summary?: string;
};`}
		/>
		<p>
			Both are <code>@fuzdev/fuz_schema</code> schemas, so the same names validate at runtime:
			<code>s.parse(Theme, value)</code> reports what's wrong, <code>parse_theme(value)</code>
			returns a theme or <code>null</code>, and <code>lint_theme(theme)</code> in
			<ModuleLink module_path="theme_lint.ts" /> runs the full lint.
		</p>
	</section>
	<TomeSection>
		<TomeSectionHeader text="Where a variable works" />
		<p>
			Every variable resolves on the root, where a <TomeLink slug="themes">theme</TomeLink> sets it.
			Whether setting one on an element does anything depends on what reads it.
		</p>
		<p>
			<strong>Inputs</strong> are read only by other variables. Knobs like
			<code>--space_scale</code> and <code>--hue_accent</code> feed values that compute on
			<code>:root</code>, and descendants inherit the results, so setting one on an ordinary element
			changes nothing below it. The exception is a color or shadow knob on a
			<TomeLink slug="themes" hash="Dark-and-light-sections">dark or light section</TomeLink>, which
			derives its colors and shadows again.
		</p>
		<p>
			<strong>Roles and tokens</strong> are read by the styles themselves. Set one on an element, or
			in a component's styles, to change the styles that read it there and below:
		</p>
		<ul>
			<li>
				<code>--text_color</code> - form fields, labels, <code>code</code>, <code>dialog</code>, and
				<code>[popover]</code>. Other text inherits <code>color</code>, so set that too, as the
				<code>color_a_60</code> classes do.
			</li>
			<li>
				<code>--border_color</code> - buttons, form fields, <code>.selectable</code>,
				<code>aside</code>, and <code>blockquote</code>
			</li>
			<li><code>--link_color</code> - links, all but the current one</li>
			<li>
				<code>--outline_color</code> - the focus ring, a form field's border while hovered, and the
				border of a focused field or button
			</li>
			<li>
				<code>--outline_width</code> - the ring at rest on links, buttons, and form fields, 0 by
				default. Focus and press set their own, focus from <code>--outline_width_focus</code>.
			</li>
			<li><code>--surface</code> - the fill of <code>.panel</code> and <code>aside</code></li>
			<li>
				<code>--surface_hover</code> - the fill of a hovered table row, <code>summary</code>, and
				<code>.menuitem</code>, and of a selected <code>.menuitem</code>
			</li>
			<li>
				<code>--surface_active</code> - the fill of a pressed <code>summary</code> or
				<code>.menuitem</code>, and of a selected <code>.menuitem</code> while hovered
			</li>
			<li><code>--input_fill</code> - a form field's background</li>
			<li>
				<code>--input_height</code> and <code>--input_padding_x</code> - buttons and form fields,
				apart from checkboxes and radios. An inline button or field, or one in a paragraph, takes
				its height from <code>--input_height_compact</code>.
			</li>
		</ul>
		<p>
			Some elements set these variables themselves, which overrides a value inherited from above.
			Links and buttons set <code>--text_color</code>, a <code>.palette_a</code> or
			<code>.intent_negative</code> button sets its border and outline colors, and a dark or light
			section resets its colors. For those, set the variable on the element itself. Variables
			computed from yours don't change either: <code>--accent_50</code> on an element leaves
			<code>--outline_color</code> as the root computed it.
		</p>
		<p>
			<strong>Hooks</strong> have no value on the root at all, and the next section lists them. The
			groups overlap for themes: <code>--border_color</code> is a knob a theme turns and a role an
			element can set.
		</p>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="Hooks" />
		<p>
			Hooks are custom properties the base styles and classes read but don't declare as variables,
			so they have no <code>:root</code> default. Set one on an element to retune what reads it
			there, with a literal class like <code>--flow_margin:0</code> or in a component's styles - the
			<code>sized_*</code> composites work this way, setting <code>--flow_margin</code> and
			<code>--font_size</code> for their subtree. If nothing sets a hook, its fallback below
			applies. A <em>local</em> hook is declared by the rule that reads it, so setting it works only
			on the same element, not on an ancestor.
		</p>
		<p>
			Hooks aren't theme variables. In a theme, a hook would change every element that reads it, and
			a local one would change nothing, so <code>lint_theme</code> warns on a theme that sets one.
			Use the knobs instead. The full list is in <ModuleLink module_path="style_hooks.ts" />.
		</p>
		<table>
			<thead>
				<tr>
					<th>hook</th>
					<th>read by</th>
					<th>fallback</th>
				</tr>
			</thead>
			<tbody>
				{#each style_hooks as hook (hook.name)}
					<tr>
						<td><code>--{hook.name}</code></td>
						<td>{hook.read_by.join(', ')}</td>
						<td>
							{#if hook.local}
								<em>local</em>
							{:else}
								<div class="row_wrap gap_xs">
									{#each hook.fallbacks as fallback (fallback)}
										<code>{fallback}</code>
									{/each}
								</div>
							{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text={`All ${variables.length} style variables`} />
		<UnfinishedImplementationWarning>
			fuz_css is in early alpha, so variable names may still change before a stable release.
		</UnfinishedImplementationWarning>
		<!-- TODO add info through the contextmenu or dialog -->
		<div class="variables">
			{#each variables as variable (variable.name)}
				<StyleVariableButton name={variable.name} class="menuitem" />
			{/each}
		</div>
	</TomeSection>
</TomeContent>

<style>
	.variables {
		width: 100%;
		display: inline-grid;
		grid-template-columns: repeat(auto-fit, minmax(var(--style_variable_name_width, 240px), 1fr));
		font-family: var(--font_family_mono);
		white-space: nowrap;
	}
</style>
