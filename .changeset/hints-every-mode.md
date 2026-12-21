---
'@fuzdev/fuz_css': minor
---

feat: `@fuz-classes`, `@fuz-elements`, and `@fuz-variables` hints are checked the same way in every mode, against the stylesheet and variable set in effect: the configured ones for a bundled layer, the defaults for one imported or off. A hinted or listed class only the base styles define, like `selected` or `palette_a`, resolves under `imported`, `base_css: null`, and utility-only mode, shipping nothing there, where it was a `class_unresolved` error; and element and variable hints are checked in utility-only mode too, where they were skipped, so a typo there is now an error that fails a CI build.
