/**
 * The builtin composite classes: the multi-property shortcuts (`box`, `row`,
 * `panel`, the `sized_*` set, ...) and the flow-aware margins.
 *
 * @module
 */

import type { CssClassDefinition } from './css_class_definitions.ts';
import { tone_class_names, tone_class_scale } from './variable_data.ts';

const tone_class_selectors = tone_class_names.map((name) => `.${name}`).join(', ');

/** The rules that set the stops a chip reads from its tone class: its label (60) and its fill (10). */
const chip_tone_rules = tone_class_names
	.map((name) => {
		const scale = tone_class_scale(name);
		return `.chip.${name} {
				--tone_10: var(--${scale}_10);
				--tone_60: var(--${scale}_60);
			}`;
	})
	.join('\n\t\t\t');

/**
 * The composites by name. `mb_flow` and `mt_flow` are the exceptions: they are
 * single-purpose, and order with the token classes.
 */
export const css_class_composites: Record<string, CssClassDefinition | undefined> = {
	box: {
		composite: true,
		declaration: `
			display: flex;
			flex-direction: column;
			align-items: center;
			justify-content: center;
		`
	},
	// like `.box` but uncentered, and a layout stack like `.row`: the base
	// stylesheet resets its direct children's margins, so `gap_*` spaces them
	column: {
		composite: true,
		declaration: `
			display: flex;
			flex-direction: column;
		`
	},
	// can be used to override the direction of a `.box`
	row: {
		composite: true,
		declaration: `
			display: flex;
			flex-direction: row;
			align-items: center;
		`
	},
	// a `.row` that wraps its children onto more lines as they run out of room
	row_wrap: {
		composite: true,
		declaration: `
			display: flex;
			flex-direction: row;
			align-items: center;
			flex-wrap: wrap;
		`
	},
	ellipsis: {
		composite: true,
		declaration: `
			display: block;
			white-space: nowrap;
			overflow: hidden;
			text-overflow: ellipsis;
		`
	},
	// visually hidden but still read by assistive technology, the standard
	// bundle with `clip-path` in place of the legacy `clip`
	sr_only: {
		composite: true,
		declaration: `
			position: absolute;
			width: 1px;
			height: 1px;
			padding: 0;
			margin: -1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
			border: 0;
		`
	},
	selectable: {
		ruleset: `
			.selectable {
				--button_fill: color-mix(in oklab, var(--fill, var(--shade_50)) 8%, transparent);
				--button_fill_hover: color-mix(in oklab, var(--fill, var(--shade_50)) 16%, transparent);
				--button_fill_active: color-mix(in oklab, var(--fill, var(--shade_50)) 24%, transparent);
				cursor: pointer;
				background-color: var(--button_fill);
				/* the border role, so the edge follows the contrast knob and .plain can
					hide it; hover changes the fill alone */
				border-color: var(--border_color);
				border-style: var(--border_style);
				border-width: var(--border_width);
			}
			/* on the anchor itself, since a decoration propagates to the content
				and can't be removed there - neither the link hover nor an underlined
				theme reaches it */
			a.selectable {
				text-decoration: none;
			}
			/* a disabled one doesn't react */
			.selectable:where(:not(:disabled):not([aria-disabled='true'])):hover {
				background-color: var(--button_fill_hover);
			}
			.selectable.selected,
			.selectable[aria-pressed='true'],
			.selectable:where(:not(:disabled):not([aria-disabled='true'])):active {
				background-color: var(--button_fill_active);
				/* the focus ring's color, so a toned button takes its tone */
				border-color: var(--outline_color);
			}
			/* a selected button's label is the inverse for its solid fill, so over
				this light tint it returns to the text color, hovered or not */
			.selectable:is(.selected, [aria-pressed='true']) {
				--button_text_color: var(--text_color);
			}
			.selectable.selected {
				cursor: default;
			}
			.selectable.selected.deselectable:not(:disabled):not([aria-disabled='true']) {
				cursor: pointer;
			}
			.selectable:is(:disabled, [aria-disabled='true']) {
				cursor: default;
			}
			/* Highlight marks selection alone, so a focus ring and the edge take the
				text color; before the selected rules, which outrank it to keep their ring */
			.selectable:focus-visible {
				@media (forced-colors: active) {
					border-color: CanvasText;
					outline-color: CanvasText;
				}
			}
			/* native :disabled is grayed by the browser, aria-disabled is not */
			.selectable[aria-disabled='true'] {
				@media (forced-colors: active) {
					border-color: GrayText;
				}
			}
			/* forced colors drop the fill, so selection shows as a Highlight band
				inside the edge, moving out as a double ring when focused - the base
				button rules' pattern, restated here since those lose to composites.
				The band sits inside the border box, so content with less padding
				than the focus outline width (an unpadded li.selectable) has its first
				glyph partly under it */
			.selectable:is(.selected, [aria-pressed='true']) {
				@media (forced-colors: active) {
					border-color: Highlight;
					outline: var(--outline_width_focus) solid Highlight;
					outline-offset: calc(-1 * (var(--border_width) + var(--outline_width_focus)));
				}
			}
			.selectable:is(.selected, [aria-pressed='true']):focus-visible {
				@media (forced-colors: active) {
					outline: calc(2 * var(--outline_width_focus)) double Highlight;
					outline-offset: var(--outline_offset);
				}
			}
			.selectable:is(.selected, [aria-pressed='true']):is(:disabled, [aria-disabled='true']) {
				@media (forced-colors: active) {
					border-color: GrayText;
					outline-color: GrayText;
				}
			}
		`
	},
	clickable: {
		ruleset: `
			.clickable {
				cursor: pointer;
				transform: var(--clickable_transform, scale3d(1, 1, 1));
				transform-origin: var(--clickable_transform_origin, center);
				transition-duration: var(--clickable_transition_duration, 0s); /* instant by default, chunky/lofi */
			}
			/* on the anchor itself, since a decoration propagates to the content
				and can't be removed there - neither the link hover nor an underlined
				theme reaches it */
			a.clickable {
				text-decoration: none;
			}
			.clickable:is(:disabled, [aria-disabled='true']) {
				cursor: default;
			}
			/* a disabled one doesn't react */
			.clickable:where(:not(:disabled):not([aria-disabled='true'])):focus-visible {
				transform: var(--clickable_transform_focus, scale3d(1.07, 1.07, 1.07));
			}
			.clickable:where(:not(:disabled):not([aria-disabled='true'])):hover {
				transform: var(--clickable_transform_hover, scale3d(1.1, 1.1, 1.1));
			}
			.clickable:where(:not(:disabled):not([aria-disabled='true'])):active,
			.clickable.active {
				transform: var(--clickable_transform_active, scale3d(1.2, 1.2, 1.2));
			}
		`
	},
	// a box floating over the page, like for dialogs - opaque by default,
	// resetting the background to the initial depth
	pane: {
		composite: true,
		declaration: `
			background-color: var(--shade_00);
			box-shadow: var(--pane_shadow);
			border-radius: var(--border_radius, var(--border_radius_xs));
			@media (forced-colors: active) {
				border: var(--border_width) solid CanvasText; /* forced colors drop the shadow */
			}
		`
	},
	// a box embedded into the page, useful for visually isolating content; it
	// declares `box-shadow`, so it resets the shadow of an element it's combined
	// with (a `.pane`, a `button`), while a shadow shape class (`shadow_md`) on
	// the element still wins, since composites sit beneath single-purpose classes
	panel: {
		composite: true,
		declaration: `
			border-radius: var(--border_radius, var(--border_radius_xs));
			background-color: var(--surface);
			box-shadow: var(--panel_shadow);
			@media (forced-colors: active) {
				border: var(--border_width) solid CanvasText; /* forced colors drop the background and shadow */
			}
		`
	},
	/*
	Size composites scale a region up or down on the fuz_css scales. Each variable is
	offset a fixed number of steps from its `.sized_md` value on the variable's own
	scale: `.sized_xs` two steps down, `.sized_sm` one down, `.sized_lg` one up,
	`.sized_xl` two up. `.sized_md` restates the defaults so it works as a cascade
	reset inside a sized parent. `--font_size` has no default, so there it takes the
	body size. The composites scale controls and spacing (`--flow_margin` included),
	but headings and prose keep their own font sizes - only a bare `.heading`, which
	reads `--font_size`, follows the composite. `.sized_lg` and `.sized_xl` step up the font
	size ladder, so their sizes follow `--type_scale_ratio`. Each cascades to
	children, so it works on an individual element or a container.
	*/
	sized_xs: {
		composite: true,
		declaration: `
			--font_size: var(--font_size_xs);
			--input_height: var(--space_xl3);
			--input_height_compact: var(--space_xl2);
			--input_padding_x: var(--space_sm);
			--chip_padding_x: var(--space_xs3);
			--icon_size: var(--icon_size_xs);
			--menuitem_padding: var(--space_xs5) var(--space_xs3);
			--flow_margin: var(--space_sm);
		`
	},
	sized_sm: {
		composite: true,
		declaration: `
			--font_size: var(--font_size_sm);
			--input_height: var(--space_xl4);
			--input_height_compact: var(--space_xl3);
			--input_padding_x: var(--space_md);
			--chip_padding_x: var(--space_xs2);
			--icon_size: var(--icon_size_sm);
			--menuitem_padding: var(--space_xs4) var(--space_xs2);
			--flow_margin: var(--space_md);
		`
	},
	sized_md: {
		composite: true,
		declaration: `
			--font_size: var(--font_size_md);
			--input_height: var(--space_xl5);
			--input_height_compact: var(--space_xl4);
			--input_padding_x: var(--space_lg);
			--chip_padding_x: var(--space_xs);
			--icon_size: var(--icon_size_md);
			--menuitem_padding: var(--space_xs3) var(--space_xs);
			--flow_margin: var(--space_lg);
		`
	},
	sized_lg: {
		composite: true,
		declaration: `
			--font_size: var(--font_size_lg);
			--input_height: var(--space_xl6);
			--input_height_compact: var(--space_xl5);
			--input_padding_x: var(--space_xl);
			--chip_padding_x: var(--space_sm);
			--icon_size: var(--icon_size_lg);
			--menuitem_padding: var(--space_xs2) var(--space_sm);
			--flow_margin: var(--space_xl);
		`
	},
	sized_xl: {
		composite: true,
		declaration: `
			--font_size: var(--font_size_xl);
			--input_height: var(--space_xl7);
			--input_height_compact: var(--space_xl6);
			--input_padding_x: var(--space_xl2);
			--chip_padding_x: var(--space_md);
			--icon_size: var(--icon_size_xl);
			--menuitem_padding: var(--space_xs) var(--space_md);
			--flow_margin: var(--space_xl2);
		`
	},
	mb_flow: {
		declaration: 'margin-bottom: var(--flow_margin, var(--space_lg));'
	},
	mt_flow: {
		declaration: 'margin-top: var(--flow_margin, var(--space_lg));'
	},
	// used as a modifier to buttons
	// TODO other button variants?
	// TODO this is slightly strange that it doesn't use `--icon_size`
	icon_button: {
		composite: true,
		declaration: `
			width: var(--input_height);
			height: var(--input_height);
			min-width: var(--input_height);
			min-height: var(--input_height);
			flex-shrink: 0;
			line-height: 1;
			font-weight: 900;
			padding: 0;
		`
	},
	// TODO maybe this belongs with the reset, like `selected`? or does `selected` belong here?
	// no edge at rest, hovered, or pressed - the base button mixes its hover and
	// press edges from `--border_color` toward `--shade_max`, which would leave a
	// faint one - and no fill or shadow but on an enabled one's hover, so a
	// disabled `.plain.selectable` doesn't tint
	plain: {
		ruleset: `
			.plain:not(.selected, [aria-pressed='true']) {
				--border_color: transparent;
				--button_border_color_hover: transparent;
				--button_border_color_active: transparent;
			}
			.plain:not(.selected, [aria-pressed='true']):where(:not(:hover), :disabled, [aria-disabled='true']) {
				box-shadow: none;
				--button_fill: transparent;
			}
		`
	},
	// TODO different patterns for border and surface in the selected state?
	menuitem: {
		ruleset: `
			.menuitem {
				border-radius: 0;
				position: relative;
				cursor: pointer;
				width: 100%;
				min-height: var(--menuitem_min_height, var(--input_height_compact));
				display: flex;
				justify-content: space-between;
				align-items: center;
				padding: var(--menuitem_padding, var(--space_xs3) var(--space_xs));
			}
			/* aria-pressed takes the selected look but not its default cursor,
				since a pressed toggle can be unpressed, like .deselectable */
			.menuitem:is(.selected, [aria-pressed='true']) {
				/* the focus ring's color, so a toned button takes its tone */
				--border_color: var(--outline_color);
				/* a selected button's label is the inverse for its solid fill, so over
					this light one it returns to the text color, hovered or not */
				--button_text_color: var(--text_color);
				background-color: var(--surface_hover);
			}
			.menuitem.selected {
				cursor: default;
			}
			.menuitem.selected.deselectable:not(:disabled):not([aria-disabled='true']) {
				cursor: pointer;
			}
			.menuitem:is(:disabled, [aria-disabled='true']) {
				cursor: default;
			}
			/* a disabled one dims, with the content that paints --text_color; a
				button already dims by its opacity */
			.menuitem:is(:disabled, [aria-disabled='true']):where(:not(button:not(.unstyled))) {
				--text_color: var(--text_color_disabled);
				color: var(--text_color);
				@media (forced-colors: active) {
					--text_color: GrayText;
				}
			}
			/* on the anchor itself, since a decoration propagates to the content
				and can't be removed there - neither the link hover nor an underlined
				theme reaches it */
			a.menuitem {
				text-decoration: none;
			}
			/* a disabled one doesn't react */
			.menuitem:where(:not(:disabled):not([aria-disabled='true'])):hover {
				background-color: var(--surface_hover);
			}
			.menuitem:where(:not(:disabled):not([aria-disabled='true'])):active {
				background-color: var(--surface_active);
			}
			/* hover deepens the selected fill */
			.menuitem:is(.selected, [aria-pressed='true']):where(:not(:disabled):not([aria-disabled='true'])):hover {
				background-color: var(--surface_active);
			}
			.menuitem.plain {
				border: none;
			}
			/* Highlight marks selection alone, so a focus ring takes the text color;
				before the selected rules, which outrank it to keep their ring */
			.menuitem:focus-visible {
				@media (forced-colors: active) {
					outline-color: CanvasText;
				}
			}
			/* forced colors drop the fill, so selection shows as a Highlight band
				inside the edge, moving out as a double ring when focused - the base
				button rules' pattern, restated here since those lose to composites */
			.menuitem:is(.selected, [aria-pressed='true']) {
				@media (forced-colors: active) {
					border-color: Highlight;
					outline: var(--outline_width_focus) solid Highlight;
					outline-offset: calc(-1 * (var(--border_width) + var(--outline_width_focus)));
				}
			}
			.menuitem:is(.selected, [aria-pressed='true']):focus-visible {
				@media (forced-colors: active) {
					outline: calc(2 * var(--outline_width_focus)) double Highlight;
					outline-offset: var(--outline_offset);
				}
			}
			.menuitem:is(.selected, [aria-pressed='true']):is(:disabled, [aria-disabled='true']) {
				@media (forced-colors: active) {
					border-color: GrayText;
					outline-color: GrayText;
				}
			}
		`
	},
	// a `.menuitem`'s children are classes of their own, so each resolves and
	// ships on its own name; `min-width: 0` lets the content's flex children shrink
	menuitem_content: {
		composite: true,
		declaration: `
			display: flex;
			align-items: center;
			flex: 1;
			min-width: 0;
		`
	},
	// the icon column, as wide as `--icon_size` (set by `icon_size_*` and the size composites)
	menuitem_icon: {
		composite: true,
		declaration: `
			width: var(--icon_size, var(--icon_size_md));
			margin-right: var(--space_sm);
			flex-shrink: 0;
			text-align: center;
			font-weight: 900;
		`
	},
	// the large line height keeps descenders (the bottom of a g) from being cut off
	menuitem_title: {
		composite: true,
		declaration: `
			margin-right: var(--space_lg);
			flex-shrink: 1;
			overflow: hidden;
			white-space: nowrap;
			text-overflow: ellipsis;
			line-height: var(--line_height_lg);
		`
	},
	chevron: {
		ruleset: `
			.chevron {
				position: relative;
				height: 8px;
			}
			.chevron::before {
				display: block;
				content: '';
				border: 4px solid transparent;
				border-left-color: currentcolor;
			}
		`
	},
	chip: {
		ruleset: `
			.chip {
				font-weight: 500;
				font-size: var(--font_size, revert-layer); /* without a size context, the element's base size wins */
				padding-left: var(--chip_padding_x, var(--space_xs));
				padding-right: var(--chip_padding_x, var(--space_xs));
				background-color: var(--ink_10);
				border-radius: var(--border_radius, var(--border_radius_xs));
			}
			/* on the anchor itself, since a decoration propagates to the content
				and can't be removed there - neither the link hover nor an underlined
				theme reaches it */
			a.chip {
				font-weight: 600;
				text-decoration: none;
			}
			/* each tone class puts its scale in effect as the --tone_NN stops a
				chip reads, here rather than in the base styles, so a colored chip
				needs nothing else */
			${chip_tone_rules}
			.chip:is(${tone_class_selectors}) {
				color: var(--tone_60);
				--text_color: var(--tone_60);
				background-color: var(--tone_10);
			}
		`
	}
};
