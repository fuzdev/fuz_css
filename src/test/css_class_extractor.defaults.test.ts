import { test, describe } from 'vitest';

import {
	extract_from_html,
	extract_from_svelte,
	extract_from_ts
} from '#lib/css_class_extractor.ts';

import {
	assert_no_classes,
	class_names_equal,
	extract_jsx,
	svelte_script
} from './css_class_extractor_test_helpers.ts';

describe('class defaults', () => {
	test.each([
		['a renamed class prop', "const { class: cls = 'box' } = $props();", '<p class={cls}></p>'],
		['a class prop the script reads', "const { class: cls = 'box' } = $props();", '<p></p>'],
		['a class-named prop', "const { card_class = 'box' } = $props();", '<p></p>'],
		[
			'a prop a class attribute names',
			"const { look = 'box' } = $props();",
			'<p class={look}></p>'
		],
		['a prop in an array', "const { look = 'box' } = $props();", '<p class={[look]}></p>'],
		['a nested pattern', "const { a: { look = 'box' } } = $props();", '<p class={look}></p>'],
		['an array pattern', "const [look = 'box'] = looks;", '<p class={look}></p>'],
		['a nested array of classes', "const { classes: [one] = ['box'] } = $props();", '<p></p>'],
		['a bindable prop', "let { look = $bindable('box') } = $props();", '<p class={look}></p>'],
		['a parameter', "const to = (card_class = 'box') => card_class;", '<p class={to()}></p>'],
		['a destructured parameter', "function to({ card_class = 'box' }) {}", '<p></p>']
	])('reads %s', (_name, script, template) => {
		class_names_equal(extract_from_svelte(svelte_script(script, template)), ['box']);
	});

	test('reads both branches of a default', () => {
		const script = "const { look = big ? 'box' : 'row' } = $props();";
		class_names_equal(extract_from_svelte(svelte_script(script, '<p class={look}></p>')), [
			'box',
			'row'
		]);
	});

	test('reads a typed default', () => {
		const script = "const to = (card_class: string = 'box') => card_class;";
		class_names_equal(extract_from_ts(script, 'a.ts'), ['box']);
	});

	test('reads component props in JSX, declared before the attribute that names them', () => {
		class_names_equal(
			extract_jsx("export const A = ({ className = 'box' }) => <p className={className} />;"),
			['box']
		);
		class_names_equal(extract_jsx("export const A = ({ look = 'box' }) => <p class={look} />;"), [
			'box'
		]);
	});

	test('skips an untied default beside a tied one in JSX', () => {
		class_names_equal(
			extract_jsx(
				"const A = ({ look = 'box', label = 'row' }) => <p class={look} title={label} />;"
			),
			['box']
		);
	});

	test("skips the default of a nested pattern, whose keys aren't classes", () => {
		assert_no_classes(
			extract_from_svelte(
				svelte_script("const { class: { size } = { size: 'lg' } } = $props();", '<p></p>')
			)
		);
	});

	test('skips a default nothing ties to a class', () => {
		assert_no_classes(
			extract_from_svelte(
				svelte_script(
					"const { align = 'box', label = 'row' } = $props();",
					'<p title={label}>{align}</p>'
				)
			)
		);
		assert_no_classes(extract_jsx("export const A = ({ label = 'box' }) => <p title={label} />;"));
	});
});

describe('template declarations', () => {
	test.each([
		['a const tag', "{#if a}{@const look = 'box'}<p class={look}></p>{/if}"],
		['a declaration tag', "{#if a}{const look = 'box'}<p class={look}></p>{/if}"],
		['a stateful declaration tag', "{let look = $state('box')}<p class={look}></p>"],
		['a class-named const tag', "{#if a}{@const card_class = 'box'}<Card {card_class} />{/if}"],
		[
			'a derived const tag',
			"{#each xs as x}{@const look = x && 'box'}<p class={[look]}></p>{/each}"
		],
		['an object with a class', "{#if a}{@const attrs = { class: 'box' }}<p {...attrs}></p>{/if}"],
		['a snippet parameter', "{#snippet s(look = 'box')}<p class={look}></p>{/snippet}"],
		[
			'a destructured snippet parameter',
			"{#snippet s({ look = 'box' } = {})}<p class={look}></p>{/snippet}"
		],
		['a later snippet parameter', "{#snippet s(a, look = 'box')}<p class={look}></p>{/snippet}"],
		[
			'a const tag in a snippet',
			"{#snippet s(a)}{@const look = 'box'}<p class={look}></p>{/snippet}"
		],
		[
			'a const tag in an await block',
			"{#await a then b}{@const look = 'box'}<p class={look}></p>{/await}"
		],
		['an each item', "{#each xs as { look = 'box' }}<p class={look}></p>{/each}"],
		['an awaited value', "{#await a then { look = 'box' }}<p class={look}></p>{/await}"],
		['an awaited error', "{#await a catch { look = 'box' }}<p class={look}></p>{/await}"]
	])('reads %s', (_name, source) => {
		class_names_equal(extract_from_svelte(source), ['box']);
	});

	test('leaves an each list and an awaited promise unread', () => {
		assert_no_classes(
			extract_from_svelte("{#each [{ class: 'box' }] as x}<p title={x.class}></p>{/each}")
		);
		assert_no_classes(
			extract_from_svelte("{#await { class: 'box' } then x}<p title={x.class}></p>{/await}")
		);
	});

	test('skips one nothing ties to a class, and a variable inside a handler', () => {
		assert_no_classes(
			extract_from_svelte(
				"{#if a}{@const label = 'box'}<p title={label}></p>{/if}" +
					"<button onclick={() => { const card_class = 'row'; }}></button>"
			)
		);
	});

	test('leaves the same syntax alone in HTML, where it is text', () => {
		assert_no_classes(extract_from_html("<p>{#if a}{@const card_class = 'box'}{/if}</p>"));
	});
});
