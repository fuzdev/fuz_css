import { test, assert, describe } from 'vitest';

import {
	format_diagnostic,
	create_diagnostic_dispatcher,
	CssGenerationError,
	type ExtractionDiagnostic,
	type GenerationDiagnostic
} from '#lib/diagnostics.ts';

describe('format_diagnostic', () => {
	test('formats extraction diagnostic with location', () => {
		const diagnostic: ExtractionDiagnostic = {
			phase: 'extraction',
			code: 'hint_colon',
			level: 'warning',
			message: 'test warning message',
			suggestion: null,
			location: { file: 'src/lib/Button.svelte', line: 10, column: 5 }
		};

		const result = format_diagnostic(diagnostic);
		assert.strictEqual(result, '  - src/lib/Button.svelte:10:5: [hint_colon] test warning message');
	});

	test('formats extraction diagnostic with suggestion', () => {
		const diagnostic: ExtractionDiagnostic = {
			phase: 'extraction',
			code: 'file_parse_failed',
			level: 'error',
			message: 'deprecated syntax',
			suggestion: 'use the new syntax instead',
			location: { file: 'app.ts', line: 1, column: 1 }
		};

		const result = format_diagnostic(diagnostic);
		assert.strictEqual(
			result,
			'  - app.ts:1:1: [file_parse_failed] deprecated syntax (use the new syntax instead)'
		);
	});

	test('formats generation diagnostic with location', () => {
		const diagnostic: GenerationDiagnostic = {
			phase: 'generation',
			code: 'class_property_unknown',
			level: 'error',
			message: 'unknown CSS property',
			suggestion: null,
			identifier: 'invalid:value',
			locations: [{ file: 'src/App.svelte', line: 5, column: 12 }]
		};

		const result = format_diagnostic(diagnostic);
		assert.strictEqual(
			result,
			'  - src/App.svelte:5:12: [class_property_unknown] invalid:value: unknown CSS property'
		);
	});

	test('formats generation diagnostic without location (from additional_classes)', () => {
		const diagnostic: GenerationDiagnostic = {
			phase: 'generation',
			code: 'class_unresolved',
			level: 'error',
			message: 'invalid class',
			suggestion: null,
			identifier: 'bad_class',
			locations: null
		};

		const result = format_diagnostic(diagnostic);
		assert.strictEqual(result, '  - [class_unresolved] bad_class: invalid class');
	});

	test('formats generation diagnostic with suggestion', () => {
		const diagnostic: GenerationDiagnostic = {
			phase: 'generation',
			code: 'class_property_unknown',
			level: 'warning',
			message: 'unknown property',
			suggestion: 'did you mean "color"?',
			identifier: 'colour:red',
			locations: [{ file: 'test.ts', line: 1, column: 1 }]
		};

		const result = format_diagnostic(diagnostic);
		assert.strictEqual(
			result,
			`  - test.ts:1:1: [class_property_unknown] colour:red: unknown property (did you mean "color"?)`
		);
	});

	test('formats generation diagnostic with empty locations array', () => {
		const diagnostic: GenerationDiagnostic = {
			phase: 'generation',
			code: 'class_unresolved',
			level: 'error',
			message: 'test error',
			suggestion: null,
			identifier: 'test_class',
			locations: []
		};

		const result = format_diagnostic(diagnostic);
		assert.strictEqual(result, '  - [class_unresolved] test_class: test error');
	});
});

