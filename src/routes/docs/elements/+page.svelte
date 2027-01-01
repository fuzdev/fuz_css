<script lang="ts">
	import Code from '@fuzdev/fuz_code/Code.svelte';
	import { resolve } from '$app/paths';
	import TomeContent from '@fuzdev/fuz_ui/TomeContent.svelte';
	import TomeLink from '@fuzdev/fuz_ui/TomeLink.svelte';
	import { tome_get_by_slug } from '@fuzdev/fuz_ui/tome.ts';
	import MdnLink from '@fuzdev/fuz_ui/MdnLink.svelte';
	import TomeSectionHeader from '@fuzdev/fuz_ui/TomeSectionHeader.svelte';
	import TomeSection from '@fuzdev/fuz_ui/TomeSection.svelte';

	import SourceFileLink from '#routes/SourceFileLink.svelte';

	const LIBRARY_ITEM_NAME = 'elements';

	const tome = tome_get_by_slug(LIBRARY_ITEM_NAME);

	// TODO consider a generated table that shows all of the computed styles like `block` and `inline`

	// TODO think about the best way to show the raw code (and how to get it, how much structure to apply to library authors)
</script>

<!-- eslint-disable svelte/no-useless-mustaches -->

<TomeContent {tome}>
	<section>
		<p>
			fuz_css styles semantic HTML elements in its
			<SourceFileLink path="style.css">base stylesheet</SourceFileLink>. The styles use
			<TomeLink slug="variables" />, so plain HTML follows the theme, and they include spacing. They
			have low specificity, using <code>:where</code>, so they're easy to override, and you can opt
			out by adding <code>.unstyled</code> to an element. A few structural elements, like tables and
			<code>small</code>, have no opt-out beyond a table's bottom margin.
		</p>
	</section>
	<aside>
		Not every element has opinionated styles yet, and the ones below are the main ones. Requests are
		welcome in the <a href="https://github.com/fuzdev/fuz_css/issues">issues</a>.
	</aside>
	<TomeSection>
		<TomeSectionHeader text="p">
			<MdnLink path="Web/HTML/Element/p" />
		</TomeSectionHeader>
		<p>Paragraph elements are unstyled except for spacing. Divs are totally unstyled.</p>
		<p>p</p>
		<p>p</p>
		<div>div</div>
		<p>p</p>
		<p>p</p>
		<p>
			This paragraph has no bottom margin because it's the <code>:last-child</code>, see
			<TomeLink slug="semantic" hash="Document-flow-by-default">document flow</TomeLink>.
		</p>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="a">
			<MdnLink path="Web/HTML/Element/a" />
		</TomeSectionHeader>
		<p><a href={resolve('/docs')}>a link</a></p>
		<p><a class="selected" href={resolve('/docs')}>a link</a> with <code>.selected</code></p>
		<p>
			The current page's link, marked by <code>.selected</code> or <code>aria-current</code>, takes
			the text color and the weight around it, and has no underline until hovered, even in a theme
			that underlines links. In a heading, every link takes the heading's weight, so weight doesn't
			mark the current one. A class that sets the link's color or weight (a chip, an intent)
			overrides that part. Where the current link is hard to tell apart, style it yourself.
		</p>
		<p><a class="unstyled" href={resolve('/docs')}>a link</a> with <code>.unstyled</code></p>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="code">
			<MdnLink path="Web/HTML/Element/code" />
		</TomeSectionHeader>
		<p><code>code</code></p>
		<p><code class="unstyled">code</code> with <code>.unstyled</code></p>
		<p>
			Inline code wraps with the text; <code class="inline">code.inline</code> keeps a span
			together.
		</p>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="pre">
			<MdnLink path="Web/HTML/Element/pre" />
		</TomeSectionHeader>
		<pre>a <code class="display:inline">pre</code> is
  preformatted
					text</pre>
		<p>
			A <code>code</code> that is the only element in a <code>pre</code> is a block, even with text
			beside it, so the one above uses <code>display:inline</code>. A code block as markdown
			renderers write it, with only the <code>code</code> in the <code>pre</code>, is one box that
			scrolls:
		</p>
		<pre><code
				>const a = 1;
