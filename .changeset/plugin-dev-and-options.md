---
'@fuzdev/fuz_css': patch
---

fix: gaps in the Vite plugin's dev scan, and malformed input that was ignored or failed unclearly

- an edit in a `prescan` directory outside the Vite root is picked up without a restart
- a `prescan` entry that can't be searched, like a file, no longer stops the scan of the others and of `index.html`
- in dev before Vite 8, a pre-bundled dependency that `filter_file` accepts, and whose sourcemap names only unpublished files that it rejects, like `.mts`, or names none, is extracted from its bundled code, which has lost its `@fuz-classes` comments
- a build that imports `/__fuz.css` with `?inline`, `?raw`, or `?url` fails with a clear error, where `?inline` could ship a placeholder
- a `base_css` or `class_definitions` option of the wrong type throws, where the defaults were used
- a malformed `class_definitions` entry, like `{ declaration: 5 }`, `{ ruleset: '…', composes: null }`, or `false`, throws an error that names the class when the plugin is created, even where it rendered or was ignored before
- concurrent writes of one cache file no longer fail, and a failed write leaves no temp file
