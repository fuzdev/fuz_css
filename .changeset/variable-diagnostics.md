---
'@fuzdev/fuz_css': patch
---

fix: false and missing diagnostics

- `base_css_variables_undefined` no longer takes a declaration in a style rule nested in another (outside a top-level at-rule), or in a query like `style( --a: 1)`, as defining the variable outside it, so it can report a gap it missed
- `variable_misspelled` skips a name that a shipped `base_css` rule declares
- `variable_excluded_referenced` skips a variable that only a `@fuz-variables` hint names
- `variable_cycle` follows the light and dark values separately, so it skips a cycle that neither scheme has
- a class in `additional_classes` that is also in source keeps its source locations
- with `on_warning: 'throw'` and `on_error: 'log'`, a render logs its errors before it throws its warnings
- with `on_warning` and `on_error` both `'throw'`, one `CssGenerationError` holds the errors and the warnings, where the errors were left out
- the `variable_excluded_referenced` message no longer says that the references will be undefined, which was false for a variable your own CSS defines
