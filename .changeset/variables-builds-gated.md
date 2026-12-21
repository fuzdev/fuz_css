---
'@fuzdev/fuz_css': minor
---

feat: a build that configures `variables` (an array or a callback) with no `theme` is gated as a baked theme is, since a retune through a `variables` callback renders like the same retune in a theme. A failure is the `theme_gate_failed` warning with the subject `variables`, reading `Configured variables fail accessibility gates: ...`, and an input the gates can't read is `theme_gate_unchecked`, so a build that retunes a gated color through a callback can see new warnings, which fail it only under `on_warning: 'throw'`. A set that only adds variables no role points at reports nothing, and a build with a `theme` keeps reporting the theme's gates. A baked theme's failed-gate suggestion now says to read the gates `compile_theme` returns.
