/**
 * The production filesystem deps, over `node:fs/promises`.
 *
 * @internal
 *
 * @module
 */

import { readFile, readdir, writeFile, mkdir, unlink, rename } from 'node:fs/promises';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';

import type { Result } from '@fuzdev/fuz_util/result.ts';
import { to_error_message } from '@fuzdev/fuz_util/error.ts';
import { ensure_end } from '@fuzdev/fuz_util/string.ts';

import type { FsDeps, FsError, FsSearchDeps } from './deps.ts';

/**
 * Classifies a thrown filesystem error by its Node `code`. An unknown code, or none, is an
 * `io_error`.
 */
export const fs_classify_error = (error: unknown): FsError => {
	const message = to_error_message(error);
	if (error && typeof error === 'object' && 'code' in error) {
		switch (error.code) {
			case 'ENOENT':
				return { kind: 'not_found', message };
			case 'EACCES':
			case 'EPERM':
				return { kind: 'permission_denied', message };
			case 'EEXIST':
				return { kind: 'already_exists', message };
		}
	}
	return { kind: 'io_error', message };
};

/** Runs `fn`, returning what it throws as an `FsError`. */
const wrap_void = async (fn: () => Promise<unknown>): Promise<Result<object, FsError>> => {
	try {
		await fn();
		return { ok: true };
	} catch (error) {
		return { ok: false, ...fs_classify_error(error) };
	}
};

/**
 * Collects the files under a directory into `ids`.
 *
 * @param dir - the directory, with a trailing slash
 * @param file_filter - receives each file's absolute id
 * @mutates ids - appends each included file
 */
const crawl_files = async (
	dir: string,
	file_filter: (id: string) => boolean,
	ids: Array<{ id: string }>
): Promise<void> => {
	let subdirs: Array<string> | undefined;
	for (const dirent of await readdir(dir, { withFileTypes: true })) {
		const id = dir + dirent.name;
		if (dirent.isDirectory()) {
			(subdirs ??= []).push(id + '/');
		} else if (file_filter(id)) {
			ids.push({ id });
		}
	}
	// started after the loop so a throwing `file_filter` can't orphan a crawl
	// whose rejection nothing awaits
	if (subdirs) await Promise.all(subdirs.map((d) => crawl_files(d, file_filter, ids)));
};

export const default_fs_deps: FsDeps = {
	read_text: async ({ path }) => {
		try {
			return { ok: true, value: await readFile(path, 'utf8') };
		} catch (error) {
			return { ok: false, ...fs_classify_error(error) };
		}
	},

	write_text_atomic: async ({ path, content }) => {
		return wrap_void(async () => {
			// Atomic write: temp file + rename. Each write needs a temp file of its own, or
			// one of two concurrent writes renames the other's away
			await mkdir(dirname(path), { recursive: true });
			const temp_path = path + '.tmp.' + randomUUID();
			try {
				await writeFile(temp_path, content);
				await rename(temp_path, path);
			} catch (error) {
				await unlink(temp_path).catch(() => {}); // the write's own error is the one to report
				throw error;
			}
		});
	},

	unlink: async ({ path }) => wrap_void(() => unlink(path))
};

export const default_fs_search_deps: FsSearchDeps = {
	search_files: async ({ dir, file_filter }) => {
		const value: Array<{ id: string }> = [];
		try {
			await crawl_files(ensure_end(dir, '/'), file_filter, value);
		} catch (error) {
			const classified = fs_classify_error(error);
			if (classified.kind === 'not_found') return { ok: true, value: [] };
			return { ok: false, ...classified };
		}
		return { ok: true, value };
	}
};
