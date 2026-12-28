import { test, assert, describe } from 'vitest';

import { modify_single_selector, modify_selector_group } from '#lib/css_ruleset_parser.ts';

/**
 * Tests for selector modification: modify_single_selector and modify_selector_group.
 */
describe('modify_single_selector', () => {
	// Table-driven test cases: [selector, className, newClassName, state, pseudo, expected, description]
	const cases: Array<[string, string, string, string, string, string, string]> = [
		// Basic state modifications
		[
			'.menuitem',
			'menuitem',
			'hover\\:menuitem',
			':hover',
			'',
			'.hover\\:menuitem:hover',
			'simple selector'
		],
		[
			'.menuitem .content',
			'menuitem',
			'hover\\:menuitem',
			':hover',
			'',
			'.hover\\:menuitem:hover .content',
			'descendant'
		],
		[
			'.menuitem.selected',
			'menuitem',
			'hover\\:menuitem',
			':hover',
			'',
			'.hover\\:menuitem.selected:hover',
			'compound'
		],
		[
			'.selectable:active',
			'selectable',
			'hover\\:selectable',
			':hover',
			'',
			'.hover\\:selectable:active:hover',
			'existing pseudo-class'
		],
		[
			'.chevron::before',
			'chevron',
			'hover\\:chevron',
			':hover',
			'',
			'.hover\\:chevron:hover::before',
			'before pseudo-element'
		],

		// Pseudo-element only
		['.box', 'box', 'before\\:box', '', '::before', '.before\\:box::before', 'add pseudo-element'],

		// Element.class
		['a.chip', 'chip', 'hover\\:chip', ':hover', '', 'a.hover\\:chip:hover', 'element.class'],

		// Combinators
		[
			'.parent > .child',
			'parent',
			'hover\\:parent',
			':hover',
			'',
			'.hover\\:parent:hover > .child',
			'child combinator'
		],
		[
			'.foo + .bar',
			'foo',
			'hover\\:foo',
			':hover',
			'',
			'.hover\\:foo:hover + .bar',
			'adjacent sibling'
		],
		[
			'.foo ~ .bar',
			'foo',
			'hover\\:foo',
			':hover',
			'',
			'.hover\\:foo:hover ~ .bar',
			'general sibling'
		],

		// No match cases
		['.other', 'menuitem', 'hover\\:menuitem', ':hover', '', '.other', 'no match'],
		['.boxed', 'box', 'hover\\:box', ':hover', '', '.boxed', 'prefix no match'],
		['.checkbox', 'box', 'hover\\:box', ':hover', '', '.checkbox', 'suffix no match'],

		// Complex functional pseudo-classes
		[
			'.foo:not(:is(.a, .b))',
			'foo',
			'hover\\:foo',
			':hover',
			'',
			'.hover\\:foo:not(:is(.a, .b)):hover',
			'nested functional'
		],
		[
			'.foo:where(.a, .b)',
			'foo',
			'hover\\:foo',
			':hover',
			'',
			'.hover\\:foo:where(.a, .b):hover',
			':where()'
		],
		[
			'.parent:has(.child)',
			'parent',
			'hover\\:parent',
			':hover',
			'',
			'.hover\\:parent:has(.child):hover',
			':has()'
		],

		// With ID selectors
		['.foo#bar', 'foo', 'hover\\:foo', ':hover', '', '.hover\\:foo#bar:hover', 'ID after class'],
		[
			'.foo#bar:focus',
			'foo',
			'hover\\:foo',
			':hover',
			'',
			'.hover\\:foo#bar:focus:hover',
			'ID + pseudo'
		],

		// Attribute selectors
		[
			'.btn[disabled]',
			'btn',
			'hover\\:btn',
			':hover',
			'',
			'.hover\\:btn[disabled]:hover',
			'attribute'
		],

		// Class in descendant
		[
			'.container .box',
			'box',
			'hover\\:box',
			':hover',
			'',
			'.container .hover\\:box:hover',
			'class in descendant'
		],

		// Both state and pseudo-element
		[
			'.box',
			'box',
			'hover\\:before\\:box',
			':hover',
			'::before',
			'.hover\\:before\\:box:hover::before',
			'state + pseudo'
		],

		// Empty state/pseudo (just rename)
		['.box', 'box', 'md\\:box', '', '', '.md\\:box', 'rename only'],

		// Class with numbers/underscores
		['.p_md', 'p_md', 'hover\\:p_md', ':hover', '', '.hover\\:p_md:hover', 'numbers'],
		[
			'.color_a_50',
			'color_a_50',
			'hover\\:color_a_50',
			':hover',
			'',
			'.hover\\:color_a_50:hover',
			'underscores and numbers'
		],

		// Multiple occurrences - each is renamed, and the last takes the modifiers
		[
			'.foo.foo',
			'foo',
			'hover\\:foo',
			':hover',
			'',
			'.hover\\:foo.hover\\:foo:hover',
			'duplicate class'
		],
		[
			'.foo .content .foo',
			'foo',
			'hover\\:foo',
			':hover',
			'',
			'.hover\\:foo .content .hover\\:foo:hover',
			'class twice - descendant'
		],
		[
			'.foo.bar.foo',
			'foo',
			'hover\\:foo',
			':hover',
			'',
			'.hover\\:foo.bar.hover\\:foo:hover',
			'class twice - compound'
		],
		[
			'.card + .card',
			'card',
			'hover\\:card',
			':hover',
			'::before',
			'.hover\\:card + .hover\\:card:hover::before',
			'two compounds'
		],
		[
			'.card.card:not(.card.x) .card_x .card',
			'card',
			'hover\\:card',
			':hover',
			'',
			'.hover\\:card.hover\\:card:not(.hover\\:card.x) .card_x .hover\\:card:hover',
			'one compound, a function, and a longer name'
		],
		[
			'.list:has(.card) > .card[x=".card"]',
			'card',
			'hover\\:card',
			':hover',
			'',
			'.list:has(.hover\\:card) > .hover\\:card[x=".card"]:hover',
			'in a function first, and in a string'
		],

		// ::part() and ::slotted() pseudo-elements
		[
			'.component::part(button)',
			'component',
			'hover\\:component',
			':hover',
			'',
			'.hover\\:component:hover::part(button)',
			'::part()'
		],
		[
			'.host::slotted(.item)',
			'host',
			'focus\\:host',
			':focus',
			'',
			'.focus\\:host:focus::slotted(.item)',
			'::slotted()'
		],

		// CSS2 single-colon pseudo-elements
		[
			'.foo:before',
			'foo',
			'hover\\:foo',
			':hover',
			'',
			'.hover\\:foo:hover:before',
			'CSS2 :before'
		],
		['.foo:after', 'foo', 'hover\\:foo', ':hover', '', '.hover\\:foo:hover:after', 'CSS2 :after'],
		[
			'.foo:first-letter',
			'foo',
			'hover\\:foo',
			':hover',
			'',
			'.hover\\:foo:hover:first-letter',
			'CSS2 :first-letter'
		],

		// Escaped and non-ASCII names
		['.w-1\\/2', 'w-1\\/2', 'X', ':hover', '', '.X:hover', 'escaped class'],
		['.a.é', 'a', 'X', ':hover', '', '.X.é:hover', 'non-ASCII class after'],
		['.aé .a', 'a', 'X', ':hover', '', '.aé .X:hover', 'longer non-ASCII class'],
		['.a\\:b .a', 'a', 'X', ':hover', '', '.a\\:b .X:hover', 'longer escaped class'],
		['.b\\.a .a', 'a', 'X', ':hover', '', '.b\\.a .X:hover', 'escaped dot'],
		['.a\\\\.b', 'b', 'X', ':hover', '', '.a\\\\.X:hover', 'dot after an escaped backslash'],
		['.\\31', '\\31 ', 'X', ':hover', '', '.X:hover', 'hex escape without its space'],
		['.\\31 .a', '\\31 ', 'X', ':hover', '', '.X.a:hover', 'hex escape in a compound'],
		['.\\31  .a', '\\31 ', 'X', ':hover', '', '.X:hover .a', 'hex escape before a descendant'],
		['.\\31 a .\\31 ', '\\31 ', 'X', ':hover', '', '.\\31 a .X:hover', 'longer hex-escaped class']
	];

	test.each(cases)(
		'modifies "%s" (%s)',
		(selector, className, newClassName, state, pseudo, expected, _desc) => {
			assert.strictEqual(
				modify_single_selector(selector, className, newClassName, state, pseudo),
				expected
			);
		}
	);
});

