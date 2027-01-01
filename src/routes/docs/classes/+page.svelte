<script lang="ts">
	import Code from '@fuzdev/fuz_code/Code.svelte';
	import TomeContent from '@fuzdev/fuz_ui/TomeContent.svelte';
	import { tome_get_by_slug } from '@fuzdev/fuz_ui/tome.ts';
	import TomeSectionHeader from '@fuzdev/fuz_ui/TomeSectionHeader.svelte';
	import TomeSection from '@fuzdev/fuz_ui/TomeSection.svelte';
	import TomeLink from '@fuzdev/fuz_ui/TomeLink.svelte';
	import DeclarationLink from '@fuzdev/fuz_ui/DeclarationLink.svelte';
	import ModuleLink from '@fuzdev/fuz_ui/ModuleLink.svelte';
	import MdnLink from '@fuzdev/fuz_ui/MdnLink.svelte';
	import {
		space_variants,
		palette_variants,
		intent_variants,
		intensity_variants,
		shade_variants,
		text_variants,
		font_size_variants,
		font_family_variants,
		line_height_variants,
		icon_size_variants,
		border_radius_variants,
		border_width_variants,
		outline_width_variants,
		shadow_size_variants,
		shadow_alpha_variants,
		shadow_semantic_values,
		distance_variants,
		alpha_variants
	} from '#lib/variable_data.ts';

	const LIBRARY_ITEM_NAME = 'classes';

	const tome = tome_get_by_slug(LIBRARY_ITEM_NAME);
</script>

{#snippet variant_range<T>(arr: ReadonlyArray<T>)}
	<span class="text_50">{'{'}</span>{arr[0]}<span class="text_50">-</span>{arr.at(-1)}<span
		class="text_50"
	>
		}
	</span>
{/snippet}

