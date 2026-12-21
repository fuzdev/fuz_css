---
'@fuzdev/fuz_css': minor
---

break: `base_css: null` means no base styles at all, so the bundled theme carries only the variables the utility classes and the source read, where it still carried the ones the default rules for detected elements read. An app that imports `style.css` beside `base_css: null` must move to `imported: 'base'`, or its theme loses the variables those rules read. With a theme in effect there, bundled or imported (`imported: 'theme'`), the output still carries the default stylesheet's root-level OS preference mappings, the `prefers-reduced-motion` and `prefers-contrast` rules on `:root`, so the theme follows the OS; the forced-colors restatements of element rules ship only with bundled base styles.
