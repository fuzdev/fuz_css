---
'@fuzdev/fuz_css': minor
---

fix: classes named in an HTML page's inline scripts are extracted from the page, `@fuz-*` comments included. In a full document, classic scripts were never read, and module ones were missing from the first CSS the dev server served. Scripts that aren't JavaScript, like JSON and import maps, are skipped, including a fragment's top-level one, which was read whatever its type.

The generated CSS may gain classes, and a page may log diagnostics it didn't before: a warning for an inline script that doesn't parse, which fails a build under `on_warning: 'throw'`, or an error for a hint that names no class, which fails one under `on_error: 'throw'`, the default on CI. A diagnostic in a module script can be logged twice, at its place in the page and again at its place in the module Vite makes of the script. SvelteKit's `src/app.html` is read only in dev, so classes named only in its scripts need `additional_classes` to reach a build.
