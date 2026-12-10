---
'@fuzdev/fuz_css': minor
---

break: add a `fuz.components` cascade layer, making the order `fuz.base, fuz.components, fuz.preferences, fuz.theme, fuz.utilities`: a slot for a component library's defaults that a utility class should override, below the OS preference mappings so a component can't erase a forced-colors focus ring; fuz_css ships nothing in it. A stylesheet that uses it starts with the full order statement. A project declaring fuz's layers itself adds `fuz.components` to its statement, and a `base_css` still carrying the old four-layer statement is now a `base_css_layer` error
