---
'@fuzdev/fuz_css': minor
---

break: a `class_interpreters` array runs ahead of the default interpreters rather than replacing them, so `class_interpreters: [grid_cols_interpreter]` keeps CSS-literal classes, and an interpreter of your own sees a colon-shaped name before the CSS-literal interpreter's failure for it stops the search. To use only your own interpreters, pass a callback that ignores the defaults: `class_interpreters: () => [grid_cols_interpreter]`.
