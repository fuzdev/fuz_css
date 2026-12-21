---
'@fuzdev/fuz_css': minor
---

feat: the Vite plugin's `theme` bake, and `compile_theme` given `variables`, gate what the build renders: every configured variable that differs from its default or adds one is folded in beneath the theme, not only the knobs. A build that retunes a role (`text_color`), a color stop (`shade_00`), or points a role at a variable of its own is gated at that value, and a configured variable no gate reads leaves the report as it was.

A build that configures `variables` (an array or a callback) with no `theme` is gated as a baked theme is, since a retune through a `variables` callback renders like the same retune in a theme.

A failure is the `theme_gate_failed` warning with the subject `variables`, reading `Configured variables fail accessibility gates: ...`, which `theme_waivers` can accept. With a `theme` or without, a retuned gated color the gates can't read, such as a `color-mix()` role or a stop restated as a CSS formula, is `theme_gate_unchecked`. So a build that retunes a gated color can see new warnings, which fail it only under `on_warning: 'throw'`. A set that only adds variables no role points at reports nothing, and a build with a `theme` keeps reporting the theme's gates.
