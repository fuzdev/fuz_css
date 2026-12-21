---
'@fuzdev/fuz_css': minor
---

break: `bake_theme` and `apply_theme_variables` move from `variable_graph.ts` to `theme_bake.ts`, also `@internal`. Code that deep-imports them changes the import path; what they do is unchanged.
