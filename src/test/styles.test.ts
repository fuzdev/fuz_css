import { test, assert } from 'vitest';
import { readFileSync } from 'node:fs';
import { oklch_to_srgb, type RgbUnit } from '@fuzdev/fuz_util/oklch.ts';

import { default_variables } from '#lib/variables.ts';
import { theme_knob_hook_names } from '#lib/knobs.ts';
import { high_contrast_theme } from '#lib/themes/high_contrast.ts';
import { HIGH_CONTRAST, overlay_alpha, shade_stop_oklch, text_stop_oklch } from '#lib/ramps.ts';
import { wcag_contrast_ratio } from '#lib/wcag.ts';
import {
	duration_variants,
	intent_variants,
	tone_class_names,
	tone_class_scale,
	tone_stops
} from '#lib/variable_data.ts';
import { render_theme_style } from '#lib/theme.ts';
import { css_class_composites } from '#lib/css_class_composites.ts';
import { parse_style_css } from '#lib/style_rule_parser.ts';
import { resolve_css } from '#lib/css_bundled_resolution.ts';
import { create_test_fixtures, empty_detection } from './css_bundled_resolution_fixtures.ts';
import css_classes_text from './fixtures/css_classes_fixture.json?raw';

// vitest replaces this with an empty string because CSS isn't opted into being processed,
// and it has no CLI option, so just read it directly
const main_stylesheet_text = readFileSync('./src/lib/style.css', 'utf8');

const css_files = [main_stylesheet_text, css_classes_text];

const declared_variable_names = new Set(default_variables.map((v) => v.name));

const extract_custom_properties_usage = (css: string) =>
	Array.from(css.matchAll(/var\((?:\s|\\[nt])*--([a-z][a-z0-9_]*(?<!_))(?:[,)])/g)).map(
		(m) => m[1]!
	);

test('variables in the CSS exist', () => {
	// Track which known variables we actually find in the CSS
	const found_known = new Set();
	const unknowns = new Set();

	for (const css of css_files) {
		assert.ok(css);
		const variable_names = extract_custom_properties_usage(css);
		for (const name of variable_names) {
			if (declared_variable_names.has(name)) {
				// Variable exists in the declared defaults, all good
				continue;
			} else if (known_without_variables.has(name)) {
				// Found a known variable that isn't declared
				found_known.add(name);
			} else {
				// Unknown variable that's neither exported nor in our known list
				unknowns.add(name);
			}
		}
	}

	// Verify no unknown variables were found
	if (unknowns.size) {
		throw new Error(`unknown variables found: ${Array.from(unknowns).join(', ')}`);
	}

	// Verify all known variables were actually found in the CSS
	const missing_known = new Set([...known_without_variables].filter((x) => !found_known.has(x)));
	if (missing_known.size) {
		throw new Error(`known variables not found in CSS: ${Array.from(missing_known).join(', ')}`);
	}
});

/**
 * These variables are known to be in the CSS but not in `default_variables`.
 * This means they can be contextually used when defined, but otherwise have a fallback.
 * Hook knobs from the catalog (e.g. `heading_font_weight`) are included
 * automatically - they're defined as CSS-consumed-but-undeclared.
 */
const known_without_variables = new Set([
	...theme_knob_hook_names,
	'fill', // contextual variable set by the button rule reading the tones (--fill: var(--tone_60))
	// the component color stops the .palette_X and .intent_X classes set
	'tone_10',
	'tone_60',
	'tone_70',
	'button_fill',
	'button_fill_hover',
	'button_fill_active',
	'clickable_transform',
	'clickable_transform_origin',
	'clickable_transition_duration',
	'clickable_transform_focus',
	'clickable_transform_hover',
	'clickable_transform_active',
	'font_size',
	'icon_size',
	'border_radius',
	'flow_margin',
	'menuitem_padding',
	'chip_padding_x',
	'button_min_height',
	'menuitem_min_height',
	'checkbox_content',
	'checkbox_content_empty',
	'checkbox_content_checked',
	'overflow',
	'thumb_size',
	'thumb_background_color',
	'select_arrow_size',
	'button_text_color',
	'button_border_color',
	'button_border_color_hover',
	'button_border_color_active',
	'shadow',
	'shadow_alpha',
	'shadow_color'
]);

