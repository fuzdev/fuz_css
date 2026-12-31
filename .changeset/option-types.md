---
'@fuzdev/fuz_css': minor
---

break: the `additional_*` and `exclude_*` options take only an array or a set, and they and most other options throw for a wrong type when the plugin is created

- `additional_classes`, `additional_elements`, `additional_variables`, `exclude_classes`, `exclude_elements`, and `exclude_variables` took any iterable. Spread another kind into an array
- a lone string like `exclude_elements: 'table'`, which was read as its letters, throws, and so do `null` and `false`, which most of them ignored: omit the option
- an entry that isn't a string throws, like the `false` that `[cond && 'x']` can hold: filter it out
- `on_error` and `on_warning` throw for any value they don't name. One like `on_warning: 'warn'` silently dropped every warning
- `cache_dir` throws when it is the project root or contains it, like `''` or `'..'`, which stopped the dev server from noticing any change in the project
- `class_interpreters`, `prescan`, `theme`, and `filter_file` are checked too
- an interpreter's `pattern` must be a `RegExp`, where a string also worked
