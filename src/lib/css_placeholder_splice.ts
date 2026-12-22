/**
 * The placeholder that `virtual:fuz.css` loads as in a build, and the splice that replaces it
 * with the generated CSS.
 *
 * The splice is a fallback. Once every module is transformed, the build normally restates the
 * virtual module's text with the generated CSS (`vite_plugin_fuz_css_build.ts`), and no
 * placeholder reaches the output.
 *
 * @internal
 *
 * @module
 */

/**
 * The custom property that marks where Vite placed the virtual module's CSS. Unlike a
 * comment, it normally survives minification.
 */
export const FUZ_CSS_PLACEHOLDER = '--fuz-css-placeholder';

/** What the virtual module loads as in a build, before the generated CSS is known. */
export const FUZ_CSS_PLACEHOLDER_RULE = `:root{${FUZ_CSS_PLACEHOLDER}:1}`;

/**
 * Matches the placeholder declaration. It spells out `FUZ_CSS_PLACEHOLDER`, so change them
 * together.
 */
const FUZ_CSS_PLACEHOLDER_DECL_RE = /--fuz-css-placeholder\s*:\s*([\w-]+)\s*;?/;

/** Matches anything that isn't ignorable filler between declarations. */
const NON_FILLER_RE = /[^\s;]/;

/**
 * Matches what the structural search reads past: an escaped character (a
 * quote in an escaped selector like `.content-\[\"hi\"\]` opens no string), a
 * comment, a string, or an unquoted `url()`, any of which can hold a brace, a
 * semicolon, or a `/*`.
 */
const INERT_RE =
	/\\[^]|\/\*[^]*?(?:\*\/|$)|"(?:[^"\\\n]|\\[^])*"|'(?:[^'\\\n]|\\[^])*'|(?<![-\w#@\u{80}-\u{10FFFF}])url\([^)"']*\)/gu;

/**
 * Replaces the first placeholder in a bundled stylesheet with the generated CSS.
 *
 * The CSS goes where the placeholder sits, which is where the app's import put it. Appended
 * at the end instead, it would come after stylesheets imported later, in a different order
 * than in dev.
 *
 * A minifier can merge the placeholder's rule with neighboring `:root` rules. The merged rule
 * is split at the placeholder, so declarations before it stay before the generated CSS, and
 * those after it stay after.
 *
 * @param source - the bundled stylesheet
 * @param generated_css - the CSS to write at the placeholder
 * @returns `source` with the CSS in place of the placeholder, or `null` when no placeholder sits inside a rule
 */
export const splice_css_at_placeholder = (source: string, generated_css: string): string | null => {
	// the structure is searched in a copy with comments, strings, and url
	// tokens blanked to spaces, so offsets match `source`, which the slices
	// below read from
	const scan = source.replace(INERT_RE, (inert) => ' '.repeat(inert.length));
	const decl = FUZ_CSS_PLACEHOLDER_DECL_RE.exec(scan);
	if (!decl) return null;
	const decl_end = decl.index + decl[0].length;

	const open_brace = scan.lastIndexOf('{', decl.index);
	const close_brace = scan.indexOf('}', decl_end);
	if (open_brace === -1 || close_brace === -1) return null;
	// the rule starts after whatever precedes it: a rule's `}`, a statement
	// at-rule's `;` (`@charset`, `@import`), or an enclosing block's `{`
	const preceding_end =
		Math.max(
			scan.lastIndexOf('}', open_brace),
			scan.lastIndexOf(';', open_brace),
			open_brace > 0 ? scan.lastIndexOf('{', open_brace - 1) : -1
		) + 1; // 0 when the marker's rule is first
	// whitespace and comments ahead of the selector stay where they are
	const block_start = preceding_end + /^\s*/.exec(scan.slice(preceding_end, open_brace))![0].length;
	const selector = source.slice(block_start, open_brace);
	const decls_before = source.slice(open_brace + 1, decl.index);
	const decls_after = source.slice(decl_end, close_brace);

	let result = source.slice(0, block_start);
	if (NON_FILLER_RE.test(decls_before)) result += `${selector}{${decls_before}}`;
	result += generated_css + '\n';
	if (NON_FILLER_RE.test(decls_after)) result += `${selector}{${decls_after}}`;
	return result + source.slice(close_brace + 1);
};

/**
 * Finishes one bundled stylesheet: writes the generated CSS at its first
 * placeholder and strips any others. Two entries' CSS merged into one asset,
 * or a pipeline that copied the placeholder rule, leave more than one.
 *
 * @param source - the bundled stylesheet
 * @param generated_css - the CSS to write at the first placeholder
 * @returns the finished stylesheet, or `null` when it holds no placeholder
 */
export const splice_css_into_asset = (source: string, generated_css: string): string | null => {
	let spliced = splice_css_at_placeholder(source, generated_css);
	if (spliced === null) return null;
	let stripped: string | null;
	while ((stripped = splice_css_at_placeholder(spliced, '')) !== null) spliced = stripped;
	return spliced;
};