<TomeContent {tome}>
	<p>
		fuz_css has two categories of CSS classes, builtins and utilities.
		<a href="#Builtin-classes">Builtin classes</a> are part of the base stylesheet. Utility classes
		are optional and come in four types, and the Vite plugin generates the ones you use - see
		<TomeLink slug="setup" /> to install it.
	</p>
	<p>
		Use utility classes alongside <TomeLink slug="semantic">semantic styles</TomeLink> and
		<TomeLink slug="variables">style variables</TomeLink> to compose styles across component
		boundaries, or when you prefer classes to the <code>&lt;style&gt;</code> tag and
		<code>style</code> attribute. This page first covers using the classes, then how the plugin
		<a href="#Class-detection">detects</a> them, <a href="#What-gets-included">what it includes</a>
		in the output, and how to extend it.
	</p>
	<p>
		In TailwindCSS and UnoCSS, utility classes are the main way to style. In fuz_css they supplement
		the default styles of semantic HTML, and the DSL is currently more limited, though you can
		extend it with <a href="#Custom-interpreters">interpreters</a>. See the
		<a href="#Compared-to-alternatives">comparison</a> below.
	</p>
	<p>Compared to the <code>&lt;style&gt;</code> tag, classes:</p>
	<ul>
		<li>
			offer shorthand for style variables (<code>p_lg</code> vs
			<code>padding: var(--space_lg)</code>)
		</li>
		<li>
			compose across component boundaries, avoiding fragile <code>:global()</code> selectors
		</li>
		<li>
			let you avoid noisy class names like <code>foo-wrapper</code> and <code>bar-inner</code>
		</li>
	</ul>
	<p>Compared to the <code>style</code> attribute, classes:</p>
	<ul>
		<li>support modifiers for responsive widths, interaction states (like hover), and dark mode</li>
		<li>provide more control over specificity</li>
		<li>
			compose with libraries like <a href="https://github.com/lukeed/clsx">clsx</a>, which Svelte
			supports <a href="https://svelte.dev/docs/svelte/class">natively</a>
		</li>
	</ul>
	<p>
		When you don't need these advantages, <code>style</code> and <code>&lt;style&gt;</code> are
		simpler, and they don't generate class definitions, which add to your build when overused.
	</p>

	<TomeSection>
		<TomeSectionHeader text="Utility class types" />
		<TomeSection>
			<TomeSectionHeader text="Token classes" tag="h3" />
			<p>
				Token classes apply <TomeLink slug="variables">style variables</TomeLink> to CSS properties,
				and each has a single purpose. On the same element, a token class overrides a
				<a href="#Composite-classes">composite</a> that sets the same property, because composites
				render in a lower <a href="#What-gets-included">cascade sublayer</a>. For raw CSS values,
				use <a href="#Literal-classes">literal classes</a> instead.
			</p>
			<Code content="<p class=&quot;pl_xl3 color_g_60&quot;>some token classes</p>" />
			<p class="pl_xl3 color_g_60">some token classes</p>
			<p>
				Token classes use <code>snake_case</code> so that each name is the same in CSS and in JS,
				where you can optionally import the variables from
				<ModuleLink module_path="variables.ts" />. It also makes them easy to tell apart from
				<a href="#Literal-classes">literal classes</a>.
			</p>
			<h4>Spacing</h4>
			<p>See <TomeLink slug="layout" />.</p>
			<ul class="unstyled column gap_md">
				<li>
					<span class="code_chips">
						<code>.p_{@render variant_range(space_variants)}</code> <code>.p_0</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.pt_{@render variant_range(space_variants)}</code> <code>.pt_0</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.pr_{@render variant_range(space_variants)}</code> <code>.pr_0</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.pb_{@render variant_range(space_variants)}</code> <code>.pb_0</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.pl_{@render variant_range(space_variants)}</code> <code>.pl_0</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.px_{@render variant_range(space_variants)}</code> <code>.px_0</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.py_{@render variant_range(space_variants)}</code> <code>.py_0</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.m_{@render variant_range(space_variants)}</code> <code>.m_0</code>
						<code>.m_auto</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.mt_{@render variant_range(space_variants)}</code> <code>.mt_0</code>
						<code>.mt_auto</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.mr_{@render variant_range(space_variants)}</code> <code>.mr_0</code>
						<code>.mr_auto</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.mb_{@render variant_range(space_variants)}</code> <code>.mb_0</code>
						<code>.mb_auto</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.ml_{@render variant_range(space_variants)}</code> <code>.ml_0</code>
						<code>.ml_auto</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.mx_{@render variant_range(space_variants)}</code> <code>.mx_0</code>
						<code>.mx_auto</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.my_{@render variant_range(space_variants)}</code> <code>.my_0</code>
						<code>.my_auto</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.gap_{@render variant_range(space_variants)}</code> <code>.gap_0</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.column_gap_{@render variant_range(space_variants)}</code>
						<code>.column_gap_0</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.row_gap_{@render variant_range(space_variants)}</code> <code>.row_gap_0</code>
					</span>
				</li>
			</ul>
			<aside>
				Padding, margin, gap, and border radius also have <code>_0</code> classes, and margin has
				<code>_auto</code>, because <code>pb_0</code> is much shorter than
				<code>padding-bottom:0</code>. Other properties use <a href="#Literal-classes">literals</a>
				for raw values.
			</aside>
			<h4>Sizing</h4>
			<p>See <TomeLink slug="layout" />.</p>
			<ul class="unstyled column gap_md">
				<li>
					<span class="code_chips">
						<code>.width_atmost_{@render variant_range(distance_variants)}</code>
						<code>.width_atleast_{@render variant_range(distance_variants)}</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.height_atmost_{@render variant_range(distance_variants)}</code>
						<code>.height_atleast_{@render variant_range(distance_variants)}</code>
					</span>
				</li>
			</ul>
			<h4>Colors</h4>
			<p>
				See <TomeLink slug="colors" />, <TomeLink slug="shading" />, and
				<TomeLink slug="typography" hash="Text-colors" />.
			</p>
			<ul class="unstyled column gap_md">
				<li>
					<span class="code_chips">
						<code>
							.color_{@render variant_range(palette_variants)}_{@render variant_range(
								intensity_variants
							)}
						</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>
							.bg_{@render variant_range(palette_variants)}_{@render variant_range(
								intensity_variants
							)}
						</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						{#each intent_variants as intent (intent)}
							<code>.{intent}_{@render variant_range(intensity_variants)}</code>
						{/each}
					</span>
				</li>
				<li>
					<span class="code_chips">
						{#each intent_variants as intent (intent)}
							<code>.bg_{intent}_{@render variant_range(intensity_variants)}</code>
						{/each}
					</span>
				</li>
			</ul>
			<aside>
				<p>Color classes are named in two ways:</p>
				<ul>
					<li>
						With a palette letter, the property comes first. <code>.color_a_50</code>,
						<code>.bg_a_50</code>, <code>.border_a_50</code>, and <code>.outline_a_50</code> apply
						<code>--palette_a_50</code> to that property, and <code>.shadow_a_50</code> sets
						<code>--shadow_color</code> to it.
					</li>
					<li>
						An intent or neutral name alone sets the property it's used for most.
						<code>.positive_50</code> and <code>.text_70</code> set the text color, and
						<code>.shade_50</code> sets the background.
					</li>
				</ul>
				<p>
					Intents have the other forms too: <code>.bg_positive_50</code>,
					<code>.border_positive_50</code>, <code>.outline_accent_60</code>, and
					<code>.shadow_negative_40</code>. <code>.border_color_50</code>, with no letter, is the
					neutral translucent border scale.
				</p>
			</aside>
			<aside>
				Color and text classes (<code>.color_a_50</code>, <code>.text_70</code>, etc.) also set
				<code>--text_color</code>, so nested elements like <code>&lt;code&gt;</code> that use
				<code>color: var(--text_color)</code> inherit the color properly.
			</aside>
			<ul class="unstyled column gap_md">
				<li>
					<span class="code_chips">
						<code>.text_min</code>
						<code>.text_max</code>
						<code>.text_{@render variant_range(text_variants)}</code>
						<code>.text_muted</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.shade_min</code>
						<code>.shade_max</code>
						<code>.shade_{@render variant_range(shade_variants)}</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.surface</code>
						<code>.surface_hover</code>
						<code>.surface_active</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.ink_{@render variant_range(alpha_variants)}</code>
						<code>.paper_{@render variant_range(alpha_variants)}</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.darken_{@render variant_range(alpha_variants)}</code>
						<code>.lighten_{@render variant_range(alpha_variants)}</code>
					</span>
				</li>
			</ul>
			<h4>Typography</h4>
			<p>See <TomeLink slug="typography" />.</p>
			<ul class="unstyled column gap_md">
				<li>
					<span class="code_chips">
						{#each font_family_variants as font_family (font_family)}
							<code>.font_family_{font_family}</code>
						{/each}
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.font_size_{@render variant_range(font_size_variants)}</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.line_height_{@render variant_range(line_height_variants)}</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.icon_size_{@render variant_range(icon_size_variants)}</code>
					</span>
					- sets <code>font-size</code> and <code>--icon_size</code>, which sets the width of
					<code>menuitem_icon</code>
				</li>
			</ul>
			<h4>Borders</h4>
			<p>See <TomeLink slug="borders" />.</p>
			<ul class="unstyled column gap_md">
				<li>
					<span class="code_chips">
						<code>.border_color_{@render variant_range(shade_variants)}</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>
							.border_{@render variant_range(palette_variants)}_{@render variant_range(
								intensity_variants
							)}
						</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						{#each intent_variants as intent (intent)}
							<code>.border_{intent}_{@render variant_range(intensity_variants)}</code>
						{/each}
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.border_width_{@render variant_range(border_width_variants)}</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.border_radius_{@render variant_range(border_radius_variants)}</code>
						<code>.border_radius_0</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.border_top_left_radius_{@render variant_range(border_radius_variants)}</code>
						<code>.border_top_left_radius_0</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.border_top_right_radius_{@render variant_range(border_radius_variants)}</code>
						<code>.border_top_right_radius_0</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.border_bottom_left_radius_{@render variant_range(border_radius_variants)}</code>
						<code>.border_bottom_left_radius_0</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.border_bottom_right_radius_{@render variant_range(border_radius_variants)}</code>
						<code>.border_bottom_right_radius_0</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.outline_width_{@render variant_range(border_width_variants)}</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						{#each outline_width_variants as variant (variant)}
							<code>.outline_width_{variant}</code>
						{/each}
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.outline_shade_{@render variant_range(shade_variants)}</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>
							.outline_{@render variant_range(palette_variants)}_{@render variant_range(
								intensity_variants
							)}
						</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						{#each intent_variants as intent (intent)}
							<code>.outline_{intent}_{@render variant_range(intensity_variants)}</code>
						{/each}
					</span>
				</li>
			</ul>
			<h4>Shadows</h4>
			<p>See <TomeLink slug="shadows" />.</p>
			<ul class="unstyled column gap_md">
				<li>
					<span class="code_chips">
						<code>.shadow_{@render variant_range(shadow_size_variants)}</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.shadow_top_{@render variant_range(shadow_size_variants)}</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.shadow_bottom_{@render variant_range(shadow_size_variants)}</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.shadow_inset_{@render variant_range(shadow_size_variants)}</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.shadow_inset_top_{@render variant_range(shadow_size_variants)}</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.shadow_inset_bottom_{@render variant_range(shadow_size_variants)}</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						{#each shadow_semantic_values as value (value)}<code>.shadow_color_{value}</code>{/each}
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>
							.shadow_{@render variant_range(palette_variants)}_{@render variant_range(
								intensity_variants
							)}
						</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						{#each intent_variants as intent (intent)}
							<code>.shadow_{intent}_{@render variant_range(intensity_variants)}</code>
						{/each}
					</span>
				</li>
				<li>
					<span class="code_chips">
						<code>.shadow_alpha_{@render variant_range(shadow_alpha_variants)}</code>
					</span>
				</li>
			</ul>
		</TomeSection>

		<TomeSection>
			<TomeSectionHeader text="Composite classes" tag="h3" />
			<p>
				A composite is a named group of declarations, and you can define your own. A definition has
				one of four forms: CSS declarations, a list of other classes, both together, or a full
				ruleset for patterns that need several selectors, like child or sibling selectors.
			</p>

			<h4>Four definition forms</h4>
			<p>
				These four produce the same declarations. The ruleset also has a child selector
				(<code>&gt; * + *</code>), which the other forms can't express.
			</p>
			<p>
				A definition with a <code>ruleset</code> or a non-empty <code>composes</code> is a
				composite. It renders in a lower sublayer, so token and literal classes override it. A
				definition with only a <code>declaration</code> ranks with the token classes, even if it
				sets several properties. To make it a composite, set <code>composite: true</code>, as form 1
				does.
			</p>
			<Code
				lang="ts"
				content={`import type {CssClassDefinition} from '@fuzdev/fuz_css/css_class_definitions.ts';

export const custom_composites: Record<string, CssClassDefinition> = {
	// 1. \`declaration\` only - custom CSS properties
	centered_a: {
		composite: true, // a lone declaration is single-purpose by default
		declaration: \`
			display: flex;
			flex-direction: column;
			align-items: center;
			justify-content: center;
			text-align: center;
		\`,
	},

	// 2. \`composes\` only - compose existing token/composite classes
	centered_b: {
		composes: ['box', 'text-align:center'],
	},

	// 3. \`composes\` + \`declaration\` - compose then extend
	centered_c: {
		composes: ['box'],
		declaration: 'text-align: center;',
	},

	// 4. \`ruleset\` - full CSS with multiple selectors (not composable)
	centered_d: {
		ruleset: \`
			.centered_d {
				display: flex;
				flex-direction: column;
				align-items: center;
				justify-content: center;
				text-align: center;
			}
			/* child selectors, pseudo-classes on children, etc */
			.centered_d > * + * {
				margin-top: var(--space_md);
			}
		\`,
	},
};`}
			/>
			<p>Generated CSS for the first:</p>
			<Code
				lang="css"
				content={`.centered_a {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
}`}
			/>
			<p>And the ruleset form (4) includes the additional selector:</p>
			<Code
				lang="css"
				content={`.centered_d > * + * {
  margin-top: var(--space_md);
}`}
			/>

			<h4>Nesting</h4>
			<p>
				Composites can compose other composites. Nested ones resolve first, and then the parent's
				<code>declaration</code> is appended. A circular reference is an error, and so is nesting
				past a depth limit, which stops an <a href="#Custom-interpreters">interpreter</a> that keeps
				composing new names.
			</p>

			<h4>What <code>composes</code> can reference</h4>
			<p>
				Classes in <code>composes</code> resolve as they do in markup: first from the class
				definitions, then from the <a href="#Custom-interpreters">interpreters</a>. Their
				declarations are combined, and the definition's own <code>declaration</code> comes last, so
				it wins when both set the same property.
			</p>
			<ul>
				<li>
					token classes (<code>p_lg</code>, <code>color_a_50</code>) - resolved to their
					declarations
				</li>
				<li>
					composites with <code>declaration</code> - the declaration is included
				</li>
				<li>
					composites with <code>composes</code> - recursively resolved
				</li>
				<li>
					unmodified CSS literals (<code>text-align:center</code>, <code>margin:0~auto</code>,
					<code>--my-var:value</code>) - included as declarations by the default CSS-literal
					interpreter
				</li>
				<li>classes a custom interpreter matches - its definition is included like a static one</li>
			</ul>
			<p><code>composes</code> merges declarations into a single rule, so it can't include:</p>
			<ul>
				<li>
					classes with a <code>ruleset</code>, static or interpreted, because they define their own
					selectors, like <code>.clickable:hover {'{ ... }'}</code>
				</li>
				<li>
					classes with a modifier, like <code>hover:opacity:80%</code> or <code>md:p_lg</code>,
					because they need a wrapper selector. Apply them in markup instead.
				</li>
			</ul>
			<p>
				These limitations may change, and feedback is welcome in the
				<a href="https://github.com/fuzdev/fuz_css/discussions">discussions</a>.
			</p>
			<aside>
				<p>
					Errors are logged as <code>file:line:col: [code] subject: message</code>, without the
					location if there isn't one, and with any suggestion after it in parentheses. Some common
					ones:
				</p>
				<ul>
					<li>
						property typos like <code>disply:flex</code> suggest <code>display</code>
					</li>
					<li>
						ruleset classes in <code>composes</code> produce:
						<code>Cannot reference ruleset class "clickable" in composes array</code>
					</li>
					<li>
						circular references produce:
						<code>[class_composes_cycle] a: Circular reference detected: a → b → a</code>
					</li>
				</ul>
			</aside>

			<h4>Modifiers</h4>
			<p>
				Composites take <a href="#Modifiers">modifiers</a> like any other class. In a
				<code>ruleset</code>, a state or pseudo-element modifier is added to each selector that has
				the class, except one that already has it or conflicts with it. It goes on the last element
				that has the class, so <code>hover:card</code> on <code>.card + .card</code> styles the
				hovered card:
			</p>
			<Code
				content={`<!-- hover:foo resolves foo's \`composes\`, applies :hover -->
<div class="hover:foo md:dark:foo md:clickable">`}
			/>

			<h4>Registering composites</h4>
			<p>Register custom composites with the Vite plugin:</p>
			<Code
				lang="ts"
				content={`// vite.config.ts
import {custom_composites} from './src/lib/composites.ts';

vite_plugin_fuz_css({
	class_definitions: custom_composites,
}),`}
			/>
			<p>
				See the <TomeLink slug="setup" hash="Plugin-options">plugin options</TomeLink> for more
				details.
			</p>

			<h4>Builtin composites</h4>
			<p>
				<strong>Composable</strong> (can be used in <code>composes</code> arrays):
			</p>
			<ul>
				<li><code>.box</code> - centered flex container</li>
				<li><code>.row</code> - horizontal flex row</li>
				<li><code>.row_wrap</code> - horizontal flex row that wraps</li>
				<li><code>.column</code> - vertical flex column</li>
				<li><code>.ellipsis</code> - text overflow ellipsis</li>
				<li><code>.sr_only</code> - visually hidden, still read by assistive technology</li>
				<li><code>.pane</code> - pane container</li>
				<li><code>.panel</code> - panel container</li>
				<li><code>.icon_button</code> - icon button styling</li>
				<li><code>.sized_xs</code> - smallest sizing, cascading to children</li>
				<li><code>.sized_sm</code> - smaller sizing, cascading to children</li>
				<li><code>.sized_md</code> - default sizing, cascade reset</li>
				<li><code>.sized_lg</code> - larger sizing, cascading to children</li>
				<li><code>.sized_xl</code> - largest sizing, cascading to children</li>
				<li>
					<code>.mb_flow</code> - flow-aware margin-bottom, a single-property class that orders with
					the token classes
				</li>
				<li>
					<code>.mt_flow</code> - flow-aware margin-top, a single-property class that orders with
					the token classes
				</li>
				<li>
					<code>.menuitem_content</code>, <code>.menuitem_icon</code>, <code>.menuitem_title</code>
					- the children of a <code>.menuitem</code>
				</li>
			</ul>
			<p>
				<strong>Ruleset-based</strong> (multi-selector, cannot be used in <code>composes</code>
				arrays):
			</p>
			<ul>
				<li><code>.selectable</code> - selectable element styling</li>
				<li><code>.clickable</code> - clickable element styling</li>
				<li><code>.plain</code> - plain/reset styling</li>
				<li><code>.menuitem</code> - menu item styling</li>
				<li><code>.chevron</code> - chevron indicator</li>
				<li><code>.chip</code> - chip/tag styling</li>
			</ul>
		</TomeSection>

		<TomeSection>
			<TomeSectionHeader text="Keyword classes" tag="h3" />
			<p>
				Some CSS value keywords are classes: <code>flex</code> is <code>display: flex</code>, and
				<code>sticky</code> is <code>position: sticky</code>. A keyword has a class when it clearly
				belongs to one property, even if another property uses it less often, as
				<code>table-layout</code> uses <code>fixed</code>. An ambiguous keyword, like
				<code>center</code>, <code>nowrap</code>, or <code>none</code>, needs a
				<a href="#Literal-classes">literal</a> (<code>align-items:center</code>). CSS's own names
				keep their hyphens (<code>inline-flex</code>, <code>line-through</code>), and names made up
				for fuz_css use underscores (<code>p_md</code>, <code>icon_button</code>).
			</p>
			<ul>
				<li>
					<span class="code_chips">
						<strong>display:</strong> <code>.flex</code> <code>.inline-flex</code>
						<code>.grid</code> <code>.inline-grid</code> <code>.inline-block</code>
						<code>.block</code> <code>.flow-root</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<strong>position:</strong> <code>.relative</code> <code>.absolute</code>
						<code>.fixed</code> <code>.sticky</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<strong>text-transform:</strong> <code>.uppercase</code> <code>.lowercase</code>
						<code>.capitalize</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<strong>font-style:</strong> <code>.italic</code> <code>.oblique</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<strong>font-weight:</strong> <code>.bold</code> <code>.bolder</code>
						<code>.lighter</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<strong>text-decoration-line:</strong> <code>.underline</code> <code>.overline</code>
						<code>.line-through</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<strong>image-rendering:</strong> <code>.pixelated</code>
					</span>
				</li>
				<li>
					<span class="code_chips">
						<strong>fuz_css:</strong> <code>.hidden</code>
						<span>(<code>display: none</code>)</span>
					</span>
				</li>
			</ul>
			<Code
				content={`<p class="uppercase">uppercase</p>
<span class="hover:underline">underlined while hovered</span>
<div class="relative md:flex">`}
			/>
			<p class="uppercase">uppercase</p>
			<p>
				Keyword classes each set one declaration, rank with the token and literal classes, and take
				modifiers. The decoration keywords set only <code>text-decoration-line</code>, so an element
				keeps its decoration color and style. <code>flex</code> sets only
				<code>display: flex</code>, while the <a href="#Composite-classes">composites</a>
				<code>row</code>, <code>column</code>, and <code>box</code> also set a direction, and
				<code>row</code> and <code>box</code> center their items.
			</p>

			<h4><code>.hidden</code></h4>
			<p>
				<code>hidden</code> isn't a CSS keyword. It sets <code>display: none</code>, like the HTML
				<code>hidden</code> attribute, and it's for hiding with a <a href="#Modifiers">modifier</a>,
				which the attribute can't take. To always hide an element, use the attribute. It overrides
				every class, because the base stylesheet sets it with an <code>!important</code> in a
				<a href="#What-gets-included">cascade layer</a>, so
				<code>&lt;div class="flex" hidden&gt;</code> stays hidden. The class doesn't override a
				<code>display</code> in your own unlayered CSS.
			</p>
			<p>
				The class overrides any other display class under the same media query and state, including
				a <code>display:*</code> literal, so you can toggle it in a class list. A display class with
				a media query still overrides it.
			</p>
			<Code
				content={`<!-- toggled: hidden wins over the literal beside it -->
<div class={['display:flex', {hidden: !open}]}>

<!-- hidden below md, a row from md up -->
<nav class="max-md:hidden row">

<!-- hidden until md, then flex -->
<nav class="hidden md:flex">
<nav class="display:none md:display:flex">

<!-- left out of printouts -->
<aside class="print:hidden">`}
			/>
			<p>
				One pattern doesn't work: <code>hidden md:row</code> stays hidden at every width. Composites
				render in a sublayer beneath every single-purpose class, modified or not, so the unmodified
				<code>hidden</code> beats <code>md:row</code>. Put the modifier on the single-purpose class
				instead: <code>max-md:hidden row</code>.
			</p>
		</TomeSection>

		<TomeSection>
			<TomeSectionHeader text="Literal classes" tag="h3" />
			<p>
				A literal class is a CSS declaration written as <code>property:value</code>. Any CSS
				property and value works.
			</p>
			<Code
				content={`<!-- basic syntax: property:value -->
<div class="display:flex justify-content:center">

<!-- multi-value properties use ~ for spaces -->
<div class="margin:1px~3rem">

<!-- numeric values -->
<div class="opacity:50% font-weight:700 z-index:100">

<!-- arbitrary CSS values -->
<div class="width:calc(100%~-~20px)">

<!-- custom properties -->
<div class="--foo-bg:#abc">`}
			/>
			<p>
				The <code>~</code> character represents a space in class names (since CSS classes can't
				contain spaces). Use it for multi-value properties like <code>margin:1px~auto</code>.
			</p>
			<p>
				Custom properties work directly: <code>--my-var:value</code> sets the property on the
				element. This is useful for scoped variables or passing values to child components.
			</p>
			<h4>When a class gets a name</h4>
			<p>fuz_css names a class for one of these reasons:</p>
			<ul>
				<li>
					it's a <a href="#Keyword-classes">keyword</a> that clearly belongs to one property
					(<code>flex</code>, <code>sticky</code>)
				</li>
				<li>
					it bundles several declarations, as a <a href="#Composite-classes">composite</a> does
					(<code>ellipsis</code>, <code>row</code>)
				</li>
				<li>
					it uses a design token, as a <a href="#Token-classes">token class</a> does
					(<code>p_md</code>, <code>mb_flow</code>)
				</li>
				<li>
					it's the zero or auto value beside a set of token classes (<code>m_0</code>,
					<code>mx_auto</code>)
				</li>
			</ul>
			<p>
				Any other single declaration has no class of its own, so write the literal:
				<code>width:100%</code>, <code>text-align:center</code>, <code>flex:1</code>,
				<code>white-space:nowrap</code>. The one exception is <code>hidden</code>, which has a name
				so that modifiers can apply it.
			</p>
		</TomeSection>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="Modifiers" />
		<p>
			Modifiers prefix any class type (token, keyword, composite, or literal) to apply styles
			conditionally based on viewport, state, or color scheme.
		</p>

		<h3>Responsive modifiers</h3>
		<p>Mobile-first breakpoints:</p>
		<table>
			<thead>
				<tr>
					<th>Prefix</th>
					<th>Width</th>
					<th>CSS</th>
				</tr>
			</thead>
			<tbody>
				<tr>
					<td><code>sm:</code></td>
					<td>40rem (640px)</td>
					<td>
						<code>@media (width >= 40rem)</code>
					</td>
				</tr>
				<tr>
					<td><code>md:</code></td>
					<td>48rem (768px)</td>
					<td>
						<code>@media (width >= 48rem)</code>
					</td>
				</tr>
				<tr>
					<td><code>lg:</code></td>
					<td>64rem (1024px)</td>
					<td>
						<code>@media (width >= 64rem)</code>
					</td>
				</tr>
				<tr>
					<td><code>xl:</code></td>
					<td>80rem (1280px)</td>
					<td>
						<code>@media (width >= 80rem)</code>
					</td>
				</tr>
				<tr>
					<td><code>2xl:</code></td>
					<td>96rem (1536px)</td>
					<td>
						<code>@media (width >= 96rem)</code>
					</td>
				</tr>
			</tbody>
		</table>
		<p>
			Each has a <code>max-</code> form for the widths below it: <code>max-md:</code> is
			<code>@media (width &lt; 48rem)</code>.
		</p>
		<Code
			content={`<!-- stack on mobile, row on medium screens and up -->
<div class="display:flex flex-direction:column md:flex-direction:row">

<!-- hide on mobile -->
<nav class="display:none md:display:flex">

<!-- max-width variant -->
<div class="max-md:display:none">

<!-- arbitrary breakpoints -->
<div class="min-width(800px):color:red max-width(600px):color:blue">`}
		/>

		<h3>State modifiers</h3>
		<p>Pseudo-class modifiers for interaction and form states:</p>
		<Code
			content={`<button class="hover:opacity:80% focus:outline-color:blue">
<input class="disabled:opacity:50% invalid:border-color:red">
<li class="first:font-weight:bold odd:background-color:lightgray">`}
		/>
		<p>Available state modifiers include:</p>
		<ul>
			<li>
				<span class="code_chips">
					<strong>interaction:</strong> <code>hover:</code> <code>focus:</code>
					<code>focus-visible:</code>
					<code>focus-within:</code> <code>active:</code> <code>link:</code> <code>visited:</code>
					<code>any-link:</code> <code>target:</code>
				</span>
			</li>
			<li>
				<span class="code_chips">
					<strong>form:</strong> <code>autofill:</code> <code>disabled:</code>
					<code>enabled:</code> <code>checked:</code> <code>indeterminate:</code>
					<code>required:</code> <code>optional:</code> <code>valid:</code> <code>invalid:</code>
					<code>user-valid:</code> <code>user-invalid:</code> <code>in-range:</code>
					<code>out-of-range:</code> <code>placeholder-shown:</code> <code>read-only:</code>
					<code>read-write:</code> <code>default:</code>
				</span>
			</li>
			<li>
				<span class="code_chips">
					<strong>structural:</strong> <code>first:</code> <code>last:</code> <code>only:</code>
					<code>first-of-type:</code> <code>last-of-type:</code> <code>only-of-type:</code>
					<code>odd:</code> <code>even:</code> <code>empty:</code> <code>nth-child(N):</code>
					<code>nth-last-child(N):</code> <code>nth-of-type(N):</code>
					<code>nth-last-of-type(N):</code>
				</span>
			</li>
			<li>
				<span class="code_chips">
					<strong>UI states:</strong> <code>fullscreen:</code> <code>modal:</code>
					<code>open:</code>
					<code>popover-open:</code>
				</span>
			</li>
			<li>
				<span class="code_chips">
					<strong>media:</strong> <code>playing:</code> <code>paused:</code>
				</span>
			</li>
		</ul>
		<p>
			A state modifier does nothing in a browser without its pseudo-class, like
			<code>playing:</code> and <code>paused:</code> in Chromium.
		</p>

		<h3>Color-scheme modifiers</h3>
		<p>Apply styles in dark or light mode:</p>
		<Code
			content={`<div class="shadow_lg dark:shadow_sm">
<div class="color:black light:color:gray">`}
		/>
		<p>
			<code>dark:</code> and <code>light:</code> apply when the root element has the
			<code>dark</code> or <code>light</code> class (fuz_ui's theme state sets one), and when it has
			neither they follow the OS <MdnLink path="Web/CSS/@media/prefers-color-scheme" />, so they
			work without JS. They add no specificity (the root selector is wrapped in
			<code>:where()</code>), so a <code>hover:</code> class still wins while hovering in dark mode.
			Inside a
			<TomeLink slug="themes" hash="Dark-and-light-sections">dark or light section</TomeLink>, they
			still follow the page, while classes that use variables follow the section.
		</p>

		<h3>Pseudo-element modifiers</h3>
		<p>Style generated content and element parts:</p>
		<Code
			content={`<span class="before:content:'→' before:margin-right:0.5rem">
<input class="placeholder:opacity:50%">`}
		/>
		<p class="code_chips">
			<strong>available:</strong> <code>before:</code> <code>after:</code> <code>cue:</code>
			<code>first-letter:</code> <code>first-line:</code> <code>placeholder:</code>
			<code>selection:</code> <code>marker:</code> <code>file:</code> <code>backdrop:</code>
		</p>
		<aside>
			As in CSS, <code>before:</code> and <code>after:</code> need explicit <code>content</code>. It
			isn't added for you.
		</aside>

		<h3>Media feature modifiers</h3>
		<p>Accessibility and context-aware styles:</p>
		<Code
			content={`<div class="motion-reduce:animation:none">
<nav class="print:display:none">`}
		/>
		<p class="code_chips">
			<strong>available:</strong> <code>print:</code> <code>motion-safe:</code>
			<code>motion-reduce:</code>
			<code>contrast-more:</code> <code>contrast-less:</code> <code>portrait:</code>
			<code>landscape:</code> <code>forced-colors:</code>
		</p>

		<TomeSection>
			<TomeSectionHeader text="Combining modifiers" tag="h3" />
			<p>
				Combined modifiers go in a fixed order, and a class that breaks it generates nothing and
				reports the order to use. Multiple states go alphabetically (<code>focus:hover:</code> not
				<code>hover:focus:</code>), so that there's only one way to write the same styles.
			</p>
			<Code content="[media:][ancestor:][...state:][pseudo-element:]class" />
			<ol>
				<li>
					<strong>media</strong> - one of <code>md:</code>, <code>lg:</code>, <code>print:</code>,
					etc
				</li>
				<li>
					<strong>ancestor</strong> - one of <code>dark:</code> or <code>light:</code> (likely
					<code>rtl:</code>/<code>ltr:</code> in the future)
				</li>
				<li>
					<strong>state</strong> - any of <code>hover:</code>, <code>focus:</code>,
					<code>disabled:</code>, etc, sorted alphabetically
				</li>
				<li>
					<strong>pseudo-element</strong> - one of <code>before:</code>, <code>after:</code>,
					<code>placeholder:</code>, etc
				</li>
			</ol>
			<Code
				content={`<!-- media + ancestor + state -->
<div class="md:dark:hover:opacity:83%">

<!-- media + state + pseudo-element -->
<div class="md:hover:before:opacity:100%">

<!-- multiple states must be alphabetical -->
<button class="focus:hover:outline:2px~solid~blue">`}
			/>
			<p>Generated CSS for <code>md:dark:hover:opacity:83%</code>:</p>
			<Code
				lang="css"
				content={`@media (width >= 48rem) {
  :where(:root.dark) .md\\:dark\\:hover\\:opacity\\:83\\%:hover {
    opacity: 83%;
  }
}
@media (width >= 48rem) and (prefers-color-scheme: dark) {
  :where(:root:not(.light)) .md\\:dark\\:hover\\:opacity\\:83\\%:hover {
    opacity: 83%;
  }
}`}
			/>
		</TomeSection>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="Builtin classes" />
		<p>
			fuz_css's <ModuleLink module_path="style.css">base stylesheet</ModuleLink> is a CSS reset that
			styles HTML elements with <TomeLink slug="variables">style variables</TomeLink> and adapts to
			dark mode. It also has rules for some classes, called builtin classes:
		</p>
		<ul>
			<li>
				<code>.unstyled</code> - opts an element out of the decorative styles, see
				<TomeLink slug="semantic" hash="unstyled-escape-hatch" />
			</li>
			<li>
				<code>.selected</code> - see <TomeLink slug="buttons" />, <TomeLink slug="forms" />,
				<TomeLink slug="elements" hash="a">links</TomeLink>
			</li>
			<li><code>.disabled</code> - see <TomeLink slug="forms" /></li>
			<li><code>.deselectable</code> - see <TomeLink slug="buttons" /></li>
			<li>
				<code>.inline</code> - see <TomeLink slug="buttons" />, <TomeLink slug="forms" />,
				<TomeLink slug="elements" hash="code">code</TomeLink>
			</li>
			<li><code>.heading</code> - see <TomeLink slug="typography" /></li>
			<li><code>.title</code> - see <TomeLink slug="forms" /></li>
			<li>
				<code>.row</code>, <code>.row_wrap</code>, <code>.column</code> -
				<a href="#Composite-classes">composites</a> with base styles that reset their children's
				margins, see <TomeLink slug="layout" />, <TomeLink slug="forms" />
			</li>
			<li>
				<code>.panel</code>, <code>.pane</code> - <a href="#Composite-classes">composites</a> in
				which an opening heading drops its top margin, see <TomeLink slug="semantic" />
			</li>
			<li>
				<code>.palette_a</code> through <code>.palette_j</code> - see <TomeLink slug="buttons" />,
				<TomeLink slug="colors" />
			</li>
			<li>
				<code>.intent_accent</code>, <code>.intent_positive</code>, <code>.intent_negative</code>,
				<code>.intent_caution</code>, <code>.intent_info</code> - see <TomeLink slug="colors" />,
				<TomeLink slug="buttons" />, <TomeLink slug="chips" />
			</li>
			<li>
				<code>.dark</code>, <code>.light</code> on <code>:root</code>, or on any element to make a
				section - see <TomeLink slug="themes" hash="Dark-and-light-sections" />
			</li>
		</ul>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="Compared to alternatives" />
		<p>
			TailwindCSS and UnoCSS are utility-first: classes are the main way to style. fuz_css is
			semantic-first: HTML elements have default styles, and utility classes supplement them.
		</p>
		<table>
			<thead>
				<tr>
					<th></th>
					<th>TailwindCSS</th>
					<th>UnoCSS</th>
					<th>fuz_css</th>
				</tr>
			</thead>
			<tbody>
				<tr>
					<td>primary syntax</td>
					<td>DSL-first</td>
					<td>config-first</td>
					<td>
						<a href="#Token-classes">token DSL</a> +
						<a href="#Literal-classes">CSS literals</a>
					</td>
				</tr>
				<tr>
					<td>multi-property</td>
					<td><code>@apply</code>, plugins</td>
					<td>shortcuts</td>
					<td><a href="#Composite-classes">composites</a></td>
				</tr>
				<tr>
					<td>arbitrary values</td>
					<td>DSL (<code>bg-[#abc]</code>)</td>
					<td>any (presets)</td>
					<td>CSS syntax (<code>background:#abc</code>)</td>
				</tr>
				<tr>
					<td><a href="#Class-detection">detection</a></td>
					<td>regex</td>
					<td>regex</td>
					<td>AST (more capable, slower)</td>
				</tr>
				<tr>
					<td>token source</td>
					<td>CSS (<code>@theme</code>)</td>
					<td>JS/TS config</td>
					<td>TS variables (importable)</td>
				</tr>
				<tr>
					<td>extensibility</td>
					<td>plugins</td>
					<td>rules, variants, presets</td>
					<td><a href="#Custom-interpreters">interpreters</a></td>
				</tr>
			</tbody>
		</table>
		<p>
			When TailwindCSS and fuz_css both name a class after a
			<a href="#Keyword-classes">CSS keyword</a>, like <code>flex</code>, <code>hidden</code>, or
			<code>sticky</code>, it gives the same CSS. Some TailwindCSS keywords have no class here, like
			<code>static</code>, <code>contents</code>, and <code>table</code>, so write the literal
			(<code>position:static</code>). <code>inline</code> is a
			<a href="#Builtin-classes">builtin class</a> with its own meaning.
		</p>
		<p>
			TailwindCSS's other names generate nothing, with no warning, so
			<code>flex items-center justify-between</code> gets only <code>display: flex</code>. In
			fuz_css that's <code>flex align-items:center justify-content:space-between</code>. One of
			these names with a modifier, like <code>md:items-center</code>, does warn.
		</p>
		<p>
			fuz_css's modifier system is less expressive than TailwindCSS's variants. Missing:
			parent/sibling/descendant state (<code>group-hover:</code>, <code>peer-invalid:</code>,
			<code>has-checked:</code>), arbitrary variants (<code>[&.is-dragging]:</code>), child
			selectors (<code>*:</code>), container queries (<code>@md:</code>), data/ARIA variants, and
			more. For these patterns, use a ruleset or a <code>&lt;style&gt;</code> tag for now. The
			modifier system is a work in progress and may get closer to TailwindCSS's.
		</p>
		<p>
			All three frameworks support custom class-to-CSS mappings. TailwindCSS has JS plugins. UnoCSS
			has dynamic rules, which pair a regex with a function like fuz_css interpreters do, and
			separate variants for modifiers. UnoCSS's system is more mature, and fuz_css's is still
			changing. <a href="https://github.com/fuzdev/fuz_css/discussions">Feedback</a> is welcome.
		</p>
		<p>
			fuz_css fits best when you want semantic HTML with default styles. Its design tokens adapt to
			dark mode, and you can import them in TS with their types. The tradeoffs are a more limited
			DSL and longer literal class names, so you'll more often use <code>&lt;style&gt;</code> tags,
			tokens, and composites for repeated patterns.
		</p>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="Class detection" />
		<p>
			The <ModuleLink module_path="css_class_extractor.ts">extractor</ModuleLink> scans your source
			files and finds class names in class attributes, in variables with class-like names, and in
			variables those attributes use. JS in an HTML page's inline scripts is read too. For what it
			can't see, add <a href="#Manual-hints">manual hints</a>.
		</p>

		<h3>Class attributes</h3>
		<p>String literals and expressions in class contexts are extracted directly:</p>
		<ul>
			<li><code>class="..."</code>, or <code>className="..."</code> in JSX - static strings</li>
			<li>
				<code>{'class={[...]}'}</code> - array syntax (for clsx-compatible frameworks like Svelte)
			</li>
			<li>
				<code>{'class={{...}}'}</code> - object syntax, with identifier or string-literal keys (for
				clsx-compatible frameworks like Svelte)
			</li>
			<li><code>{"class={cond ? 'a' : 'b'}"}</code> - ternary expressions</li>
			<li>
				<code>{"class={(cond && 'a') || 'b'}"}</code> - logical expressions, <code>??</code>
				included
			</li>
			<li>
				<code>{'class={`color_a_50 ${base}`}'}</code> - template literals, and attributes that mix
				text and expressions: <code>color_a_50</code> is extracted here, but a name assembled from
				parts like <code>{'`color_${hue}_50`'}</code> isn't
			</li>
			<li><code>class:name</code> - class directives (Svelte)</li>
			<li><code>{'classList={{active: cond}}'}</code> - Solid's classList</li>
			<li>
				<code>clsx()</code>, <code>cn()</code>, <code>cx()</code>, <code>classNames()</code>,
				<code>classnames()</code> - utility function calls, with nested arrays, objects, and calls
			</li>
		</ul>
		<p>
			String concatenation, <code>.join(' ')</code>, spread elements, other function calls, and
			property lookups like <code>{'class={styles[key]}'}</code> aren't read. Use one of the forms
			above, or a <a href="#Manual-hints">hint</a>.
		</p>

		<h3>Naming convention</h3>
		<p>
			A variable declared in a script or a template with a name ending in <code>class</code>,
			<code>classes</code>, <code>className</code>, <code>classNames</code>,
			<code>class_name</code>, <code>class_names</code>, <code>classList</code>, or
			<code>class_list</code> (case-insensitive) has its initial value extracted, wherever it's
			used:
		</p>
		<Code
			lang="ts"
			content={`// extracted because of naming convention
const buttonClasses = 'palette_d font_size_lg';
const buttonClass = active ? 'active' : null;
const snake_class = 'snake';
const turtle_class_name = 'turtle';`}
		/>
		<p>
			Object properties with such names are extracted too, like <code>{"{class: 'box'}"}</code>, in
			a script or in a declaration like <code>{'{@const}'}</code>, though not elsewhere in Svelte
			markup.
		</p>

		<h3>Usage tracking</h3>
		<p>
			Variables used in class attributes are tracked back to their definitions, even if they don't
			follow the naming convention:
		</p>
		<!-- eslint-disable-next-line no-useless-concat -->
		<Code
			lang="svelte"
			content={'<' +
				`script>
	const styles = 'some-class';   // tracked from class={styles}
	const variant = 'other-class'; // tracked from clsx()
</script>

<div class={styles}></div>
<button class={clsx('palette_d', variant)}></button>`}
		/>
		<p>
			Tracking works in <code>clsx()</code> calls, arrays, ternaries, and logical expressions within
			a class attribute, and through <code>$derived()</code> and <code>$derived.by()</code>. It
			works in JSX and in Svelte's <code>&lt;script&gt;</code> and
			<code>&lt;script module&gt;</code>. A <code>clsx()</code> call outside a class attribute
			doesn't track its variables, so use the naming convention for those.
		</p>
		<p>
			The naming convention and usage tracking both read a declaration's initial value, and a
			default in a destructuring pattern or a parameter list, like
			<code>{"const {class: look = 'chip'} = $props()"}</code>. Declarations in a template count
			too, like <code>{'{@const}'}</code> and <code>{'{#snippet}'}</code> parameters. A class field
			and a later assignment aren't read, so name those classes in a
			<a href="#Manual-hints">hint</a>.
		</p>
		<aside>
			Currently, tracking is single-file only. Cross-module analysis and more sophisticated
			inference are potential future improvements.
			<a href="https://github.com/fuzdev/fuz_css/discussions">Discussion</a> is appreciated here.
		</aside>

		<TomeSection>
			<TomeSectionHeader text="Manual hints" />
			<p>
				For dynamically constructed classes that can't be statically analyzed, use the
				<code>@fuz-classes</code> comment:
			</p>
			<Code
				lang="ts"
				content={`// @fuz-classes opacity:50% opacity:75% opacity:100%
const opacity_classes = [50, 75, 100].map((n) => \`opacity:\${n}%\`);

/* @fuz-classes color_a_50 color_b_50 color_c_50 */
const color = get_dynamic_color();`}
			/>
			<p>
				A hint must come first in its comment, with all its names on one line. A JSDoc comment like
				<code>/** @fuz-classes p_lg */</code> doesn't work. In Svelte or HTML markup, use an HTML
				comment: <code>{'<!-- @fuz-classes p_lg -->'}</code>.
			</p>
			<p>
				A common case is iterating over variant arrays to generate demos or UI. The extractor sees
				<code>class="shadow_alpha_{'{'}variant}"</code> but can't resolve what <code>variant</code>
				will be at runtime:
			</p>
			<!-- eslint-disable-next-line no-useless-concat -->
			<Code
				lang="svelte"
				content={'<' +
					`script>
	// @fuz-classes shadow_alpha_00 shadow_alpha_50 shadow_alpha_100
</script>

{#each ['00', '50', '100'] as variant}
	<div class="shadow_alpha_{variant}">...</div>
{/each}`}
			/>
			<aside>
				A hinted class that can't be resolved is an error, which catches typos like
				<code>@fuz-classes color_a_55</code>. A class that only the base styles define, like
				<code>selected</code> or <code>palette_a</code>, resolves even when base styles aren't
				bundled, unless your <code>base_css</code> replaces the stylesheet that defines it. Hinting
				it includes its base rules when they're bundled.
			</aside>
			<p>
				The plugin options do the same from your config, and can drop false positives too - see
				<a href="#Forcing-and-excluding">forcing and excluding</a>.
			</p>
		</TomeSection>

		<h3>Element hints</h3>
		<p>
			Use <code>@fuz-elements</code> to include the styles of elements that can't be statically
			detected:
		</p>
		<Code
			lang="ts"
			content={`// @fuz-elements dialog
const el = document.createElement('dialog');`}
		/>
		<aside>
			Unlike the other hints, <code>@fuz-elements</code> never errors. fuz_css only knows the
			elements it styles, so it ignores any other name.
		</aside>

		<h3>CSS variable detection</h3>
		<p>
			CSS variables are detected via simple regex scan of <code>var(--name</code> patterns in all
			source files. Only theme variables are included; unknown variables are silently ignored. This
			approach catches usage in component props like
			<!-- eslint-disable-next-line svelte/no-useless-mustaches -->
			<code>{'size="var(--icon_size_xs)"'}</code> that AST-based extraction would miss.
		</p>
		<p>
			When variable names are constructed at runtime (e.g. with template literals), use
			<code>@fuz-variables</code> to explicitly include them:
		</p>
		<Code
			lang="svelte"
			content={'<' +
				`script>
	// @fuz-variables shade_00 shade_50 shade_100
</script>

{#each ['00', '50', '100'] as variant}
	<div style:background="var(--shade_{variant})">...</div>
{/each}`}
		/>
		<aside>
			Like <code>@fuz-classes</code>, <code>@fuz-variables</code> produces an error for a name that
			can't be resolved.
		</aside>

		<h3>Build-time limitations</h3>
		<p>
			Class and element detection happens at build time via static analysis. Content created
			dynamically at runtime (<code>document.createElement()</code>, <code>innerHTML</code>) won't
			be detected, and neither will a bare string a script sets as an element's class
			(<code>classList.add('box')</code>, <code>className = 'box'</code>), so hint it or
			<a href="#Forcing-and-excluding">force it</a> from the plugin options.
		</p>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="What gets included" />
		<p>
			By default, the <TomeLink slug="setup">Vite plugin</TomeLink> runs in bundled mode. It finds
			the classes, elements, and variables in your source (see
			<a href="#Class-detection">class detection</a>) and outputs a single stylesheet with three
			parts, each trimmed to what your code uses:
		</p>
		<ol>
			<li>
				<strong><TomeLink slug="variables">style variables</TomeLink></strong> as <code>:root</code>
				custom properties (the full version of which is <ModuleLink module_path="theme.css" />)
			</li>
			<li>
				the base stylesheet's <strong><TomeLink slug="semantic">base styles</TomeLink></strong> for
				the HTML elements you use (the full version of which is
				<ModuleLink module_path="style.css" />)
			</li>
			<li>used utility classes (always generated on demand; there's no full version)</li>
		</ol>
		<p>The output uses <MdnLink path="Web/CSS/@layer" /> cascade layers, from lowest to highest:</p>
		<ol>
			<li><code>fuz.base</code> - base styles and default variables</li>
			<li><code>fuz.components</code> - component libraries' defaults</li>
			<li>
				<code>fuz.preferences</code> - styles for OS preferences, like <code>prefers-contrast</code>
				and <code>forced-colors</code>
			</li>
			<li><code>fuz.theme</code> - theme overrides</li>
			<li><code>fuz.utilities</code> - utility classes</li>
		</ol>
		<p>
			A higher layer overrides a lower one regardless of specificity, so a component can't remove
			the focus ring that forced colors need, for example. Your own unlayered styles override all of
			them, except for two <code>!important</code> declarations: <code>[hidden]</code>, and the
			<code>prefers-reduced-motion</code> mapping that clears the <code>--duration_*</code>
			variables so a theme can't re-enable motion.
		</p>
		<p>
			If you use <code>@layer</code> for your own styles, declare fuz's layers first so yours come
			later and win:
			<code>@layer fuz.base, fuz.components, fuz.preferences, fuz.theme, fuz.utilities, app;</code>.
			Without that line, fuz's layers are declared when its CSS loads, after any of yours, and beat
			them.
		</p>
		<p>
			fuz_css puts nothing in <code>fuz.components</code>. It's for a component's default that a
			class should override. For example, fuz_ui's <code>PopoverButton</code> container is
			<code>inline-flex</code> unless given <code>display:flex</code>. If that default were
			unlayered, it would override <code>fuz.utilities</code> even at zero specificity with
			<code>:where()</code>, since an unlayered rule outranks every layer.
		</p>
		<p>
			Start the component's stylesheet with the full <code>@layer</code> statement of fuz's layers.
			A layer's position is set where its name first appears, so without the statement, a component
			loaded before fuz_css would put <code>fuz.components</code> below <code>fuz.base</code>.
		</p>
		<p>
			Inside <code>fuz.utilities</code>, composites like <code>box</code>, <code>panel</code>, and
			<code>sized_md</code> render in a <code>fuz.utilities.composites</code> sublayer, so a token
			or literal class always overrides them: <code>panel shadow_md</code> gets the medium shadow at
			every breakpoint. Single-property shortcuts like <code>mb_flow</code> rank with the token
			classes.
		</p>
		<p>Among the composites, and among the other classes, later rules win, in this order:</p>
		<ol>
			<li>unmodified classes</li>
			<li>
				media queries: <code>min-width</code> breakpoints ascending, then <code>max-width</code>
				ones descending, then feature queries like <code>print:</code>
			</li>
			<li>color-scheme classes</li>
		</ol>
		<p>
			Within each of these, composites go in the order they're defined. For the other classes,
			shorthands come before longhands (<code>p_md</code> before <code>pl_lg</code>), and states go
			in link-visited-focus-hover-active order, with <code>disabled:</code> and
			<code>enabled:</code> last. The order you write the classes in doesn't matter, so
			<code>p_sm md:p_md lg:p_lg</code> always steps up as the viewport widens. Two literals that
			set the same property under the same conditions still conflict, and the one whose name sorts
			last wins.
		</p>

		<h3>Base styles</h3>
		<p>
			A rule from the base stylesheet is kept when any element or class in its selector is detected.
			Kept rules stay in source order. A top-level <code>@media</code>, <code>@supports</code>, or
			<code>@container</code> rule is kept or dropped whole, by the elements and classes of the
			rules inside it.
		</p>
		<p>Some rules are always included regardless of detection:</p>
		<ul>
			<li>
				rules for <code>*</code>, <code>:root</code>, <code>:host</code>, <code>html</code>, or
				<code>body</code>, like <code>body &gt; #app</code>. One that also names another element or
				class (<code>*.x</code>, <code>body .x</code>, <code>.dark *</code>) has to be detected like
				any other, unless that name is on <code>:root</code>, <code>:host</code>, <code>html</code>,
				or <code>body</code>, or an ancestor of it (<code>:root.dark</code>,
				<code>.dark body</code>)
			</li>
			<li>
				rules whose selector can't be matched against what's detected: one naming no element or
				class (like <code>::selection</code> and <code>[hidden]</code>), or an escaped or non-ASCII
				name (like <code>.md\:flex</code>)
			</li>
			<li>every other at-rule, like <code>@keyframes</code> and <code>@font-face</code></li>
		</ul>
		<p>
			If your app creates elements at runtime, detection can miss them and leave out styles you
			need. The reliable fix is to <a href="#Forcing-and-excluding">ship all the base styles</a>.
		</p>
		<p>
			The <DeclarationLink name="CssGeneratorBaseOptions">base_css</DeclarationLink> option appends
			a string to the base stylesheet, or transforms it with a callback that receives the default
			CSS and returns the whole stylesheet, so <code>() =&gt; my_css</code> replaces it. Either form
			takes any CSS the parser accepts and is tree-shaken by the rules above. All of it lands in
			<code>fuz.base</code>, so it sits below themes and utilities; put overrides that must win in
			your own stylesheet.
		</p>
		<Code
			lang="ts"
			content={`vite_plugin_fuz_css({
	// tree-shaken with the rest: ships when a \`.prose\` class is used
	base_css: '.prose { max-width: 65ch; }',
});`}
		/>
		<p>
			<code>base_css</code> can't contain an <code>@layer</code> of your own (the error is
			<code>base_css_layer</code>), or <code>@import</code> or <code>@namespace</code>, which are
			invalid inside a layer (<code>base_css_unsupported_at_rule</code>). The rule still ships as
			written, and the error names it and its line, counted from the start of an appended string. A
			top-level <code>@charset</code> is dropped.
		</p>

		<h3>Variables</h3>
		<p>A style variable is included when:</p>
		<ul>
			<li>a kept base-style rule uses it,</li>
			<li>a generated utility class uses it,</li>
			<li>
				your source references <code>var(--name)</code> directly, e.g. in a <code>style</code>
				attribute, a <code>&lt;style&gt;</code> block, or an imported CSS file (including a
				dependency's stylesheet), or
			</li>
			<li>
				it's <a href="#Forcing-and-excluding">force-included</a>.
			</li>
		</ul>
		<p>
			Including a variable also includes every variable it references with <code>var()</code>. Its
			<TomeLink slug="themes">light and dark</TomeLink> values are always kept together, so
			switching color scheme at runtime never hits a missing variable.
			<ModuleLink module_path="theme.css" /> has the complete set, for utility-only mode and direct
			imports.
		</p>
		<p>
			The <DeclarationLink name="CssGeneratorBaseOptions">variables</DeclarationLink> option sets
			which variables exist: an array adds your own to the defaults, and a callback returns the
			whole set. If you leave out a default that a kept base style references, with
			<code>null</code> or a callback, generation reports the error
			<code>base_css_variables_undefined</code>, since the <code>var(--name)</code> would resolve to
			nothing. It doesn't report a reference with a fallback, a custom property of your own, or a
			name the base styles declare, either in the same rule or in a top-level rule whose selector is
			exactly <code>:root</code>, <code>:host</code>, <code>html</code>, <code>body</code>, or
			<code>*</code>.
		</p>
		<p>
			To fix the error, define the missing variables, or list the ones something else defines in
			<code>exclude_variables</code>. If you import fuz_css's <code>theme.css</code> yourself, set
			<code>imported</code> to leave it out of the bundle:
		</p>
		<Code
			lang="ts"
			content={`vite_plugin_fuz_css({
	imported: 'theme',
});`}
		/>

		<TomeSection>
			<TomeSectionHeader text="Forcing and excluding" />
			<p>
				When static analysis can't see something, or sees too much, override resolution with the
				<DeclarationLink name="CssGeneratorBaseOptions">plugin options</DeclarationLink>:
			</p>
			<Code
				lang="ts"
				content={`vite_plugin_fuz_css({
	// ship these whether or not they're detected
	additional_classes: ['opacity:50%', 'opacity:75%', 'opacity:100%'],
	additional_elements: ['dialog', 'details', 'datalist'],
	additional_variables: ['shade_40', 'text_50'],
	// leave these out
	exclude_classes: ['some:false:positive'],
	exclude_elements: ['menu'],
	exclude_variables: ['shadow_xl'],
});`}
			/>
			<p>
				<code>additional_elements</code> and <code>additional_variables</code> also accept
				<code>'all'</code>. For elements created at runtime, <code>additional_elements: 'all'</code>
				is the reliable choice, since it ships all the base styles. Reach for an explicit list only
				when you want to keep the base CSS minimal and know exactly which extra tags appear.
			</p>
			<p>
				Like the comment hints, a listed class or variable that can't be resolved is an
				<strong>error</strong>, which catches typos early, and a listed element never errors. A
				class that only the base styles define, like <code>selected</code>, resolves here too.
			</p>
			<p>
				<code>exclude_classes</code> filters out false positives from extraction. It also suppresses
				their warnings, and it drops a class even when a hint names it. Excluding a variable that's
				still referenced by included styles logs a warning, since the dropped
				<code>var(--name)</code> would otherwise resolve to nothing.
			</p>
		</TomeSection>
	</TomeSection>

	<TomeSection>
		<TomeSectionHeader text="Custom interpreters" />
		<p>
			<ModuleLink module_path="css_class_interpreters.ts">Interpreters</ModuleLink> generate CSS for
			class names that match a pattern and have no static definition. (To add static definitions,
			use <code>class_definitions</code>.) The <a href="#Literal-classes">CSS-literal syntax</a> is
			the default interpreter, and you can add your own or replace it.
			<a href="#Modifiers">Modifiers</a> work with any interpreter, since the generator strips them
			from a class name before resolving it.
		</p>
		<p>
			An interpreter has a regex <code>pattern</code> and an <code>interpret</code> function, like
			UnoCSS's dynamic rules. The function returns one of:
		</p>
		<ul>
			<li>
				<code>{'{ok: true, definition}'}</code> - a definition like a static one, with a
				<code>declaration</code>, a <code>ruleset</code>, or <code>composes</code>
			</li>
			<li><code>{'{ok: false, message}'}</code> - rejects a class it matched</li>
			<li><code>null</code> - the class isn't this interpreter's</li>
		</ul>
		<p>For example, this interpreter makes <code>grid-cols-N</code> classes:</p>
		<Code
			lang="ts"
			content={`import type {CssClassInterpreter} from '@fuzdev/fuz_css/css_class_definitions.ts';

// Example: grid-cols-N classes like "grid-cols-4"
// Unlike composites, interpreters can parameterize values
const grid_cols_interpreter: CssClassInterpreter = {
  pattern: /^grid-cols-(\\d+)$/,
  interpret: (matched) => {
    const n = parseInt(matched[1]!, 10);
    if (n < 1 || n > 24) {
      return {ok: false, message: \`Expected 1 to 24 columns, got \${n}\`};
    }
    return {
      ok: true,
      definition: {declaration: \`grid-template-columns: repeat(\${n}, minmax(0, 1fr));\`},
    };
  },
};`}
		/>
		<p>
			This generates <code>grid-cols-1</code> through <code>grid-cols-24</code> on demand, and
			modifiers work with no extra code, like <code>md:grid-cols-4</code>. <code>grid-cols-99</code>
			is an error with that message, and no other interpreter is tried. If the function returned
			<code>null</code> instead, the class would go to the next interpreter.
		</p>
		<p>
			To render a returned declaration that sets several properties in the composites sublayer, set
			<code>composite: true</code> on it. For a small set of names like this one, you could instead
			generate static definitions with a helper function, as fuz_css does for its token classes in
			<ModuleLink module_path="css_class_definitions.ts" />.
		</p>
		<p>Register with the Vite plugin, which runs an array of interpreters ahead of the defaults:</p>
		<Code
			lang="ts"
			content={`vite_plugin_fuz_css({
  class_interpreters: [grid_cols_interpreter],
})`}
		/>
		<p>
			The interpreter context provides <code>class_definitions</code>, <code>css_properties</code>
			(for validation), and <code>warn(message, suggestion?, code?)</code> to report a warning for
			the class, kept only when the interpreter's result is used. A failure and a warning can name a
			<code>code</code> from <DeclarationLink name="DiagnosticCode" />, defaulting to
			<code>class_interpreter</code>. An interpreter that throws, or returns anything else, fails
			its class with an error, and the rest of the CSS still renders.
		</p>
		<aside>
			Your interpreters run before the CSS-literal one because it rejects any name with a colon that
			it can't read, which ends the search. To choose the interpreters yourself, pass a callback,
			which receives the defaults: <code>() =&gt; [grid_cols_interpreter]</code> drops CSS-literal
			support. <code>null</code> drops every interpreter. This API is experimental and may change.
		</aside>
	</TomeSection>
</TomeContent>

<style>
	.code_chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space_xs);
	}
</style>
