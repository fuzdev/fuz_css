<script lang="ts">
	import Code from '@fuzdev/fuz_code/Code.svelte';
	import { resolve } from '$app/paths';
	import TomeContent from '@fuzdev/fuz_ui/TomeContent.svelte';
	import TomeLink from '@fuzdev/fuz_ui/TomeLink.svelte';
	import { tome_get_by_slug } from '@fuzdev/fuz_ui/tome.ts';
	import TomeSectionHeader from '@fuzdev/fuz_ui/TomeSectionHeader.svelte';
	import TomeSection from '@fuzdev/fuz_ui/TomeSection.svelte';

	import SourceFileLink from '#routes/SourceFileLink.svelte';

	const LIBRARY_ITEM_NAME = 'semantic';

	const tome = tome_get_by_slug(LIBRARY_ITEM_NAME);
</script>

<TomeContent {tome}>
	<section>
		<p>
			fuz_css styles HTML elements in its
			<SourceFileLink path="style.css">base stylesheet</SourceFileLink>, so semantic markup follows
			the theme and color scheme without any classes. The defaults aim to be accessible, attractive,
			minimal, and easy to extend.
		</p>
	</section>

	<TomeSection>
		<TomeSectionHeader text="Layers and specificity" />
		<p>
			All opinionated styles live in the <code>fuz.base</code> cascade layer, so your unlayered
			styles and the generated utility classes override them by layer order alone. Their selectors
			are also wrapped in <code>:where()</code> for zero specificity, so overrides stay easy even
			inside the fuz layers. The exceptions are the document-wide rules - the <code>*</code> reset,
			<code>:root</code>, <code>body</code>, <code>[hidden]</code>, and <code>::selection</code> -
			and <TomeLink slug="themes" hash="Dark-and-light-sections">dark and light sections</TomeLink>,
			whose background replaces the element's own. Rules for pseudo-elements, like a range's thumb,
			keep the pseudo-element's own specificity.
		</p>
		<Code
			lang="css"
			content={`/* any styles you apply will override these */
:where(a:not(.unstyled)) {
  color: var(--link_color);
  font-weight: var(--link_font_weight);
}

:where(button:not(.unstyled)) {
  background-color: var(--button_fill);
  border-radius: var(--border_radius, var(--control_radius));
}`}
		/>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text=".unstyled escape hatch" />
		<p>
			Add the <code>.unstyled</code>
			<TomeLink slug="classes" hash="Builtin-classes">builtin class</TomeLink> to opt out of
			decorative styling while keeping reset normalizations. Works for both decorative containers
			and interactive elements like links, buttons, inputs, and summary. An unstyled button or
			<code>select</code> has no background and inherits its text color, rather than showing the
			browser's gray.
		</p>
		<Code
			lang="svelte"
			content={`<a href="/home">styled link</a>
<a href="/home" class="unstyled">unstyled link</a>`}
		/>
		<p>
			<a href={resolve('/')}>styled link</a> vs
			<a href={resolve('/')} class="unstyled">unstyled link</a>
		</p>
		<Code
			lang="svelte"
			content={`<button>styled button</button>
<button class="unstyled">unstyled button</button>`}
		/>
		<p>
			<button type="button">styled button</button>
			<button type="button" class="unstyled">unstyled button</button>
		</p>
		<p>
			Tables and <code>small</code> have no opt-out for their own styles, though
			<code>.unstyled</code> drops a table's bottom margin. The opt-out is part of the selector of
			each rule it turns off:
		</p>
		<Code
			lang="css"
			content={`:where(:is(ul, ol, menu):not(.unstyled)) {
  padding-left: var(--space_xl4);
}`}
		/>
		<Code
			lang="svelte"
			content={`<ul>
	<li>styled list</li>
</ul>
<ul class="unstyled">
	<li>unstyled list</li>
</ul>`}
		/>
		<ul>
			<li>styled list</li>
		</ul>
		<ul class="unstyled">
			<li>unstyled list</li>
		</ul>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="Document flow by default" />
		<p>
			Block elements get <code>margin-bottom</code> via <code>:not(:last-child)</code>, which spaces
			them without a trailing margin.
		</p>
		<Code
			lang="css"
			content={`:where(
  :is(p, ul, ...[many others])
    :not(:last-child):not(.unstyled)
) {
  margin-bottom: var(--flow_margin, var(--space_lg));
}`}
		/>
		<p>
			The <code>--flow_margin</code> variable is unset by default, falling back to
			<code>var(--space_lg)</code>. Size composite classes like <code>.sized_sm</code> and
			<code>.sized_lg</code> set <code>--flow_margin</code> to adjust vertical rhythm for all flow
			elements and headings.
		</p>
		<p>
			Some elements use a multiple of <code>--flow_margin</code>. List items in a styled
			<code>ul</code> or <code>ol</code> have a smaller margin than the blocks around the list,
			<code>--space_sm</code> by default. A <code>section</code> or <code>hr</code> has a much
			larger one, as the page-level gap. All of them scale with the size composites.
		</p>
		<p>
			Headings below <code>h1</code> also have a top margin, larger than their bottom one. It's
			removed when the heading is the first child of a box or list item (<code>.panel</code>,
			<code>.pane</code>, <code>aside</code>, <code>blockquote</code>, <code>fieldset</code>,
			<code>dialog</code>, <code>li</code>, <code>td</code>, or <code>th</code>), where it would add
			to the padding or the gap between items.
		</p>
		<p>
			For elements not in the flow list, use the <code>.mb_flow</code> and <code>.mt_flow</code>
			classes to get the same size-responsive spacing. Use <code>.mb_lg</code> when you want a fixed
			value that ignores size composites.
		</p>
		<aside>
			⚠️ The <code>:not(:last-child)</code> creates unfortunate edge cases by coupling structure to
			style, including usage with Svelte's component-level CSS variables, because it wraps the
			component in an extra element, where the component's last element is always a last child.
			Perhaps the better global optimum is to omit the last child exception? This would add unwanted
			margin in many cases, but perhaps that's better overall; <code>mb_0</code> removes it. For
			now, <code>.mb_flow</code> restores the margin on a last child that needs it.
			<a href="https://github.com/fuzdev/fuz_css/discussions">Feedback</a> is welcome.
		</aside>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="Flex containers reset flow margins" />
		<p>
			The <code>.row</code>, <code>.row_wrap</code>, and <code>.column</code> layout composites
			reset margins on their direct children. A flex container doesn't collapse margins, and a gap
			would be added to them - for spacing use gap utilities like <code>.gap_md</code> and
			<code>gap: var(--space_sm)</code> instead. A margin class on a child (<code>.mb_lg</code>)
			still applies.
		</p>
		<Code
			lang="css"
			content={`:where(:is(.row, .row_wrap, .column) > :not(legend)) {
  margin: 0;
}`}
		/>
		<p>
			A <code>legend</code> keeps its margin, because it's never a flex item, so no gap spaces it. A
			<code>.title</code> in a <code>label</code> keeps its bottom margin too, and a gap adds to it.
			A <code>label.row</code> or <code>label.row_wrap</code> has a default column gap between a
			checkbox or radio and its text, which a gap class replaces. <code>.box</code> and a plain
			<code>fieldset</code> are also flex columns, but they keep their children's flow margins.
		</p>
		<p>
			A <code>dialog</code> or <code>[popover]</code> keeps the browser's <code>margin: auto</code>,
			even inside a <code>.row</code> or <code>.column</code>, so by default a modal or a popover
			opens in the center of the viewport. A margin you set replaces it, on the sides you set.
			Unless <code>.unstyled</code>, both get the page's background and text color, but no padding,
			border, or shadow.
		</p>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="Interaction and ARIA states" />
		<p>
			Links and form controls show focus as an outline ring, and a button's or field's visible
			border takes the ring's color unless a class sets its own. Focus adds no fill. The ring
			follows <code>:focus-visible</code>, so keyboard focus and a click into a text field or select
			show it, while a mouse click on a link, button, or checkbox doesn't leave it behind.
		</p>
		<p>The base styles read ARIA state attributes on the elements they apply to:</p>
		<ul>
			<li>
				<code>aria-pressed="true"</code> on a <code>button</code>, or on any
				<code>.selectable</code> or <code>.menuitem</code>, takes the <code>.selected</code> look,
				and stays clickable like <code>.deselectable</code>
			</li>
			<li>
				<code>aria-current</code> on a link (any value but <code>false</code>) takes the selected
				link look
			</li>
			<li>
				<code>aria-disabled="true"</code> on a button or form control takes the disabled look with
				no hover or active states, but keeps its focus ring and pointer events, so it stays
				reachable by keyboard and can explain why it's disabled
			</li>
			<li>
				<code>aria-disabled="true"</code> or <code>disabled</code> on a <code>.menuitem</code>,
				<code>.selectable</code>, or <code>.clickable</code> removes its pointer cursor and hover
				effect, and a <code>.clickable</code>'s focus effect. The text of a <code>.menuitem</code>
				also takes <code>--text_color_disabled</code>, unless it's a button with its default styles,
				which dims like any other disabled button.
			</li>
			<li>
				a <code>label</code> wrapping an <code>input</code>, <code>textarea</code>, or
				<code>select</code> that's disabled either way dims with it
			</li>
			<li>
				<code>aria-invalid="true"</code> on an <code>input</code>, <code>textarea</code>, or
				<code>select</code> turns its border and focus ring negative
			</li>
		</ul>
		<p>
			Under forced colors (Windows High Contrast), some states are redrawn in system colors, mostly
			the ones that only a background shows:
		</p>
		<ul>
			<li>
				a checked radio, a range, and the edges of <code>.panel</code> and <code>.pane</code> use
				the text color
			</li>
			<li>
				a selected or pressed button, <code>.menuitem</code>, or <code>.selectable</code> gets a
				<code>Highlight</code> border and inner band, which becomes a double <code>Highlight</code>
				ring when focused. A focus ring alone uses the text color.
			</li>
			<li>an invalid field gets a dashed outline inside its border, until its focus ring shows</li>
			<li>a disabled <code>label</code> or <code>.menuitem</code> uses <code>GrayText</code></li>
			<li>a <code>select</code> gets its native arrow back</li>
		</ul>
		<p>
			The text of a selected element keeps the system's color, and so do icons drawn in
			<code>currentColor</code>.
		</p>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="Element-specific docs" />
		<p>See the related docs for specifics:</p>
		<ul>
			<li><TomeLink slug="buttons" /> - button states, colors, variants</li>
			<li><TomeLink slug="elements" /> - links, lists, tables, code, details</li>
			<li><TomeLink slug="forms" /> - inputs, labels, checkboxes, selects</li>
			<li><TomeLink slug="typography" /> - headings, fonts, text styles</li>
		</ul>
	</TomeSection>
</TomeContent>
