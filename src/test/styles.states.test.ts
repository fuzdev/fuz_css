/**
 * @vitest-environment jsdom
 */
import { describe, test, assert } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseCss, type AST } from 'svelte/compiler';

import { default_variables } from '#lib/variables.ts';
import { css_class_composites } from '#lib/css_class_composites.ts';

// the interaction and accessibility states in the base styles and composites,
// checked by matching their selectors against elements in jsdom - jsdom has no
// hover, focus, or forced colors, so those become attributes the rewritten
// selectors match instead

const main_stylesheet_text = readFileSync('./src/lib/style.css', 'utf8');

const FORCED_COLORS = '(forced-colors: active)';

interface FlatRule {
	selector: string;
	/** The preludes of the `@media` rules enclosing the declarations, outermost first. */
	media: Array<string>;
	declarations: Map<string, string>;
}

const to_declarations = (nodes: Array<AST.CSS.Node>): Map<string, string> =>
	new Map(nodes.flatMap((n) => (n.type === 'Declaration' ? [[n.property, n.value] as const] : [])));

/**
 * Flattens a stylesheet's style rules, layers and `@media` included, into one
 * entry per declaration block, so a `@media` nested in a rule (the composites'
 * forced-colors rules) is its own entry under the rule's selector.
 */
const flatten_rules = (css: string): Array<FlatRule> => {
	const rules: Array<FlatRule> = [];
	const visit = (nodes: Array<AST.CSS.Node>, selector: string | null, media: Array<string>) => {
		for (const node of nodes) {
			if (node.type === 'Rule') {
				const rule_selector = css.slice(node.prelude.start, node.prelude.end);
				rules.push({
					selector: rule_selector,
					media,
					declarations: to_declarations(node.block.children)
				});
				visit(node.block.children, rule_selector, media);
			} else if (node.type === 'Atrule' && node.block) {
				const next_media = node.name === 'media' ? [...media, node.prelude] : media;
				if (selector !== null) {
					rules.push({
						selector,
						media: next_media,
						declarations: to_declarations(node.block.children)
					});
				}
				visit(node.block.children, selector, next_media);
			}
		}
	};
	visit(parseCss(css).children, null, []);
	return rules;
};

/** A composite's CSS as a stylesheet: its ruleset, or its declaration under its class. */
const composite_css = (name: string): string => {
	const definition = css_class_composites[name];
	assert(definition, name);
	if ('ruleset' in definition && definition.ruleset) return definition.ruleset;
	assert('declaration' in definition && definition.declaration, name);
	return `.${name} { ${definition.declaration} }`;
};

const base_rules = flatten_rules(main_stylesheet_text);

const UNREWRITTEN_STATE_MATCHER = /:(?:hover|active|focus(?:-visible|-within)?)(?![\w-])/;

/**
 * Rewrites the states jsdom can't enter as attributes the test elements set.
 * Throws on an interaction pseudo-class left unrewritten, which jsdom can't
 * match either and fails on with an unrelated error.
 */
const to_matchable = (selector: string): string => {
	const rewritten = selector
		.replaceAll(':focus-visible', '[data-focus-visible]')
		.replaceAll(':focus-within', '[data-focus-within]')
		.replaceAll(':hover', '[data-hover]')
		.replaceAll(':active', '[data-active]');
	const unrewritten = UNREWRITTEN_STATE_MATCHER.exec(rewritten);
	if (unrewritten) {
		throw Error(
			`no rewrite for \`${unrewritten[0]}\` in \`${selector}\` - add one to \`to_matchable\``
		);
	}
	return rewritten;
};

const create_element = (html: string): Element => {
	const template = document.createElement('template');
	template.innerHTML = html;
	const element = template.content.firstElementChild;
	assert(element, html);
	return element;
};

const matches = (rule: FlatRule, html: string): boolean =>
	create_element(html).matches(to_matchable(rule.selector));

/** Finds the one rule outside any `@media` that declares `property: value`. */
const find_rule = (rules: Array<FlatRule>, property: string, value: string): FlatRule => {
	const found = rules.filter((r) => r.media.length === 0 && r.declarations.get(property) === value);
	assert.strictEqual(found.length, 1, `one rule declaring ${property}: ${value}`);
	return found[0]!;
};

/** The longhands each shorthand in the compared rules resets - `outline` leaves `outline-offset`. */
const SHORTHAND_LONGHANDS: Record<string, Array<string>> = {
	outline: ['outline-color', 'outline-style', 'outline-width'],
	font: ['font-family', 'font-size', 'font-style', 'font-weight', 'line-height'],
	background: ['background-color', 'background-image'],
	border: ['border-color', 'border-style', 'border-width', 'border-image'],
	'border-color': [
		'border-top-color',
		'border-right-color',
		'border-bottom-color',
		'border-left-color'
	]
};

/**
 * Merges the declarations of the rules matching `html`, or the element
 * `selector` finds in it, under `media` (`null`
 * for the rules outside any `@media`) in source order, ignoring specificity,
 * so the rules it compares must keep their equal-specificity overrides in
 * source order - true of the base styles, whose selectors are all `:where()`,
 * and of the composites' forced-colors rules. A shorthand in
 * `SHORTHAND_LONGHANDS` clears the longhands set before it, as it does in the
 * cascade.
 */
const resolve_declarations = (
	rules: Array<FlatRule>,
	media: string | null,
	html: string,
	selector?: string
): Map<string, string> => {
	const root = create_element(html);
	const element = selector ? root.querySelector(selector) : root;
	assert(element, `${selector} in ${html}`);
	const resolved: Map<string, string> = new Map();
	for (const rule of rules) {
		const in_media = media === null ? rule.media.length === 0 : rule.media.includes(media);
		if (!in_media || !element.matches(to_matchable(rule.selector))) continue;
		for (const [property, value] of rule.declarations) {
			for (const longhand of SHORTHAND_LONGHANDS[property] ?? []) resolved.delete(longhand);
			resolved.set(property, value);
		}
	}
	return resolved;
};

/** The base rules outside any `@media` that jsdom can match, which can't parse the vendor pseudo-elements. */
const element_rules = base_rules.filter((r) => r.media.length === 0 && !r.selector.includes('::'));

/** Resolves the base declarations of the element `selector` finds in `html`, `html` itself by default. */
const resolve_base = (html: string, selector?: string): Map<string, string> =>
	resolve_declarations(element_rules, null, html, selector);

