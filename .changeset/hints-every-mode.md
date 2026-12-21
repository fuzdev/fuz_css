---
'@fuzdev/fuz_css': minor
---

break: `@fuz-classes` and `@fuz-variables` hints are checked the same way in every mode, against the stylesheet and variable set in effect: the configured ones for a bundled layer, the defaults for one imported or off. A hinted or listed class only the base styles define, like `selected` or `palette_a`, resolves under `imported` (utility-only mode included) and `base_css: null`, shipping nothing there, where it was a `class_unresolved` error; and variable hints are checked in utility-only mode too, where they were skipped, so a typo there is now an error that fails a CI build.
