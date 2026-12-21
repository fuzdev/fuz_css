import { test, assert, describe } from 'vitest';

import { format_palette_gloss, type PaletteVariant } from '#lib/variable_data.ts';

describe('format_palette_gloss', () => {
	const cases: Array<[letter: PaletteVariant, expected: string]> = [
		['a', 'blue · default accent'],
		['b', 'green · default positive'],
		['c', 'red · default negative'],
		['d', 'purple'],
		['e', 'yellow'],
		['f', 'brown · default neutral'],
		['g', 'pink'],
		['h', 'orange · default caution'],
		['i', 'cyan · default info'],
		['j', 'teal']
	];
	test.each(cases)('glosses %s with the intent bound to it by default', (letter, expected) => {
		assert.strictEqual(format_palette_gloss(letter), expected);
	});
});
