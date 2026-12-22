/**
 * Class extraction for one file, through the cache.
 *
 * @internal
 *
 * @module
 */

import { extract_css_classes_with_locations, type ExtractionData } from './css_class_extractor.ts';
import type { AcornPlugin } from './css_plugin_options.ts';
import { load_cached_extraction, from_cached_extraction } from './css_cache.ts';
import { is_css_file } from './file_filter.ts';
import type { FsDeps } from './deps.ts';

export interface ExtractFileCachedOptions {
	deps: FsDeps;
	content: string;
	/** Content hash to validate the cache against. */
	content_hash: string;
	/** The configuration part of the key, from `to_extraction_cache_key`. */
	extraction_key: string | null;
	/** The file's cache path, or null to extract without the cache. */
	cache_path: string | null;
	/** File path, for parser selection and diagnostic locations. */
	filename: string;
	acorn_plugins?: Array<AcornPlugin>;
}

export interface ExtractFileCachedResult {
	extraction: ExtractionData;
	from_cache: boolean;
	/**
	 * Where to write the extraction. Null on a hit, with no `cache_path`, and for a `.css` file,
	 * which is never cached.
	 */
	cache_path_to_write: string | null;
}

/**
 * Returns the cached extraction when its content hash and configuration key both match, and
 * extracts afresh otherwise. It never writes the cache: on a miss, the caller writes the
 * extraction to `cache_path_to_write`.
 */
export const extract_file_cached = async (
	options: ExtractFileCachedOptions
): Promise<ExtractFileCachedResult> => {
	const { deps, content, content_hash, extraction_key, filename, acorn_plugins } = options;
	// a stylesheet extracts nothing, so there's nothing worth caching
	const cache_path = is_css_file(filename) ? null : options.cache_path;

	if (cache_path) {
		const cached = await load_cached_extraction(deps, cache_path);
		if (
			cached?.content_hash === content_hash &&
			(cached.extraction_key ?? null) === extraction_key
		) {
			return {
				extraction: from_cached_extraction(cached),
				from_cache: true,
				cache_path_to_write: null
			};
		}
	}

	const extraction = extract_css_classes_with_locations(content, { filename, acorn_plugins });
	return { extraction, from_cache: false, cache_path_to_write: cache_path };
};
