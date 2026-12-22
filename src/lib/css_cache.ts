/**
 * The on-disk cache of per-file CSS class extractions, one JSON file per
 * source file. An entry is reused only while three things match: its version
 * (`to_cache_version`), the source's content hash, and the configuration key
 * (`to_extraction_cache_key`).
 *
 * @internal
 *
 * @module
 */

import { hash as crypto_hash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensure_end } from '@fuzdev/fuz_util/string.ts';

import type { SourceLocation, ExtractionDiagnostic } from './diagnostics.ts';
import type { ExtractionData } from './css_class_extractor.ts';
import type { AcornPlugin } from './css_plugin_options.ts';
import type { FsDeps } from './deps.ts';
import { is_ci } from './ci.ts';

/** The default cache directory, relative to the project root. */
export const DEFAULT_CACHE_DIR = '.fuz/cache/css';

/** The length of a cache digest in hex digits: 64 bits, so distinct inputs don't collide in practice. */
const CACHE_DIGEST_LENGTH = 16;

const to_cache_digest = (value: string): string =>
	crypto_hash('sha256', value).slice(0, CACHE_DIGEST_LENGTH);

/**
 * Creates a function from a source file's absolute path to its cache path. It
 * returns `null` on CI (`is_ci`), where nothing is cached because the next run
 * won't reuse it.
 *
 * @param cache_dir - relative to `project_root`
 * @param project_root - with or without a trailing slash
 */
export const create_cache_path_resolver = (
	cache_dir: string,
	project_root: string
): ((file_id: string) => string | null) => {
	const root = ensure_end(project_root, '/');
	const resolved_cache_dir = join(root, cache_dir);
	return (file_id) => (is_ci ? null : get_file_cache_path(file_id, resolved_cache_dir, root));
};

/**
 * The packages whose versions decide what an extraction produces: fuz_css,
 * whose extractor and cache format they cover, and the parsers it runs.
 */
const EXTRACTION_PACKAGES = ['@fuzdev/fuz_css', 'svelte', 'acorn', '@sveltejs/acorn-typescript'];

/**
 * Reads a package's version from the nearest `package.json` named `name`, at
 * or above the directory `from`, or `null` when there is none. A
 * `package.json` with another name is passed over, so a nested one (a `"type"`
 * marker in a subdirectory) or a bundling consumer's doesn't stand in for the
 * package.
 */
export const find_package_version = (name: string, from: string): string | null => {
	let dir = from;
	for (;;) {
		try {
			const package_json: unknown = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
			if (
				typeof package_json === 'object' &&
				package_json !== null &&
				'name' in package_json &&
				package_json.name === name &&
				'version' in package_json &&
				typeof package_json.version === 'string'
			) {
				return package_json.version;
			}
		} catch {
			// no readable package.json here, keep climbing
		}
		const parent = dirname(dir);
		if (parent === dir) return null;
		dir = parent;
	}
};

/**
 * Where a package's version lookup starts: fuz_css's own module directory
 * for fuz_css, and a dependency's resolved entry point otherwise, resolved
 * from here so it's the copy the extractor imports.
 */
const to_package_dir = (name: string): string | null => {
	try {
		return name === '@fuzdev/fuz_css'
			? dirname(fileURLToPath(import.meta.url))
			: dirname(createRequire(import.meta.url).resolve(name));
	} catch {
		return null;
	}
};

let extraction_versions: Record<string, string> | null = null;

/**
 * Reads the installed versions of fuz_css and its parsers by package name,
 * once per process. A version that can't be found reads as `'unknown'`, which
 * still keys the cache, rather than failing generation.
 */
export const load_extraction_versions = (): Record<string, string> => {
	if (extraction_versions) return extraction_versions;
	const versions: Record<string, string> = {};
	for (const name of EXTRACTION_PACKAGES) {
		const dir = to_package_dir(name);
		versions[name] = (dir && find_package_version(name, dir)) ?? 'unknown';
	}
	return (extraction_versions = versions);
};

/**
 * The version every cache entry is written with and checked against, like
 * `@fuzdev/fuz_css@1.2.3 svelte@5.0.0 …`. Upgrading fuz_css or a parser
 * invalidates the cache with no manual bump.
 *
 * In a checkout of fuz_css itself the version doesn't move between commits.
 * After changing what extraction produces, clear `.fuz/cache/css` and each
 * example's own `.fuz` directory, or set `cache_salt`.
 */
export const to_cache_version = (
	versions: Record<string, string> = load_extraction_versions()
): string =>
	Object.entries(versions)
		.map(([name, version]) => `${name}@${version}`)
		.join(' ');

/**
 * The part of the cache key that comes from configuration: a digest of the
 * acorn plugins' source text and the consumer's `cache_salt`, or `null` when
 * neither is set.
 */
export const to_extraction_cache_key = (
	acorn_plugins: Array<AcornPlugin> | undefined,
	cache_salt: string | undefined
): string | null => {
	const parts = (acorn_plugins ?? []).map((plugin) => 'plugin:' + plugin.toString());
	if (cache_salt) parts.push('salt:' + cache_salt);
	return parts.length ? to_cache_digest(parts.join('\0')) : null;
};