/** The margin properties set to anything but the resets' 0. */
const margins = (declarations: Map<string, string>): Array<string> =>
	[...declarations].filter(([p, v]) => p.startsWith('margin') && v !== '0').map(([p]) => p);

describe('button states', () => {
	test('the hover fill is hover-only, with no focus or aria-expanded branch', () => {
		const rule = find_rule(base_rules, '--button_fill', 'var(--button_fill_hover)');
		assert.notInclude(rule.selector, 'focus');
		assert.notInclude(rule.selector, 'aria-expanded');
		assert.isTrue(matches(rule, '<button data-hover></button>'));
		assert.isFalse(matches(rule, '<button data-focus-visible></button>'));
		assert.isFalse(matches(rule, '<button aria-expanded="true"></button>'));
		assert.isFalse(matches(rule, '<button disabled data-hover></button>'));
		assert.isFalse(matches(rule, '<button aria-disabled="true" data-hover></button>'));
	});

	test('a pressed or deselectable selected button lightens its label on hover, a settled one keeps it', () => {
		const rule = find_rule(base_rules, '--button_text_color', 'var(--text_min)');
		assert.isTrue(matches(rule, '<button aria-pressed="true" data-hover></button>'));
		assert.isTrue(matches(rule, '<button class="selected deselectable" data-hover></button>'));
		assert.isTrue(
			matches(
				rule,
				'<button class="selected deselectable" aria-pressed="true" data-hover></button>'
			)
		);
		// the settled `.selected` (cord's join page, a view-mode toggle) pairs with aria-pressed
		assert.isFalse(
			matches(rule, '<button class="selected" aria-pressed="true" data-hover></button>')
		);
		assert.isFalse(matches(rule, '<button class="selected" data-hover></button>'));
		assert.isFalse(matches(rule, '<button aria-pressed="true" disabled data-hover></button>'));
		assert.isFalse(matches(rule, '<button aria-pressed="true"></button>'));
	});
});

describe('selected composites', () => {
	// the focus ring's color, which a tone class sets on a button and is the accent by default
	const SELECTED_EDGE = 'var(--outline_color)';
	// `.menuitem` and `.selectable` paint their selected state as a light tint
	// over the base button's solid selected fill, so the label can't stay the
	// base rules' inverse. The composites render in a layer above the base
	// styles, so a composite's label wins over every base rule whatever the
	// specificity - the label is the base rules' resolution with the
	// composite's laid over it
	const LABEL = '--button_text_color';
	const label_rules = (rules: Array<FlatRule>) => rules.filter((r) => r.declarations.has(LABEL));
	const base_label_rules = label_rules(base_rules);
	const label = (html: string, composite: string): string | undefined =>
		resolve_declarations(label_rules(flatten_rules(composite_css(composite))), null, html).get(
			LABEL
		) ?? resolve_declarations(base_label_rules, null, html).get(LABEL);
	const STATES = ['', 'data-hover', 'data-active', 'data-hover data-active', 'data-focus-visible'];
	/** Adds attributes to the outermost element of `html`. */
	const with_attrs = (html: string, attrs: string): string =>
		attrs ? html.replace(/^<(\w+)/, `<$1 ${attrs}`) : html;

	test('the base selected button keeps its inverse label, the case the composites reset', () => {
		for (const state of STATES) {
			const html = with_attrs('<button class="selected"></button>', state);
			assert.strictEqual(
				resolve_declarations(base_label_rules, null, html).get(LABEL),
				'var(--text_00)',
				html
			);
		}
	});

	test('a selected or pressed .menuitem or .selectable button labels in the text color', () => {
		const cases: Array<[string, Array<string>]> = [
			[
				'menuitem',
				[
					'<button class="menuitem selected"></button>',
					'<button class="menuitem selected deselectable"></button>',
					'<button class="menuitem" aria-pressed="true"></button>',
					'<button class="menuitem deselectable" aria-pressed="true"></button>',
					'<button class="menuitem selected" aria-pressed="true"></button>',
					'<button class="menuitem plain selected"></button>',
					'<button class="menuitem plain" aria-pressed="true"></button>',
					'<button class="menuitem palette_a selected"></button>'
				]
			],
			[
				'selectable',
				[
					'<button class="selectable selected"></button>',
					'<button class="selectable selected deselectable"></button>',
					'<button class="selectable" aria-pressed="true"></button>',
					'<button class="selectable selected" aria-pressed="true"></button>',
					'<button class="plain selectable selected"></button>',
					'<button class="selectable palette_a selected"></button>'
				]
			]
		];
		for (const [name, elements] of cases) {
			for (const element of elements) {
				for (const state of STATES) {
					const html = with_attrs(element, state);
					assert.strictEqual(label(html, name), 'var(--text_color)', html);
				}
			}
			// unselected, the composite leaves the label to the base rules
			for (const state of STATES) {
				const html = with_attrs(`<button class="${name}"></button>`, state);
				assert.isUndefined(
					resolve_declarations(label_rules(flatten_rules(composite_css(name))), null, html).get(
						LABEL
					),
					html
				);
			}
		}
	});

	test('a pressed .menuitem or .selectable takes the selected tint in every state, but not its settled cursor', () => {
		for (const name of ['menuitem', 'selectable']) {
			// the composite's own rules, which outrank every base rule from their layer
			const rules = flatten_rules(composite_css(name));
			const resolve = (html: string) => {
				const declarations = resolve_declarations(rules, null, html);
				const cursor = declarations.get('cursor');
				declarations.delete('cursor');
				return { declarations, cursor };
			};
			for (const shape of ['button', 'li', 'div']) {
				const element = (classes: string, attrs: string) =>
					`<${shape} class="${classes}" ${attrs}></${shape}>`;
				for (const state of STATES) {
					const selected = resolve(element(`${name} selected`, state));
					for (const [classes, attrs] of [
						[name, 'aria-pressed="true"'],
						[`${name} deselectable`, 'aria-pressed="true"']
					] as const) {
						const html = element(classes, `${attrs} ${state}`);
						const pressed = resolve(html);
						assert.deepEqual(pressed.declarations, selected.declarations, html);
						// a pressed toggle can be unpressed, so it keeps the pointer
						assert.strictEqual(pressed.cursor, 'pointer', html);
					}
					// a settled selected item can't be clicked again
					assert.strictEqual(selected.cursor, 'default', element(`${name} selected`, state));
				}
			}
		}
	});

	test('a selected or pressed .menuitem keeps the ring color on its edge on hover', () => {
		const rules = flatten_rules(composite_css('menuitem'));
		const resolve = (attrs: string) =>
			resolve_declarations(rules, null, `<button ${attrs}></button>`);
		for (const attrs of ['class="menuitem selected"', 'class="menuitem" aria-pressed="true"']) {
			const rest = resolve(attrs);
			const hover = resolve(`${attrs} data-hover`);
			assert.strictEqual(hover.get('--border_color'), SELECTED_EDGE, attrs);
			assert.strictEqual(hover.get('--border_color'), rest.get('--border_color'), attrs);
			assert.notStrictEqual(hover.get('background-color'), rest.get('background-color'), attrs);
		}
	});

	test('a .selectable edge reads the border role at rest and on hover, and the ring color once selected', () => {
		// the role follows the contrast knob, and `.plain` hides the edge through it
		const rules = flatten_rules(composite_css('selectable'));
		const edge = (html: string) => resolve_declarations(rules, null, html).get('border-color');
		for (const shape of ['button', 'li', 'div']) {
			for (const state of ['', 'data-hover']) {
				const html = `<${shape} class="selectable" ${state}></${shape}>`;
				assert.strictEqual(edge(html), 'var(--border_color)', html);
			}
			for (const attrs of [
				'class="selectable selected"',
				'class="selectable selected" data-hover',
				'class="selectable" aria-pressed="true"',
				'class="selectable" data-active'
			]) {
				const html = `<${shape} ${attrs}></${shape}>`;
				assert.strictEqual(edge(html), SELECTED_EDGE, html);
			}
		}
		// hover changes the fill alone
		const hover = rules.find(
			(r) =>
				r.selector === ".selectable:where(:not(:disabled):not([aria-disabled='true'])):hover" &&
				r.media.length === 0
		);
		assert(hover);
		assert.deepEqual([...hover.declarations.keys()], ['background-color']);
		const plain = resolve_declarations(
			flatten_rules(composite_css('plain')),
			null,
			'<button class="plain selectable" data-hover></button>'
		);
		assert.strictEqual(plain.get('--border_color'), 'transparent');
	});

	test('a pressed .plain button keeps the selected fill and edge', () => {
		const rules = flatten_rules(composite_css('plain'));
		for (const html of [
			'<button class="plain" aria-pressed="true"></button>',
			'<button class="plain selected"></button>',
			'<button class="menuitem plain" aria-pressed="true"></button>'
		]) {
			assert.strictEqual(resolve_declarations(rules, null, html).size, 0, html);
		}
		const unselected = resolve_declarations(rules, null, '<button class="plain"></button>');
		assert.strictEqual(unselected.get('--button_fill'), 'transparent');
		assert.strictEqual(unselected.get('--border_color'), 'transparent');
	});

	test('a .plain button shows no edge hovered or pressed', () => {
		// the base button mixes these from the transparent role toward
		// `--shade_max`, which would leave a faint edge
		const rules = flatten_rules(composite_css('plain'));
		for (const state of STATES) {
			const declarations = resolve_declarations(
				rules,
				null,
				`<button class="plain" ${state}></button>`
			);
			assert.strictEqual(declarations.get('--button_border_color_hover'), 'transparent', state);
			assert.strictEqual(declarations.get('--button_border_color_active'), 'transparent', state);
		}
	});

	test('a .menuitem edge reads the border role unless selected or pressed', () => {
		const rules = flatten_rules(composite_css('menuitem'));
		for (const state of STATES) {
			const html = `<button class="menuitem" ${state}></button>`;
			assert.isUndefined(resolve_declarations(rules, null, html).get('--border_color'), html);
		}
	});
});