describe('the occurrence that takes the state', () => {
	const cases: Array<[selector: string, expected: string]> = [
		// the last compound that has the class itself, which is the element being styled
		['.card + .card', '.X + .X:hover'],
		['.card > .icon + .card', '.X > .icon + .X:hover'],
		['.card .card .icon', '.X .X:hover .icon'],
		['.card + .card::after', '.X + .X:hover::after'],
		['.card + .card, .card, .x', '.X + .X:hover,\n.X:hover,\n.x'],
		// not one in a function that matches without it
		[':not(.card) .card', ':not(.X) .X:hover'],
		['.card:not(.card.x)', '.X:not(.X.x):hover'],
		['.card a:not(.card)', '.X:hover a:not(.X)'],
		['.card:has(.card)', '.X:has(.X):hover'],
		['.card > .x:has(.card)', '.X:hover > .x:has(.X)'],
		['.card + :is(.card, .x)', '.X:hover + :is(.X, .x)'],
		// `:is()` and `:where()` count when every selector in them ends in the class
		['.card + :where(.card)', '.X + :where(.X):hover'],
		[':is(.card, .x > .card) a', ':is(.X, .x > .X):hover a'],
		[':IS(:where(.card), b.card)', ':IS(:where(.X), b.X):hover'],
		// a class only in functions takes it there, in each selector that has the class
		[':is(.card, .x)', ':is(.X:hover, .x)'],
		[':is(.card .x, .card.y, .z)', ':is(.X:hover .x, .X.y:hover, .z)'],
		['.x:has(.card + .card, .y)', '.x:has(.X + .X:hover, .y)'],
		[':nth-child(2n + 1 of .card)', ':nth-child(2n + 1 of .X:hover)'],
		['.x:not(.card)', '.x:not(.X:hover)'],
		['.x:has(.card) a:not(.card)', '.x:has(.X:hover) a:not(.X)'],
		[':is(.card, .x):not(.card.y)', ':is(.X:hover, .x):not(.X.y)'],
		[':is(.card, .x):is(.card, .y)', ':is(.X:hover, .x):is(.X:hover, .y)']
	];

	test.each(cases)('%s', (selector, expected) => {
		const result = modify_selector_group(selector, 'card', 'X', [':hover'], '');
		assert.strictEqual(result.selector, expected);
		assert.isNull(result.skipped_modifiers);
	});

	test('a state conflicts only with the compound that takes it', () => {
		assert.deepEqual(modify_selector_group('.card:hover + .card', 'card', 'X', [':hover'], ''), {
			selector: '.X:hover + .X:hover',
			skipped_modifiers: null
		});
		assert.deepEqual(modify_selector_group('.card + .card:hover', 'card', 'X', [':hover'], ''), {
			selector: '.X + .X:hover',
			skipped_modifiers: [
				{
					selector: '.card + .card:hover',
					reason: 'state_conflict',
					conflicting_modifier: ':hover'
				}
			]
		});
	});

	test('a pseudo-element goes on the same compound, and never in a function', () => {
		const modify = (selector: string) =>
			modify_selector_group(selector, 'card', 'X', [], '::before');
		assert.deepEqual(modify('.card + .card, :where(.card)'), {
			selector: '.X + .X::before,\n:where(.X)::before',
			skipped_modifiers: null
		});
		assert.deepEqual(modify(':is(.card, .x)'), {
			selector: ':is(.X, .x)',
			skipped_modifiers: [
				{
					selector: ':is(.card, .x)',
					reason: 'pseudo_element_not_last',
					conflicting_modifier: '::before'
				}
			]
		});
	});
});

