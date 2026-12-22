/**
 * The filesystem interfaces the generator works through, injected so tests can replace them.
 * Each function takes one options object, and returns a failure as a `Result` rather than
 * throwing. The production implementations are in `deps_defaults.ts`.
 *
 * @internal
 *
 * @module
 */

import type { Result } from '@fuzdev/fuz_util/result.ts';

/** A filesystem failure. Branch on `kind`, since `message` is the thrown error's text. */
export type FsError =
	| { kind: 'not_found'; message: string }
	| { kind: 'permission_denied'; message: string }
	| { kind: 'already_exists'; message: string }
	| { kind: 'io_error'; message: string };

/** Reads, writes, and removals of single files. */
export interface FsDeps {
	/**
	 * Reads a text file.
	 * Returns a `not_found` error if the file doesn't exist.
	 */
	read_text: (options: { path: string }) => Promise<Result<{ value: string }, FsError>>;

	/**
	 * Writes a text file so that a reader never sees part of it, creating parent directories
	 * that don't exist.
	 */
	write_text_atomic: (options: {
		path: string;
		content: string;
	}) => Promise<Result<object, FsError>>;

	/**
	 * Removes a file. Returns a `not_found` error if the file doesn't exist -
	 * callers that want `rm -f` semantics should ignore that kind explicitly.
	 */
	unlink: (options: { path: string }) => Promise<Result<object, FsError>>;
}

/**
 * The file search the Vite plugin's dev pre-scan goes through, apart from
 * `FsDeps` because nothing else searches.
 */
export interface FsSearchDeps {
	/**
	 * Recursively finds the files under a directory, in no particular order.
	 * Every directory is descended into, and excluding files is left to
	 * `file_filter`. A symlink isn't followed: it counts as a file, whatever
	 * it points to. A missing directory, including a subdirectory removed
	 * during the search, makes the whole result empty rather than an error.
	 * A throwing `file_filter` comes back as an error result classified by its
	 * `code` (`io_error` with none), and one with `ENOENT` reads as a missing
	 * directory.
	 *
	 * @param options.dir - the absolute directory to search, its trailing slash optional
	 * @param options.file_filter - receives each file's absolute `id`, which is included when it returns `true`
	 * @returns each included file's absolute path as `id`
	 */
	search_files: (options: {
		dir: string;
		file_filter: (id: string) => boolean;
	}) => Promise<Result<{ value: Array<{ id: string }> }, FsError>>;
}