describe('composite anchors and disabled composites', () => {
	const ANCHOR_COMPOSITES = ['menuitem', 'chip', 'selectable', 'clickable'];
	const DISABLED_COMPOSITES = ['menuitem', 'selectable', 'clickable'];

	test('an anchor composite never underlines', () => {
		// on the anchor, since a decoration propagates to the content and can't
		// be removed there; the composites layer outranks the base link rules
		for (const name of ANCHOR_COMPOSITES) {
			const rules = flatten_rules(composite_css(name));
			for (const state of ['', 'data-hover']) {
				const html = `<a class="${name}" ${state}></a>`;
				assert.strictEqual(
					resolve_declarations(rules, null, html).get('text-decoration'),
					'none',
					html
				);
			}
			// a `del` keeps its own decoration
			assert.isUndefined(
				resolve_declarations(rules, null, `<del class="${name}"></del>`).get('text-decoration'),
				name
			);
		}
	});

	test('a disabled .clickable keeps its size on focus, an enabled one grows', () => {
		const rules = flatten_rules(composite_css('clickable'));
		const transform = (html: string) => resolve_declarations(rules, null, html).get('transform');
		const rest = transform('<button class="clickable"></button>');
		for (const attrs of ['disabled', 'aria-disabled="true"']) {
			const html = `<button class="clickable" ${attrs} data-focus-visible></button>`;
			assert.strictEqual(transform(html), rest, html);
		}
		assert.include(
			transform('<button class="clickable" data-focus-visible></button>'),
			'--clickable_transform_focus'
		);
		// a press shows over the focus that comes with it
		assert.include(
			transform('<button class="clickable" data-focus-visible data-active></button>'),
			'--clickable_transform_active'
		);
	});

	test('a disabled composite takes the default cursor and no hover change', () => {
		// order-independent, since the composites' rules differ in specificity:
		// hover changes nothing when the same rules match hovered and not, and
		// the pointer comes only from the bare class rule, which every other
		// rule outranks
		const cases: Array<[Array<string>, string]> = [
			...DISABLED_COMPOSITES.map((name): [Array<string>, string] => [[name], name]),
			...DISABLED_COMPOSITES.map((name): [Array<string>, string] => [
				[name, 'plain'],
				`${name} plain`
			]),
			[['menuitem', 'plain', 'selectable'], 'menuitem plain selectable']
		];
		for (const [names, base_classes] of cases) {
			const rules = names.flatMap((n) => flatten_rules(composite_css(n)));
			const matching = (html: string) => {
				const element = create_element(html);
				return rules.filter(
					(r) =>
						r.media.length === 0 &&
						r.declarations.size > 0 &&
						element.matches(to_matchable(r.selector))
				);
			};
			for (const shape of ['button', 'li']) {
				for (const disabled of ['disabled', 'aria-disabled="true"']) {
					if (shape === 'li' && disabled === 'disabled') continue;
					for (const extra of ['', ' selected', ' selected deselectable']) {
						const html = `<${shape} class="${base_classes}${extra}" ${disabled}></${shape}>`;
						const rest = matching(html);
						const hover = matching(html.replace(`<${shape} `, `<${shape} data-hover `));
						assert.deepEqual(
							hover.map((r) => r.selector),
							rest.map((r) => r.selector),
							html
						);
						const cursors = rest.filter((r) => r.declarations.has('cursor'));
						assert(
							cursors.some((r) => r.declarations.get('cursor') === 'default'),
							html
						);
						for (const r of cursors) {
							if (names.some((n) => r.selector === `.${n}`)) continue;
							assert.strictEqual(r.declarations.get('cursor'), 'default', `${html} ${r.selector}`);
						}
					}
				}
			}
			// an enabled one still reacts
			const html = `<button class="${base_classes}"></button>`;
			assert.notDeepEqual(
				matching(html.replace('<button ', '<button data-hover ')).map((r) => r.selector),
				matching(html).map((r) => r.selector),
				html
			);
		}
	});
});