describe('modify_selector_group', () => {
	test('handles grouped selectors', () => {
		const result = modify_selector_group(
			'.selectable.selected, .selectable:active',
			'selectable',
			'hover\\:selectable',
			[':hover'],
			''
		);

		assert.strictEqual(
			result.selector,
			'.hover\\:selectable.selected:hover,\n.hover\\:selectable:active:hover'
		);
		assert.isNull(result.skipped_modifiers);
	});

	test('handles functional pseudo-classes in group', () => {
		const result = modify_selector_group(
			'.plain:not(:hover), .plain:active',
			'plain',
			'focus\\:plain',
			[':focus'],
			''
		);

		assert.strictEqual(
			result.selector,
			'.focus\\:plain:not(:hover):focus,\n.focus\\:plain:active:focus'
		);
		assert.isNull(result.skipped_modifiers);
	});

	describe('per-selector conflict detection', () => {
		test('applies state only to selectors without conflict', () => {
			const result = modify_selector_group(
				'.plain:hover, .plain:active',
				'plain',
				'hover\\:plain',
				[':hover'],
				''
			);

			assert.strictEqual(result.selector, '.hover\\:plain:hover,\n.hover\\:plain:active:hover');
			assert.isNotNull(result.skipped_modifiers);
			assert.lengthOf(result.skipped_modifiers, 1);
			assert.strictEqual(result.skipped_modifiers[0]!.selector, '.plain:hover');
			assert.strictEqual(result.skipped_modifiers[0]!.reason, 'state_conflict');
			assert.strictEqual(result.skipped_modifiers[0]!.conflicting_modifier, ':hover');
		});

		// Tests for state matching precision (avoid false positives with related states)
		test('focus modifier applies to selector with :focus-within (no conflict)', () => {
			const result = modify_selector_group(
				'.btn:focus-within',
				'btn',
				'focus\\:btn',
				[':focus'],
				''
			);
			assert.strictEqual(result.selector, '.focus\\:btn:focus-within:focus');
			assert.isNull(result.skipped_modifiers); // No conflict - different states!
		});

		test('focus modifier applies to selector with :focus-visible (no conflict)', () => {
			const result = modify_selector_group(
				'.btn:focus-visible',
				'btn',
				'focus\\:btn',
				[':focus'],
				''
			);
			assert.strictEqual(result.selector, '.focus\\:btn:focus-visible:focus');
			assert.isNull(result.skipped_modifiers);
		});

		test('hover modifier not confused by attribute selector containing hover', () => {
			const result = modify_selector_group(
				'.btn[data-hover="true"]',
				'btn',
				'hover\\:btn',
				[':hover'],
				''
			);
			assert.strictEqual(result.selector, '.hover\\:btn[data-hover="true"]:hover');
			assert.isNull(result.skipped_modifiers);
		});

		const inert_cases: Array<[selector: string, expected: string]> = [
			['[x=".card"] .card', '[x=".card"] .X:hover'],
			["[x='.card'].card", "[x='.card'].X:hover"],
			['/* .card */ .card', '/* .card */ .X:hover'],
			["/* it's */ .card", "/* it's */ .X:hover"],
			['.a /* ( */.card', '.a /* ( */.X:hover'],
			['.a:hover/* ( */ > .card', '.a:hover/* ( */ > .X:hover'],
			['.card/* :hover */', '.X:hover/* :hover */'],
			['.card:not(.b /* :hover */)', '.X:not(.b /* :hover */):hover'],
			['.other[x=".card"]', '.other[x=".card"]']
		];

		test.each(inert_cases)(
			'the class and the states are not read in a string or a comment: %s',
			(selector, expected) => {
				const result = modify_selector_group(selector, 'card', 'X', [':hover'], '');
				assert.strictEqual(result.selector, expected);
				assert.isNull(result.skipped_modifiers);
				assert.strictEqual(modify_single_selector(selector, 'card', 'X', ':hover', ''), expected);
			}
		);

		test('a pseudo-element in a comment is not a conflict', () => {
			const result = modify_selector_group('.card /* ::before */ .b', 'card', 'X', [], '::after');
			assert.strictEqual(result.selector, '.X /* ::before */ .b');
			assert.deepEqual(
				result.skipped_modifiers?.map((s) => s.reason),
				['pseudo_element_not_last']
			);
		});

		test('focus modifier skipped for selector with exact :focus match', () => {
			const result = modify_selector_group('.btn:focus', 'btn', 'focus\\:btn', [':focus'], '');
			assert.isNotNull(result.skipped_modifiers);
			assert.lengthOf(result.skipped_modifiers, 1);
			assert.strictEqual(result.skipped_modifiers[0]!.conflicting_modifier, ':focus');
		});

		test('focus modifier skipped for :focus in functional pseudo-class', () => {
			const result = modify_selector_group(
				'.btn:not(:focus)',
				'btn',
				'focus\\:btn',
				[':focus'],
				''
			);
			assert.isNotNull(result.skipped_modifiers);
			assert.strictEqual(result.skipped_modifiers[0]!.conflicting_modifier, ':focus');
		});

		test('active modifier skipped for :active in :not(:active)', () => {
			const result = modify_selector_group(
				'.btn:not(:active)',
				'btn',
				'active\\:btn',
				[':active'],
				''
			);
			assert.isNotNull(result.skipped_modifiers);
			assert.strictEqual(result.skipped_modifiers[0]!.conflicting_modifier, ':active');
		});

		test('hover modifier skipped for deeply nested :not(:is(:focus, :hover))', () => {
			const result = modify_selector_group(
				'.btn:not(:is(:focus, :hover))',
				'btn',
				'hover\\:btn',
				[':hover'],
				''
			);
			assert.isNotNull(result.skipped_modifiers);
			assert.strictEqual(result.skipped_modifiers[0]!.conflicting_modifier, ':hover');
		});

		test('focus modifier skipped for :where(:focus, :active)', () => {
			const result = modify_selector_group(
				'.btn:where(:focus, :active)',
				'btn',
				'focus\\:btn',
				[':focus'],
				''
			);
			assert.isNotNull(result.skipped_modifiers);
			assert.strictEqual(result.skipped_modifiers[0]!.conflicting_modifier, ':focus');
		});

		test('applies non-conflicting states when some conflict', () => {
			const result = modify_selector_group(
				'.selectable:hover',
				'selectable',
				'hover\\:focus\\:selectable',
				[':hover', ':focus'],
				''
			);

			assert.strictEqual(result.selector, '.hover\\:focus\\:selectable:hover:focus');
			assert.isNotNull(result.skipped_modifiers);
			assert.lengthOf(result.skipped_modifiers, 1);
			assert.strictEqual(result.skipped_modifiers[0]!.conflicting_modifier, ':hover');
		});

		// [selector, expected, skipped reasons]
		const cases: Array<[string, string, Array<string>]> = [
			['.card .link:hover', '.X:hover .link:hover', []],
			['.box:hover .card', '.box:hover .X:hover', []],
			['.box:hover>.card', '.box:hover>.X:hover', []],
			['.box:not(:hover) .card', '.box:not(:hover) .X:hover', []],
			[':is(.card, .x:hover)', ':is(.X:hover, .x:hover)', []],
			['.card.md\\:hover', '.X.md\\:hover:hover', []],
			['.card[title=":hover"]', '.X[title=":hover"]:hover', []],
			['.other:hover', '.other:hover', []],
			['.card:has(.b:hover)', '.X:has(.b:hover):hover', []],
			['.card:has(:is(.b, .c):hover).d', '.X:has(:is(.b, .c):hover).d:hover', []],
			['.card:has(.b):hover', '.X:has(.b):hover', ['state_conflict']],
			['a:hover.card .link', 'a:hover.X .link', ['state_conflict']],
			[':hover.b\\ c.card', ':hover.b\\ c.X', ['state_conflict']],
			[':hover:lang("(").card', ':hover:lang("(").X', ['state_conflict']],
			[':hover[title=x i].card', ':hover[title=x i].X', ['state_conflict']],
			[':is(.a, .b):hover.card', ':is(.a, .b):hover.X', ['state_conflict']],
			['.box:hover :is(.a, .b).card', '.box:hover :is(.a, .b).X:hover', []]
		];
		test.each(cases)('reads the state on the compound of the class alone: %s', (...args) => {
			const [selector, expected, reasons] = args;
			const result = modify_selector_group(selector, 'card', 'X', [':hover'], '');
			assert.strictEqual(result.selector, expected);
			assert.deepEqual(result.skipped_modifiers?.map((s) => s.reason) ?? [], reasons);
		});

		const pseudo_element_cases: Array<[string, string, Array<string>]> = [
			['.box .card', '.box .X::before', []],
			['.card /* a */', '.X::before /* a */', []],
			['.card[title="::"]', '.X[title="::"]::before', []],
			['.card.x\\:before', '.X.x\\:before::before', []],
			['.other::before', '.other::before', []],
			['.card .icon', '.X .icon', ['pseudo_element_not_last']],
			['.card > *', '.X > *', ['pseudo_element_not_last']],
			['.card.x\\:before .icon', '.X.x\\:before .icon', ['pseudo_element_not_last']],
			[':where(.card)', ':where(.X)::before', []],
			['.x:has(.card)', '.x:has(.X)', ['pseudo_element_not_last']],
			['.card .icon::after', '.X .icon::after', ['pseudo_element_conflict']]
		];
		test.each(pseudo_element_cases)(
			'adds a pseudo-element only at the end of the selector: %s',
			(selector, expected, reasons) => {
				const result = modify_selector_group(selector, 'card', 'X', [], '::before');
				assert.strictEqual(result.selector, expected);
				assert.deepEqual(result.skipped_modifiers?.map((s) => s.reason) ?? [], reasons);
			}
		);

		test('handles pseudo-element conflict per-selector', () => {
			const result = modify_selector_group(
				'.chevron, .chevron::before',
				'chevron',
				'before\\:chevron',
				[],
				'::before'
			);

			assert.strictEqual(result.selector, '.before\\:chevron::before,\n.before\\:chevron::before');
			assert.isNotNull(result.skipped_modifiers);
			assert.lengthOf(result.skipped_modifiers, 1);
			assert.strictEqual(result.skipped_modifiers[0]!.selector, '.chevron::before');
			assert.strictEqual(result.skipped_modifiers[0]!.reason, 'pseudo_element_conflict');
		});
	});
});
