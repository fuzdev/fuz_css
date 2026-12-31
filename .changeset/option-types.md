---
'@fuzdev/fuz_css': minor
---

break: the `additional_*` and `exclude_*` options take only an array or a set, and they, `class_interpreters`, `prescan`, and `theme` throw for a wrong type when the plugin is created

- `additional_classes`, `additional_elements`, `additional_variables`, `exclude_classes`, `exclude_elements`, and `exclude_variables` took any iterable. Spread another kind into an array
- a lone string like `exclude_elements: 'table'`, which was read as its letters, throws, and so do `null` and `false`, which were ignored: omit the option
- an interpreter's `pattern` must be a `RegExp`, where a string also worked