describe('disabled menu items', () => {
	const rules = flatten_rules(composite_css('menuitem'));
	const DISABLED = 'var(--text_color_disabled)';

	test('a disabled .menuitem takes the disabled color, for itself and the content that reads it', () => {
		for (const html of [
			'<li class="menuitem" aria-disabled="true"></li>',
			'<li class="menuitem plain selectable selected" aria-disabled="true"></li>',
			'<a class="menuitem" aria-disabled="true"></a>',
			// opted out of the button styles, so nothing else dims it
			'<button class="menuitem unstyled" disabled></button>'
		]) {
			const resting = resolve_declarations(rules, null, html);
			assert.strictEqual(resting.get('--text_color'), DISABLED, html);
			assert.strictEqual(resting.get('color'), 'var(--text_color)', html);
			const forced = resolve_declarations(rules, FORCED_COLORS, html);
			assert.strictEqual(forced.get('--text_color'), 'GrayText', html);
		}
	});

	test('an enabled .menuitem, and a button that dims by its opacity, keep their color', () => {
		for (const html of [
			'<li class="menuitem"></li>',
			'<li class="menuitem" aria-disabled="false"></li>',
			'<button class="menuitem" disabled></button>',
			'<button class="menuitem" aria-disabled="true"></button>'
		]) {
			for (const media of [null, FORCED_COLORS]) {
				const resolved = resolve_declarations(rules, media, html);
				assert.isFalse(resolved.has('color'), html);
				assert.isFalse(resolved.has('--text_color'), html);
			}
		}
	});
});

describe('label states', () => {
	const resolve = resolve_base;
	const DISABLED = 'var(--text_color_disabled)';

	test('a label is disabled by its class or by an input, textarea, or select it wraps', () => {
		for (const html of [
			'<label class="disabled"></label>',
			'<label><input disabled /></label>',
			'<label><input aria-disabled="true" /></label>',
			'<label><input type="checkbox" disabled /></label>',
			'<label><textarea disabled></textarea></label>',
			'<label><textarea aria-disabled="true"></textarea></label>',
			'<label><select disabled></select></label>',
			'<label><select aria-disabled="true"></select></label>',
			'<label><div class="title">t</div><input type="radio" checked disabled /></label>'
		]) {
			const label = resolve(html);
			assert.strictEqual(label.get('color'), DISABLED, html);
			assert.strictEqual(label.get('cursor'), 'default', html);
		}
		for (const html of [
			'<label></label>',
			'<label><input /></label>',
			'<label><input aria-disabled="false" /></label>',
			// a disabled placeholder option, a disabled clear button, and an unstyled label
			'<label><select><option disabled>pick</option><option>a</option></select></label>',
			'<label><input /><button disabled>clear</button></label>',
			'<label class="unstyled"><input disabled /></label>'
		]) {
			const label = resolve(html);
			assert.notStrictEqual(label.get('color'), DISABLED, html);
			assert.notStrictEqual(label.get('cursor'), 'default', html);
		}
	});

	test("a checked radio's label drops the pointer, a checked checkbox's keeps it", () => {
		assert.strictEqual(
			resolve('<label><input type="radio" checked /></label>').get('cursor'),
			'default'
		);
		for (const html of [
			'<label><input type="radio" /></label>',
			'<label><input type="checkbox" checked /></label>',
			'<label><select><option selected>a</option></select></label>'
		]) {
			assert.strictEqual(resolve(html).get('cursor'), 'pointer', html);
		}
		// no checked control colors its label
		assert.strictEqual(
			resolve('<label><input type="radio" checked /></label>').get('color'),
			'var(--text_color)'
		);
	});

	test('the label states order with the intent text color', () => {
		const cases: Array<[html: string, selector: string | undefined, color: string]> = [
			['<label class="selected"></label>', undefined, 'var(--accent_60)'],
			['<label class="selected intent_negative"></label>', undefined, 'var(--tone_60)'],
			['<label class="intent_negative"></label>', undefined, 'var(--tone_60)'],
			['<label class="disabled intent_negative"></label>', undefined, DISABLED],
			['<label class="intent_negative"><input disabled /></label>', undefined, DISABLED],
			['<div class="intent_negative"><label class="disabled"></label></div>', 'label', DISABLED],
			['<label class="disabled selected"></label>', undefined, DISABLED],
			[
				'<label class="selected"><input type="radio" checked disabled /></label>',
				undefined,
				DISABLED
			]
		];
		for (const [html, selector, color] of cases) {
			assert.strictEqual(resolve(html, selector).get('color'), color, html);
		}
	});

	test('the label states color the label alone, not the controls and code inside', () => {
		for (const html of [
			'<label class="selected"><input /><code>c</code></label>',
			'<label class="disabled"><input /><code>c</code></label>',
			'<label><input disabled /><code>c</code></label>'
		]) {
			assert.isFalse(resolve(html).has('--text_color'), html);
			for (const inner of ['input', 'code']) {
				assert.strictEqual(resolve(html, inner).get('color'), 'var(--text_color)', html);
			}
		}
	});
});

