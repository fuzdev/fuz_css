/**
 * How the errors for a plugin option of the wrong type name what they got.
 *
 * @internal
 *
 * @module
 */

export const to_type_label = (value: unknown): string =>
	value === null ? 'null' : Array.isArray(value) ? 'an array' : typeof value;

/** The type, or for a string its text too, where the text shows the mistake. */
export const to_value_label = (value: unknown): string =>
	typeof value === 'string' ? `the string '${value}'` : to_type_label(value);