test('the OS user-preference mappings parse core and layer into fuz.preferences', () => {
	// bundled output must always carry these - they target :root, so they ride
	// the conditional-group-with-core-inner rule - and must re-layer into
	// fuz.preferences so they beat the fuz.base defaults in every mode
	const index = parse_style_css(main_stylesheet_text);
	for (const feature of ['prefers-contrast: more', 'prefers-reduced-motion']) {
		const rule = index.rules.find((r) => r.css.includes(feature));
		assert(rule, `style.css carries a ${feature} block`);
		assert.isTrue(rule.is_core, `${feature} is core`);
		assert.strictEqual(rule.layer, 'fuz.preferences', feature);
	}
	// everything else stays in fuz.base
	const misplaced = index.rules.filter(
		(r) =>
			r.layer === 'fuz.preferences' &&
			!r.css.includes('prefers-') &&
			!r.css.startsWith('@media (forced-colors: active)')
	);
	assert.deepEqual(misplaced, []);
});

test('the forced-colors mappings ship with their elements, in fuz.preferences', () => {
	// one block per element, so a page without radios, ranges, or links doesn't
	// carry their mappings - and none is core, unlike the `:root` preference blocks
	const index = parse_style_css(main_stylesheet_text);
	const rules = index.rules.filter((r) => r.css.startsWith('@media (forced-colors: active)'));
	assert.deepEqual(
		rules.map((r) => [...r.elements].sort()),
		[
			['input'],
			['input'],
			['select'],
			['a'],
			['summary'],
			['input', 'select', 'textarea'],
			['input', 'label', 'select', 'textarea'],
			['button', 'input', 'select', 'textarea']
		]
	);
	for (const rule of rules) {
		assert.isFalse(rule.is_core, rule.css);
		assert.strictEqual(rule.layer, 'fuz.preferences');
	}
});

test('buttons display inline-flex, so siblings in a block sit side by side', () => {
	const index = parse_style_css(main_stylesheet_text);
	const rule = index.rules.find((r) => r.css.startsWith(':where(button:not(.unstyled)) {'));
	assert(rule, 'style.css carries the base button rule');
	assert.include(rule.css, 'display: inline-flex;');
	assert.notInclude(rule.css, 'vertical-align', 'baseline-aligned like the native button');
});

test('inline code wraps with the text, keeping its background per fragment', () => {
	const index = parse_style_css(main_stylesheet_text);
	const code_rule = index.rules.find((r) => r.css.startsWith(':where(code:not(.unstyled)) {'));
	assert(code_rule, 'style.css carries the base code rule');
	assert.include(code_rule.css, '-webkit-box-decoration-break: clone;');
	assert.include(code_rule.css, 'box-decoration-break: clone;');
	assert.include(code_rule.css, 'overflow-wrap: break-word;');
	// `p code` is plain inline like `li code`, so it splits across lines;
	// only the `.inline` opt-in is an unsplit inline-block
	const inline_block_rules = index.rules.filter(
		(r) => r.elements.has('code') && r.css.includes('display: inline-block;')
	);
	assert.strictEqual(inline_block_rules.length, 1);
	assert.isTrue(inline_block_rules[0]!.css.startsWith(':where(code.inline) {'));
	assert.notMatch(main_stylesheet_text, /\bp code\b/);
});