describe('label spacing', () => {
	test('a row label spaces with a column gap, and its checkbox and radio have no margin', () => {
		for (const name of ['row', 'row_wrap']) {
			assert.strictEqual(
				resolve_base(`<label class="${name}"></label>`).get('column-gap'),
				'var(--space_md)',
				name
			);
			for (const type of ['checkbox', 'radio']) {
				const input = resolve_base(
					`<label class="${name}"><input type="${type}" /></label>`,
					'input'
				);
				assert.deepEqual(margins(input), [], `${name} ${type}`);
			}
		}
		assert.isFalse(resolve_base('<label></label>').has('column-gap'));
		assert.isFalse(resolve_base('<label class="row unstyled"></label>').has('column-gap'));
	});
});

describe('sections', () => {
	test('an intent colors the section element it is on', () => {
		for (const scheme of ['dark', 'light']) {
			assert.strictEqual(
				resolve_base(`<aside class="${scheme} intent_negative"></aside>`).get('color'),
				'var(--tone_60)'
			);
			assert.strictEqual(
				resolve_base(`<aside class="${scheme}"></aside>`).get('color'),
				'var(--text_color)'
			);
		}
	});

	test('the section color has no specificity, so the intent rule after it wins', () => {
		// `resolve_base` goes by source order alone, so the specificity is checked here
		const rules = base_rules.filter(
			(r) => r.selector.includes('.dark:not(:root)') && r.declarations.has('color')
		);
		assert.strictEqual(rules.length, 1);
		assert.match(rules[0]!.selector, /^:where\([^]*\)$/u);
	});

	test('a section keeps its text color on an unstyled control, and its label states', () => {
		// the page's color, inherited, would be on the section's ground
		for (const [html, color] of [
			['<button class="unstyled dark"></button>', 'var(--text_color)'],
			['<select class="unstyled light"></select>', 'var(--text_color)'],
			['<label class="dark selected"></label>', 'var(--accent_60)'],
			['<label class="dark disabled"></label>', 'var(--text_color_disabled)']
		] as const) {
			assert.strictEqual(resolve_base(html).get('color'), color, html);
		}
	});

	test('a section paints its ground over the background of its element', () => {
		// a class's specificity, which the zero-specificity element rules lose to
		const rules = base_rules.filter(
			(r) => r.selector.includes('.dark:not(:root)') && r.declarations.has('background-color')
		);
		assert.strictEqual(rules.length, 1);
		assert.notInclude(rules[0]!.selector, ':where(');
	});

	test('a selected button that is a section reads on its ground, not in the inverse label', () => {
		// its fill is the section's opaque ground, which the inverse label nearly matches
		for (const attrs of ['class="dark selected"', 'class="light" aria-pressed="true"']) {
			const button = resolve_base(`<button ${attrs}></button>`);
			assert.strictEqual(button.get('color'), 'var(--text_color)', attrs);
		}
		assert.strictEqual(
			resolve_base('<button class="selected"></button>').get('color'),
			'var(--button_text_color)'
		);
	});
});

describe('overlays', () => {
	test('a dialog and a popover paint the page ground and text color, unless unstyled', () => {
		for (const html of [
			'<dialog></dialog>',
			'<div popover></div>',
			// opaque, over the translucent fill of its own
			'<aside popover></aside>'
		]) {
			const overlay = resolve_base(html);
			assert.strictEqual(overlay.get('background-color'), 'var(--shade_00)', html);
			assert.strictEqual(overlay.get('color'), 'var(--text_color)', html);
		}
		for (const html of [
			'<dialog class="unstyled"></dialog>',
			'<div popover class="unstyled"></div>'
		]) {
			assert.isFalse(resolve_base(html).has('background-color'), html);
			assert.isFalse(resolve_base(html).has('color'), html);
		}
	});
});

describe('details', () => {
	test('only the summary of an open details takes the open margin', () => {
		const html =
			'<details open><summary id="a"></summary><details><summary id="b"></summary></details></details>';
		assert.strictEqual(resolve_base(html, '#a').get('margin-bottom'), 'var(--space_md)');
		assert.notStrictEqual(resolve_base(html, '#b').get('margin-bottom'), 'var(--space_md)');
	});
});

describe('unstyled controls', () => {
	test('an unstyled button or select drops the fill and inherits its color, unless disabled', () => {
		for (const [tag, attrs] of [
			['button', ''],
			['select', ''],
			['input', 'type="button"'],
			['input', 'type="submit"'],
			['input', 'type="reset"']
		]) {
			const html = `<${tag} class="unstyled" ${attrs} />`;
			const control = resolve_base(html);
			assert.strictEqual(control.get('background'), 'none', html);
			assert.strictEqual(control.get('color'), 'inherit', html);
			const disabled = resolve_base(`<${tag} class="unstyled" disabled ${attrs} />`);
			assert.strictEqual(disabled.get('background'), 'none', html);
			// inherits, as nothing grays it
			assert.strictEqual(
				resolve_base(`<${tag} class="unstyled" aria-disabled="true" ${attrs} />`).get('color'),
				'inherit',
				html
			);
			// the browser's own gray
			assert.strictEqual(disabled.get('color'), 'revert', html);
		}
		assert.isFalse(resolve_base('<input class="unstyled" />').has('background'));
		assert.strictEqual(
			resolve_base('<button class="unstyled intent_negative"></button>').get('color'),
			'var(--tone_60)'
		);
	});
});

describe('code blocks', () => {
	test('a lone code in a pre is one scrolling box, and other code stays inline', () => {
		const pre = (html: string): Map<string, string> => {
			const code = create_element(html).querySelector('code');
			assert(code, html);
			const resolved: Map<string, string> = new Map();
			for (const rule of base_rules) {
				// jsdom can't parse the vendor pseudo-elements, and they aren't the code's
				if (rule.media.length || rule.selector.includes('::')) continue;
				if (!code.matches(to_matchable(rule.selector))) continue;
				for (const [property, value] of rule.declarations) resolved.set(property, value);
			}
			return resolved;
		};
		const block = pre('<pre><code>a</code></pre>');
		assert.strictEqual(block.get('display'), 'block');
		assert.strictEqual(block.get('white-space'), 'inherit');
		assert.strictEqual(block.get('overflow'), 'auto');
		for (const html of [
			'<pre><code>a</code><code>b</code></pre>',
			'<pre><code class="inline">a</code></pre>',
			'<pre class="unstyled"><code>a</code></pre>',
			'<p><code>a</code></p>'
		]) {
			assert.notStrictEqual(pre(html).get('display'), 'block', html);
		}
	});
});

