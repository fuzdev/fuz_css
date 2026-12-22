/**
 * Detects CI, where the extraction cache is off and errors throw by default.
 *
 * @internal
 *
 * @module
 */

/**
 * Whether a `CI` environment variable marks a CI run. Any value does except unset, blank,
 * `false`, and `0`, ignoring case and surrounding whitespace.
 */
export const parse_ci_value = (value: string | undefined): boolean => {
	if (value === undefined) return false;
	const normalized = value.trim().toLowerCase();
	return normalized !== '' && normalized !== 'false' && normalized !== '0';
};

/** Whether `process.env.CI` marks a CI run (`parse_ci_value`), read once when the module loads. */
export const is_ci = parse_ci_value(process.env.CI);