test('focus styles key on :focus-visible', () => {
	// a mouse click on a link, button, or checkbox doesn't match it, so the
	// ring doesn't stay after a click, and focus adds no fill to a button
	const sources = [main_stylesheet_text, css_classes_text];
	for (const css of sources) {
		assert.notMatch(css, /:focus(?![\w-])/);
	}
	assert.include(main_stylesheet_text, ':where(a:not(.unstyled):focus-visible)');
	assert.include(
		main_stylesheet_text,
		':where(:is(button, input, textarea, select):not(.unstyled):focus-visible)'
	);
	assert.match(css_classes_text, /\.clickable[^{,]*:focus-visible/);
});

test('every :not(:disabled) guard also excludes aria-disabled', () => {
	// `aria-disabled` takes the disabled look, so no hover, checked, or active
	// state may apply to it either
	for (const css of [main_stylesheet_text, css_classes_text]) {
		const guards = css.match(/:not\(\s*:disabled\s*\)(?::not\(\s*\[aria-disabled='true'\]\s*\))?/g);
		assert(guards);
		for (const guard of guards) {
			assert.include(guard, "[aria-disabled='true']", guard);
		}
	}
});

test('aria-disabled keeps focus and pointer events', () => {
	const index = parse_style_css(main_stylesheet_text);
	const aria_disabled_rules = index.rules.filter(
		(r) => r.css.includes(":is(:disabled, [aria-disabled='true'])") && !r.css.startsWith('@')
	);
	assert.strictEqual(
		aria_disabled_rules.length,
		3,
		'the button and the input rules, and the label that follows its control'
	);
	for (const rule of aria_disabled_rules) {
		assert.include(rule.css, 'cursor: default;');
		assert.notInclude(rule.css, 'outline');
		assert.notInclude(rule.css, 'pointer-events');
		// the label dims its color alone, and its control takes the opacity
		if (!rule.elements.has('label')) {
			assert.include(rule.css, 'opacity: var(--disabled_opacity);');
		}
	}
});

test('a pressed disabled control gives no feedback', () => {
	// no press rule flashes a negative color, and every press rule on a
	// control that can be disabled skips both kinds of disabled
	const index = parse_style_css(main_stylesheet_text);
	for (const rule of index.rules) {
		if (!rule.css.includes(':active')) continue;
		assert.notMatch(rule.css, /--negative_/, rule.css);
	}
	assert.notMatch(css_classes_text, /:active[^}]*--negative_/);
	const control_press_selectors = [main_stylesheet_text, css_classes_text].flatMap((css) =>
		Array.from(
			css.matchAll(/(?:button|input|textarea|select|selectable|menuitem|clickable)[^{},]*:active/g),
			(m) => m[0].replace(/\s+/g, '')
		)
	);
	assert.isAbove(control_press_selectors.length, 0);
	for (const selector of control_press_selectors) {
		assert.include(selector, ":not(:disabled):not([aria-disabled='true'])", selector);
	}
});

test('ARIA state rules name their element, so they tree-shake with it', () => {
	// an attribute selector alone names nothing the index can match, so a bare
	// `[aria-pressed]` rule would ship in every bundle
	const index = parse_style_css(main_stylesheet_text);
	for (const attribute of ['aria-pressed', 'aria-current', 'aria-invalid', 'aria-disabled']) {
		const rules = index.rules.filter((r) => r.css.includes(attribute));
		assert.isAbove(rules.length, 0, attribute);
		for (const rule of rules) {
			assert.isFalse(rule.is_core, `${attribute}: ${rule.css}`);
			assert.isAbove(rule.elements.size, 0, attribute);
		}
	}
});

test('the first heading in a padded container drops its top margin, scoped to those containers', () => {
	const index = parse_style_css(main_stylesheet_text);
	const rule = index.rules.find((r) => r.css.includes(':first-child'));
	assert(rule, 'style.css carries the first-heading rule');
	assert.include(rule.css, 'margin-top: 0;');
	assert.deepEqual([...rule.classes].sort(), ['pane', 'panel']);
	// no bare `section` or `div`, where a nested section's heading keeps its gap
	assert.isFalse(rule.elements.has('section'));
	assert.isFalse(rule.elements.has('div'));
	assert.isFalse(rule.elements.has('h1'));
	// a `details` opens with its `summary`, so a heading is never its first child
	assert.isFalse(rule.elements.has('details'));
	assert.isFalse(rule.is_core);
});