describe('ARIA states', () => {
	test('aria-current takes the selected link look, unless false', () => {
		const rule = find_rule(base_rules, '--text_color', 'var(--link_color_selected)');
		assert.isTrue(matches(rule, '<a class="selected"></a>'));
		assert.isTrue(matches(rule, '<a aria-current="page"></a>'));
		assert.isTrue(matches(rule, '<a aria-current="true"></a>'));
		assert.isFalse(matches(rule, '<a aria-current="false"></a>'));
		assert.isFalse(matches(rule, '<a></a>'));
	});

	test('the current link takes the surrounding weight and underlines only on hover', () => {
		const rule = find_rule(base_rules, '--text_color', 'var(--link_color_selected)');
		assert.strictEqual(rule.declarations.get('font-weight'), 'inherit');
		assert.strictEqual(rule.declarations.get('text-decoration'), 'none');
		// the hover rule comes after it, at the same specificity, so it wins
		const hover = find_rule(base_rules, 'text-decoration', 'var(--link_decoration_hover)');
		assert.isAbove(base_rules.indexOf(hover), base_rules.indexOf(rule));
		assert.isTrue(matches(hover, '<a class="selected" data-hover></a>'));
	});

	test('aria-invalid turns the border and the focus ring negative on form controls', () => {
		const rule = find_rule(base_rules, '--outline_color', 'var(--negative_50)');
		assert.strictEqual(rule.declarations.get('--border_color'), 'var(--negative_50)');
		for (const tag of ['input', 'textarea', 'select']) {
			assert.isTrue(matches(rule, `<${tag} aria-invalid="true"></${tag}>`), tag);
			assert.isFalse(matches(rule, `<${tag} aria-invalid="false"></${tag}>`), tag);
			assert.isFalse(matches(rule, `<${tag}></${tag}>`), tag);
		}
		assert.isFalse(matches(rule, '<button aria-invalid="true"></button>'));
	});

	test('no rule styles aria-expanded', () => {
		assert.notInclude(main_stylesheet_text, 'aria-expanded');
	});
});

describe('form controls', () => {
	test('the range thumb previews the focus color on hover', () => {
		const rule = find_rule(base_rules, '--range_color', 'var(--outline_color)');
		assert.isTrue(matches(rule, '<input type="range" data-hover />'));
		assert.isFalse(matches(rule, '<input type="range" disabled data-hover />'));
	});

	test('the checkbox mark is sized by its box, not by the size context', () => {
		const box = base_rules.find(
			(r) => r.selector === ":where(input[type='checkbox']:not(.unstyled))"
		);
		const mark = base_rules.find(
			(r) =>
				r.media.length === 0 &&
				r.selector === ":where(input[type='checkbox']:not(.unstyled))::before"
		);
		assert(box && mark);
		assert.strictEqual(box.declarations.get('width'), 'var(--input_height_compact)');
		assert.strictEqual(box.declarations.get('height'), box.declarations.get('width'));
		assert.strictEqual(mark.declarations.get('font-size'), box.declarations.get('width'));
	});

	test('a checkbox and a radio drop their padding, whatever a `sized_*` class on them sets', () => {
		for (const type of ['checkbox', 'radio']) {
			const box = base_rules.find(
				(r) => r.selector === `:where(input[type='${type}']:not(.unstyled))`
			);
			assert.strictEqual(box?.declarations.get('padding'), '0', type);
		}
	});

	test('an inline field is compact with no margin, and a checkbox or radio keeps its box', () => {
		for (const [html, selector] of [
			['<input class="inline" />', undefined],
			['<p><input /></p>', 'input'],
			['<p><select></select></p>', 'select']
		] as const) {
			const field = resolve_base(html, selector);
			assert.strictEqual(field.get('display'), 'inline-block', html);
			assert.strictEqual(field.get('width'), 'var(--input_width_min)', html);
			assert.strictEqual(field.get('min-height'), 'var(--input_height_compact)', html);
			assert.deepEqual(margins(field), [], html);
		}
		for (const [html, selector] of [
			['<input type="checkbox" class="inline" />', undefined],
			['<p><input type="radio" /></p>', 'input']
		] as const) {
			assert.strictEqual(
				resolve_base(html, selector).get('width'),
				'var(--input_height_compact)',
				html
			);
		}
	});

	test('an inline textarea keeps its height', () => {
		assert.strictEqual(resolve_base('<textarea class="inline"></textarea>').get('height'), '100px');
	});

	test('a field takes the font size of a `sized_*` class, as a button does', () => {
		const button = resolve_base('<button></button>').get('font-size');
		for (const tag of ['input', 'textarea', 'select']) {
			assert.strictEqual(resolve_base(`<${tag}></${tag}>`).get('font-size'), button, tag);
		}
	});

	test('the select chevron draws on single selects only', () => {
		const rule = find_rule(base_rules, '--select_arrow_size', '0.35em');
		assert.isTrue(matches(rule, '<select></select>'));
		assert.isTrue(matches(rule, '<select size="1"></select>'));
		assert.isFalse(matches(rule, '<select multiple></select>'));
		assert.isFalse(matches(rule, '<select size="4"></select>'));
		assert.isFalse(matches(rule, '<select class="unstyled"></select>'));
	});

	test('text size adjustment is 100%, leaving the reader text scaling', () => {
		const root = base_rules.find(
			(r) =>
				r.media.length === 0 && r.selector.includes(':root') && r.declarations.has('line-height')
		);
		assert(root);
		for (const property of [
			'text-size-adjust',
			'-webkit-text-size-adjust',
			'-moz-text-size-adjust'
		]) {
			assert.strictEqual(root.declarations.get(property), '100%', property);
		}
	});
});