describe('CssGenerationError', () => {
	test('creates error with single error diagnostic', () => {
		const diagnostics: Array<GenerationDiagnostic> = [
			{
				phase: 'generation',
				code: 'class_property_unknown',
				level: 'error',
				message: 'unknown property',
				suggestion: null,
				identifier: 'bad:class',
				locations: [{ file: 'app.ts', line: 1, column: 1 }]
			}
		];

		const error = new CssGenerationError(diagnostics);

		assert.strictEqual(error.name, 'CssGenerationError');
		assert.strictEqual(error.diagnostics, diagnostics);
		assert.include(error.message, 'CSS generation failed with 1 error');
		assert.include(error.message, 'bad:class');
	});

	test('creates error with multiple error diagnostics', () => {
		const diagnostics: Array<GenerationDiagnostic> = [
			{
				phase: 'generation',
				code: 'class_unresolved',
				level: 'error',
				message: 'error one',
				suggestion: null,
				identifier: 'class_a',
				locations: null
			},
			{
				phase: 'generation',
				code: 'class_unresolved',
				level: 'error',
				message: 'error two',
				suggestion: null,
				identifier: 'class_b',
				locations: null
			}
		];

		const error = new CssGenerationError(diagnostics);

		assert.include(error.message, 'CSS generation failed with 2 errors');
		assert.include(error.message, 'class_a');
		assert.include(error.message, 'class_b');
	});

	test('includes both errors and warnings in message', () => {
		const diagnostics: Array<GenerationDiagnostic> = [
			{
				phase: 'generation',
				code: 'class_unresolved',
				level: 'error',
				message: 'this is an error',
				suggestion: null,
				identifier: 'error_class',
				locations: null
			},
			{
				phase: 'generation',
				code: 'class_calc_spacing',
				level: 'warning',
				message: 'this is a warning',
				suggestion: null,
				identifier: 'warning_class',
				locations: null
			}
		];

		const error = new CssGenerationError(diagnostics);

		assert.include(error.message, '1 error');
		assert.include(error.message, '1 warning');
		assert.include(error.message, 'error_class');
		assert.include(error.message, 'warning_class');
		assert.lengthOf(error.diagnostics, 2);
	});

	test('handles mixed extraction and generation diagnostics', () => {
		const diagnostics = [
			{
				phase: 'extraction' as const,
				code: 'file_parse_failed' as const,
				level: 'error' as const,
				message: 'extraction error',
				suggestion: null,
				location: { file: 'test.ts', line: 1, column: 1 }
			},
			{
				phase: 'generation' as const,
				code: 'class_unresolved' as const,
				level: 'error' as const,
				message: 'generation error',
				suggestion: null,
				identifier: 'gen_class',
				locations: null
			}
		];

		const error = new CssGenerationError(diagnostics);

		assert.include(error.message, '2 errors');
		assert.include(error.message, 'extraction error');
		assert.include(error.message, 'gen_class');
	});

	test('is instanceof Error', () => {
		const error = new CssGenerationError([]);
		assert.instanceOf(error, Error);
		assert.instanceOf(error, CssGenerationError);
	});

	test('handles warnings-only (for on_warning throw)', () => {
		const diagnostics: Array<GenerationDiagnostic> = [
			{
				phase: 'generation',
				code: 'class_calc_spacing',
				level: 'warning',
				message: 'just a warning',
				suggestion: null,
				identifier: 'warn_class',
				locations: null
			}
		];

		const error = new CssGenerationError(diagnostics);

		assert.include(error.message, '1 warning');
		assert.notInclude(error.message, 'error');
		assert.include(error.message, 'warn_class');
		assert.lengthOf(error.diagnostics, 1);
	});

	test('handles empty diagnostics', () => {
		const error = new CssGenerationError([]);

		assert.include(error.message, '0 issues');
		assert.lengthOf(error.diagnostics, 0);
	});
});

describe('create_diagnostic_dispatcher', () => {
	const warning = (message: string): GenerationDiagnostic => ({
		phase: 'generation',
		code: 'class_calc_spacing',
		level: 'warning',
		message,
		suggestion: null,
		identifier: 'x',
		locations: null
	});
	const error = (message: string): GenerationDiagnostic => ({
		...warning(message),
		level: 'error'
	});

	const create = (
		on_warning: 'log' | 'throw' | 'ignore' = 'log',
		on_error: 'log' | 'throw' = 'log'
	) => {
		const logged: Array<string> = [];
		const dispatch = create_diagnostic_dispatcher(
			{ on_error, on_warning },
			{ warn: (m) => logged.push(`warn ${m}`), error: (m) => logged.push(`error ${m}`) }
		);
		return { logged, dispatch };
	};

	test('logs a diagnostic once while it persists across dispatches', () => {
		const { logged, dispatch } = create();
		dispatch([warning('a'), error('b')]);
		dispatch([warning('a'), error('b')]);
		dispatch([warning('a'), error('b'), warning('c')]);
		assert.deepEqual(logged, [
			`warn ${format_diagnostic(warning('a'))}`,
			`error ${format_diagnostic(error('b'))}`,
			`warn ${format_diagnostic(warning('c'))}`
		]);
	});

	test('logs a diagnostic again once it went away and came back', () => {
		const { logged, dispatch } = create();
		dispatch([warning('a')]);
		dispatch([]);
		dispatch([warning('a')]);
		assert.strictEqual(logged.length, 2);
	});

	test('ignores warnings when asked, and throws on every dispatch when set to throw', () => {
		const ignoring = create('ignore');
		ignoring.dispatch([warning('a')]);
		assert.deepEqual(ignoring.logged, []);
		const throwing = create('log', 'throw');
		assert.throws(() => throwing.dispatch([error('b')]), CssGenerationError);
		assert.throws(() => throwing.dispatch([error('b')]), CssGenerationError);
	});

	test('logs errors before throwing on warnings, once while they persist', () => {
		const { logged, dispatch } = create('throw', 'log');
		assert.throws(() => dispatch([warning('a'), error('b')]), /1 warning:/);
		assert.deepEqual(logged, [`error ${format_diagnostic(error('b'))}`]);
		assert.throws(() => dispatch([warning('a'), error('b')]), /1 warning:/);
		dispatch([error('b')]);
		assert.strictEqual(logged.length, 1);
	});

	test('throws one error with both levels, errors first', () => {
		const { logged, dispatch } = create('throw', 'throw');
		try {
			dispatch([warning('a'), error('b')]);
		} catch (e) {
			assert.instanceOf(e, CssGenerationError);
			assert.deepEqual(
				e.diagnostics.map((d) => d.message),
				['b', 'a']
			);
			assert.deepEqual(logged, []);
			return;
		}
		assert.fail('expected a throw');
	});

	test('logs warnings before throwing on errors', () => {
		const { logged, dispatch } = create('log', 'throw');
		assert.throws(() => dispatch([warning('a'), error('b')]), CssGenerationError);
		assert.deepEqual(logged, [`warn ${format_diagnostic(warning('a'))}`]);
	});
});
