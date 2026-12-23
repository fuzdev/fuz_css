/**
 * Decides which files class extraction reads.
 *
 * @module
 */

import { ensure_end } from '@fuzdev/fuz_util/string.ts';

/**
 * Whether to extract from a file, given its absolute id and the project root (Vite's `root`).
 * See `CssExtractionOptions.filter_file`.
 */
export type FileFilter = (path: string, root: string) => boolean;

const NODE_MODULES_SEGMENT = '/node_modules/';

/** A test directory as a path segment, at the start of the scoped path or after a slash. */
const TEST_DIRECTORY_MATCHER = /(?:^|\/)(?:test|tests|__tests__|__mocks__)\//u;

/**
 * The part of a file id that `filter_file_default` checks for tests and generated files: the
 * path inside its package for a dependency (after `node_modules/<pkg>/` or
 * `node_modules/@scope/pkg/`), the root-relative path for a project file, and
 * the id unchanged outside both (a linked package or a sibling workspace,
 * which a custom filter can judge on its own terms).
 *
 * @param path - an absolute file id, or an already relative path
 * @param root - the project root, with or without a trailing slash; `''` for none
 */
export const to_filter_scope = (path: string, root: string): string => {
	const nm = path.lastIndexOf(NODE_MODULES_SEGMENT);
	if (nm !== -1) {
		const rest = path.slice(nm + NODE_MODULES_SEGMENT.length);
		// skip the package name, scoped or not
		const segments = rest.split('/');
		const name_length = segments[0]?.startsWith('@') ? 2 : 1;
		return segments.slice(name_length).join('/');
	}
	if (root) {
		const prefix = ensure_end(root, '/');
		if (path.startsWith(prefix)) return path.slice(prefix.length);
	}
	return path;
};

/**
 * Whether an id ends in `.css`: a stylesheet, or a Svelte component's styles
 * (`Foo.svelte?svelte&type=style&lang.css`). Neither has classes or elements to extract.
 */
export const is_css_file = (path: string): boolean => path.endsWith('.css');

/**
 * The default file filter. It takes `.svelte`, `.html`, `.ts`, `.js`, `.tsx`, `.jsx`, and
 * `.css` files, and skips a CSS id with a query.
 *
 * It skips a file with `.test.`, `.spec.`, or `.gen.` anywhere in its path, or inside a
 * `test/`, `tests/`, `__tests__/`, or `__mocks__/` directory. The path is the one inside the
 * project or the dependency's package (`to_filter_scope`), so a project checked out under a
 * `test/` directory still extracts. A file outside both, such as a linked package's, is
 * judged on its whole path.
 */
export const filter_file_default: FileFilter = (path, root) => {
	const scoped = to_filter_scope(path, root);
	if (
		scoped.includes('.test.') ||
		scoped.includes('.spec.') ||
		scoped.includes('.gen.') ||
		TEST_DIRECTORY_MATCHER.test(scoped)
	) {
		return false;
	}
	const ext = path.slice(path.lastIndexOf('.'));
	return (
		ext === '.svelte' ||
		ext === '.html' ||
		ext === '.ts' ||
		ext === '.js' ||
		ext === '.tsx' ||
		ext === '.jsx' ||
		(ext === '.css' && !path.includes('?'))
	);
};