describe('forced colors', () => {
	// selection is a Highlight band inside the edge, a focused selected item a
	// double Highlight ring outside it, and no rule opts out with
	// `forced-color-adjust: none`, which would hand the children's colors back
	const assert_selected = (declarations: Map<string, string>, label: string) => {
		assert.strictEqual(declarations.get('border-color'), 'Highlight', label);
		assert.strictEqual(
			declarations.get('outline'),
			'var(--outline_width_focus) solid Highlight',
			label
		);
		assert.strictEqual(
			declarations.get('outline-offset'),
			'calc(-1 * (var(--border_width) + var(--outline_width_focus)))',
			label
		);
	};
	const assert_focused_selected = (declarations: Map<string, string>, label: string) => {
		assert.strictEqual(
			declarations.get('outline'),
			'calc(2 * var(--outline_width_focus)) double Highlight',
			label
		);
		assert.strictEqual(declarations.get('outline-offset'), 'var(--outline_offset)', label);
	};
	const assert_disabled_selected = (declarations: Map<string, string>, label: string) => {
		assert.strictEqual(declarations.get('border-color'), 'GrayText', label);
		assert.strictEqual(declarations.get('outline-color'), 'GrayText', label);
	};
	// a focus ring alone takes the text color, leaving Highlight to selection
	const assert_focused = (declarations: Map<string, string>, label: string) => {
		assert.strictEqual(declarations.get('outline-color'), 'CanvasText', label);
		assert.isFalse(declarations.has('outline'), label);
	};
	/** Adds attributes to the outermost element of `html`. */
	const with_attrs = (html: string, attrs: string): string =>
		html.replace(/^<(\w+)/, `<$1 ${attrs}`);

	test('nothing opts out of forced colors', () => {
		const sources = [main_stylesheet_text, ...Object.keys(css_class_composites).map(composite_css)];
		for (const css of sources) {
			for (const rule of flatten_rules(css)) {
				assert.isFalse(rule.declarations.has('forced-color-adjust'), rule.selector);
			}
		}
	});

	test('selected and pressed buttons mark selection apart from focus', () => {
		const resolve = (html: string) => resolve_declarations(base_rules, FORCED_COLORS, html);
		for (const state of ['class="selected"', 'aria-pressed="true"']) {
			assert_selected(resolve(`<button ${state}></button>`), state);
			assert_selected(resolve(`<button ${state} data-hover></button>`), state);
			assert_focused_selected(resolve(`<button ${state} data-focus-visible></button>`), state);
			assert_disabled_selected(resolve(`<button ${state} disabled></button>`), state);
			assert_disabled_selected(resolve(`<button ${state} aria-disabled="true"></button>`), state);
			// focus moves the ring out, but a disabled one stays GrayText
			const focused_disabled = resolve(
				`<button ${state} aria-disabled="true" data-focus-visible></button>`
			);
			assert_focused_selected(focused_disabled, state);
			assert_disabled_selected(focused_disabled, state);
		}
		for (const tag of ['button', 'input', 'select', 'textarea']) {
			const focused = resolve(`<${tag} data-focus-visible></${tag}>`);
			assert_focused(focused, tag);
			assert.strictEqual(focused.get('border-color'), 'CanvasText', tag);
			assert.isFalse(resolve(`<${tag}></${tag}>`).has('outline-color'), tag);
			// a focused aria-disabled control rings in the text color and keeps its GrayText edge
			const focused_disabled = resolve(`<${tag} aria-disabled="true" data-focus-visible></${tag}>`);
			assert_focused(focused_disabled, tag);
			assert.strictEqual(focused_disabled.get('border-color'), 'GrayText', tag);
			assert.strictEqual(focused_disabled.get('color'), 'GrayText', tag);
		}
	});

	test('a disabled label takes GrayText, and an enabled or unstyled one does not', () => {
		const color = (html: string) =>
			resolve_declarations(base_rules, FORCED_COLORS, html).get('color');
		for (const html of [
			'<label class="disabled"></label>',
			'<label><input disabled /></label>',
			'<label><select aria-disabled="true"></select></label>'
		]) {
			assert.strictEqual(color(html), 'GrayText', html);
		}
		for (const html of [
			'<label></label>',
			'<label><input /><button disabled></button></label>',
			'<label class="unstyled"><input disabled /></label>'
		]) {
			assert.isUndefined(color(html), html);
		}
	});

	test('a focused link rings in the text color', () => {
		const resolve = (html: string) => resolve_declarations(base_rules, FORCED_COLORS, html);
		for (const html of ['<a href="#"></a>', '<a href="#" aria-current="page"></a>']) {
			assert_focused(resolve(with_attrs(html, 'data-focus-visible')), html);
			assert.strictEqual(resolve(html).size, 0, html);
		}
		assert.strictEqual(resolve('<a class="unstyled" data-focus-visible></a>').size, 0);
		// a summary rings like a link
		assert_focused(resolve('<summary data-focus-visible></summary>'), 'summary');
		assert.strictEqual(resolve('<summary></summary>').size, 0);
	});

	test('.selectable and .menuitem restate the selection cue inside their rules', () => {
		const cases: Array<[string, Array<string>]> = [
			[
				'selectable',
				[
					'<button class="selectable selected"></button>',
					'<button class="selectable" aria-pressed="true"></button>',
					'<li class="selectable selected"></li>'
				]
			],
			[
				'menuitem',
				[
					'<button class="menuitem selected"></button>',
					'<button class="menuitem" aria-pressed="true"></button>',
					'<li class="menuitem selected"></li>',
					'<li class="menuitem" aria-pressed="true"></li>',
					'<li class="menuitem plain selectable selected"></li>'
				]
			]
		];
		for (const [name, elements] of cases) {
			const rules = flatten_rules(composite_css(name));
			const resolve = (html: string) => resolve_declarations(rules, FORCED_COLORS, html);
			for (const html of elements) {
				const focused = with_attrs(html, 'data-focus-visible');
				const disabled = with_attrs(html, 'aria-disabled="true"');
				const focused_disabled = with_attrs(disabled, 'data-focus-visible');
				const hovered = with_attrs(html, 'data-hover');
				assert_selected(resolve(html), html);
				assert_selected(resolve(hovered), hovered);
				assert_focused_selected(resolve(focused), focused);
				assert.isFalse(resolve(focused).has('outline-color'), focused);
				assert_disabled_selected(resolve(disabled), disabled);
				// focus moves the ring out, but a disabled one stays GrayText
				assert_focused_selected(resolve(focused_disabled), focused_disabled);
				assert_disabled_selected(resolve(focused_disabled), focused_disabled);
			}
			for (const html of [
				`<button class="${name}"></button>`,
				`<div class="${name}" tabindex="0"></div>`,
				'<li class="menuitem plain selectable" tabindex="0"></li>'
			]) {
				assert.strictEqual(resolve(html).size, 0, html);
				assert_focused(resolve(with_attrs(html, 'data-focus-visible')), html);
				assert_focused(resolve(with_attrs(html, 'data-focus-visible data-hover')), html);
			}
			if (name === 'selectable') {
				// `.selectable` declares `border-color`, which outranks the base rules'
				// forced edge, so it restates the focused and aria-disabled edges itself
				for (const html of [
					'<button class="selectable"></button>',
					'<div class="selectable" tabindex="0"></div>'
				]) {
					const focused = with_attrs(html, 'data-focus-visible');
					assert.strictEqual(resolve(focused).get('border-color'), 'CanvasText', focused);
					const disabled = with_attrs(html, 'aria-disabled="true"');
					assert.strictEqual(resolve(disabled).get('border-color'), 'GrayText', disabled);
					const focused_disabled = with_attrs(disabled, 'data-focus-visible');
					assert.strictEqual(
						resolve(focused_disabled).get('border-color'),
						'GrayText',
						focused_disabled
					);
					assert_focused(resolve(focused_disabled), focused_disabled);
				}
			}
		}
	});

	test('an invalid field draws a dashed outline inside its edge, unless it has the focus ring', () => {
		const resolve = (html: string) => resolve_declarations(base_rules, FORCED_COLORS, html);
		for (const tag of ['input', 'textarea', 'select']) {
			const invalid = resolve(`<${tag} aria-invalid="true"></${tag}>`);
			assert.strictEqual(
				invalid.get('outline'),
				'var(--outline_width_focus) dashed CanvasText',
				tag
			);
			assert.strictEqual(
				invalid.get('outline-offset'),
				'calc(-1 * (var(--border_width) + var(--outline_width_focus)))',
				tag
			);
			const focused = resolve(`<${tag} aria-invalid="true" data-focus-visible></${tag}>`);
			assert_focused(focused, tag);
			assert.isFalse(focused.has('outline-offset'), tag);
			assert.isFalse(invalid.has('outline-color'), tag);
			for (const attrs of ['disabled', 'aria-disabled="true"']) {
				const html = `<${tag} aria-invalid="true" ${attrs}></${tag}>`;
				assert.strictEqual(resolve(html).get('outline-color'), 'GrayText', html);
			}
			for (const html of [
				`<${tag}></${tag}>`,
				`<${tag} aria-invalid="false"></${tag}>`,
				`<${tag} class="unstyled" aria-invalid="true"></${tag}>`
			]) {
				assert.isFalse(resolve(html).has('outline'), html);
			}
		}
	});

	test("a checkbox mark's box is clipped to its field, so a plate behind the text stays off the border", () => {
		const forced = base_rules.find(
			(r) =>
				r.media.includes(FORCED_COLORS) &&
				r.selector === ":where(input[type='checkbox']:not(.unstyled))::before"
		);
		assert(forced);
		assert.strictEqual(forced.declarations.get('overflow'), 'hidden');
		assert.strictEqual(forced.declarations.get('border-radius'), 'inherit');
	});

	test('embedded surfaces and hovers paint the surface roles', () => {
		const fill_of = (rules: Array<FlatRule>, selector: string): string | undefined =>
			rules
				.find((r) => r.media.length === 0 && r.selector === selector)
				?.declarations.get('background-color');
		assert.strictEqual(fill_of(base_rules, ':where(aside:not(.unstyled))'), 'var(--surface)');
		for (const selector of [':where(summary:hover:not(.unstyled))', ':where(tr:hover)']) {
			assert.strictEqual(fill_of(base_rules, selector), 'var(--surface_hover)', selector);
		}
		assert.strictEqual(
			fill_of(
				flatten_rules(composite_css('menuitem')),
				".menuitem:where(:not(:disabled):not([aria-disabled='true'])):hover"
			),
			'var(--surface_hover)'
		);
		// selected matches hovered, so a theme's hover color doesn't leave it gray
		assert.strictEqual(
			fill_of(
				flatten_rules(composite_css('menuitem')),
				".menuitem:is(.selected, [aria-pressed='true'])"
			),
			'var(--surface_hover)'
		);
	});

	test('presses paint the pressed role, and so does a hovered selected item', () => {
		const active = (rules: Array<FlatRule>): Array<string> =>
			rules
				.filter((r) => r.declarations.get('background-color') === 'var(--surface_active)')
				.map((r) => r.selector);
		assert.deepEqual(active(base_rules), [':where(summary:active:not(.unstyled))']);
		assert.deepEqual(active(flatten_rules(composite_css('menuitem'))), [
			".menuitem:where(:not(:disabled):not([aria-disabled='true'])):active",
			".menuitem:is(.selected, [aria-pressed='true']):where(:not(:disabled):not([aria-disabled='true'])):hover"
		]);
		// a mouse press hovers too, so the later rule wins
		for (const rules of [base_rules, flatten_rules(composite_css('menuitem'))]) {
			const fill = (value: string): number =>
				rules.findIndex(
					(r) =>
						/^(?!.*selected).*(?:summary|menuitem).*:(?:hover|active)/u.test(r.selector) &&
						r.declarations.get('background-color') === `var(--${value})`
				);
			assert.isAbove(fill('surface_active'), fill('surface_hover'));
			assert.isAtLeast(fill('surface_hover'), 0);
		}
		// and a step apart by default, or a press shows nothing
		const role = (name: string) => default_variables.find((v) => v.name === name)?.base;
		assert.strictEqual(role('surface_hover'), 'var(--ink_10)');
		assert.strictEqual(role('surface_active'), 'var(--ink_20)');
	});

	test("a button's states retarget the variable it paints its shadow from", () => {
		const values = base_rules
			.filter((r) => r.selector.includes('button') && r.declarations.has('--button_shadow'))
			.map((r) => r.declarations.get('--button_shadow'));
		assert.deepEqual(values, ['var(--button_shadow_hover)', 'var(--button_shadow_active)']);
		assert.isDefined(find_rule(base_rules, 'box-shadow', 'var(--button_shadow)'));
	});

	test('.panel and .pane draw their edge, which forced colors otherwise strip', () => {
		for (const name of ['panel', 'pane']) {
			const forced = flatten_rules(composite_css(name)).filter((r) =>
				r.media.includes(FORCED_COLORS)
			);
			assert.strictEqual(forced.length, 1, name);
			assert.strictEqual(
				forced[0]!.declarations.get('border'),
				'var(--border_width) solid CanvasText',
				name
			);
		}
	});
});