test('the reduced-motion mapping disables every duration and outranks themes', () => {
	// themes render into fuz.theme, above this layer, so only `!important`
	// keeps a theme's durations from re-enabling motion the user turned off
	const index = parse_style_css(main_stylesheet_text);
	const rule = index.rules.find((r) => r.css.includes('prefers-reduced-motion'));
	assert(rule);
	for (const variant of duration_variants) {
		assert.include(rule.css, `--duration_${variant}: initial !important;`);
	}
	// the numbered names too, which a theme can still set
	for (let i = 1; i <= duration_variants.length; i++) {
		assert.include(rule.css, `--duration_${i}: initial !important;`);
	}
});

test('the reduced-motion mapping reaches every element a theme declares its durations on', () => {
	// a theme declares its variables on `.dark` and `.light` sections as well as
	// the root, and a declaration there beats the value inherited from the root
	const to_selectors = (css: string): Array<string> =>
		[...css.matchAll(/([^{}]+)\{\s*--duration_/g)].flatMap((m) =>
			m[1]!.split(',').map((selector) => selector.trim())
		);
	// both slots, since each renders its own rules - `:root` in the mapping
	// covers every selector that starts with it
	const theme_selectors = to_selectors(
		render_theme_style({
			name: 'slow',
			variables: [{ name: 'duration_xs', base: '9s', dark: '8s' }]
		})
	).filter((selector) => !/^:root(?![\w-])/.test(selector));
	assert.isAbove(theme_selectors.length, 0, 'the theme renders on sections too');
	const index = parse_style_css(main_stylesheet_text);
	const rule = index.rules.find((r) => r.css.includes('prefers-reduced-motion'));
	assert(rule);
	const mapping_selectors = to_selectors(rule.css.replace(/\/\*[\s\S]*?\*\//g, ''));
	assert.includeMembers(mapping_selectors, [':root', ...theme_selectors]);
});

test('the prefers-contrast mapping sets the preference input and underlines links, as the modifier does', () => {
	// the OS preference and the high-contrast modifier feed one derivation, so
	// the mapping sets the preference input to the value the modifier gives the
	// knob, with the same link decoration, and nothing else - the ground end
	// flips with the scheme on its own
	const index = parse_style_css(main_stylesheet_text);
	const rules = index.rules.filter((r) => r.css.includes('prefers-contrast'));
	assert.strictEqual(rules.length, 1, 'one prefers-contrast block');
	const css = rules[0]!.css;
	assert.notInclude(css, ':root.dark', 'no dark twin');
	assert.notInclude(css, 'prefers-color-scheme', 'no dark twin');
	const declarations = [...css.matchAll(/(--[a-z_][a-z0-9_]*)\s*:\s*([^;]+);/gu)].map(
		(m) => `${m[1]}: ${m[2]!.trim()}`
	);
	assert.deepEqual(declarations, [
		`--_contrast_preference: ${HIGH_CONTRAST}`,
		'--link_decoration: underline'
	]);
	// the modifier sets the knob to the same value
	assert.deepEqual(high_contrast_theme.variables, [
		{ name: 'contrast', base: String(HIGH_CONTRAST) },
		{ name: 'link_decoration', base: 'underline' }
	]);
});

test('headings read the heading typography variables', () => {
	const index = parse_style_css(main_stylesheet_text);
	const rule = index.rules.find((r) => r.css.includes('h1, h2, h3, h4, h5, h6, .heading'));
	assert(rule, 'style.css carries the shared heading rule');
	assert.include(rule.css, 'font-family: var(--heading_font_family);');
	assert.include(rule.css, 'letter-spacing: var(--heading_letter_spacing);');
});

test('the heading tiers fall back to the two weights the default family ships, and .heading reads the hook bare', () => {
	const index = parse_style_css(main_stylesheet_text);
	const weights: Record<string, string> = {
		h1: '400',
		h2: '400',
		h3: '400',
		h4: '700',
		h5: '700',
		h6: '700'
	};
	for (const [tier, weight] of Object.entries(weights)) {
		const rule = index.rules.find((r) => r.css.startsWith(`:where(${tier}:not(.unstyled)) {`));
		assert(rule, tier);
		assert.include(rule.css, `font-weight: var(--heading_font_weight, ${weight});`, tier);
	}
	// in the shared rule before the tiers, so a tier's fallback wins on `h1` to
	// `h6`, and with no fallback, so a `.heading` inherits while the hook is unset
	const shared = index.rules.findIndex((r) =>
		r.css.startsWith(':where(:is(h1, h2, h3, h4, h5, h6, .heading):not(.unstyled)) {')
	);
	assert.notStrictEqual(shared, -1);
	assert.include(index.rules[shared]!.css, 'font-weight: var(--heading_font_weight);');
	assert.isBelow(
		shared,
		index.rules.findIndex((r) => r.css.startsWith(':where(h1:not(.unstyled)) {'))
	);
});

test('a header cell inherits its alignment, as its cells do', () => {
	// the browser centers a `th` only while no ancestor sets an alignment, so
	// aligning a row group would leave the headers of the others centered; a
	// header's own `align` attribute is a presentational hint any author rule
	// outranks, so the rule skips it
	const index = parse_style_css(main_stylesheet_text);
	const rule = index.rules.find((r) => r.css.startsWith(':where(th:not([align])) {'));
	assert(rule);
	assert.include(rule.css, 'text-align: inherit;');
	for (const group of ['thead', 'tbody', 'tfoot', 'tr']) {
		for (const r of index.rules.filter((r) => r.elements.has(group))) {
			assert.notInclude(r.css, 'text-align', group);
		}
	}
});

test('table rows and the hr follow the border and flow-margin knobs', () => {
	const index = parse_style_css(main_stylesheet_text);
	const tr = index.rules.find((r) => r.css.startsWith(':where(tr) {'));
	assert(tr);
	assert.include(
		tr.css,
		'border-bottom: var(--border_width) var(--border_style) var(--border_color_10);'
	);
	// the section gap's multiple, so the density composites scale both alike
	const section = index.rules.find((r) => r.css.startsWith(':where(section:'));
	const hr = index.rules.find((r) => r.css.startsWith(':where(hr:not(.unstyled)) {'));
	assert(section && hr);
	const multiple = /calc\(var\(--flow_margin, var\(--space_lg\)\) \* ([\d.]+)\)/u;
	const section_multiple = multiple.exec(section.css)?.[1];
	assert.ok(section_multiple);
	assert.include(
		hr.css,
		`margin: calc(var(--flow_margin, var(--space_lg)) * ${section_multiple}) 0;`
	);
});

test('the stack reset comes after every flow margin, so it wins at equal specificity', () => {
	const index = parse_style_css(main_stylesheet_text);
	const reset = index.rules.findIndex((r) =>
		r.css.startsWith(':where(:is(.row, .row_wrap, .column) > :not(legend)) {')
	);
	assert.notStrictEqual(reset, -1);
	const flow = index.rules.filter((r) => /margin(-top|-bottom)?:[^;]*--flow_margin/u.test(r.css));
	assert(flow.some((r) => r.elements.has('p')) && flow.some((r) => r.elements.has('hr')));
	for (const rule of flow) assert.isBelow(index.rules.indexOf(rule), reset, rule.css);
});

test('a dialog and a popover take back the auto margin, in a stack too', () => {
	// at zero specificity, so it has to follow the universal reset and the stack
	// reset, and any class or component style beats it
	const index = parse_style_css(main_stylesheet_text);
	const find = (selector: string) => {
		const i = index.rules.findIndex((r) => r.css.startsWith(selector));
		assert.notStrictEqual(i, -1, selector);
		return i;
	};
	for (const target of ['dialog', '[popover]']) {
		const i = find(`:where(${target}) {`);
		const rule = index.rules[i]!;
		assert.include(rule.css, 'margin: auto;');
		// detection can't match an attribute, so the popover's always ships
		assert.strictEqual(rule.is_core, target === '[popover]', target);
		assert.isAbove(i, find('*,'), target);
		assert.isAbove(i, find(':where(:is(.row, .row_wrap, .column) > :not(legend)) {'), target);
	}
});

test('a progress keeps the native bar, which the universal border reset removes', () => {
	const index = parse_style_css(main_stylesheet_text);
	const rule = index.rules.find((r) => r.css.startsWith(':where(progress) {'));
	assert.include(rule?.css, 'border: revert;');
});

test('the placeholder holds AA on a default field', () => {
	const index = parse_style_css(main_stylesheet_text);
	const rule = index.rules.find((r) => r.css.includes('::placeholder'));
	const percent = /color: color-mix\(in oklab, currentcolor (\d+)%, transparent\);/u.exec(
		rule?.css ?? ''
	)?.[1];
	assert.ok(percent);
	assert.include(rule!.css, 'opacity: 1;');
	const over = (color: RgbUnit, alpha: number, ground: RgbUnit): RgbUnit =>
		color.map((c, i) => c * alpha + ground[i]! * (1 - alpha)) as RgbUnit;
	for (const [scheme, paper] of [
		['light', [1, 1, 1]],
		['dark', [0, 0, 0]]
	] as const) {
		// `--text_color` over `--input_fill`, the `paper_80` overlay, over the page
		const page = oklch_to_srgb(shade_stop_oklch('00', scheme));
		const field = over([...paper], overlay_alpha('80'), page);
		const text = oklch_to_srgb(text_stop_oklch('80', scheme));
		const ratio = wcag_contrast_ratio(over(text, Number(percent) / 100, field), field);
		assert.isAtLeast(ratio, 4.5, scheme);
	}
});

test('a fieldset takes the universal border reset, so a border width draws', () => {
	// the reset is `border: 0 solid`, and a fieldset rule setting `border: 0`
	// would leave its style `none`
	const index = parse_style_css(main_stylesheet_text);
	for (const rule of index.rules.filter((r) => r.elements.has('fieldset'))) {
		assert.notMatch(rule.css, /\{[^}]*\bborder(-style)?:/u, rule.css);
	}
});

test('aside, blockquote, and pre inherit their color, as prose does', () => {
	const index = parse_style_css(main_stylesheet_text);
	for (const element of ['aside', 'blockquote', 'pre']) {
		const rule = index.rules.find((r) => r.css.startsWith(`:where(${element}:not(.unstyled)) {`));
		assert(rule, element);
		assert.notMatch(rule.css, /[{;\s]color:/u, element);
	}
});

test('the text color of a button section ships with its section class, not with every button', () => {
	// without the section's ground it would print on the solid selected fill
	const { style_rule_index, variable_graph } = create_test_fixtures(
		main_stylesheet_text,
		default_variables
	);
	const resolve = (detected_classes: Array<string>) =>
		resolve_css({
			style_rule_index,
			variable_graph,
			...empty_detection(),
			detected_elements: new Set(['button']),
			detected_classes: new Set(detected_classes)
		}).base_css;
	const guard = '.dark:not(:not(button), .unstyled)';
	assert.notInclude(resolve([]), guard);
	assert.include(resolve(['dark']), guard);
});

test('the label states ship in bundled output with label', () => {
	// the index reads the names inside `:has()`, and the rule names `label`
	const { style_rule_index, variable_graph } = create_test_fixtures(
		main_stylesheet_text,
		default_variables
	);
	const { base_css } = resolve_css({
		style_rule_index,
		variable_graph,
		...empty_detection(),
		detected_elements: new Set(['label'])
	});
	assert.include(base_css, "label:not(.unstyled):has(input[type='radio']:checked)");
	assert.include(base_css, ':has(:is(input, textarea, select):is(:disabled,');
	assert.include(base_css, 'color: var(--text_color_disabled);');
});

test('untargetable base rules are core, so bundled output always ships them', () => {
	// pseudo-element and attribute selectors name no element or class, so
	// detection can never match them - without the core marking they'd be
	// tree-shaken out of every bundle (and --selection_color could never apply)
	const index = parse_style_css(main_stylesheet_text);
	for (const selector of ['::selection', '[hidden]']) {
		const rule = index.rules.find((r) => r.css.startsWith(selector));
		assert(rule, `style.css carries a ${selector} rule`);
		assert.isTrue(rule.is_core, `${selector} is core`);
		assert.strictEqual(rule.core_reason, 'untargetable', selector);
	}
	const selection = index.rules.find((r) => r.css.startsWith('::selection'));
	assert.isTrue(selection!.variables_used.has('selection_color'));
});

test('element-scoped pseudo-element rules ship with their elements', () => {
	// scoping a pseudo-element to its elements makes it targetable, so it
	// tree-shakes with them instead of riding in every bundle as core
	const index = parse_style_css(main_stylesheet_text);
	const scoped: Array<[pseudo: string, elements: Array<string>]> = [
		['::placeholder', ['input', 'textarea']],
		['::file-selector-button', ['input']]
	];
	for (const [pseudo, elements] of scoped) {
		const rule = index.rules.find((r) => r.css.split('{')[0]!.includes(pseudo));
		assert(rule, `style.css carries a ${pseudo} rule`);
		assert.isFalse(rule.is_core, `${pseudo} is not core`);
		assert.deepEqual([...rule.elements].sort(), elements, pseudo);
	}
});

test('a selected link keeps the focus outline color every link has', () => {
	// the ring is the only focus indicator, so `.selected` must not repoint it
	// at a color with no contrast floor against the page
	const index = parse_style_css(main_stylesheet_text);
	const rules = index.rules.filter((r) =>
		/^:where\(a:not\(\.unstyled\)[^{]*\.selected/.test(r.css)
	);
	assert.isAbove(rules.length, 0, 'style.css carries a selected link rule');
	for (const rule of rules) {
		assert.notInclude(rule.css, '--outline_color');
	}
});

test('a focused host sets its ring on the property, so what it holds does not inherit one', () => {
	// `--outline_width` inherits, and every link and control inside reads it
	const index = parse_style_css(main_stylesheet_text);
	for (const host of ['[contenteditable]', 'summary']) {
		const rules = index.rules.filter((r) => r.css.startsWith(`:where(${host}`));
		const focus = rules.find((r) => r.css.includes(':focus-visible)'));
		assert(focus, `style.css carries a ${host} focus rule`);
		assert.include(focus.css, 'outline: var(--outline_width_focus)');
		for (const rule of rules) {
			assert.notMatch(rule.css, /--outline_width:/, host);
		}
	}
});

test('the root font size skips `:host`, which has no `body` to restore it', () => {
	const index = parse_style_css(main_stylesheet_text);
	const rules = index.rules.filter((r) => r.css.includes('font-size: 62.5%;'));
	assert.strictEqual(rules.length, 1);
	assert.isTrue(rules[0]!.css.startsWith(':root {'));
	assert.isTrue(rules[0]!.is_core);
});

test('headings size and weigh what they hold', () => {
	const index = parse_style_css(main_stylesheet_text);
	const find = (suffix: string) => {
		const i = index.rules.findIndex((r) =>
			r.css.startsWith(`:where(:is(h1, h2, h3, h4, h5, h6, .heading) ${suffix}) {`)
		);
		assert.notStrictEqual(i, -1, suffix);
		return i;
	};
	// a link outside a heading takes the link weight
	const link_rule = index.rules.find((r) => r.css.startsWith(':where(a:not(.unstyled)) {'));
	assert(link_rule);
	assert.include(link_rule.css, 'font-weight: var(--link_font_weight);');
	// equal specificity, so each has to follow the rule it overrides
	const link = find('a:not(.unstyled)');
	assert.include(index.rules[link]!.css, 'font-weight: inherit;');
	assert.isAbove(
		link,
		index.rules.findIndex((r) => r.css.startsWith(':where(a:not(.unstyled)) {'))
	);
	const small = find('small');
	assert.include(index.rules[small]!.css, 'font-size: 0.83em;');
	assert.isAbove(
		small,
		index.rules.findIndex((r) => r.css.startsWith(':where(small) {'))
	);
});

// the `--tone_NN` stops a block of declarations sets, by stop, as the
// variable each names
const to_tone_settings = (block: string): Record<string, string> =>
	Object.fromEntries(
		[...block.matchAll(/--tone_(\d+): var\(--([a-z_0-9]+)\);/gu)].map((m) => [m[1]!, m[2]!])
	);

// the stops a block of declarations reads
const to_tone_reads = (block: string): Array<string> =>
	[...new Set([...block.matchAll(/var\(--tone_(\d+)\)/gu)].map((m) => m[1]!))].sort();

// the class names a selector's `:is()` lists
const to_is_classes = (selector: string): Array<string> =>
	[...selector.matchAll(/\.([a-z_]+)/gu)].map((m) => m[1]!);

test('each tone class sets exactly the stops each component reads, from its own scale', () => {
	const css = main_stylesheet_text.replace(/\/\*[\s\S]*?\*\//gu, '');
	const chip_css = css_class_composites.chip!;
	assert('ruleset' in chip_css && chip_css.ruleset);
	const components = [
		{
			name: 'button',
			css,
			reader: /:where\(\s*button:not\(\.unstyled\):is\(([^)]*)\)\s*\) \{([^}]*)\}/u,
			setter: (name: string) =>
				name.startsWith('intent_')
					? `:where(.${name}, button.${name}) {`
					: `:where(button.${name}) {`
		},
		{
			name: 'chip',
			css: chip_css.ruleset,
			reader: /\.chip:is\(([^)]*)\) \{([^}]*)\}/u,
			setter: (name: string) => `.chip.${name} {`
		}
	];
	const read_stops: Set<string> = new Set();
	for (const component of components) {
		// the one rule whose declarations read the tones
		const reader = [...component.css.matchAll(new RegExp(component.reader, 'gu'))].find((m) =>
			m[2]!.includes('var(--tone_')
		);
		assert(reader, `${component.name} reads the tones`);
		assert.deepEqual(to_is_classes(reader[1]!), [...tone_class_names], component.name);
		const reads = to_tone_reads(reader[2]!);
		for (const stop of reads) read_stops.add(stop);
		for (const name of tone_class_names) {
			const start = component.css.indexOf(component.setter(name));
			assert.notStrictEqual(start, -1, `${component.name} sets the tones for .${name}`);
			const block = component.css.slice(start, component.css.indexOf('}', start));
			const scale = tone_class_scale(name);
			assert.deepEqual(
				to_tone_settings(block),
				Object.fromEntries(reads.map((stop) => [stop, `${scale}_${stop}`])),
				`${component.name} .${name}`
			);
		}
	}
	// the intent text rule names every intent and reads one stop
	const text = [...css.matchAll(/:where\(\s*:is\(([^)]*)\):not\([^)]*\)\s*\) \{([^}]*)\}/gu)].find(
		(m) => m[2]!.includes('var(--tone_')
	);
	assert(text, 'style.css colors intent text');
	assert.deepEqual(
		to_is_classes(text[1]!),
		intent_variants.map((i) => `intent_${i}`)
	);
	for (const stop of to_tone_reads(text[2]!)) read_stops.add(stop);
	assert.deepEqual([...read_stops].sort(), [...tone_stops]);
});
