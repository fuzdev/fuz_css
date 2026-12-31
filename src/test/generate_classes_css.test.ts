import { test, describe, assert } from 'vitest';

import { generate_classes_css, to_property_rank } from '#lib/css_class_generation.ts';
import { css_class_composites } from '#lib/css_class_composites.ts';
import { css_class_definitions, type CssClassInterpreter } from '#lib/css_class_definitions.ts';
import { css_class_interpreters } from '#lib/css_class_interpreters.ts';
import {
	assert_css_contains,
	assert_css_not_contains,
	assert_css_order,
	assert_diagnostic,
	assert_no_diagnostic
} from './test_helpers.ts';

/**
 * Common class definitions used across multiple tests.
 */
const COMMON_DEFS = {
	p_lg: { declaration: 'padding: var(--space_lg);' },
	m_md: { declaration: 'margin: var(--space_md);' },
	rounded: { declaration: 'border-radius: var(--border_radius_md);' },
	shadow_md: { declaration: 'box-shadow: var(--shadow_md);' }
};

const BORDER_RADIUS_DEFS = {
	border_radius_sm: { declaration: 'border-radius: var(--border_radius_sm);' },
	border_top_right_radius_sm: {
		declaration: 'border-top-right-radius: var(--border_radius_sm);'
	}
};

const SIMPLE_LITERAL_INTERPRETER: CssClassInterpreter = {
	pattern: /^.+:.+$/,
	interpret: (matched) => {
		const [prop, val] = matched[0].split(':');
		return { ok: true, definition: { declaration: `${prop}: ${val};` } };
	}
};

