/**
 * The Vite plugin's extraction cache across modes: a build reads and writes
 * it, and in Vite's `test` mode (Vitest's default) the plugin reads it but
 * never writes it.
 *
 * Each case starts from a cache holding one entry, for the build fixture's
 * `variant.ts`, whose content hash matches the file and whose payload names
 * a class the file doesn't use - the class reaches the CSS only when the
 * entry is read. The fixture's `main.ts` has no entry, so its miss is where
 * a write would land.
 *
 * @module
 */

import { describe, test, assert, beforeAll, afterAll, beforeEach } from 'vitest';
import { build, type Rollup } from 'vite';
import { hash as crypto_hash } from 'node:crypto';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';

import { vite_plugin_fuz_css } from '#lib/vite_plugin_fuz_css.ts';
import { to_cache_version, type CachedExtraction } from '#lib/css_cache.ts';
import { default_fs_deps, default_fs_search_deps } from '#lib/deps_defaults.ts';
import type { FsDeps, FsSearchDeps } from '#lib/deps.ts';
import { is_ci } from '#lib/ci.ts';
import {
	vite_build_fixture_root,
	create_capturing_logger,
	wait_for
} from './vite_plugin_test_helpers.ts';

// The plugin keeps its cache under the Vite root and these tests write it, so
// they build a copy of the build fixture's sources in a temporary root.
const fixture_root = await mkdtemp(join(tmpdir(), 'fuz_css_cache_mode_'));
beforeAll(() =>
	cp(join(vite_build_fixture_root, 'src'), join(fixture_root, 'src'), { recursive: true })
);
afterAll(() => rm(fixture_root, { recursive: true, force: true }));

const filter_fixture_file = (path: string): boolean =>
	path.startsWith(fixture_root + '/') && path.endsWith('.ts');

const entry_path = join(fixture_root, 'src/main.ts');
const variant_path = join(fixture_root, 'src/variant.ts');

const cache_dir = '.fuz/cache';
const cache_root = join(fixture_root, cache_dir);
const planted_path = join(cache_root, 'src/variant.ts.json');
const entry_cache_path = join(cache_root, 'src/main.ts.json');

/** A literal class `variant.ts` doesn't use, so only the planted entry can add it. */
const PLANTED_CLASS = 'color:#a1b2c3';

/** Empties the cache and writes an entry for `variant.ts` that matches its content and adds `PLANTED_CLASS`. */
const plant_entry = async (): Promise<string> => {
	const code = await readFile(variant_path, 'utf8');
	const entry: CachedExtraction = {
		v: to_cache_version(),
		content_hash: crypto_hash('sha256', code),
		extraction_key: null,
		classes: [[PLANTED_CLASS, [{ file: variant_path, line: 1, column: 1 }]]],
		explicit_classes: null,
		diagnostics: null,
		elements: null,
		explicit_elements: null,
		explicit_variables: null
	};
	const content = JSON.stringify(entry);
	await rm(cache_root, { recursive: true, force: true });
	await mkdir(join(cache_root, 'src'), { recursive: true });
	await writeFile(planted_path, content);
	return content;
};

/** The cache-directory paths the deps read, and the ones they wrote or removed. */
interface CacheAccess {
	reads: Array<string>;
	writes: Array<string>;
}

/** The default deps, recording every path under the cache directory they touch into `access`. */
const create_recording_deps = (access: CacheAccess): FsDeps & FsSearchDeps => {
	const record = (into: Array<string>, path: string): void => {
		if (path.startsWith(cache_root + '/')) into.push(path);
	};
	return {
		...default_fs_deps,
		...default_fs_search_deps,
		read_text: (options) => {
			record(access.reads, options.path);
			return default_fs_deps.read_text(options);
		},
		write_text_atomic: (options) => {
			record(access.writes, options.path);
			return default_fs_deps.write_text_atomic(options);
		},
		unlink: (options) => {
			record(access.writes, options.path);
			return default_fs_deps.unlink(options);
		}
	};
};

const file_exists = async (path: string): Promise<boolean> =>
	readFile(path).then(
		() => true,
		() => false
	);

/** Builds the fixture in memory in `mode` and returns its one stylesheet. */
const build_css = async (mode: string, deps: FsDeps & FsSearchDeps): Promise<string> => {
	const outputs = await build({
		root: fixture_root,
		configFile: false,
		publicDir: false,
		mode,
		customLogger: create_capturing_logger({ warnings: [], errors: [] }),
		plugins: [vite_plugin_fuz_css({ filter_file: filter_fixture_file, cache_dir, deps })],
		build: { write: false, rollupOptions: { input: entry_path } }
	});
	assert(!('close' in outputs), 'a one-shot build, not a watcher');
	const css = [outputs]
		.flat()
		.flatMap((o) => o.output)
		.filter(
			(f): f is Rollup.OutputAsset & { source: string } =>
				f.type === 'asset' && f.fileName.endsWith('.css') && typeof f.source === 'string'
		);
	assert.strictEqual(css.length, 1, 'exactly one CSS asset');
	return css[0]!.source;
};

describe('extraction cache by mode', () => {
	let planted: string;
	beforeEach(async () => {
		planted = await plant_entry();
	});

	// CI skips the cache in every mode
	test.skipIf(is_ci)('test mode reads the cache and writes nothing to it', async () => {
		const access: CacheAccess = { reads: [], writes: [] };
		const css = await build_css('test', create_recording_deps(access));
		assert.include(access.reads, planted_path);
		assert.include(css, '#a1b2c3', 'the planted entry is used');
		assert.deepEqual(access.writes, []);
		assert.isFalse(await file_exists(entry_cache_path), 'the miss is not written');
		assert.strictEqual(await readFile(planted_path, 'utf8'), planted, 'the entry is untouched');
	});

	test.skipIf(is_ci)('another mode reads the cache and writes its misses', async () => {
		const access: CacheAccess = { reads: [], writes: [] };
		const css = await build_css('production', create_recording_deps(access));
		assert.include(access.reads, planted_path);
		assert.include(css, '#a1b2c3', 'the planted entry is used');
		assert.include(access.writes, entry_cache_path);
		// the write is fire-and-forget, so it may land after the build returns
		await wait_for(() => file_exists(entry_cache_path));
	});
});
