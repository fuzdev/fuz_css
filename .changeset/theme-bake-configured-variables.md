---
'@fuzdev/fuz_css': patch
---

fix: the Vite plugin's `theme` bake, and `compile_theme` given `variables`, gate what the build renders: every configured variable that differs from its default or adds one is folded in beneath the theme, not only the knobs. A build that retunes a role (`text_color`), a color stop (`shade_00`), or points a role at a variable of its own is gated at that value, and a configured variable no gate reads leaves the report as it was. A retuned gated color the gates can't read, such as a `color-mix()` role or a stop restated as a CSS formula, is reported as `theme_gate_unchecked`, which fails a build that throws on warnings.