describe('generate_classes_css', () => {
	describe('escaping', () => {
		test('escapes class names with special characters', () => {
			const result = generate_classes_css({
				class_names: ['display:flex', 'opacity:80%'],
				class_definitions: {
					'display:flex': { declaration: 'display: flex;' },
					'opacity:80%': { declaration: 'opacity: 80%;' }
				},
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(result.css, '.display\\:flex { display: flex; }');
			assert_css_contains(result.css, '.opacity\\:80\\% { opacity: 80%; }');
			assert_css_not_contains(result.css, '.display:flex {', '.opacity:80% {');
		});

		test('escapes complex CSS-literal class names', () => {
			const result = generate_classes_css({
				class_names: ['hover:opacity:80%', 'nth-child(2n):color:red'],
				class_definitions: {
					'hover:opacity:80%': { declaration: 'opacity: 80%;' },
					'nth-child(2n):color:red': { declaration: 'color: red;' }
				},
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'.hover\\:opacity\\:80\\%',
				'.nth-child\\(2n\\)\\:color\\:red'
			);
		});
	});

	describe('interpreters', () => {
		test('uses interpreter for unknown classes', () => {
			const interpreter: CssClassInterpreter = {
				pattern: /^test-(\w+)$/,
				interpret: (matched) => ({
					ok: true,
					definition: { declaration: `test-prop: ${matched[1]};` }
				})
			};

			const result = generate_classes_css({
				class_names: ['test-value'],
				class_definitions: {},
				interpreters: [interpreter],
				css_properties: null
			});

			assert_css_contains(result.css, '.test-value', 'test-prop: value;');
		});

		test('interpreter can return full ruleset', () => {
			const interpreter: CssClassInterpreter = {
				pattern: /^media-(\w+)$/,
				interpret: (matched) => ({
					ok: true,
					definition: {
						ruleset: `@media (min-width: 800px) { .media-${matched[1]} { display: ${matched[1]}; } }`
					}
				})
			};

			const result = generate_classes_css({
				class_names: ['media-flex'],
				class_definitions: {},
				interpreters: [interpreter],
				css_properties: null
			});

			assert_css_contains(result.css, '@media (min-width: 800px)', 'display: flex;');
		});

		test('collects interpreter diagnostics', () => {
			const interpreter: CssClassInterpreter = {
				pattern: /^warn-(.+)$/,
				interpret: (matched, ctx) => {
					ctx.warn('test warning');
					return { ok: true, definition: { declaration: `color: ${matched[1]};` } };
				}
			};

			const result = generate_classes_css({
				class_names: ['warn-red'],
				class_definitions: {},
				interpreters: [interpreter],
				css_properties: null
			});

			assert.lengthOf(result.diagnostics, 1);
			assert.strictEqual(result.diagnostics[0]!.message, 'test warning');
			assert.strictEqual(result.diagnostics[0]!.phase, 'generation');
			// the generator fills what the interpreter left out
			assert.strictEqual(result.diagnostics[0]!.code, 'class_interpreter');
			assert.strictEqual(result.diagnostics[0]!.level, 'warning');
			assert.strictEqual(result.diagnostics[0]!.identifier, 'warn-red');
			assert.isNull(result.diagnostics[0]!.suggestion);
		});

		test('a warning keeps the suggestion and code it was given', () => {
			const interpreter: CssClassInterpreter = {
				pattern: /^calc-x$/,
				interpret: (_matched, ctx) => {
					ctx.warn('spacing', 'add spaces', 'class_calc_spacing');
					return { ok: true, definition: { declaration: 'width: 1px;' } };
				}
			};

			const result = generate_classes_css({
				class_names: ['md:calc-x'],
				class_definitions: {},
				interpreters: [interpreter],
				css_properties: null
			});

			assert.deepEqual(
				result.diagnostics.map((d) => [d.code, d.level, d.identifier, d.message, d.suggestion]),
				[['class_calc_spacing', 'warning', 'md:calc-x', 'spacing', 'add spaces']]
			);
		});

		test('the warnings of an interpreter returning null are dropped', () => {
			const decliner: CssClassInterpreter = {
				pattern: /^.+:.+$/,
				interpret: (_matched, ctx) => {
					ctx.warn('not mine after all');
					return null;
				}
			};

			const result = generate_classes_css({
				class_names: ['display:flex'],
				class_definitions: {},
				interpreters: [decliner, ...css_class_interpreters],
				css_properties: null
			});

			assert_css_contains(result.css, '.display\\:flex { display: flex; }');
			assert.deepEqual(result.diagnostics, []);
		});

		test('a failure errors for its class and stops the search', () => {
			const rejecting: CssClassInterpreter = {
				pattern: /^size-(\w+)$/,
				interpret: (matched) =>
					matched[1] === 'huge'
						? { ok: false, message: 'too big', suggestion: 'use size-lg' }
						: { ok: true, definition: { declaration: 'width: 1px;' } }
			};
			const fallback: CssClassInterpreter = {
				pattern: /^size-(\w+)$/,
				interpret: () => ({ ok: true, definition: { declaration: 'width: 2px;' } })
			};

			const result = generate_classes_css({
				class_names: ['size-huge', 'size-sm'],
				class_definitions: {},
				interpreters: [rejecting, fallback],
				css_properties: null
			});

			assert_css_contains(result.css, '.size-sm { width: 1px; }');
			assert_css_not_contains(result.css, 'size-huge', 'width: 2px');
			// an error whether or not the class was named explicitly
			assert.deepEqual(
				result.diagnostics.map((d) => [d.code, d.level, d.identifier, d.message, d.suggestion]),
				[['class_interpreter', 'error', 'size-huge', 'too big', 'use size-lg']]
			);
		});

		describe('a failure under a modifier stops the backoff to the whole name', () => {
			// the classes docs page's example interpreter
			const grid_cols_interpreter: CssClassInterpreter = {
				pattern: /^grid-cols-(\d+)$/,
				interpret: (matched) => {
					const n = parseInt(matched[1]!, 10);
					if (n < 1 || n > 24) {
						return { ok: false, message: `Expected 1 to 24 columns, got ${n}` };
					}
					return {
						ok: true,
						definition: { declaration: `grid-template-columns: repeat(${n}, minmax(0, 1fr));` }
					};
				}
			};

			test.each([
				['explicit', new Set(['md:grid-cols-99'])],
				['implicit', null]
			] as const)('%s', (_label, explicit_classes) => {
				const result = generate_classes_css({
					class_names: ['md:grid-cols-99', 'md:grid-cols-4'],
					class_definitions: {},
					interpreters: [grid_cols_interpreter, ...css_class_interpreters],
					css_properties: new Set(['display', 'grid-template-columns']),
					explicit_classes
				});

				assert_css_contains(result.css, '.md\\:grid-cols-4');
				assert_css_not_contains(result.css, 'grid-cols-99');
				assert.deepEqual(
					result.diagnostics.map((d) => [d.code, d.level, d.identifier, d.message]),
					[['class_interpreter', 'error', 'md:grid-cols-99', 'Expected 1 to 24 columns, got 99']]
				);
			});
		});

		test.each([
			['an old-shape definition', { declaration: 'color: red;' }],
			['undefined', undefined],
			['a success with no definition', { ok: true }],
			['a failure with no message', { ok: false }],
			['a string', 'color: red;']
		])('an interpreter returning %s is reported invalid', (_label, returned) => {
			const fallback: CssClassInterpreter = {
				pattern: /^x$/,
				interpret: () => ({ ok: true, definition: { declaration: 'color: blue;' } })
			};

			const result = generate_classes_css({
				class_names: ['x'],
				class_definitions: {},
				interpreters: [{ pattern: /^x$/, interpret: () => returned as never }, fallback],
				css_properties: null
			});

			assert.strictEqual(result.css, '');
			assert.deepEqual(
				result.diagnostics.map((d) => [d.code, d.level, d.identifier, d.message, d.suggestion]),
				[
					[
						'class_interpreter_invalid',
						'error',
						'x',
						'Interpreter /^x$/ returned an invalid result',
						'Return {ok: true, definition}, {ok: false, message}, or null'
					]
				]
			);
		});

		test.each([
			[
				'a declaration that is not a string',
				{ declaration: 5 },
				'a string declaration, got number'
			],
			['a ruleset that is not a string', { ruleset: ['.x {}'] }, 'a string ruleset, got an array'],
			['a composes that is not an array', { composes: 'p_lg' }, 'an array of strings for composes'],
			['a bad composes entry', { composes: ['p_lg', 5] }, 'an array of strings for composes'],
			['a list in its place', ['p_lg'], 'a definition object, got an array']
		])('a definition with %s is an invalid result', (_name, definition, fault) => {
			const result = generate_classes_css({
				class_names: ['x', 'p_lg'],
				class_definitions: COMMON_DEFS,
				interpreters: [
					{ pattern: /^x$/, interpret: () => ({ ok: true, definition: definition as never }) }
				],
				css_properties: null
			});
			assert_css_contains(result.css, '.p_lg');
			assert.deepEqual(
				result.diagnostics.map((d) => [d.code, d.identifier]),
				[['class_interpreter_invalid', 'x']]
			);
			assert.match(result.diagnostics[0]!.suggestion!, /^The definition must (?:have|be) /);
			assert.include(result.diagnostics[0]!.suggestion!, fault);
		});

		test('an async interpreter that rejects fails its class without an unhandled rejection', async () => {
			const unhandled: Array<unknown> = [];
			const on_unhandled = (reason: unknown) => unhandled.push(reason);
			process.on('unhandledRejection', on_unhandled);
			try {
				const result = generate_classes_css({
					class_names: ['x', 'p_lg'],
					class_definitions: COMMON_DEFS,
					interpreters: [
						{
							pattern: /^x$/,
							interpret: (async () => {
								throw new Error('kaboom');
							}) as never
						}
					],
					css_properties: null
				});
				assert_css_contains(result.css, '.p_lg');
				assert.deepEqual(
					result.diagnostics.map((d) => [d.code, d.identifier]),
					[['class_interpreter_invalid', 'x']]
				);
				// a rejection nobody handles is reported after the microtasks drain
				await new Promise((resolve) => setTimeout(resolve, 10));
				assert.deepEqual(unhandled, []);
			} finally {
				process.off('unhandledRejection', on_unhandled);
			}
		});

		test('the literal interpreter keeps the codes that only warn for an implicit class', () => {
			const css_properties = new Set(['color', 'content']);
			const class_names = [
				'hover:bg-blue-500',
				'colr:red',
				'content:"ab',
				'bg-[url(https://x.dev/a.png)]'
			];
			const run = (explicit: boolean) =>
				generate_classes_css({
					class_names,
					class_definitions: {},
					interpreters: css_class_interpreters,
					css_properties,
					explicit_classes: explicit ? new Set(class_names) : null
				}).diagnostics.map((d) => [d.code, d.level, d.identifier]);

			assert.deepEqual(run(false), [
				['class_property_unknown', 'warning', 'hover:bg-blue-500'],
				['class_property_unknown', 'warning', 'colr:red'],
				['class_value_uncontained', 'warning', 'content:"ab'],
				['class_literal_syntax', 'warning', 'bg-[url(https://x.dev/a.png)]']
			]);
			assert.deepEqual(run(true), [
				['class_property_unknown', 'error', 'hover:bg-blue-500'],
				['class_property_unknown', 'error', 'colr:red'],
				['class_value_uncontained', 'error', 'content:"ab'],
				['class_literal_syntax', 'error', 'bg-[url(https://x.dev/a.png)]']
			]);
		});

		test('a failure after backing off a pseudo-element keeps the misordered name only a warning', () => {
			// `marker` is a pseudo-element and a property, so the name backs off
			// to read it as the base, and the literal interpreter then fails the
			// whole name, which is malformed either way
			const class_names = ['before:marker:color:red', 'before:cue:color:red'];
			const run = (explicit: boolean) =>
				generate_classes_css({
					class_names,
					class_definitions: {},
					interpreters: css_class_interpreters,
					css_properties: new Set(['color', 'cue', 'marker']),
					explicit_classes: explicit ? new Set(class_names) : null
				}).diagnostics.map((d) => [d.code, d.level, d.identifier]);

			assert.deepEqual(run(false), [
				['class_modifier_conflict', 'warning', 'before:marker:color:red'],
				['class_modifier_conflict', 'warning', 'before:cue:color:red']
			]);
			assert.deepEqual(run(true), [
				['class_modifier_conflict', 'error', 'before:marker:color:red'],
				['class_modifier_conflict', 'error', 'before:cue:color:red']
			]);
		});

		test('a throwing interpreter fails its class and the render goes on', () => {
			const throwing: CssClassInterpreter = {
				pattern: /^boom-(\w+)$/,
				interpret: () => {
					throw new Error('kaboom');
				}
			};
			const fallback: CssClassInterpreter = {
				pattern: /^boom-(\w+)$/,
				interpret: () => ({ ok: true, definition: { declaration: 'color: blue;' } })
			};

			const result = generate_classes_css({
				class_names: ['p_lg', 'boom-x', 'hover:boom-y', 'display:flex'],
				class_definitions: COMMON_DEFS,
				interpreters: [throwing, fallback, SIMPLE_LITERAL_INTERPRETER],
				css_properties: null
			});

			// the throw stops the search for its class, so neither a later
			// interpreter nor a backed-off reading of the name claims it
			assert_css_contains(result.css, '.p_lg', '.display\\:flex');
			assert_css_not_contains(result.css, 'boom', 'color: blue');
			assert.deepEqual(
				result.diagnostics.map((d) => [d.code, d.level, d.identifier, d.message]),
				[
					[
						'class_interpreter_threw',
						'error',
						'boom-x',
						'Interpreter /^boom-(\\w+)$/ threw: kaboom'
					],
					[
						'class_interpreter_threw',
						'error',
						'hover:boom-y',
						'Interpreter /^boom-(\\w+)$/ threw: kaboom'
					]
				]
			);
		});

		test.each([['g'], ['y'], ['gy']])(
			'a pattern with the %s flag matches like one without it',
			(flags) => {
				const interpreter: CssClassInterpreter = {
					pattern: new RegExp('^order-(\\d+)$', flags),
					interpret: (matched) => ({
						ok: true,
						definition: { declaration: `order: ${matched[1]};` }
					})
				};

				const result = generate_classes_css({
					class_names: ['order-1', 'order-2', 'order-3', 'md:order-4'],
					class_definitions: {},
					interpreters: [interpreter],
					css_properties: null
				});

				assert_css_contains(
					result.css,
					'.order-1 { order: 1; }',
					'.order-2 { order: 2; }',
					'.order-3 { order: 3; }',
					'.md\\:order-4 { order: 4; }'
				);
				assert.strictEqual(interpreter.pattern.lastIndex, 0);
			}
		);
	});

	describe('comments', () => {
		test('composite notes stay out of the generated CSS', () => {
			for (const class_name of ['icon_button', 'plain', 'row', 'column']) {
				const result = generate_classes_css({
					class_names: [class_name],
					class_definitions: css_class_definitions,
					interpreters: [],
					css_properties: null
				});
				assert.include(result.css, `.${class_name}`);
				assert.notInclude(result.css, '/*', class_name);
			}
		});
	});

	describe('ruleset handling', () => {
		test('warns when single-selector ruleset could be declaration', () => {
			const result = generate_classes_css({
				class_names: ['simple'],
				class_definitions: {
					simple: { ruleset: '.simple { color: red; }' }
				},
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(result.css, '.simple { color: red; }');
			assert_diagnostic(result.diagnostics, 'warning', 'could be a declaration');
		});

		test('does not warn for multi-selector ruleset', () => {
			const result = generate_classes_css({
				class_names: ['multi'],
				class_definitions: {
					multi: {
						ruleset: `.multi { color: red; }
.multi:hover { color: blue; }`
					}
				},
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(result.css, '.multi { color: red; }');
			assert_no_diagnostic(result.diagnostics, 'warning', 'could be converted');
		});

		test('warns when ruleset selectors do not contain expected class', () => {
			const result = generate_classes_css({
				class_names: ['clickable'],
				class_definitions: {
					clickable: { ruleset: `.foobar { cursor: pointer; }` }
				},
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(result.css, '.foobar { cursor: pointer; }');
			assert_diagnostic(result.diagnostics, 'warning', 'no selectors containing ".clickable"');
		});

		test('does not warn when ruleset contains expected class', () => {
			const result = generate_classes_css({
				class_names: ['clickable'],
				class_definitions: {
					clickable: {
						ruleset: `.clickable { cursor: pointer; }
.clickable:hover { opacity: 0.8; }`
					}
				},
				interpreters: [],
				css_properties: null
			});

			assert_no_diagnostic(result.diagnostics, 'warning', 'no selectors containing');
		});

		test('warns for partial class name match', () => {
			const result = generate_classes_css({
				class_names: ['clickable'],
				class_definitions: {
					clickable: { ruleset: `.clickable_extended { cursor: pointer; }` }
				},
				interpreters: [],
				css_properties: null
			});

			assert_diagnostic(result.diagnostics, 'warning', 'no selectors containing');
		});

		test('warns for completely unrelated selectors', () => {
			const result = generate_classes_css({
				class_names: ['myclass'],
				class_definitions: {
					myclass: {
						ruleset: `
						.other { color: red; }
						.another:hover { color: blue; }
					`
					}
				},
				interpreters: [],
				css_properties: null
			});

			assert_diagnostic(result.diagnostics, 'warning', 'no selectors containing');
		});

		test('matches class followed by attribute selector', () => {
			const result = generate_classes_css({
				class_names: ['btn'],
				class_definitions: {
					btn: { ruleset: `.btn[disabled] { opacity: 0.5; }` }
				},
				interpreters: [],
				css_properties: null
			});

			assert_no_diagnostic(result.diagnostics, 'warning', 'no selectors containing');
		});

		test('skips single-selector warning for ruleset with comment before at-rule', () => {
			const result = generate_classes_css({
				class_names: ['responsive'],
				class_definitions: {
					responsive: {
						ruleset: `/* responsive wrapper */ @media (width >= 48rem) { .responsive { display: flex; } }`
					}
				},
				interpreters: [],
				css_properties: null
			});

			assert_no_diagnostic(result.diagnostics, 'warning', 'could be converted');
		});

		test('skips single-selector warning for nested at-rules', () => {
			const result = generate_classes_css({
				class_names: ['fancy'],
				class_definitions: {
					fancy: {
						ruleset: `@supports (display: grid) { @media (width >= 48rem) { .fancy { display: grid; } } }`
					}
				},
				interpreters: [],
				css_properties: null
			});

			assert_no_diagnostic(result.diagnostics, 'warning', 'could be converted');
		});

		test('warns for empty ruleset', () => {
			const result = generate_classes_css({
				class_names: ['empty'],
				class_definitions: {
					empty: { ruleset: '' }
				},
				interpreters: [],
				css_properties: null
			});

			assert.strictEqual(result.css, '');
			assert_diagnostic(result.diagnostics, 'warning', 'is empty');
		});

		test('warns for whitespace-only ruleset', () => {
			const result = generate_classes_css({
				class_names: ['whitespace'],
				class_definitions: {
					whitespace: { ruleset: '   \n\t   ' }
				},
				interpreters: [],
				css_properties: null
			});

			assert.strictEqual(result.css, '');
			assert_diagnostic(result.diagnostics, 'warning', 'is empty');
		});

		test('handles comment-only ruleset', () => {
			const result = generate_classes_css({
				class_names: ['commented'],
				class_definitions: {
					commented: { ruleset: '/* this ruleset is empty */' }
				},
				interpreters: [],
				css_properties: null
			});

			assert_diagnostic(result.diagnostics, 'warning', 'no selectors containing');
		});

		test('warns for static ruleset with special chars in class name', () => {
			const result = generate_classes_css({
				class_names: ['my:custom'],
				class_definitions: {
					'my:custom': { ruleset: `.other { color: red; }` }
				},
				interpreters: [],
				css_properties: null
			});

			assert_diagnostic(result.diagnostics, 'warning', 'no selectors containing');
		});

		test('no warning for static ruleset with special chars when selector matches', () => {
			const result = generate_classes_css({
				class_names: ['my:custom'],
				class_definitions: {
					'my:custom': { ruleset: `.my\\:custom { color: red; }` }
				},
				interpreters: [],
				css_properties: null
			});

			assert_no_diagnostic(result.diagnostics, 'warning', 'no selectors containing');
		});
	});

	describe('sorting', () => {
		test('orders single-purpose classes by property rank, then definition order', () => {
			const class_definitions = {
				zzz: { declaration: 'padding: 0;' },
				aaa: { declaration: 'padding-left: 0;' },
				mmm: { declaration: 'margin: 0;' }
			};

			const result = generate_classes_css({
				class_names: ['aaa', 'mmm', 'zzz'],
				class_definitions,
				interpreters: [],
				css_properties: null
			});

			assert_css_order(result.css, '.zzz', '.mmm', '.aaa');
		});

		test('orders interpreted classes of equal rank by name, after static ones', () => {
			const result = generate_classes_css({
				class_names: ['margin:0', 'padding:0', 'mmm'],
				class_definitions: { mmm: { declaration: 'margin: 1px;' } },
				interpreters: css_class_interpreters,
				css_properties: null
			});

			assert_css_order(result.css, '.mmm', '.margin\\:0', '.padding\\:0');
		});

		test('keeps definition order among composites', () => {
			const class_definitions = {
				zzz: { composite: true, declaration: 'display: flex; gap: 0;' },
				aaa: { composite: true, declaration: 'display: grid; gap: 0;' }
			};

			const result = generate_classes_css({
				class_names: ['aaa', 'zzz'],
				class_definitions,
				interpreters: [],
				css_properties: null
			});

			assert_css_order(result.css, '.zzz', '.aaa');
		});

		test('sorts unknown classes alphabetically at end', () => {
			const result = generate_classes_css({
				class_names: ['unknown-b', 'known', 'unknown-a'],
				class_definitions: {
					known: { declaration: 'k: k;' }
				},
				interpreters: [],
				css_properties: null
			});

			// known should be present, unknown classes without interpreter produce no output
			assert_css_contains(result.css, '.known');
			assert_css_not_contains(result.css, '.unknown-a', '.unknown-b');
		});

		test('sorts interpreted classes alphabetically', () => {
			const interpreter: CssClassInterpreter = {
				pattern: /^int-(\w+)$/,
				interpret: (matched) => ({ ok: true, definition: { declaration: `prop: ${matched[1]};` } })
			};

			const result = generate_classes_css({
				class_names: ['int-ccc', 'int-aaa', 'int-bbb'],
				class_definitions: {},
				interpreters: [interpreter],
				css_properties: null
			});

			assert_css_order(result.css, '.int-aaa', '.int-bbb', '.int-ccc');
		});

		test('literal shorthand sorts before token longhand', () => {
			const result = generate_classes_css({
				class_names: ['border_top_right_radius_sm', 'border-radius:0'],
				class_definitions: BORDER_RADIUS_DEFS,
				interpreters: [SIMPLE_LITERAL_INTERPRETER],
				css_properties: null
			});

			assert_css_order(result.css, 'border-radius\\:0', 'border_top_right_radius_sm');
		});

		test('literal longhand sorts after token shorthand', () => {
			const result = generate_classes_css({
				class_names: ['border-top-right-radius:5px', 'border_radius_sm'],
				class_definitions: BORDER_RADIUS_DEFS,
				interpreters: [SIMPLE_LITERAL_INTERPRETER],
				css_properties: null
			});

			assert_css_order(result.css, 'border_radius_sm', 'border-top-right-radius\\:5px');
		});

		test('both literal shorthand and longhand sort correctly', () => {
			const result = generate_classes_css({
				class_names: ['border-top-right-radius:5px', 'border-radius:0'],
				class_definitions: BORDER_RADIUS_DEFS,
				interpreters: [SIMPLE_LITERAL_INTERPRETER],
				css_properties: null
			});

			assert_css_order(result.css, 'border-radius\\:0', 'border-top-right-radius\\:5px');
		});

		test('modified literal shorthand sorts before token longhand', () => {
			const result = generate_classes_css({
				class_names: ['border_top_right_radius_sm', 'hover:border-radius:0'],
				class_definitions: BORDER_RADIUS_DEFS,
				interpreters: [SIMPLE_LITERAL_INTERPRETER],
				css_properties: null
			});

			assert_css_order(result.css, 'hover\\:border-radius\\:0', 'border_top_right_radius_sm');
		});

		test('a state-modified class sorts after its unmodified form', () => {
			const catch_all_interpreter: CssClassInterpreter = {
				pattern: /./,
				interpret: (matched) => ({
					ok: true,
					definition: { declaration: `content: "${matched[0]}";` }
				})
			};

			const result = generate_classes_css({
				class_names: ['hover:p_md', 'p_md'],
				class_definitions: {
					p_md: { declaration: 'padding: var(--space_md);' }
				},
				interpreters: [catch_all_interpreter],
				css_properties: null
			});

			assert_css_order(result.css, 'p_md', 'hover\\:p_md');
		});
	});

	describe('composes property', () => {
		test('composes-only composite', () => {
			const result = generate_classes_css({
				class_names: ['card'],
				class_definitions: {
					...COMMON_DEFS,
					card: { composes: ['p_lg', 'rounded'] }
				},
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'.card {',
				'padding: var(--space_lg);',
				'border-radius: var(--border_radius_md);'
			);
			assert.lengthOf(result.diagnostics, 0);
		});

		test('composes + declaration composite', () => {
			const result = generate_classes_css({
				class_names: ['card'],
				class_definitions: {
					...COMMON_DEFS,
					card: { composes: ['p_lg', 'rounded'], declaration: '--card-bg: var(--shade_10);' }
				},
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'.card {',
				'padding: var(--space_lg);',
				'border-radius: var(--border_radius_md);',
				'--card-bg: var(--shade_10);'
			);
			assert.lengthOf(result.diagnostics, 0);
		});

		test('nested composes composition', () => {
			const result = generate_classes_css({
				class_names: ['panel'],
				class_definitions: {
					...COMMON_DEFS,
					panel_base: { composes: ['p_lg', 'rounded'] },
					panel: { composes: ['panel_base', 'shadow_md'] }
				},
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'.panel {',
				'padding: var(--space_lg);',
				'border-radius: var(--border_radius_md);',
				'box-shadow: var(--shadow_md);'
			);
			assert.lengthOf(result.diagnostics, 0);
		});

		test('unknown class in composes array produces error', () => {
			const result = generate_classes_css({
				class_names: ['card'],
				class_definitions: {
					...COMMON_DEFS,
					card: { composes: ['p_lg', 'unknown_class'] }
				},
				interpreters: [],
				css_properties: null
			});

			assert_css_not_contains(result.css, '.card');
			assert_diagnostic(
				result.diagnostics,
				'error',
				'Unknown class "unknown_class" in composes array'
			);
		});

		test('circular reference in composes produces error', () => {
			const result = generate_classes_css({
				class_names: ['a'],
				class_definitions: {
					a: { composes: ['b'] },
					b: { composes: ['a'] }
				},
				interpreters: [],
				css_properties: null
			});

			assert_css_not_contains(result.css, '.a');
			assert_diagnostic(result.diagnostics, 'error', 'Circular reference');
		});

		test('ruleset class in composes array produces error', () => {
			const result = generate_classes_css({
				class_names: ['card'],
				class_definitions: {
					clickable: {
						ruleset: `.clickable { cursor: pointer; }
.clickable:hover { opacity: 0.8; }`
					},
					card: { composes: ['clickable'] }
				},
				interpreters: [],
				css_properties: null
			});

			assert_css_not_contains(result.css, '.card');
			assert_diagnostic(result.diagnostics, 'error', 'Cannot reference ruleset class');
		});

		test('self-referencing class produces error', () => {
			const result = generate_classes_css({
				class_names: ['self_ref'],
				class_definitions: {
					self_ref: { composes: ['self_ref'] }
				},
				interpreters: [],
				css_properties: null
			});

			assert_css_not_contains(result.css, '.self_ref');
			assert_diagnostic(result.diagnostics, 'error', 'Circular reference');
		});

		test('empty composes array produces no CSS output and warns', () => {
			const result = generate_classes_css({
				class_names: ['empty_card'],
				class_definitions: {
					empty_card: { composes: [] }
				},
				interpreters: [],
				css_properties: null
			});

			assert.strictEqual(result.css, '');
			assert.deepEqual(
				result.diagnostics.map((d) => [d.code, d.level]),
				[['class_declaration_empty', 'warning']]
			);
		});

		test('diamond dependency pattern deduplicates silently', () => {
			const result = generate_classes_css({
				class_names: ['diamond'],
				class_definitions: {
					base: { declaration: 'color: red;' },
					branch_a: { composes: ['base'], declaration: 'font-size: 1rem;' },
					branch_b: { composes: ['base'], declaration: 'font-weight: bold;' },
					diamond: { composes: ['branch_a', 'branch_b'] }
				},
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'.diamond {',
				'color: red;',
				'font-size: 1rem;',
				'font-weight: bold;'
			);
			assert.lengthOf(result.diagnostics, 0);
		});

		test('longer cycle (a → b → c → a) produces error', () => {
			const result = generate_classes_css({
				class_names: ['a'],
				class_definitions: {
					a: { composes: ['b'] },
					b: { composes: ['c'] },
					c: { composes: ['a'] }
				},
				interpreters: [],
				css_properties: null
			});

			assert_css_not_contains(result.css, '.a');
			assert_diagnostic(result.diagnostics, 'error', 'Circular reference');
			assert.include(result.diagnostics[0]!.message, 'a → b → c → a');
		});
	});

	describe('class_locations', () => {
		test('diagnostics include locations when provided', () => {
			const loc = { file: 'test.svelte', line: 10, column: 5 };
			const result = generate_classes_css({
				class_names: ['card'],
				class_definitions: {
					card: { composes: ['unknown'] }
				},
				interpreters: [],
				css_properties: null,
				class_locations: new Map([['card', [loc]]])
			});

			assert.lengthOf(result.diagnostics, 1);
			assert.deepEqual(result.diagnostics[0]!.locations, [loc]);
		});

		test('diagnostics have null locations when not provided', () => {
			const result = generate_classes_css({
				class_names: ['card'],
				class_definitions: {
					card: { composes: ['unknown'] }
				},
				interpreters: [],
				css_properties: null
			});

			assert.lengthOf(result.diagnostics, 1);
			assert.isNull(result.diagnostics[0]!.locations);
		});
	});

	describe('variables_used tracking', () => {
		test('tracks variables from declaration classes', () => {
			const result = generate_classes_css({
				class_names: ['p_lg'],
				class_definitions: {
					p_lg: { declaration: 'padding: var(--space_lg);' }
				},
				interpreters: [],
				css_properties: null
			});

			assert.isTrue(result.variables_used.has('space_lg'));
		});

		test('tracks variables from composed classes', () => {
			const result = generate_classes_css({
				class_names: ['card'],
				class_definitions: {
					base: { declaration: 'color: var(--palette_a_5);' },
					extended: { composes: ['base'], declaration: 'margin: var(--space_md);' },
					card: { composes: ['extended'] }
				},
				interpreters: [],
				css_properties: null
			});

			// Should track variables from entire composition chain
			assert.isTrue(result.variables_used.has('palette_a_5'));
			assert.isTrue(result.variables_used.has('space_md'));
		});

		test('tracks variables from ruleset classes', () => {
			const result = generate_classes_css({
				class_names: ['themed'],
				class_definitions: {
					themed: {
						ruleset: `.themed { background: var(--bg_1); color: var(--text_color_1); }`
					}
				},
				interpreters: [],
				css_properties: null
			});

			assert.isTrue(result.variables_used.has('bg_1'));
			assert.isTrue(result.variables_used.has('text_color_1'));
		});

		test('tracks multiple variables from single declaration', () => {
			const result = generate_classes_css({
				class_names: ['multi'],
				class_definitions: {
					multi: {
						declaration: 'padding: var(--space_sm) var(--space_md); margin: var(--space_lg);'
					}
				},
				interpreters: [],
				css_properties: null
			});

			assert.isTrue(result.variables_used.has('space_sm'));
			assert.isTrue(result.variables_used.has('space_md'));
			assert.isTrue(result.variables_used.has('space_lg'));
		});

		test('deduplicates variables across classes', () => {
			const result = generate_classes_css({
				class_names: ['a', 'b'],
				class_definitions: {
					a: { declaration: 'padding: var(--space_md);' },
					b: { declaration: 'margin: var(--space_md);' }
				},
				interpreters: [],
				css_properties: null
			});

			// Set naturally deduplicates
			assert.strictEqual(result.variables_used.size, 1);
			assert.isTrue(result.variables_used.has('space_md'));
		});
	});

	describe('surface shadows', () => {
		test('pane and panel read their surface variables', () => {
			const result = generate_classes_css({
				class_names: ['pane', 'panel'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});
			assert_css_contains(
				result.css,
				'box-shadow: var(--pane_shadow);',
				'box-shadow: var(--panel_shadow);',
				'background-color: var(--surface);'
			);
			assert.isTrue(result.variables_used.has('pane_shadow'));
			assert.isTrue(result.variables_used.has('panel_shadow'));
			assert.isTrue(result.variables_used.has('surface'));
		});

		test('a shadow class on a panel or pane lands after the composite and wins', () => {
			// both sit in the utilities layer at one specificity, so source order
			// is what lets `class="panel shadow_inset_xs"` keep its shadow
			const result = generate_classes_css({
				class_names: ['shadow_inset_xs', 'shadow_md', 'panel', 'pane'],
				class_definitions: css_class_definitions,
				interpreters: [],
				css_properties: null
			});
			assert_css_order(result.css, '.pane {', '.shadow_md {');
			assert_css_order(result.css, '.panel {', '.shadow_inset_xs {');
		});
	});

	describe('sized_xs composite', () => {
		test('generates sized_xs class two steps down', () => {
			const result = generate_classes_css({
				class_names: ['sized_xs'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'.sized_xs {',
				'--font_size: var(--font_size_xs);',
				'--input_height: var(--space_xl3);',
				'--input_height_compact: var(--space_xl2);',
				'--input_padding_x: var(--space_sm);',
				'--icon_size: var(--icon_size_xs);',
				'--menuitem_padding: var(--space_xs5) var(--space_xs3);',
				'--flow_margin: var(--space_sm);'
			);
			assert.lengthOf(result.diagnostics, 0);
		});

		test('sized_xs tracks used variables', () => {
			const result = generate_classes_css({
				class_names: ['sized_xs'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert.isTrue(result.variables_used.has('font_size_xs'));
			assert.isTrue(result.variables_used.has('space_xl3'));
			assert.isTrue(result.variables_used.has('space_xl2'));
			assert.isTrue(result.variables_used.has('space_sm'));
			assert.isTrue(result.variables_used.has('icon_size_xs'));
			assert.isTrue(result.variables_used.has('space_xs5'));
			assert.isTrue(result.variables_used.has('space_xs3'));
		});
	});

	describe('sized_sm composite', () => {
		test('generates sized_sm class with density overrides', () => {
			const result = generate_classes_css({
				class_names: ['sized_sm'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'.sized_sm {',
				'--font_size: var(--font_size_sm);',
				'--input_height: var(--space_xl4);',
				'--input_height_compact: var(--space_xl3);',
				'--input_padding_x: var(--space_md);',
				'--icon_size: var(--icon_size_sm);',
				'--menuitem_padding: var(--space_xs4) var(--space_xs2);',
				'--flow_margin: var(--space_md);'
			);
			assert.lengthOf(result.diagnostics, 0);
		});

		test('sized_sm tracks used variables', () => {
			const result = generate_classes_css({
				class_names: ['sized_sm'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert.isTrue(result.variables_used.has('font_size_sm'));
			assert.isTrue(result.variables_used.has('space_xl4'));
			assert.isTrue(result.variables_used.has('space_xl3'));
			assert.isTrue(result.variables_used.has('space_md'));
			assert.isTrue(result.variables_used.has('icon_size_sm'));
			assert.isTrue(result.variables_used.has('space_xs4'));
			assert.isTrue(result.variables_used.has('space_xs2'));
		});
	});

	describe('sized_md composite', () => {
		test('generates sized_md class with default sizing', () => {
			const result = generate_classes_css({
				class_names: ['sized_md'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'.sized_md {',
				'--font_size: var(--font_size_md);',
				'--input_height: var(--space_xl5);',
				'--input_height_compact: var(--space_xl4);',
				'--input_padding_x: var(--space_lg);',
				'--icon_size: var(--icon_size_md);',
				'--menuitem_padding: var(--space_xs3) var(--space_xs);',
				'--flow_margin: var(--space_lg);'
			);
			assert.lengthOf(result.diagnostics, 0);
		});

		test('sized_md tracks used variables', () => {
			const result = generate_classes_css({
				class_names: ['sized_md'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert.isTrue(result.variables_used.has('font_size_md'));
			assert.isTrue(result.variables_used.has('space_xl5'));
			assert.isTrue(result.variables_used.has('space_xl4'));
			assert.isTrue(result.variables_used.has('space_lg'));
			assert.isTrue(result.variables_used.has('icon_size_md'));
			assert.isTrue(result.variables_used.has('space_xs3'));
			assert.isTrue(result.variables_used.has('space_xs'));
		});
	});

	describe('sized_lg composite', () => {
		test('generates sized_lg class one step up', () => {
			const result = generate_classes_css({
				class_names: ['sized_lg'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'.sized_lg {',
				'--font_size: var(--font_size_lg);',
				'--input_height: var(--space_xl6);',
				'--input_height_compact: var(--space_xl5);',
				'--input_padding_x: var(--space_xl);',
				'--icon_size: var(--icon_size_lg);',
				'--menuitem_padding: var(--space_xs2) var(--space_sm);',
				'--flow_margin: var(--space_xl);'
			);
			assert.lengthOf(result.diagnostics, 0);
		});

		test('sized_lg tracks used variables', () => {
			const result = generate_classes_css({
				class_names: ['sized_lg'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert.isTrue(result.variables_used.has('font_size_lg'));
			assert.isTrue(result.variables_used.has('space_xl6'));
			assert.isTrue(result.variables_used.has('space_xl5'));
			assert.isTrue(result.variables_used.has('space_xl'));
			assert.isTrue(result.variables_used.has('icon_size_lg'));
			assert.isTrue(result.variables_used.has('space_xs2'));
			assert.isTrue(result.variables_used.has('space_sm'));
		});
	});

	describe('sized_xl composite', () => {
		test('generates sized_xl class two steps up', () => {
			const result = generate_classes_css({
				class_names: ['sized_xl'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'.sized_xl {',
				'--font_size: var(--font_size_xl);',
				'--input_height: var(--space_xl7);',
				'--input_height_compact: var(--space_xl6);',
				'--input_padding_x: var(--space_xl2);',
				'--icon_size: var(--icon_size_xl);',
				'--menuitem_padding: var(--space_xs) var(--space_md);',
				'--flow_margin: var(--space_xl2);'
			);
			assert.lengthOf(result.diagnostics, 0);
		});

		test('sized_xl tracks used variables', () => {
			const result = generate_classes_css({
				class_names: ['sized_xl'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert.isTrue(result.variables_used.has('font_size_xl'));
			assert.isTrue(result.variables_used.has('space_xl7'));
			assert.isTrue(result.variables_used.has('space_xl6'));
			assert.isTrue(result.variables_used.has('space_xl2'));
			assert.isTrue(result.variables_used.has('icon_size_xl'));
			assert.isTrue(result.variables_used.has('space_xs'));
			assert.isTrue(result.variables_used.has('space_md'));
		});
	});

	describe('flow margin composites', () => {
		test('mb_flow generates flow-aware margin-bottom', () => {
			const result = generate_classes_css({
				class_names: ['mb_flow'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'.mb_flow {',
				'margin-bottom: var(--flow_margin, var(--space_lg));'
			);
			assert.lengthOf(result.diagnostics, 0);
		});

		test('mt_flow generates flow-aware margin-top', () => {
			const result = generate_classes_css({
				class_names: ['mt_flow'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'.mt_flow {',
				'margin-top: var(--flow_margin, var(--space_lg));'
			);
			assert.lengthOf(result.diagnostics, 0);
		});

		test('mb_flow tracks space_lg variable', () => {
			const result = generate_classes_css({
				class_names: ['mb_flow'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert.isTrue(result.variables_used.has('space_lg'));
		});
	});

	describe('plain composite', () => {
		test('strips chrome from unselected elements only', () => {
			const result = generate_classes_css({
				class_names: ['plain'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			// a selected button's inverse text needs its fill, so no rule may
			// reach a selected element
			const selectors = Array.from(result.css.matchAll(/^\s*(\.plain[^{]*)\{/gm), (m) =>
				m[1]!.trim()
			);
			assert.isAbove(selectors.length, 0);
			for (const selector of selectors) {
				assert.match(selector, /^\.plain:not\(\.selected[,)]/, selector);
			}
			assert_css_contains(result.css, '--button_fill: transparent;', 'box-shadow: none;');
			assert.lengthOf(result.diagnostics, 0);
		});
	});

	describe('row_wrap composite', () => {
		test('is a wrapping row in the composites sublayer', () => {
			const result = generate_classes_css({
				class_names: ['row_wrap', 'gap_md'],
				class_definitions: css_class_definitions,
				interpreters: [],
				css_properties: null
			});

			const composites = result.css.slice(
				result.css.indexOf('@layer composites {'),
				result.css.indexOf('.gap_md')
			);
			assert_css_contains(
				composites,
				'.row_wrap {',
				'display: flex;',
				'flex-direction: row;',
				'align-items: center;',
				'flex-wrap: wrap;'
			);
			assert.lengthOf(result.diagnostics, 0);
		});

		test('declares what row declares, plus flex-wrap', () => {
			const to_declarations = (name: string): Array<string> => {
				const definition = css_class_definitions[name];
				assert.ok(definition && 'declaration' in definition && definition.declaration);
				return definition.declaration
					.split(';')
					.map((d) => d.trim())
					.filter(Boolean);
			};
			assert.deepEqual(to_declarations('row_wrap'), [...to_declarations('row'), 'flex-wrap: wrap']);
		});
	});

	describe('sr_only composite', () => {
		test('hides visually with the clip-path bundle, in the composites sublayer', () => {
			const result = generate_classes_css({
				class_names: ['sr_only'],
				class_definitions: css_class_definitions,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(
				result.css,
				'@layer composites {',
				'.sr_only {',
				'position: absolute;',
				'width: 1px;',
				'height: 1px;',
				'padding: 0;',
				'margin: -1px;',
				'overflow: hidden;',
				'clip-path: inset(50%);',
				'white-space: nowrap;',
				'border: 0;'
			);
			assert_css_not_contains(result.css, 'clip:');
			assert.lengthOf(result.diagnostics, 0);
		});
	});

	describe('menuitem children', () => {
		test('each resolves on its own name, in the composites sublayer', () => {
			for (const name of ['menuitem_content', 'menuitem_icon', 'menuitem_title']) {
				const result = generate_classes_css({
					class_names: [name],
					class_definitions: css_class_definitions,
					interpreters: [],
					css_properties: null
				});
				assert_css_contains(result.css, '@layer composites {', `.${name} {`);
				assert_css_not_contains(result.css, '.menuitem ', '.menuitem{', '.menuitem {');
				assert.lengthOf(result.diagnostics, 0, name);
			}
		});

		test('the icon column reads --icon_size', () => {
			const result = generate_classes_css({
				class_names: ['menuitem_icon'],
				class_definitions: css_class_definitions,
				interpreters: [],
				css_properties: null
			});
			assert_css_contains(result.css, 'width: var(--icon_size, var(--icon_size_md));');
		});

		test('the menuitem ruleset no longer styles generic descendants', () => {
			const result = generate_classes_css({
				class_names: ['menuitem'],
				class_definitions: css_class_definitions,
				interpreters: [],
				css_properties: null
			});
			assert_css_contains(result.css, '.menuitem {');
			assert_css_not_contains(result.css, '.content', '.icon', '.title', '.menuitem_');
		});
	});

	describe('composite fallback patterns', () => {
		test.each(['chip', 'pane', 'panel'])(
			'%s uses var(--border_radius, var(--border_radius_xs))',
			(name) => {
				const result = generate_classes_css({
					class_names: [name],
					class_definitions: css_class_composites,
					interpreters: [],
					css_properties: null
				});

				assert_css_contains(result.css, 'var(--border_radius, var(--border_radius_xs))');
			}
		);

		test('chip falls back to revert-layer for font-size', () => {
			const result = generate_classes_css({
				class_names: ['chip'],
				class_definitions: css_class_composites,
				interpreters: [],
				css_properties: null
			});

			assert_css_contains(result.css, 'font-size: var(--font_size, revert-layer)');
		});
	});

	describe('interpreter priority', () => {
		test('static definition takes priority over interpreter', () => {
			const interpreter: CssClassInterpreter = {
				pattern: /^box$/,
				interpret: () => ({ ok: true, definition: { declaration: 'from-interpreter: true;' } })
			};

			const result = generate_classes_css({
				class_names: ['box'],
				class_definitions: { box: { declaration: 'from-static: true;' } },
				interpreters: [interpreter],
				css_properties: null
			});

			assert_css_contains(result.css, 'from-static: true;');
			assert_css_not_contains(result.css, 'from-interpreter');
		});

		test('first matching interpreter wins', () => {
			const interpreter1: CssClassInterpreter = {
				pattern: /^test-(.+)$/,
				interpret: () => ({ ok: true, definition: { declaration: 'first: true;' } })
			};
			const interpreter2: CssClassInterpreter = {
				pattern: /^test-(.+)$/,
				interpret: () => ({ ok: true, definition: { declaration: 'second: true;' } })
			};

			const result = generate_classes_css({
				class_names: ['test-value'],
				class_definitions: {},
				interpreters: [interpreter1, interpreter2],
				css_properties: null
			});

			assert_css_contains(result.css, 'first: true;');
			assert_css_not_contains(result.css, 'second');
		});

		test('interpreter returning null falls through to next', () => {
			const interpreter1: CssClassInterpreter = {
				pattern: /^test-(.+)$/,
				interpret: () => null
			};
			const interpreter2: CssClassInterpreter = {
				pattern: /^test-(.+)$/,
				interpret: () => ({ ok: true, definition: { declaration: 'second: true;' } })
			};

			const result = generate_classes_css({
				class_names: ['test-value'],
				class_definitions: {},
				interpreters: [interpreter1, interpreter2],
				css_properties: null
			});

			assert_css_contains(result.css, 'second: true;');
		});
	});
});

describe('to_property_rank', () => {
	test('ranks a property by its name depth', () => {
		assert.strictEqual(to_property_rank('padding'), 0);
		assert.strictEqual(to_property_rank('padding-left'), 1);
		assert.strictEqual(to_property_rank('border-top-color'), 2);
		assert.strictEqual(to_property_rank('border-top-left-radius'), 3);
	});

	test('ranks the shorthands whose longhands do not extend their name below them', () => {
		assert.isBelow(to_property_rank('inset'), to_property_rank('top'));
		assert.isBelow(to_property_rank('place-items'), to_property_rank('align-items'));
		assert.isBelow(to_property_rank('flex-flow'), to_property_rank('flex-direction'));
		assert.isBelow(to_property_rank('grid-area'), to_property_rank('grid-row'));
		assert.isBelow(to_property_rank('gap'), to_property_rank('row-gap'));
	});

	// each comes before the next
	test.each([
		['inset', 'inset-inline', 'left'],
		['inset', 'inset-block', 'top'],
		['margin', 'margin-inline', 'margin-left'],
		['margin', 'margin-block', 'margin-top'],
		['padding', 'padding-inline', 'padding-left'],
		['padding', 'padding-block', 'padding-top'],
		['border', 'border-inline', 'border-left'],
		['border', 'border-block', 'border-top'],
		['border-color', 'border-inline-color', 'border-left-color'],
		['border-color', 'border-block-color', 'border-top-color'],
		['border-style', 'border-inline-style', 'border-left-style'],
		['border-style', 'border-block-style', 'border-top-style'],
		['border-width', 'border-inline-width', 'border-left-width'],
		['border-width', 'border-block-width', 'border-top-width'],
		['border-inline', 'border-inline-start', 'border-left-width'],
		['border-inline', 'border-inline-end', 'border-right-width'],
		['border-block', 'border-block-start', 'border-top-width'],
		['border-block', 'border-block-end', 'border-bottom-width'],
		['scroll-margin', 'scroll-margin-inline', 'scroll-margin-left'],
		['scroll-margin', 'scroll-margin-block', 'scroll-margin-top'],
		['scroll-padding', 'scroll-padding-inline', 'scroll-padding-left'],
		['scroll-padding', 'scroll-padding-block', 'scroll-padding-top'],
		['grid-gap', 'grid-row-gap', 'row-gap'],
		['gap', 'grid-column-gap', 'column-gap'],
		['page-break-after', 'break-after'],
		['page-break-before', 'break-before'],
		['page-break-inside', 'break-inside'],
		['corner-shape', 'corner-block-start-shape', 'corner-start-start-shape'],
		['corner-shape', 'corner-block-end-shape', 'corner-end-start-shape'],
		['corner-shape', 'corner-inline-start-shape', 'corner-end-start-shape'],
		['corner-shape', 'corner-inline-end-shape', 'corner-end-end-shape'],
		['text-spacing', 'text-autospace'],
		['vertical-align', 'baseline-shift'],
		['item-flow', 'item-direction'],
		['all', 'line-clamp', 'continue'],
		['overflow-clip-margin', 'overflow-clip-margin-inline', 'overflow-clip-margin-left'],
		['overflow-clip-margin', 'overflow-clip-margin-block', 'overflow-clip-margin-top'],
		['border-clip', 'border-inline-clip', 'border-left-clip'],
		['border-clip', 'border-block-clip', 'border-top-clip'],
		['border-radius', 'border-block-start-radius', 'border-top-left-radius'],
		['border-radius', 'border-block-end-radius', 'border-bottom-left-radius'],
		['border-radius', 'border-inline-start-radius', 'border-bottom-left-radius'],
		['border-radius', 'border-inline-end-radius', 'border-top-right-radius'],
		['corner', 'corner-block-start', 'corner-top-left', 'corner-block-start-shape'],
		['corner', 'corner-block-end', 'corner-bottom-left', 'corner-block-end-shape'],
		['corner', 'corner-inline-start', 'corner-top-left', 'corner-inline-start-shape'],
		['corner', 'corner-inline-end', 'corner-top-right', 'corner-inline-end-shape'],
		['corner-block-start', 'border-block-start-radius', 'border-start-start-radius'],
		['glyph-orientation-vertical', 'text-orientation'],
		['contain-intrinsic-size', 'contain-intrinsic-width'],
		['place-content', 'justify-content'],
		['place-items', 'justify-items'],
		['place-self', 'justify-self'],
		['-webkit-flex-flow', '-webkit-flex-direction']
	])('ranks a shorthand below what it sets: %s', (...properties) => {
		for (let i = 1; i < properties.length; i++) {
			assert.isBelow(to_property_rank(properties[i - 1]!), to_property_rank(properties[i]!));
		}
	});

	test('ignores a vendor prefix', () => {
		assert.strictEqual(to_property_rank('-webkit-text-size-adjust'), 2);
	});

	test("ranks a name on Object's prototype by its hyphens", () => {
		assert.strictEqual(to_property_rank('constructor'), 0);
	});

	test('ranks custom properties at 0', () => {
		assert.strictEqual(to_property_rank('--font_size'), 0);
	});
});
