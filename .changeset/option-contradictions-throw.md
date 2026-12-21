---
'@fuzdev/fuz_css': minor
---

break: an option that another one leaves without effect fails generator creation, with an error like `base_css has no effect with imported: 'base' - the app imports style.css itself`. That covers an option for a layer `imported` names (`base_css` for `'base'`, `variables` for `'theme'`, `base_css: null` and `variables: null` included), `theme` and `additional_variables` with no theme output (`variables: null`, or an imported theme), `exclude_variables` with an imported theme or with neither a bundled theme nor bundled base styles, and `additional_elements` and `exclude_elements` with no base styles in effect (`base_css: null`, `imported: 'all'`) or with nothing for them to steer (`imported: 'base'` with `variables: null`). `exclude_variables` with `variables: null` over bundled base styles stays allowed, naming variables something else defines. The `theme_discarded` warning, which a `theme` with `variables: null` raised, leaves `DiagnosticCode`.
