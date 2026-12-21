---
'@fuzdev/fuz_css': minor
---

feat: `lint_theme(theme, options?)` takes `LintThemeOptions` with `variables`, a configured variable set whose names a theme may set beside the shipped ones, and `compile_theme` passes its `variables` through. So the Vite plugin's `theme` bake knows the build's `variables`, and a theme setting a variable of the build's own is no longer the `theme_lint` error `unknown variable`, which failed a CI build. An unknown variable's message names the nearest known name when one is close, as in `unknown variable "shade_lightnes_00" - did you mean "shade_lightness_00"?`, and otherwise says which names a theme sets, as in ``unknown variable "brand_red" - a theme sets fuz_css's variables and those the build configures in `variables` ``.
