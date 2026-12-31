import { test, describe, assert } from 'vitest';

import { generate_classes_css } from '#lib/css_class_generation.ts';
import { css_class_definitions } from '#lib/css_class_definitions.ts';
import { css_class_composites } from '#lib/css_class_composites.ts';
import {
	assert_css_contains,
	assert_css_not_contains,
	assert_css_order,
	assert_diagnostic,
	filter_diagnostics_by_message
} from './test_helpers.ts';

/**
 * Tests for modified classes - `hover:`, `md:`, `dark:`, `before:` and the
 * rest - which `generate_classes_css` strips from a class name and applies to
 * whatever the base resolves to.
 */
describe('generate_classes_css modifiers', () => {
	describe('basic modifiers', () => {
		test('generates CSS for hover:box', () => {
			const result = generate_classes_css({
				class_names: ['hover:box'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'.hover\\:box:hover',
				'display: flex',
				'flex-direction: column'
			);
		});

		test('generates CSS for md:box with media query', () => {
			const result = generate_classes_css({
				class_names: ['md:box'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(result.css, '@media (width >= 48rem)', '.md\\:box', 'display: flex');
		});

		test('generates CSS for dark:panel with ancestor wrapper', () => {
			const result = generate_classes_css({
				class_names: ['dark:panel'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(result.css, ':root.dark', '.dark\\:panel', 'border-radius');
		});

		test('handles multiple modifiers md:dark:hover:box', () => {
			const result = generate_classes_css({
				class_names: ['md:dark:hover:box'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'@media (width >= 48rem)',
				':root.dark',
				'.md\\:dark\\:hover\\:box:hover'
			);
		});

		test('handles all modifier types: lg:dark:focus:after:box', () => {
			const result = generate_classes_css({
				class_names: ['lg:dark:focus:after:box'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'@media (width >= 64rem)',
				':root.dark',
				'.lg\\:dark\\:focus\\:after\\:box:focus::after'
			);
		});

		test('handles token class with modifiers hover:p_md', () => {
			const result = generate_classes_css({
				class_names: ['hover:p_md'],
				class_definitions: css_class_definitions,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(result.css, '.hover\\:p_md:hover', 'padding');
		});

		test('returns null for unknown base class', () => {
			const result = generate_classes_css({
				class_names: ['hover:unknown_class'],
				class_definitions: {},
				interpreters: [],
				css_properties: null
			});

			assert_css_not_contains(result.css, 'hover:unknown_class');
		});

		test('returns null for class without modifiers', () => {
			const result = generate_classes_css({
				class_names: ['box'],
				class_definitions: {},
				interpreters: [],
				css_properties: null
			});

			assert_css_not_contains(result.css, '.box');
		});
	});

	describe('pseudo-elements', () => {
		test('handles before pseudo-element', () => {
			const result = generate_classes_css({
				class_names: ['before:box'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(result.css, '.before\\:box::before', 'display: flex');
		});

		test('handles combined state and pseudo-element', () => {
			const result = generate_classes_css({
				class_names: ['hover:before:ellipsis'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(result.css, '.hover\\:before\\:ellipsis:hover::before');
		});
	});

	describe('priority', () => {
		test('prioritizes known classes over css-literal', () => {
			const result = generate_classes_css({
				class_names: ['hover:row'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(result.css, '.hover\\:row:hover', 'display: flex', 'flex-direction: row');
		});
	});

	describe('ruleset modifier support', () => {
		test('handles ruleset class with hover: selectable', () => {
			const result = generate_classes_css({
				class_names: ['hover:selectable'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(result.css, '.hover\\:selectable:hover', 'cursor: pointer');
			assert_css_not_contains(result.css, ':hover:hover');
		});

		test('handles ruleset class with media: md:selectable', () => {
			const result = generate_classes_css({
				class_names: ['md:selectable'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'@media (width >= 48rem)',
				'.md\\:selectable',
				".md\\:selectable:where(:not(:disabled):not([aria-disabled='true'])):hover",
				'.md\\:selectable.selected'
			);
		});

		test('handles ruleset with descendant selectors: hover:card', () => {
			const result = generate_classes_css({
				class_names: ['hover:card'],
				class_definitions: {
					card: {
						ruleset: `
							.card { display: flex; gap: 1px; }
							.card .content { flex: 1; }
							.card .icon { flex-shrink: 0; }
						`
					}
				},
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'.hover\\:card:hover',
				'.hover\\:card:hover .content',
				'.hover\\:card:hover .icon'
			);
		});

		test('forced-colors states stay conditional under modifiers', () => {
			// outside the media query, the system colors would always apply
			for (const class_name of [
				'panel',
				'pane',
				'selectable',
				'menuitem',
				'md:panel',
				'dark:pane',
				'hover:selectable',
				'md:dark:hover:menuitem'
			]) {
				const result = generate_classes_css({
					class_names: [class_name],
					class_definitions: css_class_composites,
					interpreters: [],
					css_properties: null
				});
				const nested = /\{[^{}]*@media \(forced-colors: active\) \{[^{}]*\}/g;
				assert.isAbove(result.css.match(nested)?.length ?? 0, 0, class_name);
				const outside = result.css.replace(/\/\*[\s\S]*?\*\//g, '').replace(nested, '');
				assert.notMatch(outside, /CanvasText|Highlight|forced-color-adjust/, class_name);
			}
		});

		test('handles ruleset with pseudo-element: hover:chevron', () => {
			const result = generate_classes_css({
				class_names: ['hover:chevron'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(result.css, '.hover\\:chevron:hover', '.hover\\:chevron:hover::before');
		});

		test('handles ruleset with element.class: hover:chip', () => {
			const result = generate_classes_css({
				class_names: ['hover:chip'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'.hover\\:chip:hover',
				'a.hover\\:chip:hover',
				'font-weight: 500',
				'font-weight: 600'
			);
		});

		test('handles md:dark:hover:selectable', () => {
			const result = generate_classes_css({
				class_names: ['md:dark:hover:selectable'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'@media (width >= 48rem)',
				':root.dark',
				'.md\\:dark\\:hover\\:selectable:hover'
			);
		});

		test('handles plain ruleset with :not()', () => {
			const result = generate_classes_css({
				class_names: ['focus:plain'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				".focus\\:plain:not(.selected, [aria-pressed='true']):focus",
				".focus\\:plain:not(.selected, [aria-pressed='true']):where(:not(:hover), :disabled, [aria-disabled='true']):focus"
			);
		});

		test('handles clickable ruleset', () => {
			const result = generate_classes_css({
				class_names: ['md:clickable'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'@media (width >= 48rem)',
				'.md\\:clickable',
				".md\\:clickable:where(:not(:disabled):not([aria-disabled='true'])):focus-visible",
				".md\\:clickable:where(:not(:disabled):not([aria-disabled='true'])):hover",
				".md\\:clickable:where(:not(:disabled):not([aria-disabled='true'])):active"
			);
		});

		test('includes pseudo-element rules without extra modifier: before:chevron', () => {
			const result = generate_classes_css({
				class_names: ['before:chevron'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'.before\\:chevron::before',
				'position: relative',
				'border-left-color'
			);
			assert_css_not_contains(result.css, '::before::before');
		});

		test('applies pseudo-element to simple ruleset: before:chip', () => {
			const result = generate_classes_css({
				class_names: ['before:chip'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'.before\\:chip::before',
				'a.before\\:chip::before',
				'font-weight: 500',
				'font-weight: 600'
			);
		});
	});

	describe('state conflict skipping', () => {
		test('hover:selectable skips .selectable:hover rule but keeps others', () => {
			const result = generate_classes_css({
				class_names: ['hover:selectable'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'.hover\\:selectable:hover',
				'cursor: pointer',
				'.hover\\:selectable.selected:hover'
			);
			assert_css_not_contains(result.css, ':hover:hover');
		});

		test('hover:selectable keeps .selectable:active rule (different state)', () => {
			const result = generate_classes_css({
				class_names: ['hover:selectable'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(result.css, ':active:hover');
		});

		test('focus:clickable skips .clickable:focus rule', () => {
			const result = generate_classes_css({
				class_names: ['focus:clickable'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(result.css, '.focus\\:clickable:focus', ':hover:focus', ':active:focus');
			assert_css_not_contains(result.css, ':focus:focus');
		});

		test('active:clickable skips .clickable:active rule', () => {
			const result = generate_classes_css({
				class_names: ['active:clickable'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_not_contains(result.css, ':active:active');
			assert_css_contains(result.css, ':hover:active', ':focus-visible:active');
		});

		test('hover:plain includes all rules, skipping redundant :hover additions', () => {
			const result = generate_classes_css({
				class_names: ['hover:plain'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				".hover\\:plain:not(.selected, [aria-pressed='true']):hover",
				// already names :hover, so only the class is renamed
				".hover\\:plain:not(.selected, [aria-pressed='true']):where(:not(:hover), :disabled, [aria-disabled='true']) {"
			);
			assert_css_not_contains(result.css, ':hover:hover', ':hover):hover');
			assert.isAbove(result.diagnostics.length, 0);
		});
	});

	describe('modifier on composes-based composites', () => {
		test('modifier on composes-based composite', () => {
			const definitions = {
				p_lg: { declaration: 'padding: var(--space_lg);' },
				rounded: { declaration: 'border-radius: var(--border_radius_md);' },
				card: { composes: ['p_lg', 'rounded'] }
			};

			const result = generate_classes_css({
				class_names: ['hover:card'],
				class_definitions: definitions,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'.hover\\:card:hover {',
				'padding: var(--space_lg);',
				'border-radius: var(--border_radius_md);'
			);
			assert.lengthOf(result.diagnostics, 0);
		});

		test('modifier on composes + declaration composite', () => {
			const definitions = {
				p_lg: { declaration: 'padding: var(--space_lg);' },
				rounded: { declaration: 'border-radius: var(--border_radius_md);' },
				card: { composes: ['p_lg', 'rounded'], declaration: '--card-bg: blue;' }
			};

			const result = generate_classes_css({
				class_names: ['hover:card'],
				class_definitions: definitions,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'.hover\\:card:hover {',
				'padding: var(--space_lg);',
				'border-radius: var(--border_radius_md);',
				'--card-bg: blue;'
			);
			assert.lengthOf(result.diagnostics, 0);
		});

		test('modifier on nested composes composition', () => {
			const definitions = {
				p_lg: { declaration: 'padding: var(--space_lg);' },
				rounded: { declaration: 'border-radius: var(--border_radius_md);' },
				panel_base: { composes: ['p_lg', 'rounded'] }
			};

			const result = generate_classes_css({
				class_names: ['md:panel_base'],
				class_definitions: definitions,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'@media (width >= 48rem)',
				'.md\\:panel_base',
				'padding: var(--space_lg);',
				'border-radius: var(--border_radius_md);'
			);
			assert.lengthOf(result.diagnostics, 0);
		});

		test('modifier on diamond dependency deduplicates silently', () => {
			const definitions = {
				base: { declaration: 'color: red;' },
				branch_a: { composes: ['base'], declaration: 'font-size: 1rem;' },
				branch_b: { composes: ['base'], declaration: 'font-weight: bold;' },
				diamond: { composes: ['branch_a', 'branch_b'] }
			};

			const result = generate_classes_css({
				class_names: ['hover:diamond'],
				class_definitions: definitions,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'.hover\\:diamond:hover',
				'color: red;',
				'font-size: 1rem;',
				'font-weight: bold;'
			);
			// Should not have duplicate "color: red;" - only appears once
			const colorMatches = result.css.match(/color: red;/g);
			assert.strictEqual(colorMatches?.length, 1);
			assert.lengthOf(result.diagnostics, 0);
		});

		test('md:sized_sm generates media query with density overrides', () => {
			const result = generate_classes_css({
				class_names: ['md:sized_sm'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'@media (width >= 48rem)',
				'.md\\:sized_sm',
				'--font_size: var(--font_size_sm);',
				'--input_height: var(--space_xl4);',
				'--icon_size: var(--icon_size_sm);'
			);
			assert.lengthOf(result.diagnostics, 0);
		});

		test('hover:sized_sm applies hover state to sized_sm composite', () => {
			const result = generate_classes_css({
				class_names: ['hover:sized_sm'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'.hover\\:sized_sm:hover',
				'--font_size: var(--font_size_sm);'
			);
			assert.lengthOf(result.diagnostics, 0);
		});

		test('hover:sized_md applies hover state to sized_md composite', () => {
			const result = generate_classes_css({
				class_names: ['hover:sized_md'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'.hover\\:sized_md:hover',
				'--font_size: var(--font_size_md);'
			);
			assert.lengthOf(result.diagnostics, 0);
		});

		test('lg:sized_sm generates lg breakpoint with sized_sm sizing', () => {
			const result = generate_classes_css({
				class_names: ['lg:sized_sm'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'@media (width >= 64rem)',
				'.lg\\:sized_sm',
				'--font_size: var(--font_size_sm);'
			);
			assert.lengthOf(result.diagnostics, 0);
		});

		test('lg:sized_md generates lg breakpoint with default sizing reset', () => {
			const result = generate_classes_css({
				class_names: ['lg:sized_md'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'@media (width >= 64rem)',
				'.lg\\:sized_md',
				'--font_size: var(--font_size_md);',
				'--icon_size: var(--icon_size_md);'
			);
			assert.lengthOf(result.diagnostics, 0);
		});

		test('sized_sm and sized_md together generate both classes', () => {
			const result = generate_classes_css({
				class_names: ['sized_sm', 'sized_md'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(result.css, '.sized_sm {', '--font_size: var(--font_size_sm);');
			assert_css_contains(result.css, '.sized_md {', '--font_size: var(--font_size_md);');
			assert.lengthOf(result.diagnostics, 0);
		});

		test('a class named like a breakpoint resolves as the base after a modifier', () => {
			// the last segment is always the base class, so `md:sm` is the `sm` class
			// under the `md` breakpoint even though `sm` is also a breakpoint modifier
			const definitions = {
				sm: { declaration: 'gap: 1px;' },
				md: { declaration: 'gap: 2px;' }
			};

			const result = generate_classes_css({
				class_names: ['md:sm', 'sm:md', 'sm'],
				class_definitions: definitions,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(result.css, '@media (width >= 48rem) {\n\t.md\\:sm { gap: 1px; }\n}');
			assert_css_contains(result.css, '@media (width >= 40rem) {\n\t.sm\\:md { gap: 2px; }\n}');
			assert_css_contains(result.css, '.sm { gap: 1px; }');
			assert.lengthOf(result.diagnostics, 0);
		});
	});

	describe('error propagation', () => {
		test('modifier on class with unknown composes array produces error', () => {
			const definitions = {
				card: { composes: ['unknown_class'] }
			};

			const result = generate_classes_css({
				class_names: ['hover:card'],
				class_definitions: definitions,
				interpreters: [],
				css_properties: null
			});

			assert_css_not_contains(result.css, '.hover\\:card');
			assert_diagnostic(
				result.diagnostics,
				'error',
				'Unknown class "unknown_class" in composes array'
			);
		});

		test('modifier on class with circular reference produces error', () => {
			const definitions = {
				a: { composes: ['b'] },
				b: { composes: ['a'] }
			};

			const result = generate_classes_css({
				class_names: ['hover:a'],
				class_definitions: definitions,
				interpreters: [],
				css_properties: null
			});

			assert_css_not_contains(result.css, '.hover\\:a');
			assert_diagnostic(result.diagnostics, 'error', 'Circular reference');
		});

		test('modifier on empty composes array produces no output and warns', () => {
			const definitions = {
				empty: { composes: [] }
			};

			const result = generate_classes_css({
				class_names: ['hover:empty'],
				class_definitions: definitions,
				interpreters: [],
				css_properties: null
			});

			assert.strictEqual(result.css, '');
			assert.deepEqual(
				result.diagnostics.map((d) => [d.code, d.level]),
				[['class_declaration_empty', 'warning']]
			);
		});
	});

	describe('state modifier ordering for cascade', () => {
		test('hover classes come before active classes in output (LVFHA order)', () => {
			const result = generate_classes_css({
				class_names: ['active:border_a_50', 'hover:border_b_50'],
				class_definitions: css_class_definitions,
				interpreters: [],
				css_properties: null
			});

			assert_css_order(result.css, '.hover\\:border_b_50', '.active\\:border_a_50');
		});

		test('visited < focus < hover < active ordering', () => {
			const result = generate_classes_css({
				class_names: ['active:p_xl', 'hover:p_lg', 'focus:p_md', 'visited:p_sm'],
				class_definitions: css_class_definitions,
				interpreters: [],
				css_properties: null
			});

			assert_css_order(
				result.css,
				'.visited\\:p_sm',
				'.focus\\:p_md',
				'.hover\\:p_lg',
				'.active\\:p_xl'
			);
		});

		test('non-interaction states of one class order by name', () => {
			const result = generate_classes_css({
				class_names: ['odd:p_md', 'even:p_md', 'first:p_md'],
				class_definitions: css_class_definitions,
				interpreters: [],
				css_properties: null
			});

			// even < first < odd
			assert_css_order(result.css, '.even\\:p_md', '.first\\:p_md', '.odd\\:p_md');
		});
	});

	describe('skip warnings', () => {
		test('before:chevron emits warning for skipped pseudo-element rule', () => {
			const result = generate_classes_css({
				class_names: ['before:chevron'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert.isAbove(result.diagnostics.length, 0);
			const warning = result.diagnostics.find(
				(d) => d.identifier === 'before:chevron' && d.message.includes('pseudo-element')
			);
			assert.isDefined(warning);
			assert.strictEqual(warning.level, 'warning');
			assert.include(warning.message, '.chevron::before');
			assert.include(warning.message, '::before');
		});

		test('hover:selectable emits warnings for skipped :hover rules', () => {
			const result = generate_classes_css({
				class_names: ['hover:selectable'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			const hover_warnings = filter_diagnostics_by_message(result.diagnostics, ':hover').filter(
				(d) => d.identifier === 'hover:selectable'
			);
			assert.isAbove(hover_warnings.length, 0);

			for (const warning of hover_warnings) {
				assert.strictEqual(warning.level, 'warning');
				assert.include(warning.message, 'redundancy');
			}
		});

		test('focus-visible:clickable emits warning for skipped :focus-visible rule', () => {
			const result = generate_classes_css({
				class_names: ['focus-visible:clickable'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			const focus_warning = result.diagnostics.find(
				(d) => d.identifier === 'focus-visible:clickable' && d.message.includes(':focus-visible')
			);
			assert.isDefined(focus_warning);
			assert.include(
				focus_warning.message,
				".clickable:where(:not(:disabled):not([aria-disabled='true'])):focus-visible"
			);
			assert.include(focus_warning.message, 'redundancy');
		});

		const generate_card = (class_name: string, ruleset: string) =>
			generate_classes_css({
				class_names: [class_name],
				class_definitions: { card: { ruleset } },
				interpreters: [],
				css_properties: null
			});

		test('a pseudo-element is left off a rule that styles a descendant', () => {
			const result = generate_card(
				'hover:before:card',
				'.card { color: red; } .card .icon { color: blue; }'
			);
			assert_css_contains(
				result.css,
				'.hover\\:before\\:card:hover::before { color: red; }',
				'.hover\\:before\\:card:hover .icon { color: blue; }'
			);
			assert.deepEqual(
				result.diagnostics.map((d) => [d.code, d.level, d.message]),
				[
					[
						'class_modifier_skipped',
						'warning',
						'Rule ".card .icon" continues past the class, where "::before" isn\'t valid; modifier was not applied'
					]
				]
			);
		});

		test('a skipped modifier says that the rule is included without it, whatever the reason', () => {
			for (const [class_name, ruleset] of [
				['before:card', '.card .icon { color: blue; }'],
				['before:card', '.card::after { color: blue; }'],
				['hover:card', '.card:hover { color: blue; }']
			] as const) {
				const { css, diagnostics } = generate_card(class_name, ruleset);
				assert.deepEqual(
					diagnostics.map((d) => [d.code, d.suggestion]),
					[['class_modifier_skipped', 'The rule is included without that modifier']],
					ruleset
				);
				assert.include(css, 'color: blue');
			}
		});

		describe('at-rules', () => {
			const generate = (class_names: Array<string>, ruleset: string) =>
				generate_classes_css({
					class_names,
					class_definitions: { card: { ruleset, composite: false } },
					interpreters: [],
					css_properties: null
				});
			const in_layer = (...lines: Array<string>): string =>
				`@layer fuz.utilities {\n${lines.join('\n')}\n}\n`;

			test.each([
				'@media print',
				'@supports (display: grid)',
				'@container card (width > 20rem)',
				'@layer inner',
				'@scope (.x)',
				'@starting-style'
			])('a rule stays in its at-rule: %s', (prelude) => {
				const { css, diagnostics } = generate(
					['hover:card'],
					`.card { color: red; } ${prelude} { .card { color: blue; } .card > a { color: tan; } }`
				);
				assert.strictEqual(
					css,
					in_layer(
						'.hover\\:card:hover { color: red; }',
						`${prelude} {`,
						'\t.hover\\:card:hover { color: blue; }',
						'\t.hover\\:card:hover > a { color: tan; }',
						'}'
					)
				);
				assert.deepEqual(diagnostics, []);
			});

			test('each unnamed layer stays a layer of its own', () => {
				const { css } = generate(
					['hover:card'],
					'@layer { .card { top: 0; } } @layer { .card { top: 1px; } }'
				);
				assert.strictEqual(
					css,
					in_layer(
						'@layer {',
						'\t.hover\\:card:hover { top: 0; }',
						'}',
						'@layer {',
						'\t.hover\\:card:hover { top: 1px; }',
						'}'
					)
				);
			});

			test('nested at-rules keep every condition, inside the modifiers of the class', () => {
				const { css } = generate(
					['md:dark:card'],
					'@supports (top: 0) { @media print { .card { top: 0; } } .card { top: 1px; } }'
				);
				assert.strictEqual(
					css,
					in_layer(
						'@media (width >= 48rem) {',
						'\t@supports (top: 0) {',
						'\t\t@media print {',
						'\t\t\t:where(:root.dark) .md\\:dark\\:card { top: 0; }',
						'\t\t}',
						'\t\t:where(:root.dark) .md\\:dark\\:card { top: 1px; }',
						'\t}',
						'}',
						'@media (width >= 48rem) and (prefers-color-scheme: dark) {',
						'\t@supports (top: 0) {',
						'\t\t@media print {',
						'\t\t\t:where(:root:not(.light)) .md\\:dark\\:card { top: 0; }',
						'\t\t}',
						'\t\t:where(:root:not(.light)) .md\\:dark\\:card { top: 1px; }',
						'\t}',
						'}'
					)
				);
			});

			const KEYFRAMES = '@keyframes spin { from { rotate: var(--a); } to { rotate: 1turn; } }';
			const SPIN = `.card { animation: spin 1s; } ${KEYFRAMES}`;

			test('keyframes render whole, once for all the modified classes', () => {
				const { css, diagnostics, variables_used } = generate(
					['hover:card', 'md:card', 'dark:card'],
					SPIN
				);
				assert.isTrue(css.startsWith(`@layer fuz.utilities {\n${KEYFRAMES}\n.hover`), css);
				assert.lengthOf(css.match(/@keyframes/g)!, 1);
				assert.lengthOf(css.match(/from \{/g)!, 1);
				assert.deepEqual(variables_used, new Set(['a']));
				assert.deepEqual(diagnostics, []);
			});

			test("keyframes aren't repeated beside the unmodified class, which has them", () => {
				const { css, diagnostics } = generate(['card', 'hover:card'], SPIN);
				assert.strictEqual(css, in_layer(SPIN, '.hover\\:card:hover { animation: spin 1s; }'));
				assert.deepEqual(diagnostics, []);
			});

			test('an at-rule with no style rules keeps the conditions around it', () => {
				const { css } = generate(
					['md:card'],
					`@media (prefers-reduced-motion: no-preference) { ${SPIN} }`
				);
				assert.strictEqual(
					css,
					in_layer(
						`@media (prefers-reduced-motion: no-preference) { ${KEYFRAMES} }`,
						'@media (width >= 48rem) {',
						'\t@media (prefers-reduced-motion: no-preference) {',
						'\t\t.md\\:card { animation: spin 1s; }',
						'\t}',
						'}'
					)
				);
			});

			test('a variable in a condition counts as used', () => {
				const { variables_used } = generate(
					['hover:card'],
					'@container style(--a: 1) { .card { color: var(--b); } }'
				);
				assert.deepEqual(variables_used, new Set(['a', 'b']));
			});
		});

		test('every occurrence of the class is renamed, and the last takes the state', () => {
			const result = generate_card('hover:card', '.card { color: red; } .card + .card { top: 0; }');
			assert_css_contains(result.css, '.hover\\:card + .hover\\:card:hover { top: 0; }');
			assert.deepEqual(result.diagnostics, []);
		});

		test('a selector without the class draws no warning', () => {
			const result = generate_card('hover:card', '.card, .other:hover { color: red; }');
			assert_css_contains(result.css, '.hover\\:card:hover,\n.other:hover');
			assert.deepEqual(result.diagnostics, []);
		});
	});

	test('a ruleset class whose name needs escapes takes modifiers', () => {
		const result = generate_classes_css({
			class_names: ['hover:w-1/2'],
			class_definitions: {
				'w-1/2': { ruleset: '.w-1\\/2 { width: 50%; } .w-1\\/2 > * { width: 100%; }' }
			},
			interpreters: [],
			css_properties: null
		});
		assert_css_contains(
			result.css,
			'.hover\\:w-1\\/2:hover { width: 50%; }',
			'.hover\\:w-1\\/2:hover > * { width: 100%; }'
		);
		assert.deepEqual(result.diagnostics, []);
	});

	test('a ruleset class whose escape ends in a space takes modifiers', () => {
		const { css } = generate_classes_css({
			class_names: ['hover:1'],
			class_definitions: { '1': { ruleset: '.\\31  { color: red; }' } },
			interpreters: [],
			css_properties: null
		});
		assert_css_contains(css, '.hover\\:1:hover { color: red; }');
	});
});