const b = 2;</code
			></pre>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="details and summary">
			<MdnLink path="Web/HTML/Element/details" />
			and
			<MdnLink path="Web/HTML/Element/summary" />
		</TomeSectionHeader>
		<details>
			<summary>Click this <code>summary</code> to see the rest of the <code>details</code></summary>
			<p>The children of the <code>details</code> excluding the <code>summary</code>.</p>
			<Code
				content={`<details>
	<summary>
		Click this <code>summary</code>
		to see the rest of the <code>details</code>
	</summary>
	<p>The children of the <code>details</code> excluding the <code>summary</code>.</p>
	<Code content={'...'} />
</details>`}
			/>
		</details>
		<details class="unstyled">
			<summary class="unstyled">
				<code>details</code> and <code>summary</code> with <code>.unstyled</code>
			</summary>
			unstyled details content
		</details>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="blockquote">
			<MdnLink path="Web/HTML/Element/blockquote" />
		</TomeSectionHeader>
		<blockquote>blockquote</blockquote>
		<blockquote class="unstyled">blockquote with <code>.unstyled</code></blockquote>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="aside">
			<MdnLink path="Web/HTML/Element/aside" />
		</TomeSectionHeader>
		<aside>
			the <code>aside</code> looks like this
		</aside>
		<aside>
			<Code
				content={`<aside>
	<aside>
		<aside>nested asides</aside>
	</aside>
</aside>`}
			/>
			<aside>
				<aside>
					<aside>nested asides</aside>
				</aside>
			</aside>
		</aside>
		<aside class="unstyled">aside with <code>.unstyled</code></aside>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="hr">
			<MdnLink path="Web/HTML/Element/hr" />
		</TomeSectionHeader>
		<hr />
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="header">
			<MdnLink path="Web/HTML/Element/header" />
		</TomeSectionHeader>
		<Code content={`<header>header</header>`} />
		<header>header</header>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="footer">
			<MdnLink path="Web/HTML/Element/footer" />
		</TomeSectionHeader>
		<Code content={`<footer>footer</footer>`} />
		<footer>footer</footer>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="section">
			<MdnLink path="Web/HTML/Element/section" />
		</TomeSectionHeader>
		<Code content={`<section>section</section>`} />
		<p>Sections have a bottom margin, except for the last in the list.</p>
		<section>section</section>
		<section>section</section>
		<section>section</section>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="ul"><code>ul</code></TomeSectionHeader>
		<ul>
			<li>a</li>
			<li>b</li>
			<li>see</li>
		</ul>
		<h4>nested <code>ul</code></h4>
		<ul>
			<li>a</li>
			<li>
				b
				<ul>
					<li>b1</li>
					<li>b2</li>
				</ul>
			</li>
			<li>see</li>
		</ul>
		<h4><code>ul</code> with <code>.unstyled</code></h4>
		<ul class="unstyled">
			<li>a</li>
			<li>b</li>
			<li>see</li>
		</ul>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="ol"><code>ol</code></TomeSectionHeader>
		<ol>
			<li>one</li>
			<li>two</li>
			<li>etc</li>
		</ol>
		<h4><code>ol</code> with <code>.unstyled</code></h4>
		<ol class="unstyled">
			<li>one</li>
			<li>two</li>
			<li>etc</li>
		</ol>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="menu"><code>menu</code></TomeSectionHeader>
		<menu>
			<li>1</li>
			<li>2</li>
			<li>3</li>
		</menu>
		<h4><code>menu</code> with <code>.unstyled</code></h4>
		<menu class="unstyled">
			<li>1</li>
			<li>2</li>
			<li>3</li>
		</menu>
	</TomeSection>
	<TomeSection>
		<TomeSectionHeader text="table">
			<MdnLink path="Web/HTML/Element/table" />
		</TomeSectionHeader>
		<p>
			Tables get collapsed borders, aligned headers, cell padding, and a row hover. Table styles are
			still basic, and cell padding doesn't yet respond to the size composites.
		</p>
		<p>
			A table can be wider than a small screen, and then it widens the page. To scroll it instead,
			wrap it in a <code>div</code> with <code>overflow-x:auto</code>. A <code>div</code> around a
			lone table takes over the table's bottom margin.
		</p>
		<Code
			content={`<table>
	<thead>
		<tr>
			<th>th</th>
			<th>th</th>
			<th>th</th>
		</tr>
	</thead>
	<tbody>
		<tr><td>td</td><td>td</td><td>td</td></tr>
		<tr><td>td</td><td>td</td><td>td</td></tr>
		<tr><td>td</td><td>td</td><td>td</td></tr>
	</tbody>
</table>`}
		/>
		<table>
			<thead>
				<tr>
					<th>th</th>
					<th>th</th>
					<th>th</th>
				</tr>
			</thead>
			<tbody>
				<tr>
					<td>td</td>
					<td>td</td>
					<td>td</td>
				</tr>
				<tr>
					<td>td</td>
					<td>td</td>
					<td>td</td>
				</tr>
				<tr>
					<td>td</td>
					<td>td</td>
					<td>td</td>
				</tr>
			</tbody>
		</table>
		<Code content={`<table class="width:100%">\n\t...\n</table>`} />
		<table class="width:100%">
			<thead>
				<tr>
					<th>th</th>
					<th>th</th>
					<th>th</th>
				</tr>
			</thead>
			<tbody>
				<tr>
					<td>td</td>
					<td>td</td>
					<td>td</td>
				</tr>
				<tr>
					<td>td</td>
					<td>td</td>
					<td>td</td>
				</tr>
				<tr>
					<td>td</td>
					<td>td</td>
					<td>td</td>
				</tr>
			</tbody>
		</table>
	</TomeSection>
</TomeContent>