/** The cache file's JSON for one source file. An empty collection is stored as `null`. */
export interface CachedExtraction {
	/** The `to_cache_version` the entry was written with - any other misses */
	v: string;
	content_hash: string;
	/** The configuration part of the key (`to_extraction_cache_key`), or null for the default */
	extraction_key: string | null;
	/** Each class name with the locations it was found at. */
	classes: Array<[string, Array<SourceLocation>]> | null;
	/** From `@fuz-classes` comments. */
	explicit_classes: Array<string> | null;
	diagnostics: Array<ExtractionDiagnostic> | null;
	/** Includes the `@fuz-elements` hints. */
	elements: Array<string> | null;
	/** From `@fuz-variables` comments. */
	explicit_variables: Array<string> | null;
}

/**
 * The cache path of a source file inside the project, mirroring the source
 * tree: `src/lib/Foo.svelte` → `.fuz/cache/css/src/lib/Foo.svelte.json`.
 * `get_file_cache_path` also takes files outside it.
 *
 * @param source_path - absolute
 * @param cache_dir - absolute
 * @param project_root - absolute, ending in `/` so a sibling directory that shares its prefix isn't taken as inside
 * @throws Error if `source_path` isn't under `project_root`
 */
export const get_cache_path = (
	source_path: string,
	cache_dir: string,
	project_root: string
): string => {
	if (!source_path.startsWith(project_root)) {
		throw new Error(`Source path "${source_path}" is not under project root "${project_root}"`);
	}
	const relative = source_path.slice(project_root.length);
	return join(cache_dir, relative + '.json');
};

/**
 * The cache path of any source file. One inside the project mirrors the source
 * tree (`get_cache_path`), and one outside it is named by a digest of its
 * absolute path, in `_external/`.
 *
 * @param file_id - absolute path to the source file
 * @param cache_dir - absolute
 * @param project_root - absolute, ending in `/` (see `get_cache_path`)
 */
export const get_file_cache_path = (
	file_id: string,
	cache_dir: string,
	project_root: string
): string => {
	const is_internal = file_id.startsWith(project_root);
	return is_internal
		? get_cache_path(file_id, cache_dir, project_root)
		: join(cache_dir, '_external', to_cache_digest(file_id) + '.json');
};

/**
 * Loads a cache entry, or `null` when it's missing, unreadable, or written
 * under another `to_cache_version`, so a bad entry is re-extracted rather than
 * reported. The caller still has to compare the entry's `content_hash` and
 * `extraction_key` with the current ones.
 */
export const load_cached_extraction = async (
	deps: FsDeps,
	cache_path: string
): Promise<CachedExtraction | null> => {
	try {
		const r = await deps.read_text({ path: cache_path });
		if (!r.ok) return null;

		const cached = JSON.parse(r.value) as CachedExtraction;

		// Invalidate if version mismatch
		if (cached.v !== to_cache_version()) {
			return null;
		}

		return cached;
	} catch {
		// Handles: invalid JSON, truncated file
		// All cases: return null to trigger re-extraction (self-healing)
		return null;
	}
};

export interface SaveCachedExtractionOptions {
	/** Absolute path to the cache file. */
	cache_path: string;
	content_hash: string;
	/** The configuration part of the key, from `to_extraction_cache_key`. */
	extraction_key: string | null;
	extraction: ExtractionData;
}

/**
 * Writes a cache entry atomically. A failed write is ignored, not returned or
 * thrown: it only costs a re-extraction later.
 */
export const save_cached_extraction = async (
	deps: FsDeps,
	options: SaveCachedExtractionOptions
): Promise<void> => {
	const { cache_path, content_hash, extraction_key, extraction } = options;
	// Convert to null if empty to save allocation on load
	const classes_array =
		extraction.classes && extraction.classes.size > 0
			? Array.from(extraction.classes.entries())
			: null;
	const explicit_array =
		extraction.explicit_classes && extraction.explicit_classes.size > 0
			? Array.from(extraction.explicit_classes)
			: null;
	const diagnostics_array =
		extraction.diagnostics && extraction.diagnostics.length > 0 ? extraction.diagnostics : null;
	const elements_array =
		extraction.elements && extraction.elements.size > 0 ? Array.from(extraction.elements) : null;
	const explicit_variables_array =
		extraction.explicit_variables && extraction.explicit_variables.size > 0
			? Array.from(extraction.explicit_variables)
			: null;

	const data: CachedExtraction = {
		v: to_cache_version(),
		content_hash,
		extraction_key,
		classes: classes_array,
		explicit_classes: explicit_array,
		diagnostics: diagnostics_array,
		elements: elements_array,
		explicit_variables: explicit_variables_array
	};

	await deps.write_text_atomic({ path: cache_path, content: JSON.stringify(data) });
};

/** Deletes a cache entry. Every `unlink` error is ignored, not just `not_found`. */
export const delete_cached_extraction = async (deps: FsDeps, cache_path: string): Promise<void> => {
	await deps.unlink({ path: cache_path });
};

export const from_cached_extraction = (cached: CachedExtraction): ExtractionData => ({
	classes: cached.classes ? new Map(cached.classes) : null,
	explicit_classes: cached.explicit_classes ? new Set(cached.explicit_classes) : null,
	diagnostics: cached.diagnostics,
	elements: cached.elements ? new Set(cached.elements) : null,
	explicit_variables: cached.explicit_variables ? new Set(cached.explicit_variables) : null
});
